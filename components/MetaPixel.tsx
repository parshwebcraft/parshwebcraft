"use client";

import { useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import { onConsentUpdated, hasMarketingConsent } from "../lib/consent";
import {
  getViewContentForPath,
  isExcludedRoute,
  isProductionDomain,
  revokeMetaConsent,
  trackMetaPageView,
  trackMetaViewContent,
} from "../lib/metaPixel";

export default function MetaPixel() {
  const pathname = usePathname() || "/";

  const syncTrackingForRoute = useCallback((currentPath: string) => {
    if (!isProductionDomain() || isExcludedRoute(currentPath)) {
      return;
    }

    if (!hasMarketingConsent()) {
      return;
    }

    // Fire PageView once per actual route visit, then ViewContent if applicable
    trackMetaPageView(currentPath);

    const viewContent = getViewContentForPath(currentPath);
    if (viewContent) {
      trackMetaViewContent(viewContent, currentPath, currentPath);
    }
  }, []);

  // Track initial load and SPA navigation
  useEffect(() => {
    syncTrackingForRoute(pathname);
  }, [pathname, syncTrackingForRoute]);

  // React immediately when user grants or withdraws marketing consent
  useEffect(() => {
    return onConsentUpdated((prefs) => {
      if (prefs.marketing) {
        syncTrackingForRoute(pathname);
      } else {
        revokeMetaConsent();
      }
    });
  }, [pathname, syncTrackingForRoute]);

  return null;
}
