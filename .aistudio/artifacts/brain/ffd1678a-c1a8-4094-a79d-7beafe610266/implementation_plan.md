# TubeVault — Automated Client-Side YouTube Backup Studio

TubeVault is a 100% frontend, static-hostable web application (built with Vite, React, and Tailwind CSS for GitHub Pages, Cloudflare Pages, or Vercel) that works like Google Photos backup for YouTube: it watches a chosen local video folder, tracks every video's upload state in an in-browser SQLite database, and automatically uploads new videos to your connected YouTube channel with configurable `Private`, `Unlisted`, or `Public` visibility.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All core architectural choices below incorporate your answers from the clarification step. Please review the browser-only OAuth and background constraints before proceeding.

- **YouTube Channel Connection (Confirmed: Fully Functional Client-Side OAuth)**: Uses Google Identity Services (GIS) directly in the browser to obtain client-side OAuth access tokens for the YouTube Data API v3 (`youtube` + `youtube.upload` + `youtube.readonly`). Because there is no backend server, you configure a Google Cloud OAuth Client ID (Web Application type) once in the app's connection settings—with an automatic origin copy helper for your GitHub Pages, Cloudflare, Vercel, or local URL.
- **SQLite Storage & Folder Detection (Confirmed: In-Browser SQLite + Auto Folder Sync)**: Runs real SQLite compiled to WebAssembly inside your browser, automatically persisted to IndexedDB across sessions and exportable/importable as a `.sqlite` database file. Uses the browser File System Access API to watch a selected local folder (with a drag-and-drop / multi-file picker fallback for browsers without folder-picker support).
- **Visual Aesthetic (Confirmed: Clean Light Studio)**: A crisp, daylight-first media library inspired by Google Photos and YouTube Studio—a 16:9 thumbnail grid with clean unboxed metadata, tabular counters, and an inline upload/privacy inspector.
- **Publishing Automation (Confirmed: Auto-Upload with Configured Default Privacy)**: Newly detected videos are hashed/fingerprinted, checked against both the local SQLite database and your synced YouTube channel uploads, and automatically queued and uploaded using your chosen default visibility (`Private`, `Unlisted`, or `Public`), with per-video privacy controls before or after upload.
- **Browser Background Limitation**: Without a backend server, browsers cannot run silent background uploads when all tabs and installed PWA windows are completely closed, and Google client-side OAuth access tokens expire after ~1 hour without a server refresh token. TubeVault mitigates this by running uploads in a dedicated pipeline with chunked resumable uploads (256 KB-aligned slices), Screen Wake Lock while uploading, PWA installability, and automatic silent token renewal attempts when permitted.

---

## 1. Overview & Core Concept

- **What It Does**: Connects directly from your browser to your YouTube channel and a local video directory. TubeVault builds a local SQLite catalog of every video file on disk and every existing upload fetched from your YouTube channel, detects un-uploaded videos automatically, uploads them via YouTube's resumable upload API, and lets you switch any video between `Private`, `Unlisted`, and `Public` at any time.
- **Target Audience / Persona**: Creators, educators, streamers, and everyday users who record videos locally and want hands-free, zero-server, privacy-preserving YouTube backup and library tracking hosted anywhere as static files.
- **Key Value**: Eliminates manual YouTube Studio uploads and duplicate-upload guesswork while keeping 100% of your files, SQLite history, and OAuth tokens on your own device with zero backend infrastructure or hosting costs.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Zero-State Onboarding & Connection**:
   - The user lands on the Clean Light Studio workspace showing a clear two-step setup bar at the top of the library: **1. Connect YouTube Channel** (OAuth Client ID + Google Sign-In) and **2. Select Local Video Folder** (or drop video files).
   - Once YouTube is connected, TubeVault immediately fetches the channel profile and existing uploaded videos from the channel's `uploads` playlist and records them into the local SQLite catalog so the user immediately sees what is already on YouTube.
