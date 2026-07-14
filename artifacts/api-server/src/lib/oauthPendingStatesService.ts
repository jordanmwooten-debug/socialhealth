import { randomUUID } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { db, oauthPendingStatesTable } from "@workspace/db";
import type { Identity } from "./socialConnectionsService";

const STATE_TTL_MS = 10 * 60 * 1000;

/**
 * Creates a new pending OAuth state token and persists it, so the
 * connect flow survives an API server restart/redeploy and works across
 * multiple server instances (see Task #23 -- this used to be an in-memory
 * Map, which lost pending attempts on any restart).
 */
export async function createPendingOauthState(identity: Identity): Promise<string> {
  const state = randomUUID();
  await db.insert(oauthPendingStatesTable).values({
    state,
    sessionId: identity.sessionId,
    userId: identity.userId ?? null,
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  });
  return state;
}

/**
 * Atomically consumes a pending state token: returns the identity that
 * started the flow (or `undefined` if the token is unknown/expired), and
 * deletes it either way so it can't be replayed.
 */
export async function consumePendingOauthState(state: string): Promise<Identity | undefined> {
  const [row] = await db.delete(oauthPendingStatesTable).where(eq(oauthPendingStatesTable.state, state)).returning();
  if (!row) return undefined;
  if (row.expiresAt.getTime() < Date.now()) return undefined;
  return { sessionId: row.sessionId, userId: row.userId ?? undefined };
}

/** Opportunistically clears out abandoned attempts so the table doesn't grow unbounded. */
export async function pruneExpiredOauthStates(): Promise<void> {
  await db.delete(oauthPendingStatesTable).where(lt(oauthPendingStatesTable.expiresAt, new Date()));
}
