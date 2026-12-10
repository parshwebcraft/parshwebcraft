"use client";

import { useEffect, useState } from "react";
import {
  getStoredConsent,
  onConsentUpdated,
  openCookiePreferences,
  withdrawMarketingConsent,
} from "../lib/consent";

export default function ManageCookiesButton() {
  const [marketingActive, setMarketingActive] = useState(false);

  useEffect(() => {
    const sync = () => {
      const stored = getStoredConsent();
      setMarketingActive(stored?.marketing === true);
    };
    sync();
    return onConsentUpdated(sync);
  }, []);

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={openCookiePreferences}
        className="rounded-lg bg-[#f3d07a] px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-95"
      >
        Manage Cookie Preferences
      </button>
      {marketingActive && (
        <button
          type="button"
          onClick={() => withdrawMarketingConsent()}
          className="rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:bg-white/10"
        >
          Withdraw Marketing Consent
        </button>
      )}
    </div>
  );
}
