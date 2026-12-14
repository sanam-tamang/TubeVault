import type {ChannelProfile, PrivacyStatus} from '../types';
import {parseIsoDuration} from './videoFingerprint';

export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.force-ssl',
].join(' ');

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {prompt?: string}) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (error: {type?: string; message?: string}) => void;
          }) => GisTokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function isGisLoaded(): boolean {
  return Boolean(window.google?.accounts?.oauth2?.initTokenClient);
}

export async function waitForGis(timeoutMs = 6000): Promise<void> {
  const start = Date.now();
  while (!isGisLoaded()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(
        'Google Identity Services script failed to load. Check your internet connection or ad blocker.',
      );
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

export async function requestYouTubeAccessToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'consent',
): Promise<{accessToken: string; expiresAt: number}> {
  if (!clientId.trim()) {
    throw new Error('Missing Google OAuth Client ID. Add your Web Client ID in Setup first.');
  }
  await waitForGis();

  return new Promise((resolve, reject) => {
    const tokenClient = window.google!.accounts!.oauth2!.initTokenClient({
      client_id: clientId.trim(),
      scope: YOUTUBE_SCOPES,
      callback: (resp: GisTokenResponse) => {
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error));
          return;
        }
        if (!resp.access_token) {
          reject(new Error('Google OAuth did not return an access token.'));
          return;
        }
        const expiresInSec = Number(resp.expires_in || 3600);
        resolve({
          accessToken: resp.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        });
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'OAuth popup closed or blocked.'));
      },
    });

    tokenClient.requestAccessToken({prompt});
  });
}

export function revokeYouTubeToken(accessToken: string | null): void {
  if (!accessToken) return;
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken);
  } catch {
    // Ignore revoke errors on cleanup
  }
}

export async function fetchMyChannel(accessToken: string): Promise<ChannelProfile> {
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails&mine=true',
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`YouTube channels.list failed (${res.status}): ${errText}`);
  }
  const data = await res.json();
  const item = data.items?.[0];
  if (!item) {
    throw new Error(
      'No YouTube channel found on this Google account. Create a YouTube channel first and try again.',
    );
  }
  return {
    channelId: String(item.id),
    title: String(item.snippet?.title || 'YouTube Channel'),
    handle: String(item.snippet?.customUrl || ''),
    avatarUrl: String(
      item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
    ),
    uploadsPlaylistId: String(item.contentDetails?.relatedPlaylists?.uploads || ''),
    lastSyncedAt: new Date().toISOString(),
  };
}

export interface RemoteYouTubeVideo {
  youtubeVideoId: string;
  title: string;
  description: string;
  tags: string[];
  privacyStatus: PrivacyStatus;
  publishedAt: string;
  thumbnailUrl: string;
  durationSec: number;
}

export async function fetchChannelVideos(
  accessToken: string,
  uploadsPlaylistId: string,
  maxPages = 3,
): Promise<RemoteYouTubeVideo[]> {
  if (!uploadsPlaylistId) return [];

  const videoIds: string[] = [];
  let pageToken = '';
  let page = 0;

  while (page < maxPages) {
    const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    url.searchParams.set('part', 'contentDetails');
    url.searchParams.set('playlistId', uploadsPlaylistId);
    url.searchParams.set('maxResults', '50');
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const res = await fetch(url.toString(), {
      headers: {Authorization: `Bearer ${accessToken}`},
    });
    if (!res.ok) {
      if (res.status === 404) break;
      const errText = await res.text();
      throw new Error(`Failed to list channel uploads (${res.status}): ${errText}`);
    }
    const json = await res.json();
    for (const item of json.items || []) {
      const vid = item.contentDetails?.videoId;
      if (vid) videoIds.push(String(vid));
    }
    pageToken = json.nextPageToken || '';
    page++;
    if (!pageToken) break;
  }

  if (videoIds.length === 0) return [];

  const results: RemoteYouTubeVideo[] = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    const vUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
    vUrl.searchParams.set('part', 'snippet,status,contentDetails');
    vUrl.searchParams.set('id', batch.join(','));

    const res = await fetch(vUrl.toString(), {
      headers: {Authorization: `Bearer ${accessToken}`},
    });
    if (!res.ok) continue;
    const json = await res.json();
    for (const v of json.items || []) {
      const privacy = (v.status?.privacyStatus as PrivacyStatus) || 'private';
      results.push({
        youtubeVideoId: String(v.id),
        title: String(v.snippet?.title || 'Untitled Video'),
        description: String(v.snippet?.description || ''),
        tags: Array.isArray(v.snippet?.tags) ? v.snippet.tags.map(String) : [],
        privacyStatus: privacy,
        publishedAt: String(v.snippet?.publishedAt || new Date().toISOString()),
        thumbnailUrl: String(
          v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.default?.url ||
            '',
        ),
        durationSec: parseIsoDuration(String(v.contentDetails?.duration || '')),
      });
    }
  }

  return results;
}

