import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {formatBytes, formatRelativeTime} from '../lib/videoFingerprint';
import type {ActiveTransferProgress, SyncLogEntry, VideoRecord} from '../types';

interface QueueViewProps {
  videos: VideoRecord[];
  syncLogs: SyncLogEntry[];
  activeTransfer: ActiveTransferProgress | null;
  availableLocalIds: Set<string>;
  isTokenValid: boolean;
  onQueueUpload: (id: string) => void;
  onPauseUpload: () => void;
  onQueueAllPending: () => void;
  onConnectYouTube: () => void;
}

export const QueueView: React.FC<QueueViewProps> = ({
  videos,
  syncLogs,
  activeTransfer,
  availableLocalIds,
  isTokenValid,
  onQueueUpload,
  onPauseUpload,
  onQueueAllPending,
  onConnectYouTube,
}) => {
  const queueItems = videos.filter(
    (v) =>
      v.uploadStatus === 'uploading' ||
      v.uploadStatus === 'queued' ||
      v.uploadStatus === 'local_new' ||
      v.uploadStatus === 'failed',
  );

  const activeVideo = activeTransfer
    ? videos.find((v) => v.id === activeTransfer.videoId)
    : null;

  return (
    <div className="flex-1 min-w-0 p-6 lg:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Upload Queue & Activity
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Resumable 4 MB chunked transfers run in the browser while your session is open.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isTokenValid && (
            <button
              type="button"
              onClick={onConnectYouTube}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 transition-colors cursor-pointer"
            >
              Connect YouTube to Resume
            </button>
          )}
          <button
            type="button"
            onClick={onQueueAllPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Queue All Local
          </button>
        </div>
      </div>

      {/* Active Upload Spotlight */}
      {activeTransfer && activeVideo && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-medium text-red-600">Uploading to YouTube</div>
              <h2 className="text-base font-semibold text-slate-900 truncate mt-0.5">
                {activeVideo.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onPauseUpload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 shrink-0 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-red-600 transition-all duration-150"
              style={{width: `${activeTransfer.percent}%`}}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-500">
            <span>
              {activeTransfer.percent}% ({formatBytes(activeTransfer.bytesUploaded)} /{' '}
              {formatBytes(activeTransfer.totalBytes)})
            </span>
            <span>
              {activeTransfer.speedBytesPerSec > 0
                ? `${formatBytes(activeTransfer.speedBytesPerSec)}/s`
                : 'Preparing chunk…'}
            </span>
          </div>
        </section>
      )}

      {/* Pending / Queued / Failed Table */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Pending & Queued Files ({queueItems.length})
        </h2>

        {queueItems.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
            All cataloged local videos are uploaded to YouTube.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Video</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Visibility</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queueItems.map((item) => {
                  const hasFile = availableLocalIds.has(item.id);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate">{item.title}</div>
                        <div className="text-xs text-slate-500 truncate">{item.fileName}</div>
                        {item.errorMessage && (
                          <div className="text-xs text-red-600 truncate mt-0.5">
                            {item.errorMessage}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {item.uploadStatus === 'failed' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Failed
                          </span>
                        ) : item.uploadStatus === 'uploading' ? (
                          <span className="font-medium text-red-600">Uploading</span>
                        ) : item.uploadStatus === 'queued' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            Queued
                          </span>
                        ) : (
                          <span className="text-slate-600">Local Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-700 whitespace-nowrap">
                        {item.privacyStatus}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-600 whitespace-nowrap">
                        {formatBytes(item.fileSize)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {item.uploadStatus === 'uploading' ? (
                          <button
                            type="button"
                            onClick={onPauseUpload}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Pause className="w-3 h-3" />
                            Pause
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!hasFile}
                            onClick={() => onQueueUpload(item.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                          >
                            {item.uploadStatus === 'failed' ? (
                              <>
                                <RotateCcw className="w-3 h-3" />
                                Retry
                              </>
                            ) : (
                              <>
                                <Upload className="w-3 h-3" />
                                Upload
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SQLite Sync Activity Log */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          SQLite Sync History ({syncLogs.length})
        </h2>

        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {syncLogs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 text-center">No sync events recorded yet.</div>
          ) : (
            syncLogs.slice(0, 40).map((log) => (
              <div
                key={log.id}
                className="px-4 py-2.5 flex items-baseline justify-between gap-4 text-xs"
              >
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span
                    className={`font-mono uppercase text-[11px] shrink-0 ${
                      log.eventType === 'error'
                        ? 'text-red-600'
                        : log.eventType === 'upload'
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {log.eventType}
                  </span>
                  <span className="text-slate-800 truncate">{log.message}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-400 shrink-0">
                  {formatRelativeTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
