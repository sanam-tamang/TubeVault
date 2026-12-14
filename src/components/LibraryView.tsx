import React, {useMemo, useState} from 'react';
import {
  FolderOpen,
  Search,
  Upload,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import type {FolderPermissionState} from '../hooks/useTubeVault';
import type {
  ActiveTransferProgress,
  ChannelProfile,
  NavTab,
  PrivacyStatus,
  VideoRecord,
} from '../types';
import {VideoCard} from './VideoCard';

interface LibraryViewProps {
  videos: VideoRecord[];
  channel: ChannelProfile | null;
  isTokenValid: boolean;
  hasClientId: boolean;
  folderName: string | null;
  folderPermission: FolderPermissionState;
  availableLocalIds: Set<string>;
  activeTransfer: ActiveTransferProgress | null;
  onPickFolder: () => void;
  onConnectYouTube: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onDropFiles: (files: File[]) => void;
  onOpenInspector: (video: VideoRecord) => void;
  onChangePrivacy: (id: string, nextPrivacy: PrivacyStatus) => void;
  onQueueUpload: (id: string) => void;
  onPauseUpload: () => void;
  onQueueAllPending: () => void;
}

type StatusFilter = 'all' | 'published' | 'pending' | 'channel_only' | 'failed';
type PrivacyFilter = 'all' | PrivacyStatus;

export const LibraryView: React.FC<LibraryViewProps> = ({
  videos,
  channel,
  isTokenValid,
  hasClientId,
  folderName,
  folderPermission,
  availableLocalIds,
  activeTransfer,
  onPickFolder,
  onConnectYouTube,
  onNavigateTab,
  onDropFiles,
  onOpenInspector,
  onChangePrivacy,
  onQueueUpload,
  onPauseUpload,
  onQueueAllPending,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [privacyFilter, setPrivacyFilter] = useState<PrivacyFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);

  const stats = useMemo(() => {
    let published = 0;
    let pending = 0;
    let failed = 0;
    for (const v of videos) {
      if (v.uploadStatus === 'published' || v.uploadStatus === 'channel_only') published++;
      else if (v.uploadStatus === 'failed') failed++;
      else pending++;
    }
    return {total: videos.length, published, pending, failed};
  }, [videos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos.filter((v) => {
      if (q) {
        const hit =
          v.title.toLowerCase().includes(q) ||
          v.fileName.toLowerCase().includes(q) ||
          (v.youtubeVideoId || '').toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (statusFilter === 'published') {
        if (v.uploadStatus !== 'published' && v.uploadStatus !== 'channel_only') return false;
      } else if (statusFilter === 'pending') {
        if (
          v.uploadStatus !== 'local_new' &&
          v.uploadStatus !== 'queued' &&
          v.uploadStatus !== 'uploading'
        ) {
          return false;
        }
      } else if (statusFilter === 'channel_only') {
        if (v.uploadStatus !== 'channel_only') return false;
      } else if (statusFilter === 'failed') {
        if (v.uploadStatus !== 'failed') return false;
      }

      if (privacyFilter !== 'all' && v.privacyStatus !== privacyFilter) {
        return false;
      }
      return true;
    });
  }, [videos, search, statusFilter, privacyFilter]);

  const runnablePendingCount = useMemo(
    () =>
      videos.filter(
        (v) =>
          (v.uploadStatus === 'local_new' || v.uploadStatus === 'failed') &&
          availableLocalIds.has(v.id),
      ).length,
    [videos, availableLocalIds],
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchPrivacy = (privacy: PrivacyStatus) => {
    for (const id of selectedIds) {
      onChangePrivacy(id, privacy);
    }
  };

  const handleBatchUpload = () => {
    for (const id of selectedIds) {
      onQueueUpload(id);
    }
    setSelectedIds(new Set());
  };

  return (
    <div
      className="relative flex-1 min-w-0 p-6 lg:p-8 space-y-6"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = Array.from(e.dataTransfer.files || []);
        if (dropped.length > 0) onDropFiles(dropped);
      }}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-30 bg-white/85 backdrop-blur-xs border-2 border-dashed border-red-500 m-4 rounded-2xl flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-10 h-10 text-red-600 mb-3" />
          <p className="text-lg font-semibold text-slate-900">Drop videos to add to SQLite library</p>
          <p className="text-sm text-slate-500 mt-1">
            Files are fingerprinted locally to avoid duplicate YouTube uploads
          </p>
        </div>
      )}

      {/* Header + Summary Metrics Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Video Backup Library</h1>
          <p className="text-sm text-slate-500 mt-1">
            Local folder videos and YouTube channel uploads tracked in browser SQLite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <div className="text-xs text-slate-500">Cataloged</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
              {stats.total}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-200" />
          <div>
            <div className="text-xs text-slate-500">Published</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
              {stats.published}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-200" />
          <div>
            <div className="text-xs text-slate-500">Pending</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-amber-700">
              {stats.pending}
            </div>
          </div>
          {stats.failed > 0 && (
            <>
              <div className="h-7 w-px bg-slate-200" />
              <div>
                <div className="text-xs text-slate-500">Failed</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-red-600">
                  {stats.failed}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Setup guidance strip if not yet fully connected */}
      {(!isTokenValid || !folderName) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">
              {!isTokenValid && !folderName
                ? 'Connect YouTube and choose a local folder to start auto-backup'
                : !isTokenValid
                  ? 'YouTube OAuth session required to publish or sync channel uploads'
                  : 'Select a local video folder to watch for new recordings'}
            </h2>
            <p className="text-xs text-slate-500">
              {!hasClientId
                ? 'Add your Google OAuth Client ID in Setup first, then connect your channel.'
                : 'Your video files stay on your device; only selected or newly detected videos upload directly to YouTube.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isTokenValid &&
              (hasClientId ? (
                <button
                  type="button"
                  onClick={onConnectYouTube}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Youtube className="w-3.5 h-3.5" />
                  {channel ? 'Reconnect YouTube' : 'Connect YouTube'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateTab('setup')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open OAuth Setup
                </button>
              ))}
            {!folderName && folderPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={onPickFolder}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Select Folder
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, filename, ID…"
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto">
            {(
              [
                {key: 'all', label: 'All'},
                {key: 'published', label: 'Published'},
                {key: 'pending', label: 'Pending'},
                {key: 'channel_only', label: 'Channel Only'},
                {key: 'failed', label: 'Failed'},
              ] as Array<{key: StatusFilter; label: string}>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by visibility"
            value={privacyFilter}
            onChange={(e) => setPrivacyFilter(e.target.value as PrivacyFilter)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer"
          >
            <option value="all">All Visibility</option>
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
            <option value="public">Public</option>
          </select>
        </div>

        {runnablePendingCount > 0 && (
          <button
            type="button"
            onClick={onQueueAllPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload {runnablePendingCount} Pending
          </button>
        )}
      </div>

      {/* Batch Selection Toolbar */}
      {selectedIds.size > 0 && (
        <div className="rounded-xl border border-slate-300 bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs font-medium">
            <span className="font-mono tabular-nums">{selectedIds.size} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBatchPrivacy('private')}
              className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium hover:bg-slate-700 cursor-pointer"
            >
              Set Private
            </button>
            <button
              type="button"
              onClick={() => handleBatchPrivacy('unlisted')}
              className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium hover:bg-slate-700 cursor-pointer"
            >
              Set Unlisted
            </button>
            <button
              type="button"
              onClick={() => handleBatchPrivacy('public')}
              className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium hover:bg-slate-700 cursor-pointer"
            >
              Set Public
            </button>
            <button
              type="button"
              onClick={handleBatchUpload}
              className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium hover:bg-red-500 cursor-pointer"
            >
              Upload Selected
            </button>
          </div>
        </div>
      )}

      {/* Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 px-6 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-4">
            <Video className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            {videos.length === 0 ? 'No videos cataloged yet' : 'No videos match your filters'}
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5">
            {videos.length === 0
              ? 'Select a watched folder, drop video files anywhere on this page, or connect your YouTube channel to index existing uploads in SQLite.'
              : 'Try clearing your search query or switching status and visibility filters.'}
          </p>
          {videos.length === 0 && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {folderPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={onPickFolder}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  Select Watched Folder
                </button>
              )}
              {hasClientId && !isTokenValid && (
                <button
                  type="button"
                  onClick={onConnectYouTube}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Youtube className="w-4 h-4 text-red-600" />
                  Connect YouTube Channel
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              isSelected={selectedIds.has(video.id)}
              hasLocalFile={availableLocalIds.has(video.id)}
              isTokenValid={isTokenValid}
              activeTransfer={activeTransfer}
              onToggleSelect={toggleSelect}
              onOpenInspector={onOpenInspector}
              onChangePrivacy={onChangePrivacy}
              onQueueUpload={onQueueUpload}
              onPauseUpload={onPauseUpload}
            />
          ))}
        </div>
      )}
    </div>
  );
};
