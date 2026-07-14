// App-wide user preferences (Settings page), persisted to browser storage
// independently of the "save locally" dataset toggle -- these are small
// configuration values, not the uploaded data itself.
import { setEngagementRateBasis, type EngagementRateBasis } from "./metrics";

const SETTINGS_KEY = "sia:settings:v1";
const AI_CONSENT_KEY = "sia:ai-consent-acknowledged:v1";

export interface AppSettings {
  defaultOrgName: string;
  defaultPlatforms: string[];
  engagementRateBasis: EngagementRateBasis;
  /** 0..1 -- posts at or above this confidence are eligible for "accept all high-confidence". */
  minConfidenceThreshold: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultOrgName: "",
  defaultPlatforms: [],
  engagementRateBasis: "reach",
  minConfidenceThreshold: 0.8,
};

function isValidBasis(value: unknown): value is EngagementRateBasis {
  return value === "reach" || value === "impressions";
}

/** Merges stored settings over the defaults so new fields added later always have a value. */
export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      defaultOrgName: typeof parsed.defaultOrgName === "string" ? parsed.defaultOrgName : DEFAULT_SETTINGS.defaultOrgName,
      defaultPlatforms: Array.isArray(parsed.defaultPlatforms) ? parsed.defaultPlatforms.filter((p): p is string => typeof p === "string") : DEFAULT_SETTINGS.defaultPlatforms,
      engagementRateBasis: isValidBasis(parsed.engagementRateBasis) ? parsed.engagementRateBasis : DEFAULT_SETTINGS.engagementRateBasis,
      minConfidenceThreshold:
        typeof parsed.minConfidenceThreshold === "number" && parsed.minConfidenceThreshold >= 0 && parsed.minConfidenceThreshold <= 1
          ? parsed.minConfidenceThreshold
          : DEFAULT_SETTINGS.minConfidenceThreshold,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (e.g. private browsing); fail silently.
  }
  // The engagement-rate formula is read by metrics.ts on every calculation --
  // keep it in sync immediately so the change is visible without a reload.
  setEngagementRateBasis(settings.engagementRateBasis);
}

export function clearSettings(): void {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // no-op
  }
  setEngagementRateBasis(DEFAULT_SETTINGS.engagementRateBasis);
}

/** Applies the persisted engagement-rate basis at app startup, before any metrics are computed. */
export function initSettings(): void {
  setEngagementRateBasis(loadSettings().engagementRateBasis);
}

export function getMinConfidenceThreshold(): number {
  return loadSettings().minConfidenceThreshold;
}

// ---------------------------------------------------------------------------
// One-time "data will be sent to an external AI service" consent notice.
// ---------------------------------------------------------------------------

export function hasAcknowledgedAiConsent(): boolean {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === "true";
  } catch {
    return false;
  }
}

export function setAiConsentAcknowledged(): void {
  try {
    localStorage.setItem(AI_CONSENT_KEY, "true");
  } catch {
    // no-op
  }
}

export function clearAiConsentAcknowledged(): void {
  try {
    localStorage.removeItem(AI_CONSENT_KEY);
  } catch {
    // no-op
  }
}
