import { ApiError, badRequest } from "./errors.js";

/** Wraps an async handler so rejected promises reach the error handler (Express 5 does this too; kept explicit). */
export const handler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const ok = (res, data = null, status = 200) => res.status(status).json({ success: true, data });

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
