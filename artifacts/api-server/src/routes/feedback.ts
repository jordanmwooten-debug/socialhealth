import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, feedbackTable, generationsTable } from "@workspace/db";
import { CreateFeedbackBody, CreateFeedbackResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/feedback", async (req, res): Promise<void> => {
  const parsed = CreateFeedbackBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [generation] = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.id, parsed.data.generationId));

  if (!generation) {
    res.status(400).json({ error: "Generation not found" });
    return;
  }

  const [feedback] = await db
    .insert(feedbackTable)
    .values({
      generationId: parsed.data.generationId,
      category: parsed.data.category,
      comment: parsed.data.comment ?? null,
    })
    .returning();

  res.status(201).json(CreateFeedbackResponse.parse(feedback));
});

export default router;
