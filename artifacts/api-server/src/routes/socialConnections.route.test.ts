import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { eq } from "drizzle-orm";
import { db, socialConnectionsTable } from "@workspace/db";

/**
 * These tests drive the real Express app -- cookie parsing, `ensureAnonSession`,
 * `optionalAuth`, the `linkSessionToUser` middleware, and router mount order --
 * through actual HTTP requests (via supertest), not just the service functions
 * in isolation. Only Clerk's own JWT verification and the Meta Graph API are
 * mocked, since both require live external services; everything else
 * (cookies, middleware order, identity scoping) runs for real.
 */

vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  // The test controls "who is signed in" per-request via the `x-test-user-id`
  // header rather than a real signed JWT -- Clerk's own verification isn't
  // what this suite is protecting against.
  getAuth: (req: { headers: Record<string, string | string[] | undefined> }) => {
    const header = req.headers["x-test-user-id"];
    const userId = Array.isArray(header) ? header[0] : header;
    return { userId: userId || null };
  },
}));

vi.mock("../lib/metaGraphService", async () => {
  const actual = await vi.importActual<typeof import("../lib/metaGraphService")>("../lib/metaGraphService");
  return {
    ...actual,
    getMetaAppStatus: () => ({ configured: true, message: "Meta app is configured." }),
    buildAuthorizeUrl: (_redirectUri: string, state: string) => `https://facebook.example/oauth?state=${state}`,
    exchangeCodeForToken: vi.fn(async () => "short-lived-token"),
    exchangeForLongLivedToken: vi.fn(async () => ({ accessToken: "long-lived-token", expiresAt: null })),
    resolveEligibleAccounts: vi.fn(async () => ({
      page: { id: "page-1", name: "Test Page" },
      igBusinessAccountId: "ig-biz-1",
    })),
    fetchInstagramPosts: vi.fn(async () => []),
    fetchFacebookPagePosts: vi.fn(async () => []),
  };
});

const { default: app } = await import("../app");

const createdSessionIds = new Set<string>();
const createdUserIds = new Set<string>();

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

/** Pulls the `sia_session` cookie value out of a supertest agent's jar via a throwaway request. */
function extractSessionCookie(setCookieHeader: string[] | undefined): string {
  const raw = (setCookieHeader ?? []).find((c) => c.startsWith("sia_session="));
  if (!raw) throw new Error("sia_session cookie was not set");
  return raw.split(";")[0]!.split("=")[1]!;
}

describe("social connections routes (end-to-end through Express)", () => {
  it("keeps an anonymous connection scoped to its session and away from other users, until its own owner signs in", async () => {
    // 1. Anonymous visitor connects Instagram through the real authorize -> callback route pair.
    const anon = request.agent(app);
    const authorizeRes = await anon.get("/api/social-connections/instagram/authorize").redirects(0);
    expect(authorizeRes.status).toBe(302);
    const sessionId = extractSessionCookie(authorizeRes.headers["set-cookie"] as unknown as string[]);
    createdSessionIds.add(sessionId);

    const state = new URL(authorizeRes.headers.location as string).searchParams.get("state")!;
    const callbackRes = await anon
      .get(`/api/social-connections/instagram/callback?code=test-code&state=${state}`)
      .redirects(0);
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.location).toContain("connected=instagram");

    const anonList = await anon.get("/api/social-connections");
    expect(anonList.status).toBe(200);
    expect(anonList.body).toHaveLength(1);
    expect(anonList.body[0]).toMatchObject({ platform: "instagram", accountId: "ig-biz-1" });

    // 2. A different visitor, on a different browser/session, signs in as a
    // different (or brand-new) Clerk user. Their read of /social-connections
    // must never surface the first visitor's anonymous connection.
    const userB = `test-user-b-${randomUUID()}`;
    createdUserIds.add(userB);
    const otherVisitor = request.agent(app);
    const otherVisitorList = await otherVisitor.get("/api/social-connections").set("x-test-user-id", userB);
    expect(otherVisitorList.status).toBe(200);
    expect(otherVisitorList.body).toHaveLength(0);

    // Sanity: userB's request didn't somehow claim or mutate the original
    // session's row either.
    const stillAnonOwned = await db
      .select()
      .from(socialConnectionsTable)
      .where(eq(socialConnectionsTable.sessionId, sessionId));
    expect(stillAnonOwned).toHaveLength(1);
    expect(stillAnonOwned[0]!.userId).toBeNull();

    // 3. The original visitor later signs in on that same browser/session as
    // themselves. Now (and only now) does the anonymous connection surface,
    // migrated to their account by the `linkSessionToUser` middleware.
    const userA = `test-user-a-${randomUUID()}`;
    createdUserIds.add(userA);
    const linkedList = await anon.get("/api/social-connections").set("x-test-user-id", userA);
    expect(linkedList.status).toBe(200);
    expect(linkedList.body).toHaveLength(1);
    expect(linkedList.body[0]).toMatchObject({ platform: "instagram", accountId: "ig-biz-1" });

    // Once linked, the row belongs to userA, not the raw session -- a later
    // anonymous-only request on the same cookie must not see it anymore.
    const anonAgainList = await anon.get("/api/social-connections");
    expect(anonAgainList.status).toBe(200);
    expect(anonAgainList.body).toHaveLength(0);

    // And userB (from step 2) still sees nothing after the real owner linked.
    const otherVisitorAfterLink = await otherVisitor.get("/api/social-connections").set("x-test-user-id", userB);
    expect(otherVisitorAfterLink.body).toHaveLength(0);
  });

  it("never leaks one user's connection into another user's read even when both hit the route directly", async () => {
    const userA = `test-user-a-${randomUUID()}`;
    const userB = `test-user-b-${randomUUID()}`;
    createdUserIds.add(userA);
    createdUserIds.add(userB);

    const agentA = request.agent(app);
    const authorizeRes = await agentA
      .get("/api/social-connections/facebook/authorize")
      .set("x-test-user-id", userA)
      .redirects(0);
    const sessionId = extractSessionCookie(authorizeRes.headers["set-cookie"] as unknown as string[]);
    createdSessionIds.add(sessionId);
    const state = new URL(authorizeRes.headers.location as string).searchParams.get("state")!;

    await agentA
      .get(`/api/social-connections/facebook/callback?code=test-code&state=${state}`)
      .set("x-test-user-id", userA)
      .redirects(0);

    const agentAList = await agentA.get("/api/social-connections").set("x-test-user-id", userA);
    expect(agentAList.body).toHaveLength(1);

    // userB, from a fresh session, must see nothing -- even though they hit
    // the exact same route through the exact same middleware chain.
    const agentB = request.agent(app);
    const agentBList = await agentB.get("/api/social-connections").set("x-test-user-id", userB);
    expect(agentBList.status).toBe(200);
    expect(agentBList.body).toHaveLength(0);
  });
});
