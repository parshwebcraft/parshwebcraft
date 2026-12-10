// lib/consent.ts
// Client-side cookie and tracking consent management for ParshWebCraft.
// Marketing tracking (Meta Pixel) stays disabled until affirmative consent.

export const CONSENT_STORAGE_KEY = "pwc_cookie_consent_v1";
export const CONSENT_COOKIE_NAME = "pwc_consent";
export const CONSENT_VERSION = 1;

const CONSENT_UPDATED_EVENT = "pwc-consent-updated";
const OPEN_PREFERENCES_EVENT = "pwc-open-cookie-preferences";

export type ConsentPreferences = {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
  version: number;
};

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function parseConsentJson(raw: string | null): ConsentPreferences | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ConsentPreferences>;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.marketing === "boolean" &&
      typeof parsed.analytics === "boolean"
    ) {
      return {
        necessary: true,
        analytics: parsed.analytics,
        marketing: parsed.marketing,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        version: typeof parsed.version === "number" ? parsed.version : CONSENT_VERSION,
      };
    }
  } catch {
    // Ignore malformed stored consent
  }
  return null;
}

function readConsentCookie(): string | null {
  if (!isBrowser()) return null;
  try {
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${CONSENT_COOKIE_NAME}=`));
    if (!match) return null;
    return decodeURIComponent(match.slice(CONSENT_COOKIE_NAME.length + 1));
  } catch {
    return null;
  }
}

export function getStoredConsent(): ConsentPreferences | null {
  if (!isBrowser()) return null;
  try {
    const fromStorage = parseConsentJson(window.localStorage.getItem(CONSENT_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {
    // localStorage may be restricted in private browsing
  }
  return parseConsentJson(readConsentCookie());
}

export function hasMarketingConsent(): boolean {
  const consent = getStoredConsent();
  return consent?.marketing === true;
}

export function hasAnalyticsConsent(): boolean {
  const consent = getStoredConsent();
  return consent?.analytics === true;
}

function expireCookie(name: string): void {
  if (!isBrowser()) return;
  const hostname = window.location.hostname;
  const domains = [hostname];
  if (hostname === "www.parshwebcraft.in" || hostname === "parshwebcraft.in") {
    domains.push("parshwebcraft.in", ".parshwebcraft.in");
  }
  const expired = "Thu, 01 Jan 1970 00:00:00 UTC";
  document.cookie = `${name}=; expires=${expired}; path=/; SameSite=Lax`;
  for (const domain of domains) {
    document.cookie = `${name}=; expires=${expired}; path=/; domain=${domain}; SameSite=Lax`;
  }
}

export function clearMetaTrackingCookies(): void {
  expireCookie("_fbp");
  expireCookie("_fbc");
}

export function saveConsent(choices: {
  analytics: boolean;
  marketing: boolean;
}): ConsentPreferences {
  const prefs: ConsentPreferences = {
    necessary: true,
    analytics: Boolean(choices.analytics),
    marketing: Boolean(choices.marketing),
    updatedAt: new Date().toISOString(),
    version: CONSENT_VERSION,
  };

  if (isBrowser()) {
    const serialized = JSON.stringify(prefs);
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage write errors
    }

    try {
      const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
      const maxAgeSeconds = 180 * 24 * 60 * 60; // 180 days
      document.cookie = `${CONSENT_COOKIE_NAME}=${encodeURIComponent(
        serialized
      )}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secureAttr}`;
    } catch {
      // Ignore cookie write errors
    }

    if (!prefs.marketing) {
      clearMetaTrackingCookies();
      if (typeof window.fbq === "function") {
        try {
          window.fbq("consent", "revoke");
        } catch {
          // Ignore if blocked
        }
      }
    } else if (typeof window.fbq === "function") {
      try {
        window.fbq("consent", "grant");
      } catch {
        // Ignore if blocked
      }
    }

    window.dispatchEvent(
      new CustomEvent<ConsentPreferences>(CONSENT_UPDATED_EVENT, { detail: prefs })
    );
  }

  return prefs;
}

export function withdrawMarketingConsent(): ConsentPreferences {
  const current = getStoredConsent();
  return saveConsent({
    analytics: current?.analytics ?? false,
    marketing: false,
  });
}

export function openCookiePreferences(): void {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent(OPEN_PREFERENCES_EVENT));
}

export function onConsentUpdated(
  callback: (prefs: ConsentPreferences) => void
): () => void {
  if (!isBrowser()) return () => {};
  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<ConsentPreferences>;
    if (customEvent.detail) {
      callback(customEvent.detail);
    }
  };
  window.addEventListener(CONSENT_UPDATED_EVENT, handler);
  return () => window.removeEventListener(CONSENT_UPDATED_EVENT, handler);
}

export function onOpenPreferences(callback: () => void): () => void {
  if (!isBrowser()) return () => {};
  const handler = () => callback();
  window.addEventListener(OPEN_PREFERENCES_EVENT, handler);
  return () => window.removeEventListener(OPEN_PREFERENCES_EVENT, handler);
}
