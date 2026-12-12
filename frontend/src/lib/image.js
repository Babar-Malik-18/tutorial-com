/**
 * Thumbnails made in the browser (M3-FE-1): frames from the chosen video, or an uploaded picture, are drawn onto a 16:9
 * canvas (centre-cropped) and saved as JPEG. Re-encoding also drops the photo's hidden metadata (camera, location).
 * Nothing here runs on the server; it needs a real browser (canvas and video), so callers check `canMakeThumbnails()`.
 */
export const THUMBNAIL_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const THUMBNAIL_UPLOAD_MAX_BYTES = 10 * 1024 * 1024; // the picture a Tutor picks; it is shrunk well below the server's 2 MB limit
const WIDTH = 1280;
const HEIGHT = 720;

export function canMakeThumbnails() {
  if (typeof document === "undefined" || typeof URL?.createObjectURL !== "function") return false;
  if (/jsdom/i.test(globalThis.navigator?.userAgent ?? "")) return false; // test DOM: no real canvas
  try {
    return Boolean(document.createElement("canvas").getContext?.("2d"));
  } catch {
    return false;
  }
}

/** Draws `source` (a video or image element) centre-cropped into width×height and returns a JPEG blob. */
function toBlob(source, sourceWidth, sourceHeight, width = WIDTH, height = HEIGHT, quality = 0.85) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image could not be created."))), "image/jpeg", quality));
}

/** Three frames from a video file, like YouTube's automatic choices (at 25%, 50% and 75% of its length). */
export function captureFrames(file, fractions = [0.25, 0.5, 0.75]) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const blobs = [];
    let index = 0;
    const timer = setTimeout(() => finish(new Error("The video took too long to read.")), 30000);
    function finish(error) {
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      if (error && blobs.length === 0) reject(error);
      else resolve(blobs);
    }
    const seekNext = () => {
      if (index >= fractions.length) return finish();
      video.currentTime = Math.max(0.1, video.duration * fractions[index]);
    };
    video.onloadeddata = () => (Number.isFinite(video.duration) && video.duration > 0 ? seekNext() : finish(new Error("The video's length could not be read.")));
    video.onseeked = async () => {
      try {
        blobs.push(await toBlob(video, video.videoWidth, video.videoHeight));
      } catch {
        /* skip a frame the browser cannot draw */
      }
      index += 1;
      seekNext();
    };
    video.onerror = () => finish(new Error("This browser cannot read frames from that video."));
    video.src = url;
  });
}

/** An uploaded picture, cropped to 16:9 and saved as JPEG (at most `width` pixels wide). */
export function imageToJpeg(file, width = WIDTH) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      toBlob(img, img.naturalWidth, img.naturalHeight, width, Math.round((width * 9) / 16))
        .then(resolve, reject)
        .finally(() => URL.revokeObjectURL(url));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That picture could not be opened. Use a JPG, PNG or WebP image."));
    };
    img.src = url;
  });
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(blob);
  });
}
