import type { ErrorRequestHandler } from "express";

type HttpError = Error & { status?: number };

export const errorHandler: ErrorRequestHandler = (
  error: HttpError,
  _req,
  res,
  _next,
) => {
  console.error(error);
  const status =
    typeof error.status === "number" && error.status < 500
      ? error.status
      : 500;
  res.status(status).json({
    error: status < 500 ? error.message : "Server error",
  });
};
