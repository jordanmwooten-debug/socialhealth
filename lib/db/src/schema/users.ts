import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * One row per Clerk account (JIT-provisioned on first request). Tracks which
 * of the account's profiles is currently "active" -- the profile that all
 * profile-scoped endpoints (photos, generations, looks, history) implicitly
 * operate on. Not FK-constrained to profiles.id to avoid a circular
 * table-creation dependency; ownership/existence is checked in application
 * code (see profileService.ts).
 */
export const usersTable = pgTable("users", {
  id: text("id").primaryKey(), // Clerk user id
  activeProfileId: integer("active_profile_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({
  createdAt: true,
  updatedAt: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
