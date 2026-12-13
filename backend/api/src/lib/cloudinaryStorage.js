import { createWriteStream } from "node:fs";
import { mkdtemp, open, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough, Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import cloudinaryPackage from "cloudinary";
import { ApiError } from "./errors.js";

/**
 * Cloudinary file storage (SI-06, D11): the same interface as the local disk storage in storage.js, so nothing else changes.
 * Files are stored as *authenticated* assets: they have no public URL. The API still streams every file itself after its own
 * access checks (enrollment, ownership), and fetches from Cloudinary with short signed URLs that never reach the browser.
 * Videos are "video" assets and thumbnails "image" assets (public id without the extension); subtitles are "raw" assets (public id with ".vtt").
 */
const { v2: cloudinary } = cloudinaryPackage;
const KEY = /^[a-f0-9-]{36}\.(mp4|webm|vtt|jpg|png|webp|notes)$/;
const CHUNK_BYTES = 20 * 1024 * 1024; // chunked upload: large videos go up in 20 MB parts
const HEAD_BYTES = 64;
const CACHE_LIMIT = 500;

/** A small map that forgets its oldest entries, for sizes and file headers already known. */
function boundedMap(limit) {
  const map = new Map();
  return {
    get: (k) => map.get(k),
    set(k, v) {
      map.delete(k);
      map.set(k, v);
      if (map.size > limit) map.delete(map.keys().next().value);
    },
    delete: (k) => map.delete(k),
  };
}

export function createCloudinaryStorage({ cloudName, apiKey, apiSecret, folder = "tutorial-com", fetchImpl = fetch }) {
  const credentials = { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret };
  const sizes = boundedMap(CACHE_LIMIT);
  const heads = boundedMap(CACHE_LIMIT);

  const assetOf = (key) => {
    if (!KEY.test(key)) throw new Error("Invalid storage key");
    const ext = key.slice(key.lastIndexOf(".") + 1);
    if (ext === "vtt" || ext === "notes") return { resource_type: "raw", public_id: `${folder}/${key}` };
    return { resource_type: ["jpg", "png", "webp"].includes(ext) ? "image" : "video", public_id: `${folder}/${key.slice(0, -(ext.length + 1))}`, format: ext };
  };
  /** A signed delivery URL for the stored original. It is used only server-side. */
  const urlOf = (key) => {
    const { public_id, ...rest } = assetOf(key);
    return cloudinary.url(public_id, { ...rest, ...credentials, type: "authenticated", sign_url: true, secure: true, urlAnalytics: false });
  };
  /** Cloudinary's error, without its details (they can include account information), as an API error. */
  const storageError = (error) => {
    const message = String(error?.message ?? "");
    if (/too large|file size/i.test(message)) return new ApiError(413, "FILE_TOO_LARGE", "That file is larger than the allowed size.");
    if (error?.http_code === 400) return new ApiError(400, "INVALID_FILE", "That file could not be stored. Check that it is a valid video, subtitle or image file.");
    return new ApiError(502, "STORAGE_UNAVAILABLE", "File storage is not available right now. Try again later.");
  };
  const uploadFile = (file, options) =>
    new Promise((resolve, reject) => {
      cloudinary.uploader.upload_large(file, { ...options, ...credentials, chunk_size: CHUNK_BYTES }, (error, result) => (error || result?.error ? reject(error ?? result.error) : resolve(result)));
    });
  const request = async (key, init = {}) => {
    const res = await fetchImpl(urlOf(key), init);
    if (res.status === 404) throw new ApiError(404, "NOT_FOUND", "That file is not available.");
    if (!res.ok) throw new ApiError(502, "STORAGE_UNAVAILABLE", "File storage is not available right now. Try again later.");
    return res;
  };

  return {
    kind: "cloudinary",
    /** Writes `readable` to a temporary file (stopping with 413 past `maxBytes`), uploads it, and returns its size. */
    async save(key, readable, { maxBytes }) {
      const { public_id, resource_type } = assetOf(key);
      const dir = await mkdtemp(path.join(os.tmpdir(), "tcom-upload-"));
      const file = path.join(dir, key);
      let bytes = 0;
      const limit = new Transform({
        transform(chunk, _enc, done) {
          bytes += chunk.length;
          if (bytes > maxBytes) return done(new ApiError(413, "FILE_TOO_LARGE", "That file is larger than the allowed size."));
          return done(null, chunk);
        },
      });
      try {
        await pipeline(readable, limit, createWriteStream(file));
        const handle = await open(file, "r");
        try {
          const buffer = Buffer.alloc(HEAD_BYTES);
          const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0);
          heads.set(key, buffer.subarray(0, bytesRead));
        } finally {
          await handle.close();
        }
        try {
          await uploadFile(file, { public_id, resource_type, type: "authenticated", overwrite: false, filename: key });
        } catch (error) {
          heads.delete(key);
          throw storageError(error);
        }
        sizes.set(key, bytes);
        return bytes;
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
    /** The first `length` bytes, for checking the file's real format. */
    async head(key, length) {
      const known = heads.get(key);
      if (known && known.length >= length) return known.subarray(0, length);
      const res = await request(key, { headers: { Range: `bytes=0-${length - 1}` } });
      return Buffer.from(await res.arrayBuffer()).subarray(0, length);
    },
    async size(key) {
      const known = sizes.get(key);
      if (known !== undefined) return known;
      const res = await request(key, { method: "HEAD" });
      const size = Number(res.headers.get("content-length"));
      if (!Number.isFinite(size)) throw new ApiError(502, "STORAGE_UNAVAILABLE", "File storage is not available right now. Try again later.");
      sizes.set(key, size);
      return size;
    },
    /** A stream of the file (or of `range`, inclusive), like fs.createReadStream. Destroying it cancels the download. */
    read(key, range) {
      const out = new PassThrough();
      const controller = new AbortController();
      out.on("close", () => controller.abort());
      const headers = range ? { Range: `bytes=${range.start ?? 0}-${range.end ?? ""}` } : {};
      request(key, { headers, signal: controller.signal })
        .then((res) => {
          if (range && (range.start ?? 0) > 0 && res.status !== 206) throw new ApiError(502, "STORAGE_UNAVAILABLE", "File storage did not return the requested part.");
          const body = Readable.fromWeb(res.body);
          body.on("error", (error) => out.destroy(error));
          body.pipe(out);
        })
        .catch((error) => out.destroy(error));
      return out;
    },
    async remove(key) {
      const { public_id, resource_type } = assetOf(key);
      sizes.delete(key);
      heads.delete(key);
      try {
        await cloudinary.uploader.destroy(public_id, { ...credentials, resource_type, type: "authenticated", invalidate: true });
      } catch {
        // Removing is best effort: a missing asset is already gone.
      }
    },
  };
}
