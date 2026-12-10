"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { pageview, trackEvent, trackCtaClick } from "../lib/analytics";
import {
  isExcludedRoute,
  trackMetaContact,
  trackMetaGetQuoteClick,
  trackMetaViewContent,
} from "../lib/metaPixel";

const QUOTE_CTA_PHRASES = [
  "get quote",
  "get a quote",
  "free quote",
  "get a free quote",
  "get a design quote",
  "get a free design quote",
  "request quote",
  "request proposal",
  "get free consultation",
  "get a free consultation",
  "free consultation",
  "start a project",
  "start your project",
  "build my store",
  "discuss saas project",
  "schedule discussion",
  "choose starter",
  "choose business",
  "launch store",
  "most chosen",
  "get started",
  "book a call",
];

function matchesQuoteCta(lowerText: string): string | undefined {
  const phrase = QUOTE_CTA_PHRASES.find((p) => lowerText.includes(p));
  if (phrase) return phrase;
  if (/\b(quote|proposal)\b/.test(lowerText)) return "quote_cta";
  return undefined;
}

const GA_CTA_PHRASES = [
  ...QUOTE_CTA_PHRASES,
  "view pricing",
  "contact us",
  "let's talk",
  "let’s talk",
  "pricing",
];

function inferButtonLocation(el: HTMLElement, pathname: string): string {
  const explicit = el.dataset.waLocation || el.dataset.trackLocation;
  if (explicit) return explicit;

  if (el.id === "floating-whatsapp-cta" || el.id === "floating-quote-cta") {
    return "floating_cta";
  }
  if (el.id === "hero-primary-cta") return "hero";
  if (el.closest("header")) return "navbar";
  if (el.closest("footer")) return "footer";
  if (el.closest(".enquiry-strip")) return "quick_enquiry_strip";

  const cleanPath =
    pathname === "/" ? "home" : pathname.replace(/^\//, "").replace(/\//g, "_");
  return cleanPath || "page";
}

function inferServiceCategory(el: HTMLElement, pathname: string): string {
  const explicit = el.dataset.waCategory || el.dataset.trackCategory;
  if (explicit) return explicit;

  if (pathname.startsWith("/services/ecommerce")) return "ecommerce_development";
  if (pathname.startsWith("/services/seo") || pathname.includes("seo")) {
    return "seo_services";
  }
  if (pathname.startsWith("/services/maintenance") || pathname === "/maintenance") {
    return "website_maintenance";
  }
  if (
    pathname.startsWith("/services") ||
    pathname.includes("web-design") ||
    pathname.includes("web-development")
  ) {
    return "web_design_development";
  }
  if (pathname.includes("digital-marketing")) return "digital_marketing";
  if (pathname.includes("graphic-designing")) return "graphic_design";
  if (pathname.startsWith("/saas")) return "saas_product";
  if (pathname.startsWith("/pricing")) return "pricing_plans";
  if (pathname.startsWith("/portfolio") || pathname.startsWith("/case-studies")) {
    return "portfolio_inquiry";
  }
  return "general_consultation";
}

export default function MarketingTracker() {
  const pathname = usePathname() || "/";
  const trackedScrollDepths = useRef<Record<number, boolean>>({});

  // 1. Track SPA page change pageviews in GA4 / GTM (Meta Pixel PageView is handled by components/MetaPixel.tsx)
  useEffect(() => {
    if (pathname && !isExcludedRoute(pathname)) {
      pageview(pathname);
      trackedScrollDepths.current = { 25: false, 50: false, 75: false, 90: false };
    }
  }, [pathname]);

  // 2. Track global CTA clicks, WhatsApp/Phone/Email interactions, Time-on-site, and Scroll depth
  useEffect(() => {
    if (isExcludedRoute(pathname)) {
      return;
    }

    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest("a");
      if (anchor) {
        const href = anchor.getAttribute("href") || "";
        const text = (
          anchor.innerText ||
          anchor.getAttribute("aria-label") ||
          ""
        ).trim();
        const buttonLocation = inferButtonLocation(anchor, pathname);
        const serviceCategory = inferServiceCategory(anchor, pathname);

        // A. WhatsApp CTA click (Standard Event: Contact — never treated as Lead)
        if (href.includes("wa.me") || href.includes("whatsapp.com")) {
          trackMetaContact({
            contact_method: "whatsapp",
            button_location: buttonLocation,
            service_category: serviceCategory,
          });
          trackCtaClick("WhatsApp Clicked", buttonLocation);
          return;
        }

        // B. Phone Call CTA click (Standard Event: Contact)
        if (href.startsWith("tel:")) {
          trackMetaContact({
            contact_method: "phone",
            button_location: buttonLocation,
          });
          trackCtaClick("Phone Call Clicked", buttonLocation);
          return;
        }

        // C. Email CTA click (Standard Event: Contact)
        if (href.startsWith("mailto:")) {
          trackMetaContact({
            contact_method: "email",
            button_location: buttonLocation,
          });
          trackCtaClick("Email Clicked", buttonLocation);
          return;
        }

        // D. Portfolio live project click (Standard Event: ViewContent)
        const projectName = anchor.dataset.projectName;
        if (projectName) {
          trackMetaViewContent(
            {
              content_name: projectName,
              content_category: "Portfolio Project",
              content_type: "portfolio",
            },
            `portfolio-click:${projectName}`,
            pathname
          );
        }

        // E. Quote / Proposal / Consultation CTA click (Custom Event: GetQuoteClick)
        const lowerText = text.toLowerCase();
        const matchedQuote = matchesQuoteCta(lowerText);
        if (matchedQuote || anchor.dataset.metaEvent === "GetQuoteClick") {
          trackMetaGetQuoteClick({
            button_location: buttonLocation,
            service_category: serviceCategory,
            cta_label: text.slice(0, 60) || matchedQuote || "get_quote",
          });
        }

        const matchedGaPhrase = GA_CTA_PHRASES.find((phrase) =>
          lowerText.includes(phrase)
        );
        if (matchedGaPhrase) {
          trackCtaClick(`Link - ${matchedGaPhrase}`, href.split("?")[0]);
        }
        return;
      }

      const button = target.closest("button");
      if (button) {
        // Ignore form submit buttons so failed validations/submissions don't emit quote events
        if (button.type === "submit" || button.closest("form")) {
          return;
        }

        const text = (
          button.innerText ||
          button.getAttribute("aria-label") ||
          ""
        ).trim();
        const lowerText = text.toLowerCase();
        const buttonLocation = inferButtonLocation(button, pathname);
        const serviceCategory = inferServiceCategory(button, pathname);

        const matchedQuote = matchesQuoteCta(lowerText);
        if (matchedQuote || button.dataset.metaEvent === "GetQuoteClick") {
          trackMetaGetQuoteClick({
            button_location: buttonLocation,
            service_category: serviceCategory,
            cta_label: text.slice(0, 60) || matchedQuote || "get_quote",
          });
        }

        const matchedGaPhrase = GA_CTA_PHRASES.find((phrase) =>
          lowerText.includes(phrase)
        );
        if (matchedGaPhrase) {
          trackCtaClick(`Button - ${matchedGaPhrase}`);
        }
      }
    };

    const handleScroll = () => {
      const scrollHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (scrollHeight <= 0) return;

      const scrollPercent = Math.round((window.scrollY / scrollHeight) * 100);
      const targets = [25, 50, 75, 90];

      targets.forEach((targetPercent) => {
        if (
          scrollPercent >= targetPercent &&
          !trackedScrollDepths.current[targetPercent]
        ) {
          trackedScrollDepths.current[targetPercent] = true;
          trackEvent("scroll_depth", {
            percentage: targetPercent,
            page_path: pathname,
          });
        }
      });
    };

    const timer30s = setTimeout(() => {
      trackEvent("time_on_site", { duration: 30 });
    }, 30000);

    const timer60s = setTimeout(() => {
      trackEvent("time_on_site", { duration: 60 });
    }, 60000);

    document.addEventListener("click", handleGlobalClick);
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      document.removeEventListener("click", handleGlobalClick);
      window.removeEventListener("scroll", handleScroll);
      clearTimeout(timer30s);
      clearTimeout(timer60s);
    };
  }, [pathname]);

  return null;
}
