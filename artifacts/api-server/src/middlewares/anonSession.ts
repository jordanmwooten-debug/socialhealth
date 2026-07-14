import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

const COOKIE_NAME = "sia_session";
const MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000; // ~400 days, the practical browser cap

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Anonymous, cookie-based session id for frontends with no Clerk session (e.g. Social Intelligence AI). */
      socialSessionId?: string;
    }
  }
}

/**
 * Ensures every request has a stable anonymous session id, stored in a
 * long-lived first-party cookie. Social Intelligence AI has no Clerk sign-in
 * of its own (see Task #15), so Instagram/Facebook connections are scoped to
 * this id rather than a Clerk user id. Requires `cookie-parser` to be mounted
 * upstream in `app.ts`.
 */
export function ensureAnonSession(req: Request, res: Response, next: NextFunction): void {
  const existing = req.cookies?.[COOKIE_NAME];
  if (typeof existing === "string" && existing.length > 0) {
    req.socialSessionId = existing;
    next();
    return;
  }

  const sessionId = randomUUID();
  req.socialSessionId = sessionId;
  res.cookie(COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_MS,
    path: "/",
  });
  next();
}
