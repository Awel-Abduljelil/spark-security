import type { Request, Response, NextFunction } from "express";

export function requireCsrfHeader(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("X-Requested-With") !== "spark"
  )
    return res.status(403).json({ error: "Forbidden" });
  next();
}
