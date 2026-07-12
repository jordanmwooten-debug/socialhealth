import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, profilesTable, referencePhotosTable } from "@workspace/db";
import {
  UpdateProfileBody,
  UpdateProfileResponse,
  GetProfileResponse,
  CreateReferencePhotoBody,
  CreateReferencePhotoResponse,
  ListReferencePhotosResponse,
  DeleteReferencePhotoParams,
} from "@workspace/api-zod";
import { getOrCreateProfile, toProfileResponse } from "../lib/profileService";

const router: IRouter = Router();

router.get("/profile", async (_req, res): Promise<void> => {
  const profile = await getOrCreateProfile();
  res.json(GetProfileResponse.parse(await toProfileResponse(profile)));
});

router.patch("/profile", async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const profile = await getOrCreateProfile();
  const [updated] = await db
    .update(profilesTable)
    .set({
      ...parsed.data,
      profileVersion: profile.profileVersion + 1,
    })
    .where(eq(profilesTable.id, profile.id))
    .returning();

  res.json(UpdateProfileResponse.parse(await toProfileResponse(updated)));
});

router.delete("/profile", async (_req, res): Promise<void> => {
  const profile = await getOrCreateProfile();
  await db.delete(profilesTable).where(eq(profilesTable.id, profile.id));
  res.sendStatus(204);
});

router.get("/profile/photos", async (_req, res): Promise<void> => {
  const profile = await getOrCreateProfile();
  const photos = await db
    .select()
    .from(referencePhotosTable)
    .where(eq(referencePhotosTable.profileId, profile.id))
    .orderBy(referencePhotosTable.createdAt);

  res.json(ListReferencePhotosResponse.parse(photos));
});

router.post("/profile/photos", async (req, res): Promise<void> => {
  const parsed = CreateReferencePhotoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const profile = await getOrCreateProfile();
  const [photo] = await db
    .insert(referencePhotosTable)
    .values({
      profileId: profile.id,
      objectPath: parsed.data.objectPath,
      label: parsed.data.label,
    })
    .returning();

  await db
    .update(profilesTable)
    .set({ profileVersion: profile.profileVersion + 1 })
    .where(eq(profilesTable.id, profile.id));

  res.status(201).json(CreateReferencePhotoResponse.parse(photo));
});

router.delete("/profile/photos/:id", async (req, res): Promise<void> => {
  const params = DeleteReferencePhotoParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [photo] = await db
    .delete(referencePhotosTable)
    .where(eq(referencePhotosTable.id, params.data.id))
    .returning();

  if (!photo) {
    res.status(404).json({ error: "Reference photo not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
