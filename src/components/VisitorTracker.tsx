"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_PREFIX = "visitor-track:";
// Skip repeat alerts for the same path within this window (Strict Mode, re-mounts).
const COOLDOWN_MS = 60_000;

export function VisitorTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;

    const now = Date.now();
    const storageKey = `${STORAGE_PREFIX}${pathname}`;

    try {
      const lastSent = Number(window.sessionStorage.getItem(storageKey) ?? "0");
      if (Number.isFinite(lastSent) && lastSent > 0 && now - lastSent < COOLDOWN_MS) return;
      window.sessionStorage.setItem(storageKey, String(now));
    } catch {
      // sessionStorage can be unavailable (private mode); send without the guard.
    }

    if (/bot|crawl|spider|headless|preview/i.test(navigator.userAgent)) return;

    const body = JSON.stringify({
      path: `${pathname}${window.location.search}`,
      referrer: document.referrer || "",
      title: document.title || "",
      eventType: "pageview",
    });

    const sent = (() => {
      try {
        if (typeof navigator.sendBeacon !== "function") return false;
        const blob = new Blob([body], { type: "application/json" });
        return navigator.sendBeacon("/api/track", blob);
      } catch {
        return false;
      }
    })();

    if (sent) return;

    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // Tracking must never break the page.
    });
  }, [pathname]);

  return null;
}
