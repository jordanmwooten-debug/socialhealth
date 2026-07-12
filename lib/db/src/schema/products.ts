import { pgTable, text, serial, doublePrecision, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const productsTable = pgTable("products", {
  id: serial("id").primaryKey(),
  retailerId: text("retailer_id").notNull(),
  retailerName: text("retailer_name").notNull(),
  productExternalId: text("product_external_id"),
  productName: text("product_name").notNull(),
  canonicalUrl: text("canonical_url").notNull(),
  price: doublePrecision("price"),
  currency: text("currency"),
  category: text("category"),
  selectedColor: text("selected_color"),
  description: text("description"),
  imageUrls: text("image_urls").array().notNull().default([]),
  source: text("source").notNull().default("auto"), // "auto" | "manual"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertProductSchema = createInsertSchema(productsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof productsTable.$inferSelect;
