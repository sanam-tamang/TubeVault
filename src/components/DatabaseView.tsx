import React, {useRef, useState} from 'react';
import {
  Database,
  Download,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {sqliteDb} from '../lib/sqlite';
import {formatBytes} from '../lib/videoFingerprint';
import type {VideoRecord} from '../types';

interface DatabaseViewProps {
  videos: VideoRecord[];
  onExportSqlite: () => void;
  onImportSqlite: (file: File) => Promise<void>;
  onResetSqlite: () => Promise<void>;
}

const PRESET_QUERIES = [
  {
    label: 'All Videos',
    sql: 'SELECT id, title, upload_status, privacy_status, youtube_video_id, file_size FROM videos ORDER BY created_at DESC LIMIT 50;',
  },
  {
    label: 'Published Only',
    sql: "SELECT title, privacy_status, youtube_url, published_at FROM videos WHERE upload_status IN ('published', 'channel_only') ORDER BY published_at DESC;",
  },
  {
    label: 'Pending / Failed',
    sql: "SELECT file_name, upload_status, bytes_uploaded, file_size, error_message FROM videos WHERE upload_status IN ('local_new', 'queued', 'uploading', 'failed');",
  },
  {
    label: 'Sync Logs',
    sql: 'SELECT id, event_type, message, created_at FROM sync_logs ORDER BY id DESC LIMIT 30;',
  },
];

export const DatabaseView: React.FC<DatabaseViewProps> = ({
  videos,
  onExportSqlite,
  onImportSqlite,
  onResetSqlite,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [sqlText, setSqlText] = useState(PRESET_QUERIES[0].sql);
  const [queryResult, setQueryResult] = useState<{
    columns: string[];
    rows: Array<Array<unknown>>;
  } | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const runQuery = (sqlOverride?: string) => {
    const q = sqlOverride ?? sqlText;
    setQueryError(null);
    try {
      const res = sqliteDb.runReadOnlyQuery(q);
      setQueryResult(res);
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : 'Query failed.');
      setQueryResult(null);
    }
  };

  return (
    <div className="flex-1 min-w-0 p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            SQLite Catalog & Backup
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            In-browser WebAssembly SQLite persisted automatically to IndexedDB. Export or restore your database file anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportSqlite}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export .sqlite
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".sqlite,.db,application/x-sqlite3"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImportSqlite(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import .sqlite
          </button>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset DB
          </button>
        </div>
      </div>

      {confirmReset && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-red-900">
            Resetting clears your local SQLite video catalog and sync logs from IndexedDB. Your local video files and YouTube uploads are untouched.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await onResetSqlite();
                setConfirmReset(false);
                setQueryResult(null);
              }}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Read-only SQL Query Inspector */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">SQLite Query Inspector</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_QUERIES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setSqlText(preset.sql);
                  runQuery(preset.sql);
                }}
                className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={3}
          value={sqlText}
          onChange={(e) => setSqlText(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/30"
        />

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Supports read-only <code className="font-mono">SELECT</code> /{' '}
            <code className="font-mono">PRAGMA</code> statements.
          </span>
          <button
            type="button"
            onClick={() => runQuery()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Run Query
          </button>
        </div>

        {queryError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {queryError}
          </div>
        )}

        {queryResult && (
          <div className="rounded-lg border border-slate-200 overflow-x-auto max-h-80">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                <tr>
                  {queryResult.columns.map((col) => (
                    <th key={col} className="py-2 px-3 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queryResult.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(1, queryResult.columns.length)}
                      className="py-4 px-3 text-center text-slate-500 font-sans"
                    >
                      Query returned 0 rows.
                    </td>
                  </tr>
                ) : (
                  queryResult.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="py-2 px-3 text-slate-800 max-w-[260px] truncate"
                          title={String(cell ?? '')}
                        >
                          {cell === null ? 'NULL' : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Catalog Table Preview */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          videos Table ({videos.length} rows)
        </h2>
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Visibility</th>
                <th className="py-2.5 px-3">YouTube ID</th>
                <th className="py-2.5 px-3 text-right">Size</th>
                <th className="py-2.5 px-3">Fingerprint</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {videos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    SQLite <code className="font-mono">videos</code> table is empty.
                  </td>
                </tr>
              ) : (
                videos.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[200px] truncate">
                      {v.title}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {v.uploadStatus}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-slate-700 whitespace-nowrap">
                      {v.privacyStatus}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {v.youtubeVideoId || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                      {v.fileSize > 0 ? formatBytes(v.fileSize) : '—'}
                    </td>
                    <td
                      className="py-2.5 px-3 font-mono text-slate-400 max-w-[160px] truncate"
                      title={v.fingerprint}
                    >
                      {v.fingerprint}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
