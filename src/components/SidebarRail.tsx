import React, {useEffect, useRef, useState} from 'react';
import {
  FolderOpen,
  FolderSync,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Youtube,
} from 'lucide-react';
import type {FolderPermissionState} from '../hooks/useTubeVault';
import type {AppSettings, ChannelProfile, NavTab, PrivacyStatus} from '../types';
import {PWAInstallButton} from './PWAInstallButton';

interface SidebarRailProps {
  channel: ChannelProfile | null;
  isTokenValid: boolean;
  tokenExpiresAt: number | null;
  isConnectingAuth: boolean;
  isSyncingChannel: boolean;
  settings: AppSettings;
  folderName: string | null;
  folderPermission: FolderPermissionState;
  isScanningFolder: boolean;
  lastScanAt: string | null;
  onConnectYouTube: () => void;
  onDisconnectYouTube: () => void;
  onSyncChannel: () => void;
  onPickFolder: () => void;
  onReauthorizeFolder: () => void;
  onScanFolder: () => void;
  onForgetFolder: () => void;
  onAddManualFiles: (files: File[]) => void;
  onUpdateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  onNavigateTab: (tab: NavTab) => void;
}

export const SidebarRail: React.FC<SidebarRailProps> = ({
  channel,
  isTokenValid,
  tokenExpiresAt,
  isConnectingAuth,
  isSyncingChannel,
  settings,
  folderName,
  folderPermission,
  isScanningFolder,
  lastScanAt,
  onConnectYouTube,
  onDisconnectYouTube,
  onSyncChannel,
  onPickFolder,
  onReauthorizeFolder,
  onScanFolder,
  onForgetFolder,
  onAddManualFiles,
  onUpdateSetting,
  onNavigateTab,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);

  useEffect(() => {
    const compute = () => {
      if (!tokenExpiresAt || !isTokenValid) {
        setMinutesLeft(null);
        return;
      }
      setMinutesLeft(Math.max(1, Math.ceil((tokenExpiresAt - Date.now()) / 60_000)));
    };
    compute();
    const timer = window.setInterval(compute, 15_000);
    return () => window.clearInterval(timer);
  }, [tokenExpiresAt, isTokenValid]);

  const privacyOptions: Array<{value: PrivacyStatus; label: string}> = [
    {value: 'private', label: 'Private'},
    {value: 'unlisted', label: 'Unlisted'},
    {value: 'public', label: 'Public'},
  ];

  return (
    <aside className="w-full lg:w-[272px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white">
      <div className="p-5 space-y-6">
        {/* YouTube Channel Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-500">YouTube Channel</h2>
            {isTokenValid && minutesLeft !== null && (
              <span className="text-xs font-mono tabular-nums text-emerald-700">
                {minutesLeft}m left
              </span>
            )}
          </div>

          {channel ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex items-center gap-3 min-w-0">
                {channel.avatarUrl ? (
                  <img
                    src={channel.avatarUrl}
                    alt={channel.title}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-red-600 shrink-0">
                    <Youtube className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {channel.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {channel.handle || (isTokenValid ? 'Connected' : 'Session expired')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isTokenValid ? (
                  <button
                    type="button"
                    onClick={onSyncChannel}
                    disabled={isSyncingChannel}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingChannel ? 'animate-spin' : ''}`}
                    />
                    {isSyncingChannel ? 'Syncing…' : 'Sync Channel'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectYouTube}
                    disabled={isConnectingAuth}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Reconnect
                  </button>
                )}

                <button
                  type="button"
                  onClick={onDisconnectYouTube}
                  title="Disconnect YouTube session"
                  aria-label="Disconnect YouTube session"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Connect your YouTube account to sync existing uploads and enable automatic publishing.
              </p>
              {settings.googleClientId ? (
                <button
                  type="button"
                  onClick={onConnectYouTube}
                  disabled={isConnectingAuth}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Youtube className="w-4 h-4" />
                  {isConnectingAuth ? 'Authorizing…' : 'Connect YouTube'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigateTab('setup')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Configure OAuth Client ID
                </button>
              )}
            </div>
          )}
        </section>

        <div className="border-t border-slate-100" />

        {/* Watched Folder Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-500">Watched Video Folder</h2>
            {lastScanAt && (
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {new Date(lastScanAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            {folderName ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderSync className="w-4 h-4 text-slate-600 shrink-0" />
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {folderName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onForgetFolder}
                    className="text-xs text-slate-400 hover:text-slate-700 whitespace-nowrap cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                {folderPermission === 'prompt' ? (
                  <button
                    type="button"
                    onClick={onReauthorizeFolder}
                    className="w-full rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white hover:bg-amber-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Resume Folder Access
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onScanFolder}
                    disabled={isScanningFolder}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isScanningFolder ? 'animate-spin' : ''}`}
                    />
                    {isScanningFolder ? 'Scanning Folder…' : 'Scan Folder Now'}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {folderPermission === 'unsupported'
                    ? 'Folder watching requires a Chromium browser. Add video files below or drop them onto the library.'
                    : 'Choose a local folder to watch for new recordings, just like Google Photos backup.'}
                </p>
                {folderPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={onPickFolder}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Select Local Folder
                  </button>
                )}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = e.target.files ? Array.from(e.target.files) : [];
                if (list.length > 0) {
                  onAddManualFiles(list);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Video Files
            </button>
          </div>
        </section>

        <div className="border-t border-slate-100" />

        {/* Default Privacy & Automation */}
        <section className="space-y-3.5">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-slate-500" />
            <h2 className="text-xs font-semibold text-slate-500">Default Upload Visibility</h2>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100">
            {privacyOptions.map((opt) => {
              const active = settings.defaultPrivacy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSetting('defaultPrivacy', opt.value)}
                  className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
            <span className="text-xs font-medium text-slate-700">Auto-upload new videos</span>
            <input
              type="checkbox"
              checked={settings.autoUploadEnabled}
              onChange={(e) => onUpdateSetting('autoUploadEnabled', e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-red-600 cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="poll-interval" className="text-xs font-medium text-slate-700">
              Folder scan interval
            </label>
            <select
              id="poll-interval"
              value={settings.pollIntervalSec}
              onChange={(e) => onUpdateSetting('pollIntervalSec', Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            >
              <option value={15}>15s</option>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
            </select>
          </div>
        </section>

        <PWAInstallButton />
      </div>
    </aside>
  );
};
