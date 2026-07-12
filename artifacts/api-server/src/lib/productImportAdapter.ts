import dns from "node:dns/promises";
import net from "node:net";
import * as cheerio from "cheerio";

// Generic retailer-agnostic product importer: any HTTPS product page is
// accepted (subject to the SSRF protections below), and product details are
// extracted via standard JSON-LD Product schema / OpenGraph metadata, which
// the vast majority of e-commerce sites publish regardless of platform.

export class ProductImportError extends Error {}

// Many retailer sites run basic bot-detection that blocks bare/unfamiliar
// User-Agents outright. These headers mimic a normal desktop browser
// request as closely as a server-side fetch reasonably can. This won't
// bypass JS-challenge/CAPTCHA-based protection (e.g. some Cloudflare
// configurations), but it does resolve a meaningful share of 403s that are
// just naive UA/header sniffing.
const BROWSER_LIKE_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Dest": "document",
};

export interface ExtractedProduct {
  retailerId: string;
  retailerName: string;
  productExternalId: string | null;
  productName: string;
  canonicalUrl: string;
  price: number | null;
  currency: string | null;
  category: string | null;
  selectedColor: string | null;
  description: string | null;
  imageUrls: string[];
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  // Conservative IPv6 check: block loopback, link-local, and unique-local.
  const lower = ip.toLowerCase();
  return (
    lower === "::1" ||
    lower.startsWith("fe80:") ||
    lower.startsWith("fc") ||
    lower.startsWith("fd")
  );
}

async function assertSafeUrl(url: URL): Promise<void> {
  if (url.protocol !== "https:") {
    throw new ProductImportError("Only https URLs are supported");
  }

  const records = await dns.lookup(url.hostname, { all: true });
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new ProductImportError("Refusing to fetch an unsafe address");
    }
  }
}

/**
 * Safely fetches an arbitrary user- or scraper-supplied URL and confirms it
 * actually serves an image, not an HTML page (or anything else). Used both
 * to validate manually-entered image URLs at product-creation time, and to
 * fetch garment images for AI compositing.
 *
 * Applies the same SSRF protections as page imports: https-only, DNS
 * resolution checked against private/loopback ranges, and redirects
 * followed manually and re-validated at each hop.
 */
export async function fetchImageSafely(
  rawUrl: string,
): Promise<{ buffer: Buffer; contentType: string }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ProductImportError("Invalid URL");
  }

  let finalUrl = url;
  for (let redirects = 0; redirects < 5; redirects++) {
    await assertSafeUrl(finalUrl);

    const response = await fetch(finalUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: BROWSER_LIKE_HEADERS,
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new ProductImportError("Redirect without a location header");
      }
      finalUrl = new URL(location, finalUrl);
      continue;
    }

    if (!response.ok) {
      throw new ProductImportError(`Image URL returned status ${response.status}`);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      throw new ProductImportError(
        "That link doesn't point directly to an image. Right-click the product photo itself and choose \"Copy image address\" (not the page link).",
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    return { buffer: Buffer.from(arrayBuffer), contentType };
  }

  throw new ProductImportError("Too many redirects while fetching image");
}

/**
 * Fetches and parses a product page from (in principle) any retailer.
 *
 * Protections against SSRF: https-only, DNS resolution checked against
 * private/loopback ranges, redirects followed manually and re-validated at
 * each hop (never handed to `fetch`'s automatic redirect follow), and a hard
 * timeout.
 */
export async function importProduct(rawUrl: string): Promise<ExtractedProduct> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ProductImportError("Invalid URL");
  }

  let html: string | null = null;
  let finalUrl = url;

  for (let redirects = 0; redirects < 5; redirects++) {
    await assertSafeUrl(finalUrl);

    const response = await fetch(finalUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: BROWSER_LIKE_HEADERS,
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new ProductImportError("Redirect without a location header");
      }
      finalUrl = new URL(location, finalUrl);
      continue;
    }

    if (!response.ok) {
      throw new ProductImportError(`Product page returned status ${response.status}`);
    }

    html = await response.text();
    break;
  }

  if (html == null) {
    throw new ProductImportError("Too many redirects while fetching product page");
  }

  const extracted = extractProductFromHtml(html, finalUrl.toString());
  if (!extracted) {
    throw new ProductImportError("Could not extract product details from this page");
  }
  return extracted;
}

