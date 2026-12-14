import React, {useState} from 'react';
import {AlertTriangle, CheckCircle2, Info, WifiOff, X} from 'lucide-react';
import {DatabaseView} from './components/DatabaseView';
import {LibraryView} from './components/LibraryView';
import {QueueView} from './components/QueueView';
import {SetupView} from './components/SetupView';
import {SidebarRail} from './components/SidebarRail';
import {VideoInspectorDrawer} from './components/VideoInspectorDrawer';
import {useOnlineStatus} from './hooks/usePWAInstall';
import {useTubeVault} from './hooks/useTubeVault';
import type {NavTab, VideoRecord} from './types';

export default function App() {
  const vault = useTubeVault();
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<NavTab>('library');
  const [inspectedVideoId, setInspectedVideoId] = useState<string | null>(null);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);

  const inspectedVideo: VideoRecord | null = inspectedVideoId
    ? vault.videos.find((v) => v.id === inspectedVideoId) || null
    : null;

  const navItems: Array<{id: NavTab; label: string}> = [
    {id: 'library', label: 'Library'},
    {id: 'queue', label: 'Queue'},
    {id: 'database', label: 'SQLite Catalog'},
    {id: 'setup', label: 'Settings'},
  ];

  const handlePrimaryHeaderCta = () => {
    if (!vault.settings.googleClientId) {
      setActiveTab('setup');
      return;
    }
    if (!vault.isTokenValid) {
      void vault.connectYouTube(false);
      return;
    }
    if (vault.folderPermission === 'granted') {
      void vault.scanWatchedFolder();
      return;
    }
    if (vault.folderPermission === 'prompt') {
      void vault.reauthorizeFolder();
      return;
    }
    void vault.pickWatchedFolder();
  };

  const primaryHeaderCtaLabel = !vault.settings.googleClientId
    ? 'Setup OAuth'
    : !vault.isTokenValid
      ? vault.isConnectingAuth
        ? 'Signing in…'
        : vault.authState === 'refreshing'
          ? 'Restoring…'
          : 'Sign in with Google'
      : vault.folderPermission === 'granted'
        ? vault.isScanningFolder
          ? 'Scanning…'
          : 'Sync Folder'
        : vault.folderPermission === 'unsupported'
          ? 'Sync Channel'
          : 'Watch Folder';

  const handlePrimaryHeaderClick = () => {
    if (vault.isTokenValid && vault.folderPermission === 'unsupported') {
      void vault.syncChannelUploads();
      return;
    }
    handlePrimaryHeaderCta();
  };

  if (vault.initError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-red-200 bg-white p-6 space-y-3">
          <div className="flex items-center gap-2 text-red-600 font-semibold text-base">
            <AlertTriangle className="w-5 h-5" />
            SQLite Engine Failed to Load
          </div>
          <p className="text-sm text-slate-600">{vault.initError}</p>
        </div>
      </div>
    );
  }

  const sidebarProps = {
    channel: vault.channel,
    sessionEmail: vault.sessionEmail,
    authState: vault.authState,
    isTokenValid: vault.isTokenValid,
    tokenExpiresAt: vault.tokenExpiresAt,
    isConnectingAuth: vault.isConnectingAuth,
    isSyncingChannel: vault.isSyncingChannel,
    settings: vault.settings,
    folderName: vault.folderName,
    folderPermission: vault.folderPermission,
    isScanningFolder: vault.isScanningFolder,
    lastScanAt: vault.lastScanAt,
    onConnectYouTube: (switchAccount?: boolean) => void vault.connectYouTube(Boolean(switchAccount)),
    onDisconnectYouTube: vault.disconnectYouTube,
    onSyncChannel: () => void vault.syncChannelUploads(),
    onPickFolder: () => void vault.pickWatchedFolder(),
    onReauthorizeFolder: () => void vault.reauthorizeFolder(),
    onScanFolder: () => void vault.scanWatchedFolder(),
    onForgetFolder: () => void vault.forgetWatchedFolder(),
    onAddManualFiles: (files: File[]) => void vault.ingestFiles(files, 'file picker'),
    onUpdateSetting: vault.updateSetting,
    onNavigateTab: (tab: NavTab) => {
      setActiveTab(tab);
      setMobileControlsOpen(false);
    },
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => setActiveTab('library')}
          className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 cursor-pointer"
        >
          TubeVault
        </button>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-red-600 text-slate-900'
                    : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handlePrimaryHeaderClick}
            disabled={vault.isConnectingAuth || vault.isScanningFolder || vault.isSyncingChannel}
            className="min-h-[40px] rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {primaryHeaderCtaLabel}
          </button>
        </div>
      </header>

      {/* Mobile Nav Strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-5 px-4 py-2 bg-white border-b border-slate-200 overflow-x-auto text-xs font-medium"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`py-1.5 border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id
                ? 'border-red-600 text-slate-900'
                : 'border-transparent text-slate-500'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Desktop Sidebar Rail */}
        <aside className="hidden lg:block w-[276px] shrink-0 border-r border-slate-200 bg-white">
          <SidebarRail {...sidebarProps} />
        </aside>

        {/* Mobile Controls Slide-Over Drawer */}
        {mobileControlsOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden bg-slate-900/40">
            <div className="w-80 max-w-[85vw] bg-white h-full overflow-y-auto shadow-xl border-r border-slate-200">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
                <span className="text-sm font-semibold text-slate-900">Backup Settings</span>
                <button
                  type="button"
                  onClick={() => setMobileControlsOpen(false)}
                  aria-label="Close backup settings"
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <SidebarRail {...sidebarProps} />
            </div>
            <button
              type="button"
              aria-label="Close drawer backdrop"
              className="flex-1"
              onClick={() => setMobileControlsOpen(false)}
            />
          </div>
        )}

        <main className="flex-1 min-w-0 flex flex-col">
          {!vault.isReady ? (
            <div className="p-6 lg:p-8 space-y-6">
              <div className="h-8 w-56 rounded-lg bg-slate-200 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[0, 1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="aspect-video bg-slate-100 animate-pulse" />
                    <div className="p-3.5 space-y-2">
                      <div className="h-4 w-3/4 rounded bg-slate-200 animate-pulse" />
                      <div className="h-3 w-1/2 rounded bg-slate-100 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : activeTab === 'library' ? (
            <LibraryView
              videos={vault.videos}
              channel={vault.channel}
              sessionEmail={vault.sessionEmail}
              authState={vault.authState}
              isTokenValid={vault.isTokenValid}
              isConnectingAuth={vault.isConnectingAuth}
              hasClientId={Boolean(vault.settings.googleClientId)}
              defaultPrivacy={vault.settings.defaultPrivacy}
              folderName={vault.folderName}
              folderPermission={vault.folderPermission}
              availableLocalIds={vault.availableLocalIds}
              activeTransfer={vault.activeTransfer}
              onPickFolder={() => void vault.pickWatchedFolder()}
              onConnectYouTube={() => void vault.connectYouTube(false)}
              onNavigateTab={setActiveTab}
              onDropFiles={(files) => void vault.ingestFiles(files, 'drag and drop')}
              onOpenMobileControls={() => setMobileControlsOpen(true)}
              onOpenInspector={(vid) => setInspectedVideoId(vid.id)}
              onChangePrivacy={(id, next) => void vault.changeVideoPrivacy(id, next)}
              onQueueUpload={vault.queueVideoUpload}
              onPauseUpload={vault.pauseActiveUpload}
              onQueueAllPending={vault.queueAllPending}
            />
          ) : activeTab === 'queue' ? (
            <QueueView
              videos={vault.videos}
              syncLogs={vault.syncLogs}
              activeTransfer={vault.activeTransfer}
              availableLocalIds={vault.availableLocalIds}
              isTokenValid={vault.isTokenValid}
              onQueueUpload={vault.queueVideoUpload}
              onPauseUpload={vault.pauseActiveUpload}
              onQueueAllPending={vault.queueAllPending}
              onConnectYouTube={() => void vault.connectYouTube(false)}
            />
          ) : activeTab === 'database' ? (
            <DatabaseView
              videos={vault.videos}
              onExportSqlite={vault.exportSqliteFile}
              onImportSqlite={vault.importSqliteFile}
              onResetSqlite={vault.resetSqliteCatalog}
            />
          ) : (
            <SetupView
              settings={vault.settings}
              isTokenValid={vault.isTokenValid}
              isConnectingAuth={vault.isConnectingAuth}
              onSaveCustomClientId={vault.saveCustomClientId}
              onResetToEnvClientId={vault.resetToEnvClientId}
              onConnectYouTube={() => void vault.connectYouTube(false)}
            />
          )}
        </main>
      </div>

      {/* Video Inspector Slide-over */}
      <VideoInspectorDrawer
        video={inspectedVideo}
        hasLocalFile={inspectedVideo ? vault.availableLocalIds.has(inspectedVideo.id) : false}
        onClose={() => setInspectedVideoId(null)}
        onSaveDetails={vault.saveVideoDetails}
        onQueueUpload={vault.queueVideoUpload}
        onDeleteCatalogRow={vault.removeVideoFromCatalog}
      />

      {/* Offline Indicator */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          Offline — SQLite catalog remains browsable; uploads will resume when online.
        </div>
      )}

      {/* Toast Stack */}
      {vault.toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          {vault.toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg flex items-start justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2.5">
                {toast.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : toast.tone === 'error' || toast.tone === 'warning' ? (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      toast.tone === 'error' ? 'text-red-600' : 'text-amber-600'
                    }`}
                  />
                ) : (
                  <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                )}
                <span className="text-slate-800 leading-relaxed">{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => vault.dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
