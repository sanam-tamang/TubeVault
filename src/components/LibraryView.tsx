import React, {useMemo, useRef, useState} from 'react';
import {
  CheckCircle2,
  FolderOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {FolderPermissionState} from '../hooks/useTubeVault';
import type {
  ActiveTransferProgress,
  AuthSessionState,
  ChannelProfile,
  NavTab,
  PrivacyStatus,
  VideoRecord,
} from '../types';
import {GoogleSignInButton} from './GoogleSignInButton';
import {VideoCard} from './VideoCard';

interface LibraryViewProps {
  videos: VideoRecord[];
  channel: ChannelProfile | null;
  sessionEmail: string;
  authState: AuthSessionState;
  isTokenValid: boolean;
  isConnectingAuth: boolean;
  hasClientId: boolean;
  defaultPrivacy: PrivacyStatus;
  folderName: string | null;
  folderPermission: FolderPermissionState;
  availableLocalIds: Set<string>;
  activeTransfer: ActiveTransferProgress | null;
  onPickFolder: () => void;
  onConnectYouTube: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onDropFiles: (files: File[]) => void;
  onOpenMobileControls: () => void;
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
  sessionEmail,
  authState,
  isTokenValid,
  isConnectingAuth,
  hasClientId,
  defaultPrivacy,
  folderName,
  folderPermission,
  availableLocalIds,
  activeTransfer,
  onPickFolder,
  onConnectYouTube,
  onNavigateTab,
  onDropFiles,
  onOpenMobileControls,
  onOpenInspector,
  onChangePrivacy,
  onQueueUpload,
  onPauseUpload,
  onQueueAllPending,
}) => {
  const mobileFileInputRef = useRef<HTMLInputElement | null>(null);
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

  const showOnboarding = !isTokenValid || (!folderName && videos.length === 0);

  return (
    <div
      className="relative flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6"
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
      <input
        ref={mobileFileInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length > 0) onDropFiles(list);
          e.target.value = '';
        }}
      />

      {isDragging && (
        <div className="fixed inset-0 z-30 bg-white/85 backdrop-blur-xs border-2 border-dashed border-red-500 m-4 rounded-2xl flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-10 h-10 text-red-600 mb-3" />
          <p className="text-lg font-semibold text-slate-900">Drop videos to back up</p>
          <p className="text-sm text-slate-500 mt-1">
            Files are fingerprinted locally so duplicates never upload twice
          </p>
        </div>
      )}

      {/* Mobile Quick Action Strip (visible on < lg screens so sidebar doesn't push grid down) */}
      <div className="flex lg:hidden items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <button
          type="button"
          onClick={onOpenMobileControls}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4 text-slate-600" />
          <span>
            Backup Settings
            {folderName ? ` · ${folderName}` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => mobileFileInputRef.current?.click()}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Choose Videos
        </button>
      </div>

      {/* Header + Summary Metrics Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Video Backup Library</h1>
          <p className="text-sm text-slate-500 mt-1">
            {isTokenValid && channel
              ? `Connected to ${channel.title} · Default upload visibility: ${defaultPrivacy}`
              : 'Automatic YouTube backup tracked locally in your browser SQLite catalog.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 sm:gap-6 text-sm">
          <div>
            <div className="text-xs text-slate-500">Cataloged</div>
            <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
              {stats.total}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-200" />
          <div>
            <div className="text-xs text-slate-500">On YouTube</div>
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

      {/* Beginner-Friendly 2-Step Guided Setup Card */}
      {showOnboarding && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Quick Setup — 2 Steps to Automatic Backup
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Your files never leave your device until uploaded directly to your own YouTube channel.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Step 1: YouTube Sign-In */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  {isTokenValid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] inline-flex items-center justify-center font-mono">
                      1
                    </span>
                  )}
                  <span>Connect your YouTube channel</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isTokenValid && channel
                    ? `Signed in as ${channel.title}. Existing uploads are synced.`
                    : authState === 'reauth_required' && sessionEmail
                      ? `Session paused for ${sessionEmail}. Tap once to resume uploads.`
                      : 'Sign in with Google so TubeVault can check existing uploads and post new ones.'}
                </p>
              </div>

              {!isTokenValid &&
                (hasClientId ? (
                  <GoogleSignInButton
                    label={
                      authState === 'reauth_required' && sessionEmail
                        ? `Continue as ${sessionEmail}`
                        : 'Sign in with Google'
                    }
                    loading={isConnectingAuth}
                    onClick={onConnectYouTube}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('setup')}
                    className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Configure Google Client ID
                  </button>
                ))}
            </div>

            {/* Step 2: Pick Folder or Videos */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  {folderName || availableLocalIds.size > 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[11px] inline-flex items-center justify-center font-mono">
                      2
                    </span>
                  )}
                  <span>Choose a video folder or files</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {folderName
                    ? `Watching "${folderName}" automatically for new recordings.`
                    : folderPermission === 'unsupported'
                      ? 'Pick videos from your phone or drop files anywhere to start uploading.'
                      : 'Watch a folder on your computer for automatic uploads, or select videos directly.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {folderPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={onPickFolder}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    {folderName ? 'Change Folder' : 'Watch Folder'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => mobileFileInputRef.current?.click()}
                  className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Choose Videos
                </button>
              </div>
            </div>
          </div>
        </section>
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
              className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto max-w-full">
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
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer"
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
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-700 cursor-pointer"
            >
              Set Private
            </button>
            <button
              type="button"
              onClick={() => handleBatchPrivacy('unlisted')}
              className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-700 cursor-pointer"
            >
              Set Unlisted
            </button>
            <button
              type="button"
              onClick={() => handleBatchPrivacy('public')}
              className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-700 cursor-pointer"
            >
              Set Public
            </button>
            <button
              type="button"
              onClick={handleBatchUpload}
              className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium hover:bg-red-500 cursor-pointer"
            >
              Upload Selected
            </button>
          </div>
        </div>
      )}

      {/* Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 px-6 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-4">
            <Video className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            {videos.length === 0 ? 'Your backup library is ready' : 'No videos match your filters'}
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5">
            {videos.length === 0
              ? 'Drag and drop videos here, choose files from your device, or connect your YouTube account above.'
              : 'Try clearing your search query or switching status and visibility filters.'}
          </p>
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
