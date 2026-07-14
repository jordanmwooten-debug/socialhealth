import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, socialConnectionsTable } from "@workspace/db";
import {
  getConnection,
  linkSessionToUser,
  listConnections,
  upsertConnection,
  type Identity,
} from "./socialConnectionsService";

/**
 * These tests hit the real database (see `@workspace/db`), scoped to
 * randomly generated session/user ids per test so runs never collide with
 * each other or with real data. Every row created is cleaned up afterwards.
 */

const createdSessionIds = new Set<string>();
const createdUserIds = new Set<string>();

function anonIdentity(): Identity {
  const sessionId = `test-session-${randomUUID()}`;
  createdSessionIds.add(sessionId);
  return { sessionId };
}

function userIdentity(sessionId: string, userId?: string): Identity {
  const uid = userId ?? `test-user-${randomUUID()}`;
  createdUserIds.add(uid);
  return { sessionId, userId: uid };
}

async function connectInstagram(identity: Identity, accountId: string) {
  return upsertConnection({
    identity,
    platform: "instagram",
    status: "connected",
    ineligibleReason: null,
    accessToken: `token-${accountId}`,
    tokenExpiresAt: null,
    accountId,
    accountName: `Account ${accountId}`,
    pageId: null,
  });
}

afterEach(async () => {
  for (const sessionId of createdSessionIds) {
    await db.delete(socialConnectionsTable).where(eq(socialConnectionsTable.sessionId, sessionId));
  }
  for (const userId of createdUserIds) {
    await db.delete(socialConnectionsTable).where(eq(socialConnectionsTable.userId, userId));
  }
  createdSessionIds.clear();
  createdUserIds.clear();
});

describe("socialConnectionsService identity scoping", () => {
  it("shows an anonymously-connected account to the user after they sign in", async () => {
    const anon = anonIdentity();
    await connectInstagram(anon, "ig-1");

    const signedIn = userIdentity(anon.sessionId);
    await linkSessionToUser(anon.sessionId, signedIn.userId!);

    const rows = await listConnections(signedIn);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.accountId).toBe("ig-1");
    expect(rows[0]!.userId).toBe(signedIn.userId);
  });

  it("stops surfacing a linked connection to a plain anonymous lookup on the same session", async () => {
    const anon = anonIdentity();
    await connectInstagram(anon, "ig-2");

    const userId = `test-user-${randomUUID()}`;
    createdUserIds.add(userId);
    await linkSessionToUser(anon.sessionId, userId);

    // A signed-out visitor (or different person) sharing this browser's
    // session cookie must not see the now-linked connection.
    const anonLookup = await getConnection({ sessionId: anon.sessionId }, "instagram");
    expect(anonLookup).toBeUndefined();

    const anonList = await listConnections({ sessionId: anon.sessionId });
    expect(anonList).toHaveLength(0);
  });

  it("does not collide with or overwrite the linked row when the same session connects anonymously again", async () => {
    const anon = anonIdentity();
    await connectInstagram(anon, "ig-original");

    const userId = `test-user-${randomUUID()}`;
    createdUserIds.add(userId);
    await linkSessionToUser(anon.sessionId, userId);

    // Same browser/session, now connecting again without a Clerk session
    // present on this particular request (e.g. auth check hasn't resolved
    // yet). This must not throw a unique-constraint violation, and must not
    // touch the already-linked row.
    await connectInstagram({ sessionId: anon.sessionId }, "ig-new-anon");

    const userRow = await getConnection({ sessionId: anon.sessionId, userId }, "instagram");
    expect(userRow?.accountId).toBe("ig-original");

    const anonRow = await getConnection({ sessionId: anon.sessionId }, "instagram");
    expect(anonRow?.accountId).toBe("ig-new-anon");
  });

  it("keeps the user's existing connection and drops the orphaned anonymous duplicate on link", async () => {
    const userId = `test-user-${randomUUID()}`;
    createdUserIds.add(userId);

    // User already connected Instagram from another device.
    await connectInstagram({ sessionId: `test-session-${randomUUID()}`, userId }, "ig-from-device-a");

    // Now they connect anonymously from a new browser/session before signing in there.
    const anon = anonIdentity();
    await connectInstagram(anon, "ig-from-new-session");

    await linkSessionToUser(anon.sessionId, userId);

    const rows = await db
      .select()
      .from(socialConnectionsTable)
      .where(and(eq(socialConnectionsTable.userId, userId), eq(socialConnectionsTable.platform, "instagram")));

    // Exactly one surviving row, and it's the user's original -- the
    // orphaned anonymous duplicate must be dropped, not the reverse.
    expect(rows).toHaveLength(1);
    expect(rows[0]!.accountId).toBe("ig-from-device-a");

    const anonLeftover = await getConnection({ sessionId: anon.sessionId }, "instagram");
    expect(anonLeftover).toBeUndefined();
  });
});
