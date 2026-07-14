import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import {
  GetSocialConnectionsStatusResponse,
  ListSocialConnectionsResponse,
  SyncSocialConnectionResponse,
} from "@workspace/api-zod";
import { ensureAnonSession } from "../middlewares/anonSession";
import { optionalAuth } from "../middlewares/optionalAuth";
import { logger } from "../lib/logger";
import {
  buildAuthorizeUrl,
  exchangeCodeForToken,
  exchangeForLongLivedToken,
  fetchFacebookPagePosts,
  fetchInstagramPosts,
  getMetaAppStatus,
  MetaGraphError,
  resolveEligibleAccounts,
  type GraphRow,
} from "../lib/metaGraphService";
import {
  deleteConnection,
  getConnection,
  linkSessionToUser,
  listConnections,
  needsRefresh,
  touchLastSynced,
  upsertConnection,
  type Identity,
  type Platform,
} from "../lib/socialConnectionsService";

const router: IRouter = Router();

// This app (Social Intelligence AI) has no sign-in UI of its own yet (Task
// #15), so these routes can't use `requireAuth` -- they must keep working for
// anonymous visitors. They scope by an anonymous session cookie, but prefer a
// real Clerk user id when one is available (`optionalAuth`, non-blocking),
// migrating that session's connections to the user the first time both are
// seen together. These routers must stay mounted before the
// profile/products/generations/feedback routers, whose blanket
// `router.use(requireAuth)` would otherwise 401 these requests before Express
// ever reaches this router (see routes/index.ts).
router.use(ensureAnonSession);
router.use(optionalAuth);
router.use(async (req, _res, next) => {
  if (req.userId) {
    await linkSessionToUser(req.socialSessionId!, req.userId);
  }
  next();
});

function identityOf(req: { socialSessionId?: string; userId?: string }): Identity {
  return { sessionId: req.socialSessionId!, userId: req.userId };
}

const PLATFORMS: Platform[] = ["instagram", "facebook"];

function isPlatform(value: string): value is Platform {
  return (PLATFORMS as string[]).includes(value);
}

/** In-memory OAuth state store: maps a short-lived state token to the identity that started the flow. Entries expire after 10 minutes. */
const pendingStates = new Map<string, { identity: Identity; expiresAt: number }>();

function pruneExpiredStates(): void {
  const now = Date.now();
  for (const [state, entry] of pendingStates) {
    if (entry.expiresAt < now) pendingStates.delete(state);
  }
}

function callbackUrl(req: { protocol: string; get(name: string): string | undefined }, platform: string): string {
  const forwardedHost = req.get("x-forwarded-host") ?? req.get("host");
  const forwardedProto = req.get("x-forwarded-proto") ?? req.protocol;
  return `${forwardedProto}://${forwardedHost}/api/social-connections/${platform}/callback`;
}

// The frontend's return path after an OAuth attempt completes (success or error).
const APP_RETURN_PATH = "/social-intelligence-ai/upload";

function appRedirectUrl(req: { protocol: string; get(name: string): string | undefined }, query: string): string {
  const forwardedHost = req.get("x-forwarded-host") ?? req.get("host");
  const forwardedProto = req.get("x-forwarded-proto") ?? req.protocol;
  return `${forwardedProto}://${forwardedHost}${APP_RETURN_PATH}?${query}`;
}

function connectionToResponse(row: {
  platform: string;
  status: string;
  ineligibleReason: string | null;
  accountId: string | null;
  accountName: string | null;
  createdAt: Date;
  lastSyncedAt: Date | null;
}) {
  return {
    platform: row.platform,
    status: row.status,
    ineligibleReason: row.ineligibleReason,
    accountId: row.accountId,
    accountName: row.accountName,
    connectedAt: row.createdAt.toISOString(),
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
  };
}

router.get("/social-connections/status", (_req, res) => {
  res.json(GetSocialConnectionsStatusResponse.parse(getMetaAppStatus()));
});

router.get("/social-connections", async (req, res) => {
  const rows = await listConnections(identityOf(req));
  res.json(ListSocialConnectionsResponse.parse(rows.map(connectionToResponse)));
});

router.get("/social-connections/:platform/authorize", (req, res) => {
  const { platform } = req.params;
  if (!isPlatform(platform)) {
    res.status(404).json({ error: "Unknown platform" });
    return;
  }
  const status = getMetaAppStatus();
  if (!status.configured) {
    res.status(503).json({ error: status.message, code: "meta_not_configured" });
    return;
  }

  pruneExpiredStates();
  const state = randomUUID();
  pendingStates.set(state, { identity: identityOf(req), expiresAt: Date.now() + 10 * 60 * 1000 });

  try {
    const url = buildAuthorizeUrl(callbackUrl(req, platform), state);
    res.redirect(url);
  } catch (error) {
    logger.error({ error }, "Failed to build Meta authorize URL");
    res.status(503).json({ error: "Meta app is not configured.", code: "meta_not_configured" });
  }
});

