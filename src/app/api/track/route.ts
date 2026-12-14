import type { NextRequest } from "next/server";

const MAX_FIELD_LENGTH = 300;
const MAX_BODY_LENGTH = 4096;

// Obvious crawlers, preview fetchers and CLI tools. Real visitors are kept.
const BOT_PATTERN =
  /bot\b|crawler|spider|slurp|curl|wget|python-requests|python-urllib|httpclient|okhttp|go-http-client|axios|node-fetch|headless|phantomjs|puppeteer|playwright|lighthouse|pagespeed|pingdom|uptime|monitor|preview|facebookexternalhit|embedly|slackbot|discordbot|whatsapp|skypeuripreview|vkshare|scrapy|java\//i;

type TrackPayload = {
  path?: unknown;
  referrer?: unknown;
  title?: unknown;
  eventType?: unknown;
};

type RequestInfo = {
  path: string;
  referrer: string;
  title: string;
  eventType: string;
  ip: string;
  country: string;
  city: string;
  userAgent: string;
};

function asText(value: unknown, fallback = "", max = MAX_FIELD_LENGTH): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ");
  if (!trimmed) return fallback;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function firstHeader(request: NextRequest, name: string): string {
  const value = request.headers.get(name);
  return value ? value.trim() : "";
}

function decodeHeader(value: string): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function clientIp(request: NextRequest): string {
  const forwarded = firstHeader(request, "x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return firstHeader(request, "x-real-ip") || "Unknown";
}

function summariseUserAgent(ua: string): string {
  if (!ua) return "Unknown client";

  const browser = /Edg(?:e|A|iOS)?\//i.test(ua)
    ? "Edge"
    : /OPR\/|Opera/i.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS\//i.test(ua)
        ? "Firefox"
        : /CriOS\//i.test(ua)
          ? "Chrome (iOS)"
          : /Chrome\/|Chromium\//i.test(ua)
            ? "Chrome"
            : /Safari\//i.test(ua)
              ? "Safari"
              : "Unknown browser";

  const os = /Windows NT/i.test(ua)
    ? "Windows"
    : /Android/i.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/i.test(ua)
        ? "iOS"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Unknown OS";

  const device = /iPad|Tablet/i.test(ua)
    ? "tablet"
    : /Mobi|iPhone|Android/i.test(ua)
      ? "mobile"
      : "desktop";

  return `${browser} on ${os} (${device})`;
}

function formatMessage(info: RequestInfo): string {
  const timestamp = `${new Date().toISOString().replace("T", " ").slice(0, 16)} UTC`;
  const location = [info.country, info.city].filter(Boolean).join(", ") || "Unknown";

  return [
    "New portfolio visit",
    `Path: ${info.path}`,
    `Title: ${info.title || "Unknown"}`,
    `Event: ${info.eventType}`,
    `Referrer: ${info.referrer || "Direct / None"}`,
    `Location: ${location}`,
    `Time: ${timestamp}`,
    `Client: ${summariseUserAgent(info.userAgent)}`,
    `IP: ${info.ip}`,
  ].join("\n");
}

async function readPayload(request: NextRequest): Promise<TrackPayload> {
  try {
    const raw = await request.text();
    if (!raw || raw.length > MAX_BODY_LENGTH) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as TrackPayload;
  } catch {
    // Malformed or empty body is not an error for tracking.
    return {};
  }
}

export async function POST(request: NextRequest) {
  const body = await readPayload(request);

  const info: RequestInfo = {
    path: asText(body.path, "/"),
    title: asText(body.title),
    eventType: asText(body.eventType, "pageview", 40),
    referrer: asText(body.referrer) || asText(firstHeader(request, "referer")),
    country: decodeHeader(firstHeader(request, "x-vercel-ip-country")),
    city: decodeHeader(firstHeader(request, "x-vercel-ip-city")),
    ip: clientIp(request),
    userAgent: firstHeader(request, "user-agent"),
  };

  if (BOT_PATTERN.test(info.userAgent)) {
    return Response.json({ ok: true, skipped: "bot" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn(
      "[visitor-tracker] Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to receive visit alerts.",
    );
    return Response.json({ ok: true, skipped: "telegram-not-configured" });
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: formatMessage(info),
        disable_web_page_preview: true,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(`[visitor-tracker] Telegram send failed (${response.status}): ${detail.slice(0, 200)}`);
      return Response.json({ ok: true, sent: false });
    }

    return Response.json({ ok: true, sent: true });
  } catch (error) {
    console.warn("[visitor-tracker] Telegram request error:", error);
    return Response.json({ ok: true, sent: false });
  }
}
