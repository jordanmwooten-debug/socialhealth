import { db, profilesTable, usageEventsTable, type Profile } from "@workspace/db";

function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Aline has no login/auth in this MVP -- there is a single implicit demo
 * profile. This lazily creates row id=1 the first time anything touches it.
 */
export async function getOrCreateProfile(): Promise<Profile> {
  const [existing] = await db.select().from(profilesTable).limit(1);
  if (existing) {
    return existing;
  }

  const [created] = await db.insert(profilesTable).values({}).returning();
  return created;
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

export async function toProfileResponse(profile: Profile) {
  return profile;
}
