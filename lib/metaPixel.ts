// lib/metaPixel.ts
// Centralized, type-safe Meta Pixel integration for ParshWebCraft.
// Dataset Name: ParshWebCraft - Website Pixel
// Strictly gated on official production domains, non-internal routes, and affirmative marketing consent.

import { clearMetaTrackingCookies, hasMarketingConsent } from "./consent";

// Official website dataset: ParshWebCraft - Website Pixel (1158655727152625).
// Decoupled from legacy NEXT_PUBLIC_META_PIXEL_ID (148058631610950 in Vercel env)
// so client-side website tracking stays pinned to the dedicated website Pixel.
export const META_PIXEL_ID =
  process.env.NEXT_PUBLIC_WEBSITE_META_PIXEL_ID || "1158655727152625";

const PRODUCTION_HOSTNAMES = new Set([
  "www.parshwebcraft.in",
  "parshwebcraft.in",
]);

const EXCLUDED_PATH_PREFIXES = ["/admin", "/auth", "/api"];

export type ViewContentCategory =
  | "Services"
  | "Portfolio"
  | "Portfolio Project"
  | "Case Studies"
  | "SaaS Products"
  | "Pricing";

export type ViewContentParams = {
  content_name: string;
  content_category: ViewContentCategory;
  content_type?: "service" | "portfolio" | "product" | "case_study" | "pricing";
};

export type WhatsAppClickParams = {
  button_location: string;
  service_category: string;
};

export type ContactEventParams = {
  contact_method: "whatsapp" | "phone" | "email";
  button_location: string;
  service_category?: string;
};

export type LeadEventParams = {
  content_name: string;
  content_category: string;
};

export type ScheduleEventParams = {
  content_name: string;
  content_category: string;
};

export type GetQuoteClickParams = {
  button_location: string;
  service_category: string;
  cta_label?: string;
};

type SafeParamRecord = Record<string, string | number | boolean>;

const FORBIDDEN_PARAM_KEYS = new Set([
  "email",
  "phone",
  "tel",
  "mobile",
  "name",
  "first_name",
  "last_name",
  "full_name",
  "message",
  "requirement",
  "password",
  "token",
  "secret",
  "href",
  "url",
  "query",
  "wa_text",
]);

// Runtime deduplication state
let pixelInitialized = false;
let lastPageViewPath: string | null = null;
let lastViewContentKey: string | null = null;
const trackedLeadIds = new Set<string>();
let lastLeadFingerprint = "";
let lastLeadTimestamp = 0;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

export function isProductionDomain(): boolean {
  if (!isBrowser()) return false;
  return PRODUCTION_HOSTNAMES.has(window.location.hostname.toLowerCase());
}

export function isExcludedRoute(pathname?: string | null): boolean {
  const path =
    pathname ?? (isBrowser() ? window.location.pathname : "/");
  return EXCLUDED_PATH_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

export function canTrackMetaPixel(pathname?: string | null): boolean {
  if (!isBrowser()) return false;
  if (!META_PIXEL_ID) return false;
  if (!isProductionDomain()) return false;
  if (isExcludedRoute(pathname)) return false;
  if (!hasMarketingConsent()) return false;
  return true;
}

function sanitizeParams(
  raw: Record<string, string | number | boolean | undefined>
): SafeParamRecord {
  const safe: SafeParamRecord = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === null) continue;
    const normalizedKey = key.toLowerCase();
    if (FORBIDDEN_PARAM_KEYS.has(normalizedKey)) continue;

    if (typeof value === "string") {
      const trimmed = value.trim().slice(0, 120);
      // Strip accidental emails or 10+ digit phone numbers
      if (/@/.test(trimmed) || /\d{10,}/.test(trimmed)) {
        continue;
      }
      if (trimmed) safe[key] = trimmed;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      safe[key] = value;
    } else if (typeof value === "boolean") {
      safe[key] = value;
    }
  }
  return safe;
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
    __pwcMetaPixelInitialized?: boolean;
  }
}

/**
 * Loads the official Meta Pixel script asynchronously and calls fbq('init', META_PIXEL_ID)
 * exactly once. Automatic Advanced Matching is intentionally NOT enabled.
 */
