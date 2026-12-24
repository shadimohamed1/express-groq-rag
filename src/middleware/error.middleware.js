import { AppError } from "../utils/app-error.js";

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(err, _req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const message =
    err.data?.status?.error ||
    err.error?.error?.message ||
    err.message ||
    "Internal server error";

  if (status >= 500) {
    console.error(`[Error ${status}]`, err);
  }

  res.status(status).json({ error: message });
}