2. **Automatic Folder Watching & Smart Deduplication**:
   - After selecting a folder, TubeVault scans video files (`.mp4`, `.mov`, `.mkv`, `.webm`, `.m4v`), generates an instant local video thumbnail frame and duration metadata in-browser, and computes a deterministic file fingerprint (`filename + byte size + lastModified + partial SHA-256`).
   - Matching against SQLite prevents duplicate uploads. Files already uploaded stay marked `Published`; newly added files appear immediately as `Queued` or begin uploading automatically when **Auto-Upload** is enabled.
3. **Resumable Background Upload & Live Progress**:
   - Each uploading video displays a crisp progress bar directly on its library card (percentage, bytes transferred, transfer speed, and pause/resume/retry actions).
   - Completed uploads immediately transition to `Published` with a direct YouTube link, live video ID, and an inline visibility selector (`Private` / `Unlisted` / `Public`) that updates YouTube via API call.
4. **Library Filtering, SQLite Inspector & Settings**:
   - Users filter the Photos-style grid by status (`All`, `Published`, `Queued / Uploading`, `Channel Only`, `Failed`) or visibility (`Private`, `Unlisted`, `Public`), search by title/filename, batch-edit privacy or trigger uploads, and inspect/export/import the underlying `.sqlite` file from a clean SQLite & Sync Drawer.

### Visual Identity & Theme

- **Aesthetic Direction**: Clean Light Studio — calm, sunlit Google Photos-inspired media grid paired with crisp SaaS control precision.
- **Color Palette & Mood (60-30-10 Discipline)**:
  - *60% Dominant Neutral Canvas*: Pure Studio White (`#FFFFFF`) and Soft Paper Canvas (`#F8FAFC`) with cool neutral slate inks (`#0F172A` primary text, `#475569` secondary text).
  - *30% Structural Surfaces*: Crisp 1px hairline borders (`#E2E8F0`), subtle elevated white toolbar/cards (`#FFFFFF`), and muted slate surface wells (`#F1F5F9`).
  - *10% High-Intent Accent & Semantic States*: Crimson Studio Red (`#DC2626`) reserved strictly for primary YouTube connect/upload actions and active progress indicators; Emerald (`#16A34A`) paired with explicit `"Published"` label/icon; Amber (`#D97706`) paired with `"Pending"` / `"Token Expiring"`; Slate (`#64748B`) for `"Private"` / `"Unlisted"`.
- **Typography & Hierarchy**:
  - *Display & Section Headings*: `Plus Jakarta Sans` (SemiBold 600 / Bold 700, `text-wrap: balance`, crisp 20px–28px workspace headers).
  - *UI & Body Copy*: `Public Sans` (Regular 400 / Medium 500, 13px–15px for high scannability across card titles and drawers).
  - *Tabular Telemetry & SQLite Data*: `JetBrains Mono` with `tabular-nums` for file sizes, upload percentages, durations, timestamps, and SQLite row inspector values.
- **Layout & Component Discipline**:
  - **3-Zone Top Bar Contract**: `[TubeVault wordmark]` — `[Library, Queue, SQLite Catalog, Setup]` — `[Primary CTA: Connect YouTube / Sync Folder]`.
  - **Sidebar / Rail + Photos-Style Grid**: Left workspace rail (`260px` desktop, collapsible drawer on mobile) showing Channel Connection summary, Watched Folder status, Default Privacy selector (`Private` / `Unlisted` / `Public`), Auto-Upload toggle, and PWA Install action; main canvas displaying a responsive 16:9 media grid (`4 columns` at 1440px, `3` at 1024px, `1–2` on mobile) with single-level card elevation and zero-pill unboxed metadata (`1080p · 42.8 MB · Private · Published`).
- **Interactive Feedback & Motion**:
  - Subtle 150ms–180ms `cubic-bezier(0.16, 1, 0.3, 1)` hover transitions on video cards, compositor-only (`transform`, `opacity`) drawer/modal transitions, skeleton loading rows during initial SQLite hydration, and non-blocking completion/error toasts.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: In-Browser SQLite (`sql.js` WASM) + IndexedDB Persistence**
  - *Chosen Approach*: Bundle `sql.js` WebAssembly directly in the static Vite build (`locateFile` pointing to relative `sql-wasm.wasm` so subpaths on GitHub Pages work), persist database binary snapshots to IndexedDB after every write, and provide one-click `.sqlite` export/import.
  - *Why*: Meets the strict requirement to track upload status in real SQLite with zero backend, survives browser refreshes, and lets users inspect or back up their actual SQLite database file anywhere.
  - *Alternatives Considered*: Plain `localStorage` or raw IndexedDB object stores (rejected because the user specifically requested SQLite tracking).
