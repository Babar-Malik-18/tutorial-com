/** Error with a stable code. Responses use the envelope { success, data, error: { code, message } } (DOC-24b). */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code, message, details) => new ApiError(400, code, message, details);
export const unauthorized = (message = "Sign in to continue.") => new ApiError(401, "UNAUTHENTICATED", message);
export const forbidden = (message = "You do not have access to this.") => new ApiError(403, "FORBIDDEN", message);