router.get("/social-connections/:platform/callback", async (req, res) => {
  const { platform } = req.params;
  const { code, state, error: oauthError } = req.query as {
    code?: string;
    state?: string;
    error?: string;
  };

  if (!isPlatform(platform)) {
    res.redirect(appRedirectUrl(req, "connectError=Unknown platform"));
    return;
  }
  if (oauthError) {
    res.redirect(appRedirectUrl(req, `connectError=${encodeURIComponent("Connection was cancelled.")}`));
    return;
  }
  if (!code || !state) {
    res.redirect(appRedirectUrl(req, `connectError=${encodeURIComponent("Missing authorization code.")}`));
    return;
  }

  pruneExpiredStates();
  const pending = pendingStates.get(state);
  pendingStates.delete(state);
  if (!pending) {
    res.redirect(
      appRedirectUrl(req, `connectError=${encodeURIComponent("This connection link expired. Please try again.")}`),
    );
    return;
  }

  try {
    const shortLivedToken = await exchangeCodeForToken(code, callbackUrl(req, platform));
    const { accessToken, expiresAt } = await exchangeForLongLivedToken(shortLivedToken);
    const { page, igBusinessAccountId } = await resolveEligibleAccounts(accessToken);

    if (platform === "facebook") {
      if (!page) {
        await upsertConnection({
          identity: pending.identity,
          platform: "facebook",
          status: "ineligible",
          ineligibleReason:
            "No Facebook Page found. This connection requires a Page you manage, not a personal profile.",
          accessToken,
          tokenExpiresAt: expiresAt,
          accountId: null,
          accountName: null,
          pageId: null,
        });
        res.redirect(
          appRedirectUrl(
            req,
            `connectError=${encodeURIComponent("No Facebook Page found -- this requires a Page you manage, not a personal profile.")}`,
          ),
        );
        return;
      }
      await upsertConnection({
        identity: pending.identity,
        platform: "facebook",
        status: "connected",
        ineligibleReason: null,
        accessToken,
        tokenExpiresAt: expiresAt,
        accountId: page.id,
        accountName: page.name,
        pageId: page.id,
      });
    } else {
      if (!igBusinessAccountId) {
        await upsertConnection({
          identity: pending.identity,
          platform: "instagram",
          status: "ineligible",
          ineligibleReason:
            "No Instagram Business/Creator account linked to a Facebook Page was found. Personal Instagram accounts can't be connected this way.",
          accessToken,
          tokenExpiresAt: expiresAt,
          accountId: null,
          accountName: null,
          pageId: page?.id ?? null,
        });
        res.redirect(
          appRedirectUrl(
            req,
            `connectError=${encodeURIComponent("No Instagram Business/Creator account linked to a Page was found.")}`,
          ),
        );
        return;
      }
      await upsertConnection({
        identity: pending.identity,
        platform: "instagram",
        status: "connected",
        ineligibleReason: null,
        accessToken,
        tokenExpiresAt: expiresAt,
        accountId: igBusinessAccountId,
        accountName: page?.name ?? null,
        pageId: page?.id ?? null,
      });
    }

    res.redirect(appRedirectUrl(req, `connected=${platform}`));
  } catch (error) {
    logger.error({ error, platform }, "Meta OAuth callback failed");
    const message = error instanceof MetaGraphError ? error.message : "Something went wrong connecting your account.";
    res.redirect(appRedirectUrl(req, `connectError=${encodeURIComponent(message)}`));
  }
});

router.delete("/social-connections/:platform", async (req, res) => {
  const { platform } = req.params;
  if (!isPlatform(platform)) {
    res.status(404).json({ error: "Unknown platform" });
    return;
  }
  await deleteConnection(identityOf(req), platform);
  res.status(204).send();
});

router.post("/social-connections/:platform/sync", async (req, res) => {
  const { platform } = req.params;
  if (!isPlatform(platform)) {
    res.status(404).json({ error: "Unknown platform" });
    return;
  }

  const identity = identityOf(req);
  const connection = await getConnection(identity, platform);
  if (!connection) {
    res.status(404).json({ error: "Not connected", code: "not_connected" });
    return;
  }
  if (connection.status === "ineligible") {
    res.status(409).json({
      error: connection.ineligibleReason ?? "This account isn't eligible to sync.",
      code: "ineligible_account",
    });
    return;
  }

  let accessToken = connection.accessToken;
  try {
    if (needsRefresh(connection)) {
      const refreshed = await exchangeForLongLivedToken(accessToken);
      accessToken = refreshed.accessToken;
      await upsertConnection({
        identity,
        platform,
        status: "connected",
        ineligibleReason: null,
        accessToken: refreshed.accessToken,
        tokenExpiresAt: refreshed.expiresAt,
        accountId: connection.accountId,
        accountName: connection.accountName,
        pageId: connection.pageId,
      });
    }

    const rows: GraphRow[] =
      platform === "instagram"
        ? await fetchInstagramPosts(accessToken, connection.accountId!)
        : await fetchFacebookPagePosts(accessToken, connection.accountId!);

    await touchLastSynced(identity, platform);

    res.json(
      SyncSocialConnectionResponse.parse({
        platform,
        accountName: connection.accountName ?? "Connected account",
        headers: ["postId", "postDate", "platform", "caption", "postType", "likes", "comments", "shares", "saves", "reach", "impressions", "videoViews"],
        rows,
        postCount: rows.length,
        fetchedAt: new Date().toISOString(),
      }),
    );
  } catch (error) {
    logger.error({ error, platform }, "Graph API sync failed");
    const message = error instanceof MetaGraphError ? error.message : "Failed to sync from the Graph API.";
    res.status(502).json({ error: message, code: "graph_sync_failed" });
  }
});

export default router;
