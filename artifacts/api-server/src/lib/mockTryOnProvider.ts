import { db, generationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

/**
 * Mock AI try-on provider.
 *
 * This MVP does not call a real image-generation model. Instead it "renders"
 * a try-on by returning the product's own image after a realistic delay, so
 * the demo is honest, free, and fast rather than pretending to be a finished
 * photoreal composite. The frontend is expected to label this clearly as a
 * preview/demo render. Swapping in a real provider later only requires
 * replacing the body of `runMockGeneration` with a real image-generation call
 * while keeping the same status transitions.
 */
export const MOCK_PROVIDER_ID = "mock-v1";

const PROCESSING_DELAY_MS = 1800;

export function runMockGeneration(generationId: number, resultImageUrl: string): void {
  setTimeout(() => {
    void (async () => {
      try {
        await db
          .update(generationsTable)
          .set({ status: "processing" })
          .where(eq(generationsTable.id, generationId));

        await db
          .update(generationsTable)
          .set({
            status: "completed",
            generatedImageUrl: resultImageUrl,
          })
          .where(eq(generationsTable.id, generationId));
      } catch {
        await db
          .update(generationsTable)
          .set({ status: "failed" })
          .where(eq(generationsTable.id, generationId));
      }
    })();
  }, PROCESSING_DELAY_MS);
}