- **Decision 2: Pure Client-Side Google Identity Services (GIS) OAuth2**
  - *Chosen Approach*: Load Google's official client-side GIS script (`accounts.google.com/gsi/client`) with `initTokenClient` using the user's configured OAuth Client ID (stored in local settings or `VITE_GOOGLE_CLIENT_ID`), keeping the access token strictly in memory (with clear expiry countdown and one-click/silent re-auth).
  - *Why*: Works 100% client-side on GitHub Pages, Cloudflare Pages, and Vercel without exposing a client secret or requiring a backend OAuth callback server.
  - *Alternatives Considered*: Server-side OAuth refresh token flow (impossible without a backend); Firebase Auth popup (ties deployment to a fixed Firebase project rather than portable static hosting).
- **Decision 3: Resumable Chunked Upload + File System Access API**
  - *Chosen Approach*: Use `showDirectoryPicker()` to watch a local folder (persisting the directory handle in IndexedDB), compute a fast partial SHA-256 + metadata fingerprint, and upload via YouTube Data API v3 CORS resumable upload (`POST` session init -> `PUT` 4 MB chunks with `Content-Range`).
  - *Why*: Enables automatic Google Photos-style detection of newly saved videos, reliable large-file progress tracking, and recovery from transient network drops—all inside the browser.
  - *Alternatives Considered*: Single-shot multipart upload (fails on large videos and provides no chunk-level progress/resumability).
- **Decision 4: Static Hosting & PWA Readiness**
  - *Chosen Approach*: Configure Vite with relative base path support (`base: './'`), `vite-plugin-pwa` for installability and offline SQLite browsing, and `404.html` / static-host friendly client routing (hash/state-based views so zero server rewrite rules are required on GitHub Pages).
  - *Why*: Guarantees the compiled `dist/` bundle deploys cleanly to GitHub Pages, Cloudflare Pages, and Vercel without 404 errors or broken asset paths.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Browser Static Runtime (PWA)                     │
│                                                                         │
│  ┌──────────────────────┐       ┌────────────────────────────────────┐  │
│  │  Local File Watcher  │       │      YouTube OAuth & Sync Engine   │  │
│  │  (File System Access │       │      (GIS Token Client + CORS API) │  │
│  │   API + Drop Input)  │       └──────────────────┬─────────────────┘  │
│  └──────────┬───────────┘                          │                    │
│             │ File Handles & SHA-256 Fingerprints  │ Resumable Chunks & │
│             ▼                                      │ Channel Playlist   │
│  ┌─────────────────────────────────────────────────▼─────────────────┐  │
│  │                 React Workspace & Upload Orchestrator             │  │
│  │  • Deduplication Engine   • Auto-Upload Queue (Private/Unlisted/  │  │
│  │  • Video Frame Thumbnails   Public)       • Token Expiry Guard    │  │
│  └──────────────────────────┬────────────────────────┬───────────────┘  │
│                             │ SQL Queries / Writes   │ Binary Snapshot  │
│                             ▼                        ▼                  │
│  ┌──────────────────────────────┐     ┌──────────────────────────────┐  │
│  │   SQLite WASM Engine (sql.js)│────▶│  IndexedDB Persistence Layer │  │
│  │   • videos   • sync_settings │     │  • main.sqlite bytes         │  │
│  │   • sync_log • channel_cache │     │  • FileSystemDirectoryHandle │  │
│  └──────────────────────────────┘     └──────────────────────────────┘  │
└───────────────────────────────────────┬─────────────────────────────────┘
                                        │ HTTPS / CORS (Bearer Token)
                                        ▼
                       ┌─────────────────────────────────┐
                       │     Google / YouTube Data API   │
                       │  • channels.list                │
                       │  • playlistItems.list           │
                       │  • upload/youtube/v3/videos     │
                       │  • videos.update (privacy)      │
                       └─────────────────────────────────┘
