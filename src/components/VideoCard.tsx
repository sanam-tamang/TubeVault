import React from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  ExternalLink,
  Film,
  Pause,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  formatBytes,
  formatDuration,
  formatRelativeTime,
} from '../lib/videoFingerprint';
import type {
  ActiveTransferProgress,
  PrivacyStatus,
  VideoRecord,
} from '../types';

interface VideoCardProps {
  video: VideoRecord;
  isSelected: boolean;
  hasLocalFile: boolean;
  isTokenValid: boolean;
  activeTransfer: ActiveTransferProgress | null;
  onToggleSelect: (id: string) => void;
  onOpenInspector: (video: VideoRecord) => void;
  onChangePrivacy: (id: string, nextPrivacy: PrivacyStatus) => void;
  onQueueUpload: (id: string) => void;
  onPauseUpload: () => void;
}

const STATUS_LABEL: Record<VideoRecord['uploadStatus'], string> = {
  published: 'Published',
  channel_only: 'On YouTube',
  uploading: 'Uploading',
  queued: 'Queued',
  local_new: 'Pending',
  failed: 'Failed',
};

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  isSelected,
  hasLocalFile,
  isTokenValid,
  activeTransfer,
  onToggleSelect,
  onOpenInspector,
  onChangePrivacy,
  onQueueUpload,
  onPauseUpload,
}) => {
  const isActivelyUploading =
    video.uploadStatus === 'uploading' && activeTransfer?.videoId === video.id;
  const percent = isActivelyUploading
    ? activeTransfer.percent
    : video.fileSize > 0
      ? Math.round((video.bytesUploaded / video.fileSize) * 100)
      : 0;

  const statusTone =
    video.uploadStatus === 'published' || video.uploadStatus === 'channel_only'
      ? 'text-emerald-700'
      : video.uploadStatus === 'failed'
        ? 'text-red-700'
        : video.uploadStatus === 'uploading'
          ? 'text-red-600'
          : 'text-amber-700';

  return (
    <article
      className={`group rounded-xl border bg-white transition-colors duration-150 overflow-hidden ${
        isSelected
          ? 'border-red-500 ring-2 ring-red-500/20'
          : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* 16:9 Media Frame */}
      <div className="relative aspect-video bg-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={() => onOpenInspector(video)}
          className="block w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 cursor-pointer"
          aria-label={`Inspect ${video.title}`}
        >
          {video.thumbnailDataUrl ? (
            <img
              src={video.thumbnailDataUrl}
              alt={video.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 gap-1.5">
              <Film className="w-7 h-7" />
              <span className="text-xs font-medium text-slate-500 px-3 truncate max-w-full">
                {video.fileName}
              </span>
            </div>
          )}
        </button>

        {/* Bottom scrim for duration readability */}
        {video.durationSec > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 via-black/30 to-transparent flex items-end justify-end p-2">
            <span className="text-[11px] font-mono tabular-nums font-medium text-white">
              {formatDuration(video.durationSec)}
            </span>
          </div>
        )}

        {/* Batch selection checkbox */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(video.id);
          }}
          aria-label={isSelected ? `Deselect ${video.title}` : `Select ${video.title}`}
          className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-md border flex items-center justify-center transition-opacity cursor-pointer ${
            isSelected
              ? 'bg-red-600 border-red-600 text-white opacity-100'
              : 'bg-white/90 border-slate-300 text-transparent opacity-0 group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Card Body */}
      <div className="p-3.5 space-y-2.5">
        <button
          type="button"
          onClick={() => onOpenInspector(video)}
          className="block w-full text-left text-sm font-semibold text-slate-900 truncate hover:text-red-600 transition-colors cursor-pointer"
          title={video.title}
        >
          {video.title}
        </button>

        {/* Unboxed zero-pill metadata */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
          <span className={`inline-flex items-center gap-1 font-medium ${statusTone}`}>
            {video.uploadStatus === 'failed' && <AlertCircle className="w-3 h-3 shrink-0" />}
            {video.uploadStatus === 'queued' && <Clock className="w-3 h-3 shrink-0" />}
            {STATUS_LABEL[video.uploadStatus]}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {video.fileSize > 0 ? formatBytes(video.fileSize) : 'Cloud'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {formatRelativeTime(video.publishedAt || video.createdAt)}
          </span>
        </div>

        {/* Live upload progress bar */}
        {(isActivelyUploading || (video.uploadStatus === 'uploading' && percent > 0)) && (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-red-600 transition-all duration-150"
                style={{width: `${percent}%`}}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
              <span>{percent}%</span>
              <span>
                {isActivelyUploading && activeTransfer.speedBytesPerSec > 0
                  ? `${formatBytes(activeTransfer.speedBytesPerSec)}/s`
                  : `${formatBytes(video.bytesUploaded)}`}
              </span>
            </div>
          </div>
        )}

        {video.uploadStatus === 'failed' && video.errorMessage && (
          <p className="text-xs text-red-600 truncate" title={video.errorMessage}>
            {video.errorMessage}
          </p>
        )}

        {/* Interactive footer controls */}
        <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-100">
          <select
            aria-label={`Visibility for ${video.title}`}
            value={video.privacyStatus}
            onChange={(e) => onChangePrivacy(video.id, e.target.value as PrivacyStatus)}
            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer"
          >
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
            <option value="public">Public</option>
          </select>

          {video.youtubeUrl ? (
            <a
              href={video.youtubeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              Watch
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : isActivelyUploading ? (
            <button
              type="button"
              onClick={onPauseUpload}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Pause className="w-3 h-3" />
              Pause
            </button>
          ) : video.uploadStatus === 'queued' ? (
            <span className="text-xs font-medium text-amber-700 whitespace-nowrap">
              {isTokenValid ? 'Waiting…' : 'Needs Auth'}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onQueueUpload(video.id)}
              disabled={!hasLocalFile}
              title={
                hasLocalFile
                  ? 'Upload video to YouTube'
                  : 'Re-scan folder or re-add file to upload'
              }
              className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              {video.uploadStatus === 'failed' ? (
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
        </div>
      </div>
    </article>
  );
};
