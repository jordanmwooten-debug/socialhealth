import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { eq, lt } from "drizzle-orm";
import { db, oauthPendingStatesTable } from "@workspace/db";
import { consumePendingOauthState, createPendingOauthState, pruneExpiredOauthStates } from "./oauthPendingStatesService";

/**
 * These tests hit the real database, scoped to randomly generated session
 * ids per test so runs never collide. Every row created is cleaned up
 * afterwards (consumption also deletes rows, but we clean up defensively in
 * case a test fails before consuming).
 */

const createdSessionIds = new Set<string>();

function sessionId(): string {
  const id = `test-session-${randomUUID()}`;
  createdSessionIds.add(id);
  return id;
}

afterEach(async () => {
  for (const id of createdSessionIds) {
    await db.delete(oauthPendingStatesTable).where(eq(oauthPendingStatesTable.sessionId, id));
  }
  createdSessionIds.clear();
});

describe("oauthPendingStatesService", () => {
  it("persists a pending state so it survives a fresh read (simulating a server restart)", async () => {
    const identity = { sessionId: sessionId(), userId: "user-1" };
    const state = await createPendingOauthState(identity);

    // Read it back independently of any in-process cache/Map -- this is the
    // scenario a restart couldn't have survived before this change.
    const [row] = await db.select().from(oauthPendingStatesTable).where(eq(oauthPendingStatesTable.state, state));
    expect(row).toBeDefined();
    expect(row!.sessionId).toBe(identity.sessionId);
    expect(row!.userId).toBe("user-1");

    const consumed = await consumePendingOauthState(state);
    expect(consumed).toEqual(identity);
  });

  it("returns undefined and does not throw for an unknown state token", async () => {
    const consumed = await consumePendingOauthState(`unknown-${randomUUID()}`);
    expect(consumed).toBeUndefined();
  });

  it("can only be consumed once (prevents replay)", async () => {
    const identity = { sessionId: sessionId() };
    const state = await createPendingOauthState(identity);

    const first = await consumePendingOauthState(state);
    expect(first).toEqual(identity);

    const second = await consumePendingOauthState(state);
    expect(second).toBeUndefined();
  });

  it("treats an expired state as consumed/invalid", async () => {
    const identity = { sessionId: sessionId() };
    const state = await createPendingOauthState(identity);
    // Force it into the past, as if 10+ minutes had elapsed.
    await db
      .update(oauthPendingStatesTable)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(oauthPendingStatesTable.state, state));

    const consumed = await consumePendingOauthState(state);
    expect(consumed).toBeUndefined();
  });

  it("prunes expired states without touching still-valid ones", async () => {
    const staleIdentity = { sessionId: sessionId() };
    const staleState = await createPendingOauthState(staleIdentity);
    await db
      .update(oauthPendingStatesTable)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(oauthPendingStatesTable.state, staleState));

    const freshIdentity = { sessionId: sessionId() };
    const freshState = await createPendingOauthState(freshIdentity);

    await pruneExpiredOauthStates();

    const [staleRow] = await db.select().from(oauthPendingStatesTable).where(eq(oauthPendingStatesTable.state, staleState));
    expect(staleRow).toBeUndefined();

    const [freshRow] = await db.select().from(oauthPendingStatesTable).where(eq(oauthPendingStatesTable.state, freshState));
    expect(freshRow).toBeDefined();
  });
});
