import React, {useEffect, useState} from 'react';
import {Check, Copy, KeyRound, RotateCcw, ShieldCheck} from 'lucide-react';
import type {AppSettings} from '../types';
import {GoogleSignInButton} from './GoogleSignInButton';

interface SetupViewProps {
  settings: AppSettings;
  isTokenValid: boolean;
  isConnectingAuth: boolean;
  onSaveCustomClientId: (clientId: string) => void;
  onResetToEnvClientId: () => void;
  onConnectYouTube: () => void;
}

export const SetupView: React.FC<SetupViewProps> = ({
  settings,
  isTokenValid,
  isConnectingAuth,
  onSaveCustomClientId,
  onResetToEnvClientId,
  onConnectYouTube,
}) => {
  const [clientIdDraft, setClientIdDraft] = useState(
    settings.sqliteClientId || settings.googleClientId,
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    setClientIdDraft(settings.sqliteClientId || settings.googleClientId);
  }, [settings.sqliteClientId, settings.googleClientId]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveCustomClientId(clientIdDraft.trim());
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
    <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-4xl space-y-6">
      <div className="pb-5 border-b border-slate-200">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          YouTube OAuth & Session Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          TubeVault checks SQLite (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">app_settings</code>) first for a saved Client ID, then falls back to <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">VITE_GOOGLE_CLIENT_ID</code> from <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.env</code>.
        </p>
      </div>

      {/* Active Source Status */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Google OAuth 2.0 Web Client ID
            </h2>
          </div>

          <span className="text-xs font-medium text-slate-600">
            Active source:{' '}
            <strong className="text-slate-900">
              {settings.clientIdSource === 'sqlite'
                ? 'Saved in SQLite'
                : settings.clientIdSource === 'env'
                  ? 'Environment (.env)'
                  : 'Not configured'}
            </strong>
          </span>
        </div>

        {settings.envClientId && settings.clientIdSource === 'env' && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
            No custom Client ID is saved in SQLite, so TubeVault is using <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> from <code className="font-mono">.env</code>. Visitors can sign in right away.
          </div>
        )}

        <form onSubmit={handleSaveClientId} className="space-y-3">
          <label htmlFor="oauth-client-id" className="block text-xs font-medium text-slate-700">
            Client ID stored in SQLite (leave blank to use <code className="font-mono">.env</code> fallback)
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="oauth-client-id"
              type="text"
              value={clientIdDraft}
              onChange={(e) => setClientIdDraft(e.target.value)}
              placeholder="1234567890-abc123def456.apps.googleusercontent.com"
              className="flex-1 min-h-[44px] rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/30"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              {savedNotice ? 'Saved to SQLite' : 'Save to SQLite'}
            </button>
            {settings.envClientId && settings.clientIdSource === 'sqlite' && (
              <button
                type="button"
                onClick={onResetToEnvClientId}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear &amp; Use .env
              </button>
            )}
          </div>
        </form>

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
          <div className="text-xs text-slate-500">
            {isTokenValid
              ? 'YouTube OAuth session is active and cached securely.'
              : 'Test your connection below once a Client ID is active.'}
          </div>
          <GoogleSignInButton
            label={isTokenValid ? 'Re-authorize YouTube' : 'Sign in with Google'}
            loading={isConnectingAuth}
            disabled={!settings.googleClientId && !clientIdDraft.trim()}
            onClick={onConnectYouTube}
          />
        </div>
      </section>

      {/* Session Security, 7-day Testing Mode vs Production */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Session Persistence & Testing vs Production Mode
          </h2>
        </div>

        <ul className="space-y-2 text-sm text-slate-600 leading-relaxed list-disc list-inside">
          <li>
            <strong>Encrypted Token Cache in SQLite:</strong> Your OAuth access token is encrypted with AES-GCM (using a non-extractable browser key in IndexedDB) and stored in SQLite so closing or refreshing the tab keeps you signed in without re-authenticating.
          </li>
          <li>
            <strong>Why Google does not issue a browser Refresh Token:</strong> Pure static frontends cannot hide a <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">client_secret</code>, and Google blocks refresh-token grants without one. Instead, TubeVault automatically runs a silent token renewal before the 1-hour token expires and on page reload using your saved account email.
          </li>
          <li>
            <strong>7-Day Testing Mode vs Production:</strong> While your Google Cloud OAuth app is in <em>Testing</em> status, Google revokes grants every <strong>7 days</strong> and restricts logins to listed Test Users. Once you publish your OAuth consent screen to <strong>Production</strong> (and complete Google&apos;s YouTube scope verification), any user can sign in with their own channel without the 7-day reset.
          </li>
        </ul>
      </section>

      {/* Google Cloud Console Steps */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          For Site Owners: Creating Your OAuth Client ID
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
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
          >
            {copiedOrigin ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedOrigin ? 'Copied' : 'Copy Origin'}
          </button>
        </div>

        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700 leading-relaxed">
          <li>
            Open <strong>Google Cloud Console</strong>, create or select a project, and enable <strong>YouTube Data API v3</strong>.
          </li>
          <li>
            In <strong>Google Auth platform → Audience</strong>, add Test Users for testing—or publish to <strong>Production</strong> so anyone can sign in using your Client ID.
          </li>
          <li>
            In <strong>Clients → Create Client → Web application</strong>, add the origin above to <strong>Authorized JavaScript origins</strong>.
          </li>
          <li>
            Set <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">VITE_GOOGLE_CLIENT_ID</code> in <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">.env</code> when building (or paste it above for local browser storage).
          </li>
        </ol>
      </section>
    </div>
  );
};