/**
 * Resolves an image URL found in page metadata (which may be relative,
 * protocol-relative like "//cdn.example.com/x.jpg", or plain http) against
 * the canonical page URL, then upgrades http to https. Almost every modern
 * retailer CDN (Shopify's included) serves the same asset over https even
 * when the page's own markup happens to emit an http/protocol-relative
 * link -- and https-only is our SSRF safety policy for fetching it later.
 */
function normalizeImageUrl(raw: string, baseUrl: string): string | null {
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol === "http:") {
      resolved.protocol = "https:";
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function deriveNameFromHostname(hostname: string): string {
  const bare = hostname.toLowerCase().replace(/^www\./, "");
  const label = bare.split(".")[0] ?? bare;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function extractProductFromHtml(html: string, canonicalUrl: string): ExtractedProduct | null {
  const $ = cheerio.load(html);

  // Prefer JSON-LD Product schema when present.
  let jsonLdProduct: Record<string, unknown> | null = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    if (jsonLdProduct) return;
    try {
      const parsed = JSON.parse($(el).contents().text());
      const candidates = Array.isArray(parsed) ? parsed : [parsed];
      for (const candidate of candidates) {
        const graph = Array.isArray(candidate?.["@graph"]) ? candidate["@graph"] : [candidate];
        for (const node of graph) {
          const type = node?.["@type"];
          const types = Array.isArray(type) ? type : [type];
          if (types.includes("Product")) {
            jsonLdProduct = node;
            break;
          }
        }
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  });

  const ogTitle = $('meta[property="og:title"]').attr("content");
  const ogImage =
    $('meta[property="og:image"]').attr("content") ||
    $('meta[property="og:image:secure_url"]').attr("content") ||
    $('meta[name="twitter:image"]').attr("content") ||
    $('meta[itemprop="image"]').attr("content");
  const ogDescription =
    $('meta[property="og:description"]').attr("content") ||
    $('meta[name="description"]').attr("content");

  const productName =
    (jsonLdProduct?.["name"] as string | undefined) || ogTitle || $("h1").first().text().trim();

  if (!productName) {
    return null;
  }

  const offers = jsonLdProduct?.["offers"] as Record<string, unknown> | undefined;
  const offer = Array.isArray(offers) ? offers[0] : offers;
  const metaPrice =
    $('meta[property="product:price:amount"]').attr("content") ||
    $('meta[itemprop="price"]').attr("content");
  const metaCurrency =
    $('meta[property="product:price:currency"]').attr("content") ||
    $('meta[itemprop="priceCurrency"]').attr("content");
  const priceRaw = offer?.["price"] ?? metaPrice;
  const price = priceRaw != null ? Number(priceRaw) : null;
  const currency = (offer?.["priceCurrency"] as string | undefined) ?? metaCurrency ?? null;

  const jsonLdImage = jsonLdProduct?.["image"];
  const jsonLdImages: string[] = Array.isArray(jsonLdImage)
    ? (jsonLdImage as unknown[]).filter((v): v is string => typeof v === "string")
    : typeof jsonLdImage === "string"
      ? [jsonLdImage]
      : [];

  const rawImageUrls = [...jsonLdImages, ...(ogImage ? [ogImage] : [])];
  const imageUrls = Array.from(
    new Set(
      rawImageUrls
        .map((raw) => normalizeImageUrl(raw, canonicalUrl))
        .filter((v): v is string => v !== null),
    ),
  );

  const hostname = new URL(canonicalUrl).hostname;
  const ogSiteName = $('meta[property="og:site_name"]').attr("content");
  const brand = jsonLdProduct?.["brand"] as unknown;
  const brandName =
    typeof brand === "string"
      ? brand
      : brand && typeof brand === "object" && "name" in (brand as Record<string, unknown>)
        ? ((brand as Record<string, unknown>)["name"] as string | undefined)
        : undefined;
  const retailerName = brandName || ogSiteName || deriveNameFromHostname(hostname);
  const retailerId = hostname.toLowerCase().replace(/^www\./, "");

  return {
    retailerId,
    retailerName,
    productExternalId: (jsonLdProduct?.["sku"] as string | undefined) ?? null,
    productName,
    canonicalUrl,
    price: price != null && !Number.isNaN(price) ? price : null,
    currency,
    category: (jsonLdProduct?.["category"] as string | undefined) ?? null,
    selectedColor: (jsonLdProduct?.["color"] as string | undefined) ?? null,
    description: (jsonLdProduct?.["description"] as string | undefined) ?? ogDescription ?? null,
    imageUrls,
  };
}
