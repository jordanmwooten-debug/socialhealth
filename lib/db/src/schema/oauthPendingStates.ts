import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Short-lived OAuth state tokens for the Meta (Instagram/Facebook) connect
 * flow. Stored in the database instead of an in-memory Map so a pending
 * connection attempt survives an API server restart/redeploy, and works
 * correctly across multiple server instances behind a load balancer.
 *
 * Rows are deleted as soon as they're consumed by the OAuth callback, and
 * `pruneExpiredOauthStates` opportunistically deletes anything past its
 * `expiresAt` (10 minutes after creation) so the table doesn't grow
 * unbounded from abandoned attempts.
 */
export const oauthPendingStatesTable = pgTable("oauth_pending_states", {
  state: text("state").primaryKey(),
  sessionId: text("session_id").notNull(),
  userId: text("user_id"), // Clerk user id, if known when the flow started
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type OauthPendingStateRow = typeof oauthPendingStatesTable.$inferSelect;
