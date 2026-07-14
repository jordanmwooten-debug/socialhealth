import { pgTable, text, serial, timestamp, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * One row per (anonymous session, platform) OAuth connection to Meta's Graph
 * API. Social Intelligence AI has no Clerk sign-in of its own (see Task #15),
 * so connections are scoped to a server-set anonymous session id (a long-lived
 * cookie) rather than a Clerk user id. When Clerk sign-in lands for this app,
 * `sessionId` rows can be migrated to a `userId` column.
 */
export const socialConnectionsTable = pgTable(
  "social_connections",
  {
    id: serial("id").primaryKey(),
    sessionId: text("session_id").notNull(),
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
  (t) => [unique("uq_social_connections_session_platform").on(t.sessionId, t.platform)],
);

export const insertSocialConnectionSchema = createInsertSchema(socialConnectionsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertSocialConnection = z.infer<typeof insertSocialConnectionSchema>;
export type SocialConnectionRow = typeof socialConnectionsTable.$inferSelect;
