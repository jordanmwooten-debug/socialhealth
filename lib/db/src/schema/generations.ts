import { pgTable, text, serial, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { productsTable } from "./products";
import { referencePhotosTable } from "./referencePhotos";
import { profilesTable } from "./profiles";

export const generationsTable = pgTable("generations", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id")
    .notNull()
    .references(() => profilesTable.id, { onDelete: "cascade" }),
  productId: integer("product_id")
    .notNull()
    .references(() => productsTable.id, { onDelete: "cascade" }),
  referencePhotoId: integer("reference_photo_id").references(() => referencePhotosTable.id, {
    onDelete: "set null",
  }),
  originalImageUrl: text("original_image_url").notNull(),
  generatedImageUrl: text("generated_image_url"),
  providerId: text("provider_id").notNull().default("mock"),
  status: text("status").notNull().default("queued"), // queued | processing | completed | failed | cancelled
  errorMessage: text("error_message"),
  cached: boolean("cached").notNull().default(false),
  saved: boolean("saved").notNull().default(false),
  quality: text("quality").notNull().default("preview"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertGenerationSchema = createInsertSchema(generationsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertGeneration = z.infer<typeof insertGenerationSchema>;
export type Generation = typeof generationsTable.$inferSelect;
