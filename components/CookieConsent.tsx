"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import {
  getStoredConsent,
  onConsentUpdated,
  onOpenPreferences,
  saveConsent,
} from "../lib/consent";
import { isExcludedRoute } from "../lib/metaPixel";

export default function CookieConsent() {
  const pathname = usePathname() || "/";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  const titleId = useId();
  const analyticsDescId = useId();
  const marketingDescId = useId();

  const [mounted, setMounted] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(true);
  const [marketingEnabled, setMarketingEnabled] = useState(false);

  useEffect(() => {
    setMounted(true);
    const stored = getStoredConsent();
    if (!stored) {
      setShowBanner(true);
      setAnalyticsEnabled(true);
      setMarketingEnabled(false);
    } else {
      setShowBanner(false);
      setAnalyticsEnabled(stored.analytics);
      setMarketingEnabled(stored.marketing);
    }

    const unsubUpdate = onConsentUpdated((prefs) => {
      setAnalyticsEnabled(prefs.analytics);
      setMarketingEnabled(prefs.marketing);
      setShowBanner(false);
    });

    const unsubOpen = onOpenPreferences(() => {
      const latest = getStoredConsent();
      if (latest) {
        setAnalyticsEnabled(latest.analytics);
        setMarketingEnabled(latest.marketing);
      }
      const dialog = dialogRef.current;
      if (dialog && !dialog.open) {
        dialog.showModal();
      }
    });

    return () => {
      unsubUpdate();
      unsubOpen();
    };
  }, []);

  // Support light-dismiss on backdrop click even where <dialog closedby="any"> is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    const onClose = () => {
      dialog.returnValue = "";
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    dialog.addEventListener("close", onClose);

    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
      dialog.removeEventListener("close", onClose);
    };
  }, [mounted]);

  if (!mounted || isExcludedRoute(pathname)) {
    return null;
  }

  function handleAcceptAll() {
    saveConsent({ analytics: true, marketing: true });
    setShowBanner(false);
    if (dialogRef.current?.open) {
      dialogRef.current.close("accept");
    }
  }

  function handleRejectNonEssential() {
    saveConsent({ analytics: false, marketing: false });
    setShowBanner(false);
    if (dialogRef.current?.open) {
      dialogRef.current.close("reject");
    }
  }

  function handleSavePreferences() {
    saveConsent({ analytics: analyticsEnabled, marketing: marketingEnabled });
    setShowBanner(false);
    if (dialogRef.current?.open) {
      dialogRef.current.close("save");
    }
  }

  function handleOpenPreferences() {
    const latest = getStoredConsent();
    if (latest) {
      setAnalyticsEnabled(latest.analytics);
      setMarketingEnabled(latest.marketing);
    }
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  return (
    <>
      {showBanner && (
        <aside
          aria-label="Cookie consent"
          className="fixed bottom-4 left-1/2 z-[70] w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 rounded-2xl border border-[#f3d07a]/25 bg-[#0b1020]/95 p-4 text-slate-200 shadow-[0_14px_45px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-xs leading-5 text-slate-300 sm:text-sm">
              <p className="font-semibold text-white">
                Cookie &amp; Privacy Preferences
              </p>
              <p>
                We use essential cookies for site security and optional marketing cookies
                (Meta Pixel) only with your consent to measure enquiries and improve ads.{" "}
                <Link
                  href="/cookie-policy"
                  className="text-[#f3d07a] underline underline-offset-2 hover:brightness-110"
                >
                  Cookie Policy
                </Link>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenPreferences}
                className="min-h-[38px] rounded-lg px-3 py-2 text-xs font-medium text-[#f3d07a] transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#f3d07a]"
              >
                Preferences
              </button>
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className="min-h-[38px] rounded-lg border border-white/20 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#f3d07a]"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="min-h-[38px] rounded-lg bg-[#f3d07a] px-4 py-2 text-xs font-semibold text-black transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-white"
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Native accessible modal dialog for granular cookie consent preferences */}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-white/15 bg-[#0b1020] p-0 text-slate-200 shadow-[0_24px_64px_rgba(0,0,0,0.8)]"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h1 id={titleId} className="text-lg font-bold text-white">
                Manage Cookie Preferences
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Choose which optional tracking technologies ParshWebCraft may enable.
                You can update or withdraw consent anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close cookie preferences"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="my-5 space-y-4">
            {/* Strictly Necessary */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Strictly Necessary
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Required for security, spam protection, and saving your consent choices.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#f3d07a]/15 px-2.5 py-1 text-[11px] font-semibold text-[#f3d07a]">
                  Always Active
                </span>
              </div>
            </div>

            {/* Analytics */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="pr-2">
                  <label
                    htmlFor="consent-analytics-toggle"
                    className="text-sm font-semibold text-white cursor-pointer"
                  >
                    Analytics &amp; Performance
                  </label>
                  <p id={analyticsDescId} className="mt-0.5 text-xs text-slate-400">
                    Helps us understand page visits and website performance using aggregated metrics.
                  </p>
                </div>
                <input
                  id="consent-analytics-toggle"
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                  aria-describedby={analyticsDescId}
                  className="h-5 w-5 shrink-0 cursor-pointer accent-[#f3d07a]"
                />
              </div>
            </div>

            {/* Marketing (Meta Pixel) */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="pr-2">
                  <label
                    htmlFor="consent-marketing-toggle"
                    className="text-sm font-semibold text-white cursor-pointer"
                  >
                    Marketing &amp; Conversion Tracking (Meta Pixel)
                  </label>
                  <p id={marketingDescId} className="mt-0.5 text-xs text-slate-400">
                    Enables Meta Pixel on parshwebcraft.in to measure ad conversions and enquiry
                    CTAs. Disabled until you opt in. No form contents or PII are shared.
                  </p>
                </div>
                <input
                  id="consent-marketing-toggle"
                  type="checkbox"
                  checked={marketingEnabled}
                  onChange={(e) => setMarketingEnabled(e.target.checked)}
                  aria-describedby={marketingDescId}
                  className="h-5 w-5 shrink-0 cursor-pointer accent-[#f3d07a]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/privacy"
              onClick={() => dialogRef.current?.close()}
              className="text-center text-xs text-slate-400 underline underline-offset-2 hover:text-[#f3d07a] sm:text-left"
            >
              Privacy Policy
            </Link>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={handleRejectNonEssential}
                className="min-h-[40px] rounded-lg border border-white/20 px-4 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
              >
                Reject All
              </button>
              <button
                type="button"
                onClick={handleSavePreferences}
                className="min-h-[40px] rounded-lg border border-[#f3d07a]/50 px-4 py-2 text-xs font-semibold text-[#f3d07a] transition hover:bg-[#f3d07a]/10"
              >
                Save Preferences
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="min-h-[40px] rounded-lg bg-[#f3d07a] px-4 py-2 text-xs font-semibold text-black transition hover:brightness-95"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
