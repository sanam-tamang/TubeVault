export type PrivacyStatus = 'private' | 'unlisted' | 'public';

export type UploadStatus =
  | 'local_new'
  | 'queued'
  | 'uploading'
  | 'published'
  | 'channel_only'
  | 'failed';

export type NavTab = 'library' | 'queue' | 'database' | 'setup';

export type ClientIdSource = 'env' | 'sqlite' | 'none';

export type AuthSessionState =
  | 'signed_out'
  | 'active'
  | 'refreshing'
  | 'reauth_required';

export interface VideoRecord {
  id: string;
  fingerprint: string;
  fileName: string;
  fileSize: number;
  lastModified: number;
  durationSec: number;
  thumbnailDataUrl: string;
  title: string;
  description: string;
  tags: string;
  privacyStatus: PrivacyStatus;
  uploadStatus: UploadStatus;
  youtubeVideoId: string | null;
  youtubeUrl: string | null;
  uploadSessionUri: string | null;
  bytesUploaded: number;
  errorMessage: string | null;
  createdAt: string;
  publishedAt: string | null;
}

export interface ChannelProfile {
  channelId: string;
  title: string;
  handle: string;
  avatarUrl: string;
  uploadsPlaylistId: string;
  lastSyncedAt: string;
}

export interface AppSettings {
  googleClientId: string;
  clientIdSource: ClientIdSource;
  envClientId: string;
  sqliteClientId: string;
  defaultPrivacy: PrivacyStatus;
  autoUploadEnabled: boolean;
  pollIntervalSec: number;
  notifyOnComplete: boolean;
  rememberSession: boolean;
  categoryId: string;
}

export interface EncryptedOAuthSession {
  userEmail: string;
  expiresAt: number;
  encryptedToken: string;
  iv: string;
  updatedAt: string;
}

export interface SyncLogEntry {
  id: number;
  eventType: 'scan' | 'auth' | 'upload' | 'privacy' | 'channel_sync' | 'error' | 'database';
  message: string;
  videoId: string | null;
  createdAt: string;
}

export interface ActiveTransferProgress {
  videoId: string;
  bytesUploaded: number;
  totalBytes: number;
  percent: number;
  speedBytesPerSec: number;
  paused: boolean;
}
