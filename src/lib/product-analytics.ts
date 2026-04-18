import { API_BASE } from "@/lib/api-config";

const QUEUE_KEY = "productAnalyticsQueue";

type QueuedEvent = {
  event: string;
  metadata: Record<string, unknown>;
  accessToken?: string | null;
  critical?: boolean;
  createdAt: number;
};

let initialized = false;

function readQueue(): QueuedEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedEvent[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(-50)));
  } catch {
    // ignore storage failures
  }
}

function enqueueEvent(item: QueuedEvent) {
  const current = readQueue();
  current.push(item);
  writeQueue(current);
}

async function postEvent(accessToken: string | null | undefined, event: string, metadata: Record<string, unknown>) {
  const response = await fetch(`${API_BASE}/analytics/event`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({ event, metadata }),
    keepalive: true,
  });

  if (!response.ok) {
    throw new Error(`Analytics request failed: ${response.status}`);
  }

  const data = await response.json().catch(() => ({ success: false }));
  if (!data.success) {
    throw new Error(data.error || "Analytics request failed");
  }
}

async function flushAnalyticsQueue() {
  const queue = readQueue();
  if (!queue.length) return;

  const remaining: QueuedEvent[] = [];
  for (const item of queue) {
    try {
      await postEvent(item.accessToken, item.event, item.metadata);
    } catch {
      remaining.push(item);
    }
  }
  writeQueue(remaining);
}

function initAnalyticsQueue() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  window.addEventListener("online", () => {
    void flushAnalyticsQueue();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void flushAnalyticsQueue();
    }
  });

  void flushAnalyticsQueue();
}

export async function trackProductEvent(
  accessToken: string | null | undefined,
  event: string,
  metadata: Record<string, unknown> = {},
  options: { critical?: boolean } = {},
) {
  initAnalyticsQueue();

  if (
    options.critical &&
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function"
  ) {
    try {
      const payload = new Blob([JSON.stringify({ event, metadata })], {
        type: "application/json",
      });
      const beaconSent = navigator.sendBeacon(`${API_BASE}/analytics/event`, payload);
      if (beaconSent) {
        return;
      }
    } catch {
      // fall through to queued fetch path
    }
  }

  try {
    await postEvent(accessToken, event, metadata);
  } catch (error) {
    console.error("[PRODUCT ANALYTICS] failed to track event:", error);
    enqueueEvent({
      accessToken,
      event,
      metadata,
      critical: options.critical,
      createdAt: Date.now(),
    });
  }
}

export async function submitHelpfulFeedback(
  accessToken: string | null | undefined,
  payload: { interviewId?: string | null; helpful: boolean; feedbackText?: string },
) {
  const response = await fetch(`${API_BASE}/product-feedback`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  return response.json().catch(() => ({ success: false, error: "Feedback service unavailable." }));
}
