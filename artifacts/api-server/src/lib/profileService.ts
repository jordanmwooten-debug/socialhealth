import { db, profilesTable, usageEventsTable, type Profile } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";

export const DAILY_GENERATION_LIMIT = 10;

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

export async function getGenerationsToday(profileId: number): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usageEventsTable)
    .where(
      and(
        eq(usageEventsTable.profileId, profileId),
        eq(usageEventsTable.eventDate, todayDateString()),
        eq(usageEventsTable.eventType, "generation"),
      ),
    );

  return row?.count ?? 0;
}

export async function recordGenerationUsage(profileId: number): Promise<void> {
  await db.insert(usageEventsTable).values({
    profileId,
    eventType: "generation",
    eventDate: todayDateString(),
  });
}

export async function toProfileResponse(profile: Profile) {
  const generationsToday = await getGenerationsToday(profile.id);
  return {
    ...profile,
    generationsToday,
    dailyGenerationLimit: DAILY_GENERATION_LIMIT,
  };
}
