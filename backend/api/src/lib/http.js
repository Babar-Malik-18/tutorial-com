import { ApiError, badRequest } from "./errors.js";

/** Wraps an async handler so rejected promises reach the error handler (Express 5 does this too; kept explicit). */
export const handler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const ok = (res, data = null, status = 200, meta = undefined) => res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });

/**
 * Reads `?page=&limit=` (API convention, plan section 5). Invalid values fall back to the defaults, the limit is
 * capped, and a request with no query behaves as before: the first `defaultLimit` items.
 */
export function pageQuery(query, { defaultLimit = 50, maxLimit = 500 } = {}) {
  const int = (v, fallback) => (/^\d+$/.test(String(v ?? "")) && Number(v) > 0 ? Number(v) : fallback);
  const limit = Math.min(int(query?.limit, defaultLimit), maxLimit);
  const page = Math.min(int(query?.page, 1), 100_000);
  return { page, limit, skip: (page - 1) * limit };
}

/** Runs a find with pagination and returns `{ items, meta }`; `meta` is sent in the envelope next to `data`. */
export async function paginate(model, filter, sort, query, options) {
  const { page, limit, skip } = pageQuery(query, options);
  const [items, total] = await Promise.all([model.find(filter).sort(sort).skip(skip).limit(limit), model.countDocuments(filter)]);
  return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Validates a request body with a zod schema and reports field errors in the API envelope. */
export function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
  throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", fields);
}

export function notFound(_req, _res, next) {
  next(new ApiError(404, "NOT_FOUND", "That endpoint does not exist."));
}

/** Central error handler (ERR-01): no stack traces or internals reach the client. */
export function errorHandler(logger = console) {
  return (err, _req, res, _next) => {
    if (err instanceof ApiError) {
      return res.status(err.status).json({ success: false, error: { code: err.code, message: err.message, details: err.details } });
    }
    if (err?.type === "entity.parse.failed") return res.status(400).json({ success: false, error: { code: "BAD_JSON", message: "The request body is not valid JSON." } });
    if (err?.code === 11000) return res.status(409).json({ success: false, error: { code: "CONFLICT", message: "That record already exists." } });
    logger.error?.(err);
    return res.status(500).json({ success: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } });
  };
}
