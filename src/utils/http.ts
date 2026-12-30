/**
 * Shared HTTP helpers.
 *
 * Every response has the same shape:
 *   success → { success: true, data }
 *   failure → { success: false, message }
 */

export interface SuccessBody<T> {
  success: true;
  data: T;
}

export interface ErrorBody {
  success: false;
  message: string;
}

export const ok = <T>(data: T): SuccessBody<T> => ({ success: true, data });

export const fail = (message: string): ErrorBody => ({ success: false, message });

/** Throw this from any route or middleware to send a specific status code. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "HttpError";
  }

  static badRequest(message = "Bad request") {
    return new HttpError(400, message);
  }

  static unauthorized(message = "Authentication required") {
    return new HttpError(401, message);
  }

  static forbidden(message = "Not allowed") {
    return new HttpError(403, message);
  }

  static notFound(message = "Route not found") {
    return new HttpError(404, message);
  }

  static conflict(message: string) {
    return new HttpError(409, message);
  }

  static tooMany(message = "That was a lot at once. Wait a minute and try again.") {
    return new HttpError(429, message);
  }

  /** Something this server depends on is down. Trying again later can work. */
  static unavailable(message = "This is not available right now. Try again in a moment.") {
    return new HttpError(503, message);
  }
}
