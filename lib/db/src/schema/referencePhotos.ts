import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { profilesTable } from "./profiles";

export const referencePhotosTable = pgTable("reference_photos", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => profilesTable.id, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertReferencePhotoSchema = createInsertSchema(referencePhotosTable).omit({
  id: true,
  createdAt: true,
});
export type InsertReferencePhoto = z.infer<typeof insertReferencePhotoSchema>;
export type ReferencePhoto = typeof referencePhotosTable.$inferSelect;
