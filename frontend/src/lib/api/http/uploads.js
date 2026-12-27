import { ApiError } from "../errors";
import { parseVtt } from "@/lib/vtt";
import { BASE_URL, csrfToken, refreshSession, request } from "./remote";

/**
 * Video and subtitle files (M3-FE-1, M4-FE-1, M7-FE-4). Files are sent to the API, which stores them and checks them
 * (type, real format, size, length); playback streams from the API with range support, so seeking works.
 */
const failure = (xhr) => {
  let payload = {};
  try {
    payload = JSON.parse(xhr.responseText);
  } catch {
    /* not JSON */
  }
  return new ApiError(payload.error?.code ?? `HTTP_${xhr.status}`, payload.error?.message ?? "The upload failed.", payload.error?.details);
};

/** PUTs the raw file with progress. An expired sign-in is renewed once. */
function putFile(path, file, headers, onProgress, { contentType, retried = false } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `${BASE_URL}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", contentType ?? file.type);
    xhr.setRequestHeader("x-csrf-token", csrfToken());
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => reject(new ApiError("NETWORK", "The upload was interrupted. Check your connection and try again."));
    xhr.onload = async () => {
      if (xhr.status === 401 && !retried && (await refreshSession()).ok) return putFile(path, file, headers, onProgress, { contentType, retried: true }).then(resolve, reject);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          return resolve(JSON.parse(xhr.responseText).data);
        } catch {
          return reject(new ApiError("BAD_RESPONSE", "The server's answer could not be read."));
        }
      }
      return reject(failure(xhr));
    };
    xhr.send(file);
  });
}

/** The length of a video, read in the browser from its metadata. 0 when it cannot be read; the server records what it is told. */
export function measureDuration(file) {
  return new Promise((resolve) => {
    if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return resolve(0);
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let timer;
    const finish = (value) => {
      clearTimeout(timer);
      video.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(value);
    };
    timer = setTimeout(() => finish(0), 8000);
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? Math.round(video.duration) : 0);
    video.onerror = () => finish(0);
    video.src = url;
  });
}

export const httpUploads = {
  mock: false,
  async upload(file, { onProgress } = {}) {
    const durationSec = await measureDuration(file);
    return putFile("/uploads/video", file, { "x-file-name": encodeURIComponent(file.name), "x-duration-sec": String(durationSec) }, onProgress);
  },
  /** A thumbnail image (already a 16:9 JPEG made in the browser, see lib/image.js). */
  uploadThumbnail: (blob, name = "thumbnail.jpg") => putFile("/uploads/thumbnail", blob, { "x-file-name": encodeURIComponent(name) }, null, { contentType: blob.type || "image/jpeg" }),
  /** Where an item's thumbnail loads from: public for published catalog items, signed-in (/media) for drafts. Null when it has none. */
  thumbnailSrc(item) {
    if (!item) return null;
    if (item.thumbnail?.url) return item.thumbnail.url;
    const id = item.thumbnailId ?? item.thumbnail?.uploadId;
    if (!id) return null;
    return item.thumbnailId || item.status === "Published" ? `${BASE_URL}/thumbnails/${id}` : `${BASE_URL}/media/${id}`;
  },
  uploadSubtitle: (file, language, { onProgress } = {}) => putFile(`/uploads/subtitle?language=${encodeURIComponent(language)}`, file, { "x-file-name": encodeURIComponent(file.name) }, onProgress, { contentType: "text/vtt" }), // some systems report no type for .vtt files
  /** The Tutor's study notes for a video (M4-FE-5): PDF, TXT or Markdown. */
  uploadNotes: (file, { onProgress } = {}) => {
    const name = file.name.toLowerCase();
    const contentType = name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".md") ? "text/markdown" : "text/plain";
    return putFile("/uploads/notes", file, { "x-file-name": encodeURIComponent(file.name) }, onProgress, { contentType });
  },
  /** Machine-translates one of the Tutor's own subtitle tracks into another language; the result is a new track (M7-FE-3). */
  translateSubtitle: (uploadId, language) => request(`/uploads/subtitle/${encodeURIComponent(uploadId)}/translate`, { method: "POST", body: { language } }),
  /** Subtitles made from the video's speech by the language service (M7-FE-4). Runs in the background: start, then poll the job. */
  autoSubtitles: {
    available: async () => (await request("/uploads/subtitle/generate/status")).available,
    /** { available, configured }: configured but not available means the service is still starting (it sleeps when idle). */
    status: () => request("/uploads/subtitle/generate/status"),
    start: (videoUploadId, language = "auto") => request(`/uploads/video/${encodeURIComponent(videoUploadId)}/subtitles`, { method: "POST", body: { language } }),
    job: (jobId) => request(`/uploads/subtitle/jobs/${encodeURIComponent(jobId)}`),
  },
  /** The address a <video> element streams from. The browser sends the sign-in cookie; the API decides who may watch. */
  mediaUrl: (uploadId) => `${BASE_URL}/media/${uploadId}`,
  /** A subtitle file's cues. Throws when it cannot be read. */
  async readSubtitle(uploadId) {
    let res;
    try {
      res = await fetch(`${BASE_URL}/media/${uploadId}`, { credentials: "include" });
    } catch {
      throw new ApiError("NETWORK", "Could not reach the server.");
    }
    if (!res.ok) throw new ApiError(`HTTP_${res.status}`, "The subtitles could not be loaded.");
    const text = await res.text();
    return { text, cues: parseVtt(text) };
  },
  /**
   * A published item's subtitles in any platform language (M7-FE-1, M7-FE-3): the server translates the reviewed track once and
   * saves it, so this is quick for every later viewer. With `savedOnly` nothing is translated: null means not ready yet.
   */
  async autoCaptions(contentId, lessonId, language, { savedOnly = false } = {}) {
    const query = new URLSearchParams({ language, ...(lessonId ? { lessonId } : {}), ...(savedOnly ? { saved: "1" } : {}) });
    const { cues } = await request(`/captions/${encodeURIComponent(contentId)}?${query}`);
    return cues?.map((c, n) => ({ id: `c${n}`, ...c })) ?? null; // the player finds the current line by its id
  },
  /** The Tutor's study notes as a file (M4-FE-5). Fetched, not linked, so the sign-in cookie is sent the same way as for videos. */
  async readNotes(uploadId) {
    let res;
    try {
      res = await fetch(`${BASE_URL}/media/${encodeURIComponent(uploadId)}`, { credentials: "include" });
    } catch {
      throw new ApiError("NETWORK", "Could not reach the server.");
    }
    if (!res.ok) throw new ApiError(`HTTP_${res.status}`, res.status === 403 ? "Enroll to download these notes." : "The notes could not be downloaded.");
    return res.blob();
  },
};