```

### Data Model & State (SQLite Schema)

- **`videos` table**:
  - `id` (TEXT PRIMARY KEY), `fingerprint` (TEXT UNIQUE — deterministic file hash/size/mtime), `file_name` (TEXT), `file_size` (INTEGER), `last_modified` (INTEGER), `duration_sec` (REAL), `thumbnail_data_url` (TEXT), `title` (TEXT), `description` (TEXT), `privacy_status` (`private` | `unlisted` | `public`), `upload_status` (`local_new` | `queued` | `uploading` | `published` | `channel_only` | `failed`), `youtube_video_id` (TEXT), `youtube_url` (TEXT), `upload_session_uri` (TEXT), `bytes_uploaded` (INTEGER), `error_message` (TEXT), `created_at` (TEXT), `published_at` (TEXT).
- **`channel_profile` table**:
  - `channel_id` (TEXT PRIMARY KEY), `title` (TEXT), `handle` (TEXT), `avatar_url` (TEXT), `uploads_playlist_id` (TEXT), `last_synced_at` (TEXT).
- **`app_settings` table**:
  - `key` (TEXT PRIMARY KEY), `value` (TEXT) — stores `google_client_id`, `default_privacy` (`private` | `unlisted` | `public`), `auto_upload_enabled` (`true` | `false`), `poll_interval_sec` (`15` | `30` | `60`), `notify_on_complete` (`true` | `false`).
- **`sync_logs` table**:
  - `id` (INTEGER PRIMARY KEY AUTOINCREMENT), `event_type` (TEXT), `message` (TEXT), `video_id` (TEXT), `created_at` (TEXT).

### Interactive Component & State Mapping

- **Top Navigation Bar**: Switches active view (`Library`, `Upload Queue`, `SQLite Database`, `Setup Guide`) and exposes the primary contextual action (`Connect YouTube` when disconnected, `Scan Folder Now` when connected).
- **Left Control Rail**:
  - *YouTube Channel Card*: Displays connected channel avatar/name, token countdown badge/text, `Sync Channel Videos` button, and `Disconnect` action; or opens the Client ID + Google Sign-In flow when disconnected.
  - *Watched Folder Panel*: Allows picking a local folder via File System Access API (persisted in IndexedDB), re-authorizing permission on reload, toggling `Auto-Upload New Videos`, setting polling interval, and toggling Web Wake Lock / Desktop Notifications.
  - *Default Privacy Selector*: Segmented `Private | Unlisted | Public` control that updates `app_settings` in SQLite immediately and applies to all newly discovered videos.
- **Photos-Style Video Library Grid**:
  - Filter bar (search input, status filter tabs, privacy filter, sort order) + bulk-selection bar (Batch Upload Selected, Batch Change Privacy).
  - Each card renders a 16:9 video frame thumbnail, clean single-line title, unboxed metadata (`Size · Duration · Status`), interactive visibility dropdown (`Private` / `Unlisted` / `Public` calling `videos.update` for published videos or updating SQLite for queued videos), and upload/retry/pause controls with live chunk progress bar.
  - Clicking a card opens the **Video Inspector Drawer** to edit title, description, tags, privacy status, view YouTube link, or inspect its raw SQLite fingerprint.
- **SQLite Database Inspector View**:
  - Displays live row counts across tables, a searchable data table view of `videos` and `sync_logs`, a read-only SQL query runner (`SELECT ...`) for transparency, plus **Export `.sqlite` File**, **Import `.sqlite` File**, and **Reset Local Catalog** (with confirmation dialog).
- **Static Host & OAuth Setup Guide View**:
  - Auto-detects `window.location.origin`, provides a 1-click copy button for Authorized JavaScript Origins, explains how to create a free Google Cloud OAuth Client ID (with `YouTube Data API v3` enabled), and provides copy-ready deployment notes for GitHub Pages, Cloudflare Pages, and Vercel.
