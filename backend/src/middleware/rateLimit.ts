import type { Request, Response, NextFunction } from "express";

export function createRateLimit(
  max: number,
  windowMs: number,
  key: (req: Request) => string = (req) => req.ip || "",
  message = "Too many attempts. Please try again later.",
) {
  const attempts = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const bucket = key(req);
    const now = Date.now();
    const recent = (attempts.get(bucket) || []).filter(
      (timestamp) => now - timestamp < windowMs,
    );
    if (recent.length >= max)
      return res.status(429).json({ error: message });
    recent.push(now);
    attempts.set(bucket, recent);
    if (attempts.size > 5000)
      for (const [id, timestamps] of attempts)
        if (!timestamps.some((timestamp) => now - timestamp < windowMs))
          attempts.delete(id);
    next();
  };
}
