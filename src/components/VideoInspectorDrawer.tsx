import React, {useEffect, useState} from 'react';
import {
  ExternalLink,
  Film,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {formatBytes, formatDuration} from '../lib/videoFingerprint';
import type {PrivacyStatus, VideoRecord} from '../types';

interface VideoInspectorDrawerProps {
  video: VideoRecord | null;
  hasLocalFile: boolean;
  onClose: () => void;
  onSaveDetails: (
    id: string,
    updates: {
      title: string;
      description: string;
      tags: string;
      privacyStatus: PrivacyStatus;
    },
  ) => Promise<void>;
  onQueueUpload: (id: string) => void;
  onDeleteCatalogRow: (id: string) => void;
}

export const VideoInspectorDrawer: React.FC<VideoInspectorDrawerProps> = ({
  video,
  hasLocalFile,
  onClose,
  onSaveDetails,
  onQueueUpload,
  onDeleteCatalogRow,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [privacyStatus, setPrivacyStatus] = useState<PrivacyStatus>('private');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (video) {
      setTitle(video.title);
      setDescription(video.description);
      setTags(video.tags);
      setPrivacyStatus(video.privacyStatus);
      setConfirmDelete(false);
    }
  }, [video]);

  if (!video) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveDetails(video.id, {
        title: title.trim() || video.title,
        description,
        tags,
        privacyStatus,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/35">
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Video Inspector</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Preview frame */}
          <div className="aspect-video rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
            {video.thumbnailDataUrl ? (
              <img
                src={video.thumbnailDataUrl}
                alt={video.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <Film className="w-8 h-8" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs border-y border-slate-100 py-3">
            <div>
              <div className="text-slate-500">Status</div>
              <div className="font-semibold text-slate-900 mt-0.5 capitalize">
                {video.uploadStatus.replace('_', ' ')}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Size / Duration</div>
              <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                {video.fileSize > 0 ? formatBytes(video.fileSize) : 'Cloud'} ·{' '}
                {formatDuration(video.durationSec)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vid-title" className="block text-xs font-medium text-slate-700">
              Title
            </label>
            <input
              id="vid-title"
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vid-privacy" className="block text-xs font-medium text-slate-700">
              YouTube Visibility
            </label>
            <select
              id="vid-privacy"
              value={privacyStatus}
              onChange={(e) => setPrivacyStatus(e.target.value as PrivacyStatus)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            >
              <option value="private">Private (only you can view)</option>
              <option value="unlisted">Unlisted (anyone with link)</option>
              <option value="public">Public (listed on your channel)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vid-desc" className="block text-xs font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="vid-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vid-tags" className="block text-xs font-medium text-slate-700">
              Tags (comma-separated)
            </label>
            <input
              id="vid-tags"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="vlog, backup, raw"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>

          {/* SQLite fingerprint transparency */}
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
            <div className="font-medium text-slate-700">SQLite Fingerprint & ID</div>
            <div className="font-mono text-[11px] text-slate-500 break-all">
              {video.fingerprint}
            </div>
            {video.youtubeVideoId && (
              <div className="font-mono text-[11px] text-slate-600">
                YouTube ID: {video.youtubeVideoId}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? 'Saving…' : 'Save Details'}
            </button>

            {video.youtubeUrl ? (
              <a
                href={video.youtubeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors"
              >
                Open YouTube
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onQueueUpload(video.id)}
                disabled={!hasLocalFile || video.uploadStatus === 'uploading'}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Now
              </button>
            )}
          </div>

          {/* Delete SQLite catalog entry with explicit confirmation */}
          <div className="pt-4 border-t border-slate-100">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove from local SQLite catalog
              </button>
            ) : (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2.5">
                <p className="text-xs text-red-800">
                  Remove this record from your local SQLite database? (Your local file and any uploaded YouTube video will not be deleted.)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCatalogRow(video.id);
                      onClose();
                    }}
                    className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
                  >
                    Confirm Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-md bg-white border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
