import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { generationsTable } from "./generations";
import { productsTable } from "./products";

/**
 * Join table letting a single generation reference multiple products/images
 * (an "outfit"), while `generationsTable.productId`/`originalImageUrl` keep
 * mirroring the first item for backward compatibility with existing
 * single-item consumers (cache dedupe lookups, feedback, etc).
 */
export const generationItemsTable = pgTable("generation_items", {
  id: serial("id").primaryKey(),
  generationId: integer("generation_id")
    .notNull()
    .references(() => generationsTable.id, { onDelete: "cascade" }),
  productId: integer("product_id")
    .notNull()
    .references(() => productsTable.id, { onDelete: "cascade" }),
  imageUrl: text("image_url").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertGenerationItemSchema = createInsertSchema(generationItemsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertGenerationItem = z.infer<typeof insertGenerationItemSchema>;
export type GenerationItem = typeof generationItemsTable.$inferSelect;
