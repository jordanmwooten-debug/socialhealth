import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, referencePhotosTable, profilesTable } from "@workspace/db";
import {
  UpdateProfileBody,
  UpdateProfileResponse,
  GetProfileResponse,
  CreateReferencePhotoBody,
  CreateReferencePhotoResponse,
  ListReferencePhotosResponse,
  DeleteReferencePhotoParams,
} from "@workspace/api-zod";
import {
  getOrCreateActiveProfile,
  updateProfile,
  deleteProfile,
  toProfileResponse,
  getActiveProfileId,
} from "../lib/profileService";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

router.get("/profile", async (req, res): Promise<void> => {
  const profile = await getOrCreateActiveProfile(req.userId!);
  res.json(GetProfileResponse.parse(await toProfileResponse(profile, profile.id)));
});

router.patch("/profile", async (req, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const profile = await getOrCreateActiveProfile(req.userId!);
  const updated = await updateProfile(req.userId!, profile.id, parsed.data);

  res.json(UpdateProfileResponse.parse(await toProfileResponse(updated, updated.id)));
});

router.delete("/profile", async (req, res): Promise<void> => {
  const profile = await getOrCreateActiveProfile(req.userId!);
  await deleteProfile(req.userId!, profile.id);
  res.sendStatus(204);
});

router.get("/profile/photos", async (req, res): Promise<void> => {
  const profile = await getOrCreateActiveProfile(req.userId!);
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

  const profile = await getOrCreateActiveProfile(req.userId!);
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

  const activeProfileId = await getActiveProfileId(req.userId!);

  const [photo] = await db
    .delete(referencePhotosTable)
    .where(
      and(
        eq(referencePhotosTable.id, params.data.id),
        eq(referencePhotosTable.profileId, activeProfileId),
      ),
    )
    .returning();

  if (!photo) {
    res.status(404).json({ error: "Reference photo not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
