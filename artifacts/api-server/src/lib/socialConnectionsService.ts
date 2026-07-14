import { and, eq } from "drizzle-orm";
import { db, socialConnectionsTable, type SocialConnectionRow } from "@workspace/db";

export type Platform = "instagram" | "facebook";

export async function getConnection(
  sessionId: string,
  platform: Platform,
): Promise<SocialConnectionRow | undefined> {
  const [row] = await db
    .select()
    .from(socialConnectionsTable)
    .where(
      and(
        eq(socialConnectionsTable.sessionId, sessionId),
        eq(socialConnectionsTable.platform, platform),
      ),
    );
  return row;
}

export async function listConnections(sessionId: string): Promise<SocialConnectionRow[]> {
  return db
    .select()
    .from(socialConnectionsTable)
    .where(eq(socialConnectionsTable.sessionId, sessionId));
}

export async function upsertConnection(params: {
  sessionId: string;
  platform: Platform;
  status: "connected" | "ineligible";
  ineligibleReason: string | null;
  accessToken: string;
  tokenExpiresAt: Date | null;
  accountId: string | null;
  accountName: string | null;
  pageId: string | null;
}): Promise<SocialConnectionRow> {
  const [row] = await db
    .insert(socialConnectionsTable)
    .values({
      sessionId: params.sessionId,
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
      target: [socialConnectionsTable.sessionId, socialConnectionsTable.platform],
      set: {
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

export async function touchLastSynced(sessionId: string, platform: Platform): Promise<void> {
  await db
    .update(socialConnectionsTable)
    .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(socialConnectionsTable.sessionId, sessionId),
        eq(socialConnectionsTable.platform, platform),
      ),
    );
}

export async function deleteConnection(sessionId: string, platform: Platform): Promise<void> {
  await db
    .delete(socialConnectionsTable)
    .where(
      and(
        eq(socialConnectionsTable.sessionId, sessionId),
        eq(socialConnectionsTable.platform, platform),
      ),
    );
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
