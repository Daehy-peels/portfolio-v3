"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  IGNORE_STORAGE_KEY,
  isBotUserAgent,
  isTrackingIgnored,
  sendTrackPayload,
} from "@/lib/track";

const STORAGE_PREFIX = "visitor-track:";
// Skip repeat alerts for the same path within this window (Strict Mode, re-mounts).
const COOLDOWN_MS = 60_000;

function syncIgnoreFlag() {
  try {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("ignore");
    if (value === "true") {
      window.localStorage.setItem(IGNORE_STORAGE_KEY, "1");
    } else if (value === "false") {
      window.localStorage.removeItem(IGNORE_STORAGE_KEY);
    }
  } catch {
    // localStorage can be unavailable (private mode); ignore the flag.
  }
}

export function VisitorTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;

    syncIgnoreFlag();
    if (isTrackingIgnored() || isBotUserAgent()) return;

    const now = Date.now();
    const storageKey = `${STORAGE_PREFIX}${pathname}`;

    try {
      const lastSent = Number(window.sessionStorage.getItem(storageKey) ?? "0");
      if (Number.isFinite(lastSent) && lastSent > 0 && now - lastSent < COOLDOWN_MS) return;
      window.sessionStorage.setItem(storageKey, String(now));
    } catch {
      // sessionStorage can be unavailable (private mode); send without the guard.
    }

    sendTrackPayload({
      path: `${pathname}${window.location.search}`,
      referrer: document.referrer || "",
      title: document.title || "",
      eventType: "pageview",
    });
  }, [pathname]);

  return null;
}
