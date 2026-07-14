import { and, eq, isNull, sql } from "drizzle-orm";
import { db, socialConnectionsTable, type SocialConnectionRow } from "@workspace/db";

export type Platform = "instagram" | "facebook";

/**
 * Identifies the caller for a social-connections lookup/write. `sessionId` is
 * always present (set by `ensureAnonSession`); `userId` is present once a
 * Clerk session is available (see `optionalAuth`). When `userId` is set, all
 * reads/writes are scoped to it instead of `sessionId` -- see module docs on
 * `socialConnectionsTable` for why.
 */
export type Identity = { sessionId: string; userId?: string };

function identityWhere(identity: Identity, platform: Platform) {
  // Once a row is linked to a user, it must never surface again for a plain
  // anonymous session lookup -- otherwise a signed-out visitor (or a
  // different person) sharing that browser's session cookie could see a
  // previous user's connected accounts.
  return identity.userId
    ? and(eq(socialConnectionsTable.userId, identity.userId), eq(socialConnectionsTable.platform, platform))
    : and(
        eq(socialConnectionsTable.sessionId, identity.sessionId),
        isNull(socialConnectionsTable.userId),
        eq(socialConnectionsTable.platform, platform),
      );
}

export async function getConnection(
  identity: Identity,
  platform: Platform,
): Promise<SocialConnectionRow | undefined> {
  const [row] = await db.select().from(socialConnectionsTable).where(identityWhere(identity, platform));
  return row;
}

export async function listConnections(identity: Identity): Promise<SocialConnectionRow[]> {
  return db
    .select()
    .from(socialConnectionsTable)
    .where(
      identity.userId
        ? eq(socialConnectionsTable.userId, identity.userId)
        : and(eq(socialConnectionsTable.sessionId, identity.sessionId), isNull(socialConnectionsTable.userId)),
    );
}

export async function upsertConnection(params: {
  identity: Identity;
  platform: Platform;
  status: "connected" | "ineligible";
  ineligibleReason: string | null;
  accessToken: string;
  tokenExpiresAt: Date | null;
  accountId: string | null;
  accountName: string | null;
  pageId: string | null;
}): Promise<SocialConnectionRow> {
  const { identity } = params;
  const [row] = await db
    .insert(socialConnectionsTable)
    .values({
      sessionId: identity.sessionId,
      userId: identity.userId ?? null,
      platform: params.platform,
      status: params.status,
      ineligibleReason: params.ineligibleReason,
      accessToken: params.accessToken,
      tokenExpiresAt: params.tokenExpiresAt,
      accountId: params.accountId,
      accountName: params.accountName,
      pageId: params.pageId,
    })
    .onConflictDoUpdate({
      // Conflict target must match the identity we're scoped to: once a user
      // is signed in, connecting again should update their existing
      // user-scoped row, not collide on (sessionId, platform).
      target: identity.userId
        ? [socialConnectionsTable.userId, socialConnectionsTable.platform]
        : [socialConnectionsTable.sessionId, socialConnectionsTable.platform],
      // The session-scoped unique index is partial (WHERE user_id IS NULL,
      // see schema); Postgres requires the same predicate repeated here to
      // pick it as the ON CONFLICT arbiter.
      targetWhere: identity.userId ? undefined : sql`${socialConnectionsTable.userId} is null`,
      set: {
        sessionId: identity.sessionId,
        userId: identity.userId ?? null,
        status: params.status,
        ineligibleReason: params.ineligibleReason,
        accessToken: params.accessToken,
        tokenExpiresAt: params.tokenExpiresAt,
        accountId: params.accountId,
        accountName: params.accountName,
        pageId: params.pageId,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row!;
}

export async function touchLastSynced(identity: Identity, platform: Platform): Promise<void> {
  await db
    .update(socialConnectionsTable)
    .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
    .where(identityWhere(identity, platform));
}

export async function deleteConnection(identity: Identity, platform: Platform): Promise<void> {
  await db.delete(socialConnectionsTable).where(identityWhere(identity, platform));
}

/**
 * Re-links a session's anonymous connections to a signed-in user the first
 * time both are seen together (called from `optionalAuth` downstream on every
 * request where a Clerk session is present). Idempotent and cheap: once a
 * session's rows are linked, `userId` is set and this becomes a no-op scan
 * that finds nothing left to migrate.
 *
 * If the user already has their own connection for a platform (e.g. they
 * connected Instagram from another device after signing in), the existing
 * user-scoped row wins and the orphaned anonymous row is dropped rather than
 * overwritten, so a stale/duplicate token never displaces a newer one.
 */
export async function linkSessionToUser(sessionId: string, userId: string): Promise<void> {
  const anonRows = await db
    .select()
    .from(socialConnectionsTable)
    .where(and(eq(socialConnectionsTable.sessionId, sessionId), isNull(socialConnectionsTable.userId)));
  if (anonRows.length === 0) return;

  for (const row of anonRows) {
    const [existing] = await db
      .select({ id: socialConnectionsTable.id })
      .from(socialConnectionsTable)
      .where(and(eq(socialConnectionsTable.userId, userId), eq(socialConnectionsTable.platform, row.platform)));

    if (existing) {
      await db.delete(socialConnectionsTable).where(eq(socialConnectionsTable.id, row.id));
    } else {
      await db
        .update(socialConnectionsTable)
        .set({ userId, updatedAt: new Date() })
        .where(eq(socialConnectionsTable.id, row.id));
    }
  }
}

/**
 * Refreshes a token when it's within 5 days of expiring (Meta long-lived
 * user tokens last ~60 days and have no dedicated refresh-token flow -- the
 * only way to "refresh" is re-exchanging the current token for a new one).
 */
export function needsRefresh(row: SocialConnectionRow): boolean {
  if (!row.tokenExpiresAt) return false;
  const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
  return row.tokenExpiresAt.getTime() - Date.now() < fiveDaysMs;
}