export async function updateYouTubePrivacy(
  accessToken: string,
  youtubeVideoId: string,
  privacyStatus: PrivacyStatus,
): Promise<void> {
  const res = await fetch('https://www.googleapis.com/youtube/v3/videos?part=status', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({
      id: youtubeVideoId,
      status: {privacyStatus},
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update privacy (${res.status}): ${errText}`);
  }
}

export async function updateYouTubeMetadata(
  accessToken: string,
  youtubeVideoId: string,
  payload: {
    title: string;
    description: string;
    tags: string[];
    privacyStatus: PrivacyStatus;
    categoryId: string;
  },
): Promise<void> {
  const res = await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,status', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({
      id: youtubeVideoId,
      snippet: {
        title: payload.title.slice(0, 100),
        description: payload.description.slice(0, 5000),
        tags: payload.tags,
        categoryId: payload.categoryId || '22',
      },
      status: {
        privacyStatus: payload.privacyStatus,
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update video metadata (${res.status}): ${errText}`);
  }
}

const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB (multiple of 256 KB required by YouTube resumable API)

async function queryUploadedOffset(
  uploadUrl: string,
  fileSize: number,
  signal?: AbortSignal,
): Promise<{completedVideo?: {id: string}; offset: number}> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    signal,
    headers: {
      'Content-Range': `bytes */${fileSize}`,
    },
  });

  if (res.status === 200 || res.status === 201) {
    const json = await res.json();
    return {completedVideo: {id: String(json.id)}, offset: fileSize};
  }

  if (res.status === 308) {
    const range = res.headers.get('Range');
    if (range) {
      const m = range.match(/bytes=0-(\d+)/);
      if (m) {
        return {offset: Number(m[1]) + 1};
      }
    }
    return {offset: 0};
  }

  // Session expired or invalid (e.g. 404/410)
  return {offset: -1};
}

export async function uploadVideoResumable(params: {
  accessToken: string;
  file: File;
  metadata: {
    title: string;
    description: string;
    tags: string[];
    privacyStatus: PrivacyStatus;
    categoryId: string;
  };
  existingSessionUri?: string | null;
  onSessionCreated: (sessionUri: string) => void;
  onProgress: (bytesUploaded: number, totalBytes: number, speedBytesPerSec: number) => void;
  signal?: AbortSignal;
}): Promise<{youtubeVideoId: string}> {
  const {
    accessToken,
    file,
    metadata,
    existingSessionUri,
    onSessionCreated,
    onProgress,
    signal,
  } = params;

  let uploadUrl = existingSessionUri || '';
  let offset = 0;

  if (uploadUrl) {
    try {
      const check = await queryUploadedOffset(uploadUrl, file.size, signal);
      if (check.completedVideo) {
        return {youtubeVideoId: check.completedVideo.id};
      }
      if (check.offset >= 0) {
        offset = check.offset;
      } else {
        uploadUrl = '';
      }
    } catch {
      uploadUrl = '';
    }
  }

  if (!uploadUrl) {
    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        signal,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(file.size),
          'X-Upload-Content-Type': file.type || 'video/*',
        },
        body: JSON.stringify({
          snippet: {
            title: metadata.title.slice(0, 100) || 'Untitled Video',
            description: metadata.description.slice(0, 5000),
            tags: metadata.tags,
            categoryId: metadata.categoryId || '22',
          },
          status: {
            privacyStatus: metadata.privacyStatus,
          },
        }),
      },
    );

    if (!initRes.ok) {
      const errText = await initRes.text();
      throw new Error(`Upload init failed (${initRes.status}): ${errText}`);
    }

    const location = initRes.headers.get('Location');
    if (!location) {
      throw new Error('YouTube upload initialization did not return a Location header.');
    }
    uploadUrl = location;
    onSessionCreated(uploadUrl);
  }

  if (file.size === 0) {
    throw new Error('Cannot upload an empty 0-byte video file.');
  }

  while (offset < file.size) {
    if (signal?.aborted) {
      throw new DOMException('Upload paused', 'AbortError');
    }

    const end = Math.min(offset + CHUNK_SIZE, file.size);
    const chunk = file.slice(offset, end);
    const chunkStartMs = performance.now();

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      signal,
      headers: {
        'Content-Type': file.type || 'video/*',
        'Content-Range': `bytes ${offset}-${end - 1}/${file.size}`,
      },
      body: chunk,
    });

    if (putRes.status === 200 || putRes.status === 201) {
      const json = await putRes.json();
      const elapsedSec = Math.max(0.05, (performance.now() - chunkStartMs) / 1000);
      onProgress(file.size, file.size, (end - offset) / elapsedSec);
      return {youtubeVideoId: String(json.id)};
    }

    if (putRes.status === 308) {
      const rangeHeader = putRes.headers.get('Range');
      let nextOffset = end;
      if (rangeHeader) {
        const m = rangeHeader.match(/bytes=0-(\d+)/);
        if (m) nextOffset = Number(m[1]) + 1;
      }
      const elapsedSec = Math.max(0.05, (performance.now() - chunkStartMs) / 1000);
      const speed = (nextOffset - offset) / elapsedSec;
      offset = nextOffset;
      onProgress(offset, file.size, speed);
      continue;
    }

    const errText = await putRes.text();
    throw new Error(`Chunk upload failed (${putRes.status}): ${errText}`);
  }

  throw new Error('Upload loop completed without receiving a YouTube video ID.');
}
