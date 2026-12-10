// lib/analytics.ts
// GA4 & Google Tag Manager tracking helpers.
// Meta Pixel tracking is managed separately in lib/metaPixel.ts with consent & domain safeguards.

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

// Track PageViews across GA4 & GTM dataLayer
export const pageview = (url: string) => {
  if (typeof window !== "undefined") {
    // 1. Google Analytics
    if (window.gtag && GA_ID) {
      window.gtag("config", GA_ID, {
        page_path: url,
      });
    }

    // 2. Google Tag Manager Custom SPA Pageview Trigger
    if (window.dataLayer) {
      window.dataLayer.push({
        event: "page_view",
        page_path: url,
      });
    }
  }
};

interface EventParams {
  action?: string;
  category?: string;
  label?: string;
  value?: number;
  [key: string]: unknown;
}

// Track Specific Events in GA4 & GTM
export const trackEvent = (
  eventName: string,
  params: EventParams = {},
  options: { eventID?: string } = {}
) => {
  if (typeof window !== "undefined") {
    // 1. Google Analytics / Tag Manager
    if (window.gtag && GA_ID) {
      window.gtag("event", eventName, params);
    }

    if (window.dataLayer) {
      window.dataLayer.push({
        event: eventName,
        ...params,
        ...(options.eventID ? { event_id: options.eventID } : {}),
      });
    }
  }
};

// Track CTA Button clicks in GA4 / GTM
export const trackCtaClick = (ctaName: string, destination?: string) => {
  trackEvent("cta_click", {
    cta_name: ctaName,
    destination: destination || "none",
  });
};

// Global TypeScript type safety definitions for scripts
declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}