export function initMetaPixel(pathname?: string | null): boolean {
  if (!canTrackMetaPixel(pathname)) return false;
  if (pixelInitialized || window.__pwcMetaPixelInitialized) {
    return true;
  }

  try {
    // Official Meta Pixel Loader Snippet (adapted safely for SSR/TS without auto PageView here;
    // PageView is explicitly dispatched by trackMetaPageView to prevent duplicate events).
    (function (
      f: Window,
      b: Document,
      e: string,
      v: string
    ) {
      if (f.fbq) return;
      const n: ((...args: unknown[]) => void) & {
        callMethod?: (...args: unknown[]) => void;
        queue: unknown[];
        push?: (...args: unknown[]) => void;
        loaded?: boolean;
        version?: string;
      } = function (...args: unknown[]) {
        if (n.callMethod) {
          n.callMethod(...args);
        } else {
          n.queue.push(args);
        }
      } as ((...args: unknown[]) => void) & {
        callMethod?: (...args: unknown[]) => void;
        queue: unknown[];
        push?: (...args: unknown[]) => void;
        loaded?: boolean;
        version?: string;
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = "2.0";
      n.queue = [];
      const t = b.createElement(e) as HTMLScriptElement;
      t.async = true;
      t.src = v;
      const s = b.getElementsByTagName(e)[0];
      if (s && s.parentNode) {
        s.parentNode.insertBefore(t, s);
      } else {
        b.head.appendChild(t);
      }
      f.fbq = n;
    })(
      window,
      document,
      "script",
      "https://connect.facebook.net/en_US/fbevents.js"
    );

    if (typeof window.fbq === "function") {
      // Standard init only — no Automatic Advanced Matching user_data passed
      window.fbq("consent", "grant");
      window.fbq("init", META_PIXEL_ID);
      pixelInitialized = true;
      window.__pwcMetaPixelInitialized = true;
      return true;
    }
  } catch {
    // Never let ad-blockers or network errors break site behavior
  }

  return false;
}

export function revokeMetaConsent(): void {
  lastPageViewPath = null;
  lastViewContentKey = null;
  clearMetaTrackingCookies();
  if (isBrowser() && typeof window.fbq === "function") {
    try {
      window.fbq("consent", "revoke");
    } catch {
      // Ignore failures
    }
  }
}

/**
 * Standard Event: PageView
 * Fires once per actual page visit / SPA route transition.
 */
export function trackMetaPageView(pathname: string): boolean {
  if (!canTrackMetaPixel(pathname)) return false;
  if (!initMetaPixel(pathname)) return false;

  const normalizedPath = pathname || "/";
  if (lastPageViewPath === normalizedPath) {
    return false;
  }

  try {
    if (typeof window.fbq === "function") {
      window.fbq("track", "PageView");
      lastPageViewPath = normalizedPath;
      return true;
    }
  } catch {
    // Fail silently if blocked
  }
  return false;
}

/**
 * Standard Event: ViewContent
 * Tracks service pages, portfolio page/projects, case studies, and SaaS product pages.
 */
export function trackMetaViewContent(
  params: ViewContentParams,
  dedupeKey?: string,
  pathname?: string
): boolean {
  if (!canTrackMetaPixel(pathname)) return false;
  if (!initMetaPixel(pathname)) return false;

  const key = dedupeKey ?? `${pathname ?? window.location.pathname}:${params.content_name}`;
  if (lastViewContentKey === key) {
    return false;
  }

  try {
    if (typeof window.fbq === "function") {
      window.fbq("track", "ViewContent", sanitizeParams(params));
      lastViewContentKey = key;
      return true;
    }
  } catch {
    // Fail silently
  }
  return false;
}

/**
 * Custom Event: WhatsAppClick
 * Tracks genuine WhatsApp CTA clicks without PII, phone numbers, or message text.
 */
export function trackMetaWhatsAppClick(params: WhatsAppClickParams): boolean {
  if (!canTrackMetaPixel()) return false;
  if (!initMetaPixel()) return false;

  try {
    if (typeof window.fbq === "function") {
      window.fbq("trackCustom", "WhatsAppClick", sanitizeParams(params));
      return true;
    }
  } catch {
    // Fail silently
  }
  return false;
}

/**
 * Standard Event: Contact
 * Tracks meaningful contact actions: WhatsApp CTA clicks, click-to-call (tel:), and email (mailto:) CTAs.
 */
export function trackMetaContact(params: ContactEventParams): boolean {
  if (!canTrackMetaPixel()) return false;
  if (!initMetaPixel()) return false;

  const categoryMap: Record<ContactEventParams["contact_method"], string> = {
    whatsapp: "WhatsApp",
    phone: "Phone Call",
    email: "Email",
  };

  try {
    if (typeof window.fbq === "function") {
      window.fbq(
        "track",
        "Contact",
        sanitizeParams({
          content_category: categoryMap[params.contact_method],
          contact_method: params.contact_method,
          button_location: params.button_location,
          service_category: params.service_category,
        })
      );
      return true;
    }
  } catch {
    // Fail silently
  }
  return false;
}

/**
 * Standard Event: Lead
 * Fires ONLY after a confirmed successful enquiry/quotation/contact form submission.
 * Deduplicated via eventId and short-window fingerprint guard.
 */
export function trackMetaLead(
  params: LeadEventParams,
  eventId?: string
): boolean {
  if (!canTrackMetaPixel()) return false;
  if (!initMetaPixel()) return false;

  if (eventId && trackedLeadIds.has(eventId)) {
    return false;
  }

  const now = Date.now();
  const fingerprint = `${params.content_category}|${params.content_name}`;
  if (fingerprint === lastLeadFingerprint && now - lastLeadTimestamp < 4000) {
    return false;
  }

  try {
    if (typeof window.fbq === "function") {
      const safeParams = sanitizeParams(params);
      if (eventId) {
        window.fbq("track", "Lead", safeParams, { eventID: eventId });
        trackedLeadIds.add(eventId);
      } else {
        window.fbq("track", "Lead", safeParams);
      }
      lastLeadFingerprint = fingerprint;
      lastLeadTimestamp = now;
      return true;
    }
  } catch {
    // Fail silently
  }
  return false;
}

/**
 * Standard Event: Schedule
 * Reserved for confirmed consultation/meeting booking flows when implemented.
 */
export function trackMetaSchedule(
  params: ScheduleEventParams,
  eventId?: string
): boolean {
  if (!canTrackMetaPixel()) return false;
  if (!initMetaPixel()) return false;

  try {
    if (typeof window.fbq === "function") {
      const safeParams = sanitizeParams(params);
      if (eventId) {
        window.fbq("track", "Schedule", safeParams, { eventID: eventId });
      } else {
        window.fbq("track", "Schedule", safeParams);
      }
      return true;
    }
  } catch {
    // Fail silently
  }
  return false;
}

/**
 * Custom Event: GetQuoteClick
 * Tracks clicks on Get Quote, Request Proposal, Free Consultation, and similar enquiry CTAs.
 */
export function trackMetaGetQuoteClick(params: GetQuoteClickParams): boolean {
  if (!canTrackMetaPixel()) return false;
  if (!initMetaPixel()) return false;

  try {
    if (typeof window.fbq === "function") {
      window.fbq("trackCustom", "GetQuoteClick", sanitizeParams(params));
      return true;
    }
  } catch {
    // Fail silently
  }
  return false;
}

const VIEW_CONTENT_ROUTE_MAP: Record<string, ViewContentParams> = {
  "/services": {
    content_name: "Digital Services Overview",
    content_category: "Services",
    content_type: "service",
  },
  "/services/web-design": {
    content_name: "Web Design & Development Service",
    content_category: "Services",
    content_type: "service",
  },
  "/services/ecommerce": {
    content_name: "Ecommerce Website Development Service",
    content_category: "Services",
    content_type: "service",
  },
  "/services/seo": {
    content_name: "SEO Optimization Service",
    content_category: "Services",
    content_type: "service",
  },
  "/services/maintenance": {
    content_name: "Website Maintenance & Support Service",
    content_category: "Services",
    content_type: "service",
  },
  "/web-design-udaipur": {
    content_name: "Website Design in Udaipur",
    content_category: "Services",
    content_type: "service",
  },
  "/web-development-udaipur": {
    content_name: "Web Development Company in Udaipur",
    content_category: "Services",
    content_type: "service",
  },
  "/digital-marketing-udaipur": {
    content_name: "Digital Marketing Agency in Udaipur",
    content_category: "Services",
    content_type: "service",
  },
  "/graphic-designing-udaipur": {
    content_name: "Graphic Designing in Udaipur",
    content_category: "Services",
    content_type: "service",
  },
  "/seo-services-udaipur": {
    content_name: "SEO Services in Udaipur",
    content_category: "Services",
    content_type: "service",
  },
  "/maintenance": {
    content_name: "Website Maintenance Plans",
    content_category: "Services",
    content_type: "service",
  },
  "/pricing": {
    content_name: "Website & SaaS Pricing Plans",
    content_category: "Pricing",
    content_type: "pricing",
  },
  "/pricing/why": {
    content_name: "Why Custom Website Pricing",
    content_category: "Pricing",
    content_type: "pricing",
  },
  "/saas": {
    content_name: "Production-Ready SaaS Products",
    content_category: "SaaS Products",
    content_type: "product",
  },
  "/saas/parshvyapar": {
    content_name: "ParshVyapar Billing & Inventory SaaS",
    content_category: "SaaS Products",
    content_type: "product",
  },
  "/portfolio": {
    content_name: "ParshWebCraft Portfolio Showcase",
    content_category: "Portfolio",
    content_type: "portfolio",
  },
  "/case-studies": {
    content_name: "Case Studies Overview",
    content_category: "Case Studies",
    content_type: "case_study",
  },
  "/case-studies/anand-fashion": {
    content_name: "Anand Fashion Ecommerce Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/bahubali-cabs": {
    content_name: "Bahubali Cabs Website Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/carbon-ai": {
    content_name: "ParshAgent AI Calling & WhatsApp CRM Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/jayesh-sir-elearning": {
    content_name: "Jayesh Sir eLearning Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/kharka-mining": {
    content_name: "Kharka Mining LLP Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/parsh-care": {
    content_name: "ParshCare ERP Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/parshhire": {
    content_name: "ParshHire ATS Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
  "/case-studies/parshwebcraft": {
    content_name: "ParshWebCraft Platform Case Study",
    content_category: "Portfolio Project",
    content_type: "case_study",
  },
};

export function getViewContentForPath(pathname: string): ViewContentParams | null {
  if (!pathname) return null;
  const clean = pathname.length > 1 && pathname.endsWith("/")
    ? pathname.slice(0, -1)
    : pathname;
  return VIEW_CONTENT_ROUTE_MAP[clean] ?? null;
}
