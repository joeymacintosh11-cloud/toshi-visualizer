/** Reads duration from an audio file without a full decode, via metadata load. */
export function getAudioDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => resolve(audio.duration);
    audio.onerror = () => reject(new Error('Could not read audio metadata'));
    audio.src = url;
  });
}

export interface VideoMeta {
  duration: number;
  width: number;
  height: number;
}

/** Reads duration and intrinsic dimensions from a video file via metadata load. */
export function getVideoMeta(url: string): Promise<VideoMeta> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () =>
      resolve({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
    video.onerror = () => reject(new Error('Could not read video metadata'));
    video.src = url;
  });
}

/** Still-image backgrounds are recognized by MIME type, falling back to extension when the OS doesn't supply one. */
export function isImageFile(file: File): boolean {
  if (file.type) return file.type.startsWith('image/');
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

/** Fully decodes an image file so it can be drawn to a canvas immediately. */
export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

// Largest canvas side that is safe across browsers.
const MAX_CANVAS_SIDE = 16384;

/**
 * Bakes an image into a canvas just large enough to cover the target frame,
 * so a 40MP+ photo isn't resampled from full resolution on every frame.
 * Never upscales.
 */
export function rasterizeImage(image: HTMLImageElement, targetW: number, targetH: number): HTMLCanvasElement {
  const { naturalWidth: w, naturalHeight: h } = image;
  const scale = Math.min(1, Math.max(targetW / w, targetH / h), MAX_CANVAS_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
