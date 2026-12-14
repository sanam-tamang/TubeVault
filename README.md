# TubeVault

100% client-side YouTube auto-backup studio built with Vite, React, TypeScript, Tailwind CSS, and in-browser WebAssembly SQLite (`sql.js`). Watch a local video folder, track every upload in SQLite, and automatically publish new videos to your connected YouTube channel with configurable `Private`, `Unlisted`, or `Public` visibility—no backend server required.

## Features

- **In-Browser SQLite Catalog (`sql.js` + IndexedDB):** Tracks local video SHA-256 fingerprints, upload progress, YouTube video IDs, and sync logs directly in your browser. Includes `.sqlite` file export/import and a read-only SQL query inspector.
- **Automatic Local Folder Sync:** Uses the File System Access API to watch a chosen local folder on a configurable interval (plus drag-and-drop / multi-file picker fallback) and automatically skips videos already uploaded.
- **YouTube Channel Reconciliation:** Syncs your channel's existing uploads via YouTube Data API v3 so TubeVault knows what is already published on YouTube.
- **Resumable Chunked Uploads:** Uploads videos directly from the browser in 4 MB chunks with live progress, transfer speed, pause/retry support, and Screen Wake Lock while active.
- **Visibility & Metadata Control:** Set a default privacy level (`Private`, `Unlisted`, or `Public`) for auto-uploads, or update visibility, title, description, and tags per video or in batches.
- **PWA Support:** Installable as a standalone web app with offline browsing of your local SQLite catalog.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Database:** `sql.js` (WebAssembly SQLite) persisted to IndexedDB
- **Auth & Upload:** Google Identity Services (client-side OAuth2 token flow) + YouTube Data API v3 CORS resumable uploads
- **PWA:** `vite-plugin-pwa`

## Local Development

```bash
npm install
npm run dev
```

Build the static production bundle (`dist/`):

```bash
npm run build
```

## Google OAuth Setup

Because TubeVault has no backend, users authenticate directly with Google in the browser:

1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project and enable **YouTube Data API v3**.
2. Configure the **OAuth consent screen** (add your email as a Test User while in testing mode).
3. Create an **OAuth 2.0 Client ID** of type **Web application** and add your site origin (e.g., `http://localhost:3000`, `https://<username>.github.io`, `https://<app>.pages.dev`, or `https://<app>.vercel.app`) under **Authorized JavaScript origins**.
4. Paste the Client ID into the **Setup** tab in TubeVault (or set `VITE_GOOGLE_CLIENT_ID` at build time).

## Static Deployment

TubeVault builds with relative asset paths (`base: './'`) into `dist/`, making it deployable directly to GitHub Pages, Cloudflare Pages, or Vercel with zero server configuration.

## Browser Notes

- Persistent local folder watching (`showDirectoryPicker`) requires a Chromium-based browser (Chrome, Edge, Brave). Other browsers can use drag-and-drop or the file picker.
- Client-side OAuth access tokens expire after ~1 hour without a backend refresh token; TubeVault will prompt you to reconnect when the session expires and resumes chunked uploads cleanly.
