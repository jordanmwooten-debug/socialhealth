import { logger } from "./logger";

/** Thrown for Graph API failures that should surface as a friendly, retry-able error. */
export class MetaGraphError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "MetaGraphError";
  }
}

/** Thrown when the connected account isn't a Business/Creator IG account or a Facebook Page. */
export class MetaIneligibleAccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MetaIneligibleAccountError";
  }
}

const GRAPH_API_VERSION = "v21.0";
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

// Scopes cover both a managed Facebook Page and its linked Instagram Business
// account, since a single OAuth grant can connect both.
const OAUTH_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "read_insights",
  "instagram_basic",
  "instagram_manage_insights",
  "business_management",
].join(",");

export function getMetaAppStatus(): { configured: boolean; message: string } {
  const hasAppId = !!process.env.META_APP_ID;
  const hasAppSecret = !!process.env.META_APP_SECRET;
  if (hasAppId && hasAppSecret) {
    return { configured: true, message: "Meta app is configured." };
  }
  return {
    configured: false,
    message:
      "Connecting Instagram or Facebook requires a Meta developer app -- ask the project owner to add META_APP_ID and META_APP_SECRET.",
  };
}

export function buildAuthorizeUrl(redirectUri: string, state: string): string {
  const appId = process.env.META_APP_ID;
  if (!appId) {
    throw new MetaGraphError("META_APP_ID is not configured.");
  }
  const url = new URL(`https://www.facebook.com/${GRAPH_API_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", OAUTH_SCOPES);
  url.searchParams.set("response_type", "code");
  return url.toString();
}

interface GraphTokenResponse {
  access_token: string;
  token_type?: string;
  expires_in?: number;
}

async function graphFetch<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${GRAPH_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  let response: Response;
  try {
    response = await fetch(url.toString());
  } catch (cause) {
    throw new MetaGraphError("Could not reach the Meta Graph API.", cause);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      (body as { error?: { message?: string } } | null)?.error?.message ??
      `Graph API request failed (${response.status}).`;
    throw new MetaGraphError(message);
  }
  return body as T;
}

/** Exchanges an OAuth authorization code for a short-lived user access token. */
export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
): Promise<string> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) {
    throw new MetaGraphError("Meta app is not configured.");
  }
  const result = await graphFetch<GraphTokenResponse>("/oauth/access_token", {
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: redirectUri,
    code,
  });
  return result.access_token;
}

/**
 * Exchanges a short-lived user access token for a long-lived one (~60 days).
 * Meta has no refresh-token flow -- the long-lived token is re-exchanged for
 * a fresh one on sync if it's close to expiring, which is how "automatic
 * refresh" works for Graph API user tokens.
 */
export async function exchangeForLongLivedToken(
  shortLivedToken: string,
): Promise<{ accessToken: string; expiresAt: Date | null }> {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  if (!appId || !appSecret) {
    throw new MetaGraphError("Meta app is not configured.");
  }
  const result = await graphFetch<GraphTokenResponse>("/oauth/access_token", {
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: shortLivedToken,
  });
  const expiresAt = result.expires_in ? new Date(Date.now() + result.expires_in * 1000) : null;
  return { accessToken: result.access_token, expiresAt };
}

interface ManagedPage {
  id: string;
  name: string;
  instagram_business_account?: { id: string };
}

/** Lists the Facebook Pages the connected user manages, including any linked IG Business account. */
export async function listManagedPages(accessToken: string): Promise<ManagedPage[]> {
  const result = await graphFetch<{ data: ManagedPage[] }>("/me/accounts", {
    fields: "id,name,instagram_business_account{id}",
    access_token: accessToken,
  });
  return result.data ?? [];
}

/** Resolves the Page + optional linked IG Business account this OAuth grant should connect. */
export async function resolveEligibleAccounts(accessToken: string): Promise<{
  page: ManagedPage | null;
  igBusinessAccountId: string | null;
}> {
  const pages = await listManagedPages(accessToken);
  if (pages.length === 0) {
    return { page: null, igBusinessAccountId: null };
  }
  // Prefer a page with a linked IG Business account, since that lets one grant
  // satisfy both Instagram and Facebook connections.
  const withInstagram = pages.find((p) => p.instagram_business_account?.id);
  const page = withInstagram ?? pages[0]!;
  return { page, igBusinessAccountId: page.instagram_business_account?.id ?? null };
}

export interface GraphRow {
  postId: string;
  postDate: string;
  platform: "Instagram" | "Facebook";
  caption: string | null;
  postType: string | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  impressions: number | null;
  videoViews: number | null;
}

function insightValue(
  insights: { data?: Array<{ name: string; values?: Array<{ value?: number }> }> } | undefined,
  metric: string,
): number | null {
  const entry = insights?.data?.find((d) => d.name === metric);
  const value = entry?.values?.[0]?.value;
  return typeof value === "number" ? value : null;
}

/** Fetches recent media for the connected Instagram Business account, mapped into dataset-ready rows. */
export async function fetchInstagramPosts(
  accessToken: string,
  igUserId: string,
  limit = 50,
): Promise<GraphRow[]> {
  const media = await graphFetch<{
    data: Array<{
      id: string;
      caption?: string;
      media_type?: string;
      timestamp?: string;
      like_count?: number;
      comments_count?: number;
    }>;
  }>(`/${igUserId}/media`, {
    fields: "id,caption,media_type,timestamp,like_count,comments_count",
    limit: String(limit),
    access_token: accessToken,
  });

  const rows: GraphRow[] = [];
  for (const item of media.data ?? []) {
    // Available insight metrics depend on media type; request per-item and
    // tolerate metrics that don't apply (e.g. "saved" isn't valid for reels).
    let insights: { data?: Array<{ name: string; values?: Array<{ value?: number }> }> } | undefined;
    try {
      insights = await graphFetch(`/${item.id}/insights`, {
        metric: "reach,impressions,saved,shares",
        access_token: accessToken,
      });
    } catch (error) {
      logger.warn({ postId: item.id, error }, "Instagram insights unavailable for this post");
      insights = undefined;
    }

    rows.push({
      postId: item.id,
      postDate: item.timestamp ? item.timestamp.slice(0, 10) : "",
      platform: "Instagram",
      caption: item.caption ?? null,
      postType: item.media_type ?? null,
      likes: item.like_count ?? null,
      comments: item.comments_count ?? null,
      shares: insightValue(insights, "shares"),
      saves: insightValue(insights, "saved"),
      reach: insightValue(insights, "reach"),
      impressions: insightValue(insights, "impressions"),
      videoViews: null,
    });
  }
  return rows;
}

/** Fetches recent posts for the connected Facebook Page, mapped into dataset-ready rows. */
export async function fetchFacebookPagePosts(
  accessToken: string,
  pageId: string,
  limit = 50,
): Promise<GraphRow[]> {
  const posts = await graphFetch<{
    data: Array<{
      id: string;
      message?: string;
      created_time?: string;
    }>;
  }>(`/${pageId}/posts`, {
    fields: "id,message,created_time",
    limit: String(limit),
    access_token: accessToken,
  });

  const rows: GraphRow[] = [];
  for (const item of posts.data ?? []) {
    let insights:
      | { data?: Array<{ name: string; values?: Array<{ value?: number }> }> }
      | undefined;
    try {
      insights = await graphFetch(`/${item.id}/insights`, {
        metric: "post_impressions,post_impressions_unique,post_engaged_users,post_reactions_by_type_total,post_video_views",
        access_token: accessToken,
      });
    } catch (error) {
      logger.warn({ postId: item.id, error }, "Facebook insights unavailable for this post");
      insights = undefined;
    }

    rows.push({
      postId: item.id,
      postDate: item.created_time ? item.created_time.slice(0, 10) : "",
      platform: "Facebook",
      caption: item.message ?? null,
      postType: null,
      likes: null,
      comments: null,
      shares: null,
      saves: null,
      reach: insightValue(insights, "post_impressions_unique"),
      impressions: insightValue(insights, "post_impressions"),
      videoViews: insightValue(insights, "post_video_views"),
    });
  }
  return rows;
}
