import React, {useState} from 'react';
import {Check, Copy, KeyRound, Youtube} from 'lucide-react';
import type {AppSettings} from '../types';

interface SetupViewProps {
  settings: AppSettings;
  isTokenValid: boolean;
  isConnectingAuth: boolean;
  onUpdateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  onConnectYouTube: () => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  settings,
  isTokenValid,
  isConnectingAuth,
  onUpdateSetting,
  onConnectYouTube,
}) => {
  const [clientIdDraft, setClientIdDraft] = useState(settings.googleClientId);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSetting('googleClientId', clientIdDraft.trim());
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopiedOrigin(true);
      window.setTimeout(() => setCopiedOrigin(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex-1 min-w-0 p-6 lg:p-8 max-w-4xl space-y-8">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          YouTube OAuth Setup
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          TubeVault runs 100% in your browser with zero backend. Connect a Google Cloud OAuth Web Client ID to authorize direct YouTube uploads.
        </p>
      </div>

      {/* Client ID Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-slate-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Google OAuth 2.0 Web Client ID
          </h2>
        </div>

        <form onSubmit={handleSaveClientId} className="space-y-3">
          <label htmlFor="oauth-client-id" className="block text-xs font-medium text-slate-700">
            Client ID (stored locally in your SQLite <code className="font-mono">app_settings</code> table)
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="oauth-client-id"
              type="text"
              value={clientIdDraft}
              onChange={(e) => setClientIdDraft(e.target.value)}
              placeholder="1234567890-abc123def456.apps.googleusercontent.com"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              {savedNotice ? 'Saved' : 'Save Client ID'}
            </button>
          </div>
        </form>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
          <div className="text-xs text-slate-500">
            {isTokenValid
              ? 'YouTube OAuth session is active.'
              : 'Save your Client ID, then authorize your YouTube channel.'}
          </div>
          <button
            type="button"
            onClick={onConnectYouTube}
            disabled={!clientIdDraft.trim() || isConnectingAuth}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors cursor-pointer"
          >
            <Youtube className="w-4 h-4" />
            {isConnectingAuth ? 'Authorizing…' : isTokenValid ? 'Re-authorize YouTube' : 'Connect YouTube Channel'}
          </button>
        </div>
      </section>

      {/* Google Cloud Console Steps */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          How to create your Google OAuth Client ID (2 minutes)
        </h2>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-700">
              Current Authorized JavaScript Origin
            </div>
            <div className="font-mono text-xs text-slate-900 mt-0.5 break-all">{origin}</div>
          </div>
          <button
            type="button"
            onClick={handleCopyOrigin}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
          >
            {copiedOrigin ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedOrigin ? 'Copied' : 'Copy Origin'}
          </button>
        </div>

        <ol className="list-decimal list-inside space-y-2.5 text-sm text-slate-700 leading-relaxed">
          <li>
            Open <strong>Google Cloud Console</strong>, select or create a project, and enable the{' '}
            <strong>YouTube Data API v3</strong>.
          </li>
          <li>
            Under <strong>Google Auth platform → Audience / OAuth consent screen</strong>, add your Google account email as a Test User while in testing mode.
          </li>
          <li>
            Under <strong>Clients → Create Client → Web application</strong>, paste the origin above into{' '}
            <strong>Authorized JavaScript origins</strong> (leave Authorized redirect URIs empty—client-side GIS uses popup tokens).
          </li>
          <li>
            Copy the generated <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.apps.googleusercontent.com</code> Client ID and paste it above.
          </li>
        </ol>
      </section>

    </div>
  );
};
