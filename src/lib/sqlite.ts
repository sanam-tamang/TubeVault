import initSqlJs, {type Database, type SqlJsStatic} from 'sql.js';
import sqlWasmBrowserUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type {
  AppSettings,
  ChannelProfile,
  ClientIdSource,
  EncryptedOAuthSession,
  PrivacyStatus,
  SyncLogEntry,
  UploadStatus,
  VideoRecord,
} from '../types';
import {loadSqliteBytesFromIdb, saveSqliteBytesToIdb} from './indexedDb';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    fingerprint TEXT UNIQUE NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    last_modified INTEGER NOT NULL DEFAULT 0,
    duration_sec REAL NOT NULL DEFAULT 0,
    thumbnail_data_url TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    privacy_status TEXT NOT NULL DEFAULT 'private',
    upload_status TEXT NOT NULL DEFAULT 'local_new',
    youtube_video_id TEXT,
    youtube_url TEXT,
    upload_session_uri TEXT,
    bytes_uploaded INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TEXT NOT NULL,
    published_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_videos_fingerprint ON videos(fingerprint);
  CREATE INDEX IF NOT EXISTS idx_videos_yt_id ON videos(youtube_video_id);
  CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(upload_status);

  CREATE TABLE IF NOT EXISTS channel_profile (
    channel_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    handle TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    uploads_playlist_id TEXT NOT NULL DEFAULT '',
    last_synced_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS oauth_session (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    user_email TEXT NOT NULL DEFAULT '',
    expires_at INTEGER NOT NULL DEFAULT 0,
    encrypted_token TEXT NOT NULL DEFAULT '',
    iv TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sync_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    message TEXT NOT NULL,
    video_id TEXT,
    created_at TEXT NOT NULL
  );
`;

class TubeVaultSqlite {
  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;
  private saveTimer: number | null = null;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const base = import.meta.env.BASE_URL || './';
      const wasmPrefix = base.endsWith('/') ? base : `${base}/`;

      this.SQL = await initSqlJs({
        locateFile: (file: string) =>
          file.includes('sql-wasm') ? sqlWasmBrowserUrl : `${wasmPrefix}${file}`,
      });

      const savedBytes = await loadSqliteBytesFromIdb();
      this.db = savedBytes ? new this.SQL.Database(savedBytes) : new this.SQL.Database();
      this.db.run(SCHEMA_SQL);
      this.ensureDefaultSettings();
      await this.persistNow();
    })();

    return this.initPromise;
  }

  private getDb(): Database {
    if (!this.db) {
      throw new Error('SQLite database is not initialized.');
    }
    return this.db;
  }

  private getEnvClientId(): string {
    return ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim();
  }

  private ensureDefaultSettings(): void {
    const db = this.getDb();
    const defaults: Array<[string, string]> = [
      ['google_client_id', ''],
      ['default_privacy', 'private'],
      ['auto_upload_enabled', 'true'],
      ['poll_interval_sec', '30'],
      ['notify_on_complete', 'true'],
      ['remember_session', 'true'],
      ['category_id', '22'],
    ];

    const stmt = db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)');
    for (const [key, value] of defaults) {
      stmt.run([key, value]);
    }
    stmt.free();
  }

  private schedulePersist(): void {
    if (this.saveTimer !== null) {
      window.clearTimeout(this.saveTimer);
    }
    this.saveTimer = window.setTimeout(() => {
      void this.persistNow();
    }, 150);
  }

  async persistNow(): Promise<void> {
    const db = this.getDb();
    const bytes = db.export();
    await saveSqliteBytesToIdb(bytes);
  }

  private rowToVideo(row: Record<string, unknown>): VideoRecord {
    return {
      id: String(row.id),
      fingerprint: String(row.fingerprint),
      fileName: String(row.file_name),
      fileSize: Number(row.file_size || 0),
      lastModified: Number(row.last_modified || 0),
      durationSec: Number(row.duration_sec || 0),
      thumbnailDataUrl: String(row.thumbnail_data_url || ''),
      title: String(row.title),
      description: String(row.description || ''),
      tags: String(row.tags || ''),
      privacyStatus: (row.privacy_status as PrivacyStatus) || 'private',
      uploadStatus: (row.upload_status as UploadStatus) || 'local_new',
      youtubeVideoId: row.youtube_video_id ? String(row.youtube_video_id) : null,
      youtubeUrl: row.youtube_url ? String(row.youtube_url) : null,
      uploadSessionUri: row.upload_session_uri ? String(row.upload_session_uri) : null,
      bytesUploaded: Number(row.bytes_uploaded || 0),
      errorMessage: row.error_message ? String(row.error_message) : null,
      createdAt: String(row.created_at),
      publishedAt: row.published_at ? String(row.published_at) : null,
    };
  }

  getVideos(): VideoRecord[] {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM videos ORDER BY created_at DESC');
    const items: VideoRecord[] = [];
    while (stmt.step()) {
      items.push(this.rowToVideo(stmt.getAsObject()));
    }
    stmt.free();
    return items;
  }

  findVideoByFingerprint(fingerprint: string): VideoRecord | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM videos WHERE fingerprint = ? LIMIT 1');
    stmt.bind([fingerprint]);
    const found = stmt.step() ? this.rowToVideo(stmt.getAsObject()) : null;
    stmt.free();
    return found;
  }

  findVideoByYoutubeId(youtubeVideoId: string): VideoRecord | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM videos WHERE youtube_video_id = ? LIMIT 1');
    stmt.bind([youtubeVideoId]);
    const found = stmt.step() ? this.rowToVideo(stmt.getAsObject()) : null;
    stmt.free();
    return found;
  }

  findVideoByTitleAndSize(fileName: string, fileSize: number): VideoRecord | null {
    const db = this.getDb();
    const stmt = db.prepare(
      'SELECT * FROM videos WHERE file_name = ? AND file_size = ? LIMIT 1',
    );
    stmt.bind([fileName, fileSize]);
    const found = stmt.step() ? this.rowToVideo(stmt.getAsObject()) : null;
    stmt.free();
    return found;
  }

  upsertVideo(video: VideoRecord): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT INTO videos (
        id, fingerprint, file_name, file_size, last_modified, duration_sec,
        thumbnail_data_url, title, description, tags, privacy_status, upload_status,
        youtube_video_id, youtube_url, upload_session_uri, bytes_uploaded,
        error_message, created_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        fingerprint = excluded.fingerprint,
        file_name = excluded.file_name,
        file_size = excluded.file_size,
        last_modified = excluded.last_modified,
        duration_sec = excluded.duration_sec,
        thumbnail_data_url = CASE WHEN excluded.thumbnail_data_url != '' THEN excluded.thumbnail_data_url ELSE videos.thumbnail_data_url END,
        title = excluded.title,
        description = excluded.description,
        tags = excluded.tags,
        privacy_status = excluded.privacy_status,
        upload_status = excluded.upload_status,
        youtube_video_id = excluded.youtube_video_id,
        youtube_url = excluded.youtube_url,
        upload_session_uri = excluded.upload_session_uri,
        bytes_uploaded = excluded.bytes_uploaded,
        error_message = excluded.error_message,
        published_at = excluded.published_at
    `);
    stmt.run([
      video.id,
      video.fingerprint,
      video.fileName,
      video.fileSize,
      video.lastModified,
      video.durationSec,
      video.thumbnailDataUrl,
      video.title,
      video.description,
      video.tags,
      video.privacyStatus,
      video.uploadStatus,
      video.youtubeVideoId,
      video.youtubeUrl,
      video.uploadSessionUri,
      video.bytesUploaded,
      video.errorMessage,
      video.createdAt,
      video.publishedAt,
    ]);
    stmt.free();
    this.schedulePersist();
  }

  updateVideoPartial(
    id: string,
    patch: Partial<{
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
      publishedAt: string | null;
      thumbnailDataUrl: string;
      durationSec: number;
    }>,
  ): void {
    const db = this.getDb();
    const map: Record<string, string> = {
      title: 'title',
      description: 'description',
      tags: 'tags',
      privacyStatus: 'privacy_status',
      uploadStatus: 'upload_status',
      youtubeVideoId: 'youtube_video_id',
      youtubeUrl: 'youtube_url',
      uploadSessionUri: 'upload_session_uri',
      bytesUploaded: 'bytes_uploaded',
      errorMessage: 'error_message',
      publishedAt: 'published_at',
      thumbnailDataUrl: 'thumbnail_data_url',
      durationSec: 'duration_sec',
    };

    const clauses: string[] = [];
    const values: Array<string | number | null> = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined && map[k]) {
        clauses.push(`${map[k]} = ?`);
        values.push(v as string | number | null);
      }
    }
    if (clauses.length === 0) return;

    values.push(id);
    const stmt = db.prepare(`UPDATE videos SET ${clauses.join(', ')} WHERE id = ?`);
    stmt.run(values);
    stmt.free();
    this.schedulePersist();
  }

  deleteVideo(id: string): void {
    const db = this.getDb();
    const stmt = db.prepare('DELETE FROM videos WHERE id = ?');
    stmt.run([id]);
    stmt.free();
    this.schedulePersist();
  }

  getChannelProfile(): ChannelProfile | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM channel_profile LIMIT 1');
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    if (!row) return null;
    return {
      channelId: String(row.channel_id),
      title: String(row.title),
      handle: String(row.handle || ''),
      avatarUrl: String(row.avatar_url || ''),
      uploadsPlaylistId: String(row.uploads_playlist_id || ''),
      lastSyncedAt: String(row.last_synced_at),
    };
  }

  saveChannelProfile(profile: ChannelProfile): void {
    const db = this.getDb();
    db.run('DELETE FROM channel_profile');
    const stmt = db.prepare(`
      INSERT INTO channel_profile (channel_id, title, handle, avatar_url, uploads_playlist_id, last_synced_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run([
      profile.channelId,
      profile.title,
      profile.handle,
      profile.avatarUrl,
      profile.uploadsPlaylistId,
      profile.lastSyncedAt,
    ]);
    stmt.free();
    this.schedulePersist();
  }

  clearChannelProfile(): void {
    const db = this.getDb();
    db.run('DELETE FROM channel_profile');
    this.schedulePersist();
  }

  saveOAuthSession(session: EncryptedOAuthSession): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT INTO oauth_session (id, user_email, expires_at, encrypted_token, iv, updated_at)
      VALUES (1, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        user_email = excluded.user_email,
        expires_at = excluded.expires_at,
        encrypted_token = excluded.encrypted_token,
        iv = excluded.iv,
        updated_at = excluded.updated_at
    `);
    stmt.run([
      session.userEmail,
      session.expiresAt,
      session.encryptedToken,
      session.iv,
      session.updatedAt,
    ]);
    stmt.free();
    this.schedulePersist();
  }

  loadOAuthSession(): EncryptedOAuthSession | null {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM oauth_session WHERE id = 1 LIMIT 1');
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    if (!row) return null;
    return {
      userEmail: String(row.user_email || ''),
      expiresAt: Number(row.expires_at || 0),
      encryptedToken: String(row.encrypted_token || ''),
      iv: String(row.iv || ''),
      updatedAt: String(row.updated_at || ''),
    };
  }

  clearOAuthSession(): void {
    const db = this.getDb();
    db.run('DELETE FROM oauth_session');
    this.schedulePersist();
  }

  getSettings(): AppSettings {
    const db = this.getDb();
    const stmt = db.prepare('SELECT key, value FROM app_settings');
    const raw: Record<string, string> = {};
    while (stmt.step()) {
      const row = stmt.getAsObject();
      raw[String(row.key)] = String(row.value);
    }
    stmt.free();

    const sqliteClientId = (raw.google_client_id || '').trim();
    const envClientId = this.getEnvClientId();

    // Priority: SQLite saved Client ID first; if empty, fall back to .env VITE_GOOGLE_CLIENT_ID.
    let googleClientId = '';
    let clientIdSource: ClientIdSource = 'none';
    if (sqliteClientId) {
      googleClientId = sqliteClientId;
      clientIdSource = 'sqlite';
    } else if (envClientId) {
      googleClientId = envClientId;
      clientIdSource = 'env';
    }

    return {
      googleClientId,
      clientIdSource,
      envClientId,
      sqliteClientId,
      defaultPrivacy: (raw.default_privacy as PrivacyStatus) || 'private',
      autoUploadEnabled: raw.auto_upload_enabled !== 'false',
      pollIntervalSec: Number(raw.poll_interval_sec || '30') || 30,
      notifyOnComplete: raw.notify_on_complete !== 'false',
      rememberSession: raw.remember_session !== 'false',
      categoryId: raw.category_id || '22',
    };
  }

  setSetting(key: string, value: string): void {
    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT INTO app_settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    stmt.run([key, value]);
    stmt.free();
    this.schedulePersist();
  }

  addSyncLog(
    eventType: SyncLogEntry['eventType'],
    message: string,
    videoId: string | null = null,
  ): void {
    const db = this.getDb();
    const stmt = db.prepare(
      'INSERT INTO sync_logs (event_type, message, video_id, created_at) VALUES (?, ?, ?, ?)',
    );
    stmt.run([eventType, message, videoId, new Date().toISOString()]);
    stmt.free();
    db.run(
      'DELETE FROM sync_logs WHERE id NOT IN (SELECT id FROM sync_logs ORDER BY id DESC LIMIT 250)',
    );
    this.schedulePersist();
  }

  getSyncLogs(limit = 100): SyncLogEntry[] {
    const db = this.getDb();
    const stmt = db.prepare('SELECT * FROM sync_logs ORDER BY id DESC LIMIT ?');
    stmt.bind([limit]);
    const logs: SyncLogEntry[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      logs.push({
        id: Number(row.id),
        eventType: row.event_type as SyncLogEntry['eventType'],
        message: String(row.message),
        videoId: row.video_id ? String(row.video_id) : null,
        createdAt: String(row.created_at),
      });
    }
    stmt.free();
    return logs;
  }

  runReadOnlyQuery(sql: string): {columns: string[]; rows: Array<Array<unknown>>} {
    const trimmed = sql.trim();
    if (!/^(select|pragma|with|explain)\b/i.test(trimmed)) {
      throw new Error('Only read-only SELECT, PRAGMA, WITH, or EXPLAIN queries are permitted here.');
    }
    const db = this.getDb();
    const result = db.exec(trimmed);
    if (!result || result.length === 0) {
      return {columns: [], rows: []};
    }
    return {
      columns: result[0].columns,
      rows: result[0].values,
    };
  }

  exportBytes(): Uint8Array {
    return this.getDb().export();
  }

  async importBytes(bytes: Uint8Array): Promise<void> {
    if (!this.SQL) {
      await this.init();
    }
    const nextDb = new this.SQL!.Database(bytes);
    nextDb.run(SCHEMA_SQL);
    this.db?.close();
    this.db = nextDb;
    this.ensureDefaultSettings();
    await this.persistNow();
  }

  async resetAll(): Promise<void> {
    if (!this.SQL) {
      await this.init();
    }
    this.db?.close();
    this.db = new this.SQL!.Database();
    this.db.run(SCHEMA_SQL);
    this.ensureDefaultSettings();
    await this.persistNow();
  }
}

export const sqliteDb = new TubeVaultSqlite();
