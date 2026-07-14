import { pgTable, text, serial, timestamp, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * One row per (identity, platform) OAuth connection to Meta's Graph API.
 * Social Intelligence AI has no sign-in UI of its own yet (see Task #15), so
 * a connection made before the visitor has a Clerk session is scoped to a
 * server-set anonymous session id (`sessionId`, a long-lived cookie).
 *
 * Once a Clerk session exists (e.g. carried over from another product on the
 * same domain, or once Task #15 adds real sign-in), connections are scoped by
 * `userId` instead -- see `socialConnectionsService.linkSessionToUser`, which
 * re-links a session's rows to the signed-in user's id the first time both
 * are seen together. `sessionId` is kept on user-scoped rows too, purely for
 * audit/debugging; only `userId` is used to look up an authenticated user's
 * connections.
 */
export const socialConnectionsTable = pgTable(
  "social_connections",
  {
    id: serial("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    userId: text("user_id"), // Clerk user id, once known; null for anonymous-only connections
    platform: text("platform").notNull(), // "instagram" | "facebook"
    status: text("status").notNull().default("connected"), // "connected" | "ineligible"
    ineligibleReason: text("ineligible_reason"),
    accessToken: text("access_token").notNull(),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    accountId: text("account_id"), // IG business account id, or FB Page id
    accountName: text("account_name"),
    pageId: text("page_id"), // the linked FB Page id backing an IG business account
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Partial: only enforced while a row is still anonymous (userId IS
    // NULL). Once `linkSessionToUser` sets userId, the row drops out of this
    // constraint, so a later anonymous upsert for the same session can't
    // collide with (and overwrite) an already-linked, user-owned row.
    uniqueIndex("uq_social_connections_session_platform")
      .on(t.sessionId, t.platform)
      .where(sql`${t.userId} is null`),
    // Postgres treats each NULL as distinct, so this only constrains rows
    // that have been linked to a real user; anonymous rows (userId null)
    // are unaffected.
    unique("uq_social_connections_user_platform").on(t.userId, t.platform),
  ],
);

export const insertSocialConnectionSchema = createInsertSchema(socialConnectionsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertSocialConnection = z.infer<typeof insertSocialConnectionSchema>;
export type SocialConnectionRow = typeof socialConnectionsTable.$inferSelect;
