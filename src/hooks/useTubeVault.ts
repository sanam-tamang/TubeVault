import {useCallback, useEffect, useRef, useState} from 'react';
import {
  loadDirectoryHandleFromIdb,
  saveDirectoryHandleToIdb,
} from '../lib/indexedDb';
import {sqliteDb} from '../lib/sqlite';
import {
  cleanTitleFromFilename,
  computeFileFingerprint,
  extractVideoMetadata,
  isSupportedVideoFile,
} from '../lib/videoFingerprint';
import {
  fetchChannelVideos,
  fetchMyChannel,
  requestYouTubeAccessToken,
  revokeYouTubeToken,
  updateYouTubeMetadata,
  updateYouTubePrivacy,
  uploadVideoResumable,
} from '../lib/youtubeApi';
import type {
  ActiveTransferProgress,
  AppSettings,
  ChannelProfile,
  PrivacyStatus,
  SyncLogEntry,
  VideoRecord,
} from '../types';

export type FolderPermissionState = 'none' | 'prompt' | 'granted' | 'unsupported';

interface DirectoryHandleWithPermissions extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: {mode: 'read' | 'readwrite'}) => Promise<PermissionState>;
  requestPermission?: (descriptor: {mode: 'read' | 'readwrite'}) => Promise<PermissionState>;
}

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export function useTubeVault() {
  const [isReady, setIsReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [channel, setChannel] = useState<ChannelProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    googleClientId: '',
    defaultPrivacy: 'private',
    autoUploadEnabled: true,
    pollIntervalSec: 30,
    notifyOnComplete: true,
    categoryId: '22',
  });
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);

  // In-memory OAuth token (never written to localStorage/sessionStorage)
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number | null>(null);
  const [isConnectingAuth, setIsConnectingAuth] = useState(false);
  const [isSyncingChannel, setIsSyncingChannel] = useState(false);

  // Local folder watching state
  const [directoryHandle, setDirectoryHandle] =
    useState<DirectoryHandleWithPermissions | null>(null);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [folderPermission, setFolderPermission] = useState<FolderPermissionState>('none');
  const [isScanningFolder, setIsScanningFolder] = useState(false);
  const [lastScanAt, setLastScanAt] = useState<string | null>(null);

  // Live file handles for local files found in this session
  const localFilesRef = useRef<Map<string, File>>(new Map());
  const [availableLocalIds, setAvailableLocalIds] = useState<Set<string>>(new Set());

  // Upload runner state
  const [activeTransfer, setActiveTransfer] = useState<ActiveTransferProgress | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isUploadingRef = useRef(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // Toast notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), {id, tone, text}]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4800);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshFromSqlite = useCallback(() => {
    setVideos(sqliteDb.getVideos());
    setChannel(sqliteDb.getChannelProfile());
    setSettings(sqliteDb.getSettings());
    setSyncLogs(sqliteDb.getSyncLogs(120));
  }, []);

  const isTokenValid = Boolean(
    accessToken && tokenExpiresAt && tokenExpiresAt > Date.now() + 30_000,
  );

  // Initialize SQLite + restore directory handle from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await sqliteDb.init();
        if (cancelled) return;
        refreshFromSqlite();

        const supportsFs = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
        if (!supportsFs) {
          setFolderPermission('unsupported');
        } else {
          const savedHandle = (await loadDirectoryHandleFromIdb()) as
            | DirectoryHandleWithPermissions
            | null;
          if (savedHandle && !cancelled) {
            setDirectoryHandle(savedHandle);
            setFolderName(savedHandle.name);
            const perm = savedHandle.queryPermission
              ? await savedHandle.queryPermission({mode: 'read'})
              : 'prompt';
            setFolderPermission(perm === 'granted' ? 'granted' : 'prompt');
          }
        }
        setIsReady(true);
      } catch (err) {
        if (!cancelled) {
          setInitError(err instanceof Error ? err.message : 'Failed to initialize SQLite WASM.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshFromSqlite]);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      const dbKeyMap: Record<keyof AppSettings, string> = {
        googleClientId: 'google_client_id',
        defaultPrivacy: 'default_privacy',
        autoUploadEnabled: 'auto_upload_enabled',
        pollIntervalSec: 'poll_interval_sec',
        notifyOnComplete: 'notify_on_complete',
        categoryId: 'category_id',
      };
      sqliteDb.setSetting(dbKeyMap[key], String(value));
      setSettings(sqliteDb.getSettings());
    },
    [],
  );

  // Sync YouTube channel & existing uploads into SQLite
  const syncChannelUploads = useCallback(
    async (overrideToken?: string) => {
      const token = overrideToken || accessToken;
      if (!token) {
        pushToast('warning', 'Connect your YouTube channel first to sync uploads.');
        return;
      }

      setIsSyncingChannel(true);
      try {
        const profile = await fetchMyChannel(token);
        sqliteDb.saveChannelProfile(profile);

        const remoteVideos = await fetchChannelVideos(token, profile.uploadsPlaylistId, 4);
        let addedCount = 0;
        let updatedCount = 0;

        for (const rv of remoteVideos) {
          const existing = sqliteDb.findVideoByYoutubeId(rv.youtubeVideoId);
          if (existing) {
            sqliteDb.updateVideoPartial(existing.id, {
              privacyStatus: rv.privacyStatus,
              title: rv.title,
              description: rv.description,
              tags: rv.tags.join(', '),
              thumbnailDataUrl: existing.thumbnailDataUrl || rv.thumbnailUrl,
              durationSec: existing.durationSec || rv.durationSec,
              uploadStatus: existing.fingerprint.startsWith('yt:')
                ? 'channel_only'
                : 'published',
              publishedAt: rv.publishedAt,
            });
            updatedCount++;
          } else {
            sqliteDb.upsertVideo({
              id: `yt-${rv.youtubeVideoId}`,
              fingerprint: `yt:${rv.youtubeVideoId}`,
              fileName: `${rv.title}.mp4`,
              fileSize: 0,
              lastModified: Date.parse(rv.publishedAt) || Date.now(),
              durationSec: rv.durationSec,
              thumbnailDataUrl: rv.thumbnailUrl,
              title: rv.title,
              description: rv.description,
              tags: rv.tags.join(', '),
              privacyStatus: rv.privacyStatus,
              uploadStatus: 'channel_only',
              youtubeVideoId: rv.youtubeVideoId,
              youtubeUrl: `https://www.youtube.com/watch?v=${rv.youtubeVideoId}`,
              uploadSessionUri: null,
              bytesUploaded: 0,
              errorMessage: null,
              createdAt: rv.publishedAt,
              publishedAt: rv.publishedAt,
            });
            addedCount++;
          }
        }

        sqliteDb.addSyncLog(
          'channel_sync',
          `Synced channel "${profile.title}": ${addedCount} new channel videos cataloged, ${updatedCount} existing entries reconciled.`,
        );
        refreshFromSqlite();
        pushToast(
          'success',
          `Channel synced (${remoteVideos.length} YouTube uploads indexed in SQLite).`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Channel sync failed.';
        sqliteDb.addSyncLog('error', msg);
        refreshFromSqlite();
        pushToast('error', msg);
      } finally {
        setIsSyncingChannel(false);
      }
    },
    [accessToken, pushToast, refreshFromSqlite],
  );

  // Connect Google / YouTube via client-side GIS OAuth2
  const connectYouTube = useCallback(
    async (silentOnly = false): Promise<string | null> => {
      const clientId = sqliteDb.getSettings().googleClientId.trim();
      if (!clientId) {
        pushToast('warning', 'Enter your Google OAuth Client ID in Setup before connecting.');
        return null;
      }
      setIsConnectingAuth(true);
      try {
        const {accessToken: nextToken, expiresAt} = await requestYouTubeAccessToken(
          clientId,
          silentOnly ? '' : 'consent',
        );
        setAccessToken(nextToken);
        setTokenExpiresAt(expiresAt);
        sqliteDb.addSyncLog('auth', 'Connected YouTube channel via client-side OAuth token.');

        if (sqliteDb.getSettings().notifyOnComplete && 'Notification' in window) {
          if (Notification.permission === 'default') {
            void Notification.requestPermission();
          }
        }

        await syncChannelUploads(nextToken);
        return nextToken;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'YouTube OAuth sign-in failed.';
        if (!silentOnly) {
          sqliteDb.addSyncLog('error', msg);
          refreshFromSqlite();
          pushToast('error', msg);
        }
        return null;
      } finally {
        setIsConnectingAuth(false);
      }
    },
    [pushToast, refreshFromSqlite, syncChannelUploads],
  );

  const disconnectYouTube = useCallback(() => {
    revokeYouTubeToken(accessToken);
    setAccessToken(null);
    setTokenExpiresAt(null);
    sqliteDb.clearChannelProfile();
    sqliteDb.addSyncLog('auth', 'Disconnected YouTube OAuth session.');
    refreshFromSqlite();
    pushToast('info', 'YouTube session disconnected. Local SQLite catalog preserved.');
  }, [accessToken, pushToast, refreshFromSqlite]);

  // Ingest local video files (from watched directory scan or drag-and-drop)
  const ingestFiles = useCallback(
    async (files: File[], sourceLabel = 'folder scan') => {
      const videoFiles = files.filter(isSupportedVideoFile);
      if (videoFiles.length === 0) {
        setLastScanAt(new Date().toISOString());
        return {discovered: 0, linked: 0};
      }

      const currentSettings = sqliteDb.getSettings();
      const canAutoQueue = currentSettings.autoUploadEnabled;
      let discovered = 0;
      let linked = 0;

      for (const file of videoFiles) {
        const fingerprint = await computeFileFingerprint(file);
        const existing =
          sqliteDb.findVideoByFingerprint(fingerprint) ||
          sqliteDb.findVideoByTitleAndSize(file.name, file.size);

        if (existing) {
          localFilesRef.current.set(existing.id, file);
          linked++;
          // If it was still local_new and auto-upload was turned on, queue it
          if (existing.uploadStatus === 'local_new' && canAutoQueue) {
            sqliteDb.updateVideoPartial(existing.id, {uploadStatus: 'queued'});
          }
          continue;
        }

        const {durationSec, thumbnailDataUrl} = await extractVideoMetadata(file);
        const id = `vid-${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
        const title = cleanTitleFromFilename(file.name);

        const newRecord: VideoRecord = {
          id,
          fingerprint,
          fileName: file.name,
          fileSize: file.size,
          lastModified: file.lastModified,
          durationSec,
          thumbnailDataUrl,
          title,
          description: `Uploaded automatically via TubeVault (${file.name}).`,
          tags: '',
          privacyStatus: currentSettings.defaultPrivacy,
          uploadStatus: canAutoQueue ? 'queued' : 'local_new',
          youtubeVideoId: null,
          youtubeUrl: null,
          uploadSessionUri: null,
          bytesUploaded: 0,
          errorMessage: null,
          createdAt: new Date().toISOString(),
          publishedAt: null,
        };

        localFilesRef.current.set(id, file);
        sqliteDb.upsertVideo(newRecord);
        discovered++;
      }

      setAvailableLocalIds(new Set(localFilesRef.current.keys()));
      setLastScanAt(new Date().toISOString());

      if (discovered > 0) {
        sqliteDb.addSyncLog(
          'scan',
          `Detected ${discovered} new video${discovered === 1 ? '' : 's'} from ${sourceLabel}.`,
        );
        pushToast(
          'info',
          `Found ${discovered} new video${discovered === 1 ? '' : 's'} — ${
            canAutoQueue ? 'added to upload queue' : 'saved in SQLite catalog'
          }.`,
        );
      }

      refreshFromSqlite();
      return {discovered, linked};
    },
    [pushToast, refreshFromSqlite],
  );

  // Scan the currently authorized directory handle
  const scanWatchedFolder = useCallback(
    async (handleOverride?: DirectoryHandleWithPermissions) => {
      const handle = handleOverride || directoryHandle;
      if (!handle) return;

      setIsScanningFolder(true);
      try {
        if (handle.queryPermission) {
          const perm = await handle.queryPermission({mode: 'read'});
          if (perm !== 'granted') {
            setFolderPermission('prompt');
            return;
          }
        }
        setFolderPermission('granted');
        const collected: File[] = [];

        const walk = async (dir: DirectoryHandleWithPermissions, depth = 0) => {
          if (depth > 2) return;
          for await (const entry of dir.values()) {
            if (entry.kind === 'file') {
              const file = await (entry as FileSystemFileHandle).getFile();
              if (isSupportedVideoFile(file)) {
                collected.push(file);
              }
            } else if (entry.kind === 'directory' && depth < 2) {
              await walk(entry as DirectoryHandleWithPermissions, depth + 1);
            }
          }
        };

        await walk(handle);
        await ingestFiles(collected, `folder "${handle.name}"`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Folder scan failed.';
        sqliteDb.addSyncLog('error', msg);
        refreshFromSqlite();
        pushToast('error', msg);
      } finally {
        setIsScanningFolder(false);
      }
    },
    [directoryHandle, ingestFiles, pushToast, refreshFromSqlite],
  );

  const pickWatchedFolder = useCallback(async () => {
    if (!('showDirectoryPicker' in window)) {
      pushToast(
        'warning',
        'Your browser does not support persistent folder picking. Use "Add Video Files" or drag-and-drop instead.',
      );
      return;
    }
    try {
      const picker = (
        window as unknown as {
          showDirectoryPicker: (opts?: {mode?: 'read' | 'readwrite'}) => Promise<DirectoryHandleWithPermissions>;
        }
      ).showDirectoryPicker;
      const handle = await picker({mode: 'read'});
      await saveDirectoryHandleToIdb(handle);
      setDirectoryHandle(handle);
      setFolderName(handle.name);
      setFolderPermission('granted');
      sqliteDb.addSyncLog('scan', `Connected watched folder "${handle.name}".`);
      await scanWatchedFolder(handle);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        pushToast('error', err instanceof Error ? err.message : 'Could not open folder.');
      }
    }
  }, [pushToast, scanWatchedFolder]);

  const reauthorizeFolder = useCallback(async () => {
    if (!directoryHandle) return;
    try {
      const perm = directoryHandle.requestPermission
        ? await directoryHandle.requestPermission({mode: 'read'})
        : 'granted';
      if (perm === 'granted') {
        setFolderPermission('granted');
        await scanWatchedFolder(directoryHandle);
      } else {
        setFolderPermission('prompt');
        pushToast('warning', 'Folder read permission was not granted.');
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Permission request failed.');
    }
  }, [directoryHandle, pushToast, scanWatchedFolder]);

  const forgetWatchedFolder = useCallback(async () => {
    await saveDirectoryHandleToIdb(null);
    setDirectoryHandle(null);
    setFolderName(null);
    setFolderPermission('showDirectoryPicker' in window ? 'none' : 'unsupported');
    pushToast('info', 'Stopped watching local folder.');
  }, [pushToast]);

  // Periodic background folder polling & tab focus scanning
  useEffect(() => {
    if (!isReady || !directoryHandle || folderPermission !== 'granted') return;

    const intervalMs = Math.max(10, settings.pollIntervalSec) * 1000;
    const timer = window.setInterval(() => {
      if (!isScanningFolder) {
        void scanWatchedFolder();
      }
    }, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !isScanningFolder) {
        void scanWatchedFolder();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    isReady,
    directoryHandle,
    folderPermission,
    settings.pollIntervalSec,
    isScanningFolder,
    scanWatchedFolder,
  ]);

  // Background Upload Queue Runner
  const processNextInQueue = useCallback(async () => {
    if (isUploadingRef.current || !isReady) return;
    if (!isTokenValid || !accessToken) return;

    const allVideos = sqliteDb.getVideos();
    // Pick next queued video that has a local File handle in memory
    const nextVideo = allVideos.find(
      (v) => v.uploadStatus === 'queued' && localFilesRef.current.has(v.id),
    );
    if (!nextVideo) return;

    const file = localFilesRef.current.get(nextVideo.id);
    if (!file) return;

    isUploadingRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Acquire Screen Wake Lock while uploading
    try {
      if ('wakeLock' in navigator && !wakeLockRef.current) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // Wake lock optional
    }

    sqliteDb.updateVideoPartial(nextVideo.id, {
      uploadStatus: 'uploading',
      errorMessage: null,
    });
    refreshFromSqlite();

    setActiveTransfer({
      videoId: nextVideo.id,
      bytesUploaded: nextVideo.bytesUploaded,
      totalBytes: file.size,
      percent: file.size > 0 ? Math.round((nextVideo.bytesUploaded / file.size) * 100) : 0,
      speedBytesPerSec: 0,
      paused: false,
    });

    try {
      const currentSettings = sqliteDb.getSettings();
      const {youtubeVideoId} = await uploadVideoResumable({
        accessToken,
        file,
        metadata: {
          title: nextVideo.title,
          description: nextVideo.description,
          tags: nextVideo.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          privacyStatus: nextVideo.privacyStatus,
          categoryId: currentSettings.categoryId,
        },
        existingSessionUri: nextVideo.uploadSessionUri,
        onSessionCreated: (uri) => {
          sqliteDb.updateVideoPartial(nextVideo.id, {uploadSessionUri: uri});
        },
        onProgress: (bytesUploaded, totalBytes, speedBytesPerSec) => {
          sqliteDb.updateVideoPartial(nextVideo.id, {bytesUploaded});
          setActiveTransfer({
            videoId: nextVideo.id,
            bytesUploaded,
            totalBytes,
            percent: totalBytes > 0 ? Math.min(100, Math.round((bytesUploaded / totalBytes) * 100)) : 0,
            speedBytesPerSec,
            paused: false,
          });
        },
        signal: controller.signal,
      });

      const publishedAt = new Date().toISOString();
      const youtubeUrl = `https://www.youtube.com/watch?v=${youtubeVideoId}`;

      sqliteDb.updateVideoPartial(nextVideo.id, {
        uploadStatus: 'published',
        youtubeVideoId,
        youtubeUrl,
        bytesUploaded: file.size,
        uploadSessionUri: null,
        errorMessage: null,
        publishedAt,
      });
      sqliteDb.addSyncLog(
        'upload',
        `Published "${nextVideo.title}" to YouTube (${nextVideo.privacyStatus}).`,
        nextVideo.id,
      );
      refreshFromSqlite();
      pushToast(
        'success',
        `Uploaded "${nextVideo.title}" (${nextVideo.privacyStatus}) to YouTube.`,
      );

      if (
        currentSettings.notifyOnComplete &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        new Notification('TubeVault Upload Complete', {
          body: `"${nextVideo.title}" is now ${nextVideo.privacyStatus} on YouTube.`,
        });
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        sqliteDb.updateVideoPartial(nextVideo.id, {
          uploadStatus: 'local_new',
          errorMessage: 'Paused by user',
        });
        sqliteDb.addSyncLog('upload', `Paused upload for "${nextVideo.title}".`, nextVideo.id);
      } else {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        sqliteDb.updateVideoPartial(nextVideo.id, {
          uploadStatus: 'failed',
          errorMessage: msg,
        });
        sqliteDb.addSyncLog('error', `Upload failed for "${nextVideo.title}": ${msg}`, nextVideo.id);
        pushToast('error', `Upload failed: ${nextVideo.title}`);
      }
      refreshFromSqlite();
    } finally {
      isUploadingRef.current = false;
      abortControllerRef.current = null;
      setActiveTransfer(null);
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignore wake lock release error
        }
        wakeLockRef.current = null;
      }
    }
  }, [accessToken, isReady, isTokenValid, pushToast, refreshFromSqlite]);

  // Trigger queue runner whenever videos or auth token change
  useEffect(() => {
    if (!isReady || !isTokenValid || isUploadingRef.current) return;
    const hasRunnable = videos.some(
      (v) => v.uploadStatus === 'queued' && localFilesRef.current.has(v.id),
    );
    if (hasRunnable) {
      void processNextInQueue();
    }
  }, [isReady, isTokenValid, videos, processNextInQueue]);

  // Token expiry countdown / silent renewal prompt
  useEffect(() => {
    if (!tokenExpiresAt || !accessToken) return;
    const msLeft = tokenExpiresAt - Date.now();
    if (msLeft <= 0) {
      setAccessToken(null);
      setTokenExpiresAt(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setAccessToken(null);
      setTokenExpiresAt(null);
      pushToast('warning', 'YouTube OAuth access token expired. Reconnect to continue uploading.');
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [accessToken, tokenExpiresAt, pushToast]);

  const queueVideoUpload = useCallback(
    (videoId: string) => {
      if (!localFilesRef.current.has(videoId)) {
        pushToast(
          'warning',
          'Local file handle is not loaded in this tab. Re-scan your watched folder or drop the file again.',
        );
        return;
      }
      sqliteDb.updateVideoPartial(videoId, {
        uploadStatus: 'queued',
        errorMessage: null,
      });
      refreshFromSqlite();
    },
    [pushToast, refreshFromSqlite],
  );

  const pauseActiveUpload = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const queueAllPending = useCallback(() => {
    const all = sqliteDb.getVideos();
    let count = 0;
    for (const v of all) {
      if (
        (v.uploadStatus === 'local_new' || v.uploadStatus === 'failed') &&
        localFilesRef.current.has(v.id)
      ) {
        sqliteDb.updateVideoPartial(v.id, {uploadStatus: 'queued', errorMessage: null});
        count++;
      }
    }
    refreshFromSqlite();
    if (count > 0) {
      pushToast('info', `Queued ${count} local video${count === 1 ? '' : 's'} for upload.`);
    }
  }, [pushToast, refreshFromSqlite]);

  const changeVideoPrivacy = useCallback(
    async (videoId: string, nextPrivacy: PrivacyStatus) => {
      const target = sqliteDb.getVideos().find((v) => v.id === videoId);
      if (!target) return;

      if (target.youtubeVideoId) {
        if (!accessToken || !isTokenValid) {
          pushToast('warning', 'Reconnect YouTube to update visibility on an uploaded video.');
          return;
        }
        try {
          await updateYouTubePrivacy(accessToken, target.youtubeVideoId, nextPrivacy);
          sqliteDb.updateVideoPartial(videoId, {privacyStatus: nextPrivacy});
          sqliteDb.addSyncLog(
            'privacy',
            `Changed YouTube privacy for "${target.title}" to ${nextPrivacy}.`,
            videoId,
          );
          refreshFromSqlite();
          pushToast('success', `"${target.title}" visibility updated to ${nextPrivacy}.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to update YouTube privacy.';
          sqliteDb.addSyncLog('error', msg, videoId);
          refreshFromSqlite();
          pushToast('error', msg);
        }
      } else {
        sqliteDb.updateVideoPartial(videoId, {privacyStatus: nextPrivacy});
        sqliteDb.addSyncLog(
          'privacy',
          `Set pending visibility for "${target.title}" to ${nextPrivacy}.`,
          videoId,
        );
        refreshFromSqlite();
      }
    },
    [accessToken, isTokenValid, pushToast, refreshFromSqlite],
  );

  const saveVideoDetails = useCallback(
    async (
      videoId: string,
      updates: {title: string; description: string; tags: string; privacyStatus: PrivacyStatus},
    ) => {
      const target = sqliteDb.getVideos().find((v) => v.id === videoId);
      if (!target) return;

      if (target.youtubeVideoId) {
        if (!accessToken || !isTokenValid) {
          pushToast('warning', 'Reconnect YouTube to push metadata updates.');
          return;
        }
        await updateYouTubeMetadata(accessToken, target.youtubeVideoId, {
          title: updates.title,
          description: updates.description,
          tags: updates.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          privacyStatus: updates.privacyStatus,
          categoryId: settings.categoryId,
        });
      }

      sqliteDb.updateVideoPartial(videoId, updates);
      sqliteDb.addSyncLog('upload', `Updated metadata for "${updates.title}".`, videoId);
      refreshFromSqlite();
      pushToast('success', 'Video details saved.');
    },
    [accessToken, isTokenValid, pushToast, refreshFromSqlite, settings.categoryId],
  );

  const removeVideoFromCatalog = useCallback(
    (videoId: string) => {
      localFilesRef.current.delete(videoId);
      setAvailableLocalIds(new Set(localFilesRef.current.keys()));
      sqliteDb.deleteVideo(videoId);
      sqliteDb.addSyncLog('database', 'Removed video record from local SQLite catalog.', videoId);
      refreshFromSqlite();
      pushToast('info', 'Removed entry from SQLite catalog.');
    },
    [pushToast, refreshFromSqlite],
  );

  const exportSqliteFile = useCallback(() => {
    const bytes = sqliteDb.exportBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], {type: 'application/x-sqlite3'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tubevault-catalog-${new Date().toISOString().slice(0, 10)}.sqlite`;
    a.click();
    URL.revokeObjectURL(url);
    sqliteDb.addSyncLog('database', 'Exported SQLite database file.');
    refreshFromSqlite();
  }, [refreshFromSqlite]);

  const importSqliteFile = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      await sqliteDb.importBytes(new Uint8Array(buf));
      sqliteDb.addSyncLog('database', `Imported SQLite database from "${file.name}".`);
      refreshFromSqlite();
      pushToast('success', `Imported SQLite catalog "${file.name}".`);
    },
    [pushToast, refreshFromSqlite],
  );

  const resetSqliteCatalog = useCallback(async () => {
    localFilesRef.current.clear();
    setAvailableLocalIds(new Set());
    await sqliteDb.resetAll();
    refreshFromSqlite();
    pushToast('info', 'Reset local SQLite database.');
  }, [pushToast, refreshFromSqlite]);

  return {
    isReady,
    initError,
    videos,
    channel,
    settings,
    syncLogs,
    accessToken,
    tokenExpiresAt,
    isTokenValid,
    isConnectingAuth,
    isSyncingChannel,
    folderName,
    folderPermission,
    isScanningFolder,
    lastScanAt,
    availableLocalIds,
    activeTransfer,
    toasts,
    dismissToast,
    pushToast,
    updateSetting,
    connectYouTube,
    disconnectYouTube,
    syncChannelUploads,
    pickWatchedFolder,
    reauthorizeFolder,
    forgetWatchedFolder,
    scanWatchedFolder: () => scanWatchedFolder(),
    ingestFiles,
    queueVideoUpload,
    pauseActiveUpload,
    queueAllPending,
    changeVideoPrivacy,
    saveVideoDetails,
    removeVideoFromCatalog,
    exportSqliteFile,
    importSqliteFile,
    resetSqliteCatalog,
  };
}
