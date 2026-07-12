import { Router, type IRouter } from "express";
import {
  ListProfilesResponse,
  CreateProfileBody,
  CreateProfileResponse,
  UpdateProfileByIdParams,
  UpdateProfileByIdBody,
  UpdateProfileByIdResponse,
  DeleteProfileByIdParams,
  ActivateProfileParams,
  ActivateProfileResponse,
} from "@workspace/api-zod";
import {
  listProfiles,
  createProfile,
  updateProfile,
  deleteProfile,
  setActiveProfile,
  getActiveProfileId,
  toProfileResponse,
  ProfileNotFoundError,
  DuplicateProfileNameError,
} from "../lib/profileService";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

router.get("/profiles", async (req, res): Promise<void> => {
  const [profiles, activeProfileId] = await Promise.all([
    listProfiles(req.userId!),
    getActiveProfileId(req.userId!),
  ]);

  res.json(
    ListProfilesResponse.parse(
      await Promise.all(profiles.map((profile) => toProfileResponse(profile, activeProfileId))),
    ),
  );
});

router.post("/profiles", async (req, res): Promise<void> => {
  const parsed = CreateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const profile = await createProfile(req.userId!, parsed.data.name);
    const activeProfileId = await getActiveProfileId(req.userId!);

    res.status(201).json(CreateProfileResponse.parse(await toProfileResponse(profile, activeProfileId)));
  } catch (error) {
    if (error instanceof DuplicateProfileNameError) {
      res.status(409).json({ error: error.message, code: "duplicate_name" });
      return;
    }
    throw error;
  }
});

router.patch("/profiles/:id", async (req, res): Promise<void> => {
  const params = UpdateProfileByIdParams.safeParse(req.params);
  const body = UpdateProfileByIdBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: (params.error ?? body.error)!.message });
    return;
  }

  try {
    const updated = await updateProfile(req.userId!, params.data.id, body.data);
    const activeProfileId = await getActiveProfileId(req.userId!);
    res.json(UpdateProfileByIdResponse.parse(await toProfileResponse(updated, activeProfileId)));
  } catch (error) {
    if (error instanceof ProfileNotFoundError) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    if (error instanceof DuplicateProfileNameError) {
      res.status(409).json({ error: error.message, code: "duplicate_name" });
      return;
    }
    throw error;
  }
});

router.delete("/profiles/:id", async (req, res): Promise<void> => {
  const params = DeleteProfileByIdParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    await deleteProfile(req.userId!, params.data.id);
    res.sendStatus(204);
  } catch (error) {
    if (error instanceof ProfileNotFoundError) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    throw error;
  }
});

router.post("/profiles/:id/activate", async (req, res): Promise<void> => {
  const params = ActivateProfileParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const profile = await setActiveProfile(req.userId!, params.data.id);
    res.json(ActivateProfileResponse.parse(await toProfileResponse(profile, profile.id)));
  } catch (error) {
    if (error instanceof ProfileNotFoundError) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }
    throw error;
  }
});

export default router;
