export const IGNORE_STORAGE_KEY = "portfolio_ignore_track";

const BOT_UA_PATTERN = /bot|crawl|spider|headless|preview/i;

export type TrackPayload = {
  path: string;
  referrer: string;
  title: string;
  eventType: "pageview" | "click";
};

export function isTrackingIgnored(): boolean {
  try {
    return window.localStorage.getItem(IGNORE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isBotUserAgent(): boolean {
  return BOT_UA_PATTERN.test(navigator.userAgent);
}

export function sendTrackPayload(payload: TrackPayload): void {
  const body = JSON.stringify(payload);

  try {
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/track", blob)) return;
    }
  } catch {
    // Fall through to fetch.
  }

  void fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {
    // Tracking must never break the page.
  });
}

export function trackClick(label: string): void {
  if (isTrackingIgnored() || isBotUserAgent()) return;

  sendTrackPayload({
    path: `${window.location.pathname}${window.location.search}`,
    referrer: document.referrer || "",
    title: label,
    eventType: "click",
  });
}
