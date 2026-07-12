import { eq, and, asc } from "drizzle-orm";
import { db, profilesTable, usersTable, usageEventsTable, type Profile } from "@workspace/db";

export class ProfileNotFoundError extends Error {}
export class LastProfileError extends Error {}
export class DuplicateProfileNameError extends Error {}

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

async function ensureUserRecord(userId: string): Promise<void> {
  await db.insert(usersTable).values({ id: userId }).onConflictDoNothing();
}

export async function listProfiles(userId: string): Promise<Profile[]> {
  return db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.userId, userId))
    .orderBy(asc(profilesTable.createdAt));
}

async function createProfileRow(userId: string, name?: string): Promise<Profile> {
  const [created] = await db
    .insert(profilesTable)
    .values({ userId, name: name?.trim() || "My Profile" })
    .returning();
  return created;
}

/**
 * Profile names only need to be unique within an account (they're shown in
 * a per-account switcher), so the check is scoped to `userId` rather than
 * global. Comparison is case-insensitive so "Mom" and "mom" still collide.
 */
async function assertUniqueProfileName(
  userId: string,
  name: string,
  excludeProfileId?: number,
): Promise<void> {
  const existing = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.userId, userId));

  const normalized = name.trim().toLowerCase();
  const collision = existing.find(
    (p) => p.id !== excludeProfileId && p.name.trim().toLowerCase() === normalized,
  );
  if (collision) {
    throw new DuplicateProfileNameError(`You already have a profile named "${name.trim()}"`);
  }
}

/**
 * Returns the account's active profile, auto-creating a first default
 * profile (and marking it active) if the account has none yet. This is the
 * per-account equivalent of the old single-implicit-demo-profile lazy
 * creation, now scoped to `userId`.
 */
export async function getOrCreateActiveProfile(userId: string): Promise<Profile> {
  await ensureUserRecord(userId);

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));

  if (user?.activeProfileId) {
    const [active] = await db
      .select()
      .from(profilesTable)
      .where(and(eq(profilesTable.id, user.activeProfileId), eq(profilesTable.userId, userId)));
    if (active) {
      return active;
    }
  }

  // No active profile set (or it was deleted) -- fall back to the account's
  // oldest existing profile, or create a fresh default one.
  const [existing] = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.userId, userId))
    .orderBy(asc(profilesTable.createdAt))
    .limit(1);

  const profile = existing ?? (await createProfileRow(userId));

  await db.update(usersTable).set({ activeProfileId: profile.id }).where(eq(usersTable.id, userId));

  return profile;
}

export async function getProfileForUser(userId: string, profileId: number): Promise<Profile> {
  const [profile] = await db
    .select()
    .from(profilesTable)
    .where(and(eq(profilesTable.id, profileId), eq(profilesTable.userId, userId)));

  if (!profile) {
    throw new ProfileNotFoundError("Profile not found");
  }
  return profile;
}

export async function createProfile(userId: string, name: string): Promise<Profile> {
  await ensureUserRecord(userId);
  await assertUniqueProfileName(userId, name);
  const profile = await createProfileRow(userId, name);

  // If this is the account's first profile, make it active immediately.
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!user?.activeProfileId) {
    await db.update(usersTable).set({ activeProfileId: profile.id }).where(eq(usersTable.id, userId));
  }

  return profile;
}

export async function updateProfile(
  userId: string,
  profileId: number,
  updates: Partial<Omit<Profile, "id" | "userId" | "createdAt" | "updatedAt" | "profileVersion">>,
): Promise<Profile> {
  const profile = await getProfileForUser(userId, profileId);

  if (updates.name != null) {
    await assertUniqueProfileName(userId, updates.name, profile.id);
  }

  const [updated] = await db
    .update(profilesTable)
    .set({
      ...updates,
      profileVersion: profile.profileVersion + 1,
    })
    .where(eq(profilesTable.id, profile.id))
    .returning();

  return updated;
}

/**
 * Deletes a profile (cascades to its reference photos, generations, and
 * usage events via FK). If the deleted profile was active, reassigns the
 * account's active profile to another remaining profile, or clears it so
 * the next access lazily creates a fresh default profile.
 */
export async function deleteProfile(userId: string, profileId: number): Promise<void> {
  const profile = await getProfileForUser(userId, profileId);

  await db.delete(profilesTable).where(eq(profilesTable.id, profile.id));

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (user?.activeProfileId === profile.id) {
    const [nextProfile] = await db
      .select()
      .from(profilesTable)
      .where(eq(profilesTable.userId, userId))
      .orderBy(asc(profilesTable.createdAt))
      .limit(1);

    await db
      .update(usersTable)
      .set({ activeProfileId: nextProfile?.id ?? null })
      .where(eq(usersTable.id, userId));
  }
}

export async function setActiveProfile(userId: string, profileId: number): Promise<Profile> {
  const profile = await getProfileForUser(userId, profileId);
  await ensureUserRecord(userId);
  await db.update(usersTable).set({ activeProfileId: profile.id }).where(eq(usersTable.id, userId));
  return profile;
}

export async function getActiveProfileId(userId: string): Promise<number> {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  return user?.activeProfileId ?? (await getOrCreateActiveProfile(userId)).id;
}

/**
 * Kept for usage analytics even though there is no daily generation limit --
 * lets us see generation volume over time without gating anything on it.
 */
export async function recordGenerationUsage(profileId: number): Promise<void> {
  await db.insert(usageEventsTable).values({
    profileId,
    eventType: "generation",
    eventDate: todayDateString(),
  });
}

export async function toProfileResponse(profile: Profile, activeProfileId: number) {
  return { ...profile, isActive: profile.id === activeProfileId };
}
