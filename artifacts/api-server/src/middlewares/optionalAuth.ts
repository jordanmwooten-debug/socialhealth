import type { NextFunction, Request, Response } from "express";
import { getAuth } from "@clerk/express";

/**
 * Attaches `req.userId` when a Clerk session is present, but never rejects
 * the request when it isn't -- unlike `requireAuth`. Used by routes that must
 * keep working for anonymous visitors (e.g. Social Intelligence AI, which has
 * no sign-in UI of its own yet) while still preferring a real user id when
 * one happens to be available (e.g. a Clerk session cookie shared with
 * another product on the same domain).
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const auth = getAuth(req);
  if (auth?.userId) {
    req.userId = auth.userId;
  }
  next();
}
