const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mov',
  '.mkv',
  '.webm',
  '.m4v',
  '.avi',
  '.mpeg',
  '.mpg',
  '.3gp',
  '.wmv',
]);

export function isSupportedVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith('video/')) {
    return true;
  }
  const lower = file.name.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return VIDEO_EXTENSIONS.has(lower.slice(dotIdx));
}

export function cleanTitleFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || fileName;
}

export async function computeFileFingerprint(file: File): Promise<string> {
  const SLICE_SIZE = 65536;
  const headBlob = file.slice(0, Math.min(SLICE_SIZE, file.size));
  const tailStart = Math.max(0, file.size - SLICE_SIZE);
  const tailBlob = file.slice(tailStart, file.size);

  const [headBuf, tailBuf] = await Promise.all([
    headBlob.arrayBuffer(),
    tailBlob.arrayBuffer(),
  ]);

  const meta = new TextEncoder().encode(`${file.name}|${file.size}|${file.lastModified}|`);
  const combined = new Uint8Array(meta.length + headBuf.byteLength + tailBuf.byteLength);
  combined.set(meta, 0);
  combined.set(new Uint8Array(headBuf), meta.length);
  combined.set(new Uint8Array(tailBuf), meta.length + headBuf.byteLength);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', combined);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback FNV-1a hash if subtle crypto is unavailable in insecure contexts
  let hash = 2166136261;
  for (let i = 0; i < combined.length; i++) {
    hash ^= combined[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}-${file.size}-${file.lastModified}`;
}

export async function extractVideoMetadata(
  file: File,
): Promise<{durationSec: number; thumbnailDataUrl: string}> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (durationSec: number, thumbnailDataUrl: string) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
      resolve({durationSec, thumbnailDataUrl});
    };

    const timeout = window.setTimeout(() => {
      finish(Number.isFinite(video.duration) ? video.duration : 0, '');
    }, 4500);

    video.onloadeddata = () => {
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 1.5
          ? Math.min(1.5, video.duration * 0.15)
          : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timeout);
        finish(Number.isFinite(video.duration) ? video.duration : 0, '');
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const canvas = document.createElement('canvas');
        const targetW = 320;
        const targetH = 180;
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx && video.videoWidth > 0 && video.videoHeight > 0) {
          const scale = Math.max(targetW / video.videoWidth, targetH / video.videoHeight);
          const drawW = video.videoWidth * scale;
          const drawH = video.videoHeight * scale;
          const dx = (targetW - drawW) / 2;
          const dy = (targetH - drawH) / 2;
          ctx.drawImage(video, dx, dy, drawW, drawH);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          finish(durationSec, dataUrl);
          return;
        }
      } catch {
        // Ignore tainted canvas errors
      }
      finish(durationSec, '');
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish(0, '');
    };

    video.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function parseIsoDuration(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.round((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
