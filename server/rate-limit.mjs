const ipBuckets = new Map();
const userBuckets = new Map();
const abuseBuckets = new Map();

const IP_WINDOW_MS = 60 * 1000;
const IP_LIMIT = Number(process.env.RATE_LIMIT_PER_IP || 80);
const USER_WINDOW_MS = 10 * 60 * 1000;
const USER_LIMIT = Number(process.env.RATE_LIMIT_PER_USER || 40);

function now() {
  return Date.now();
}

function prune(bucket, windowMs) {
  const cutoff = now() - windowMs;
  while (bucket.length && bucket[0] < cutoff) {
    bucket.shift();
  }
}

function touch(map, key, windowMs) {
  const list = map.get(key) || [];
  prune(list, windowMs);
  list.push(now());
  map.set(key, list);
  return list;
}

export function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function checkRateLimits({ ip, userId }) {
  const ipHits = touch(ipBuckets, ip || "unknown", IP_WINDOW_MS);
  if (ipHits.length > IP_LIMIT) {
    return {
      allowed: false,
      error: "Too many requests from this IP. Please slow down and try again shortly.",
      stage: "rate_limit",
    };
  }

  if (userId) {
    const userHits = touch(userBuckets, userId, USER_WINDOW_MS);
    if (userHits.length > USER_LIMIT) {
      return {
        allowed: false,
        error: "Interview limit reached for this user window. Please wait a few minutes before continuing.",
        stage: "rate_limit",
      };
    }
  }

  return { allowed: true };
}

export function checkAbuse({ ip, answer }) {
  const trimmed = String(answer || "").trim().toLowerCase();
  if (!trimmed) {
    return { allowed: true };
  }

  const key = `${ip}::${trimmed}`;
  const count = (abuseBuckets.get(key) || 0) + 1;
  abuseBuckets.set(key, count);

  if (trimmed.length > 12000) {
    return {
      allowed: false,
      error: "Answer payload is too large. Please keep responses concise.",
      stage: "validation",
    };
  }

  if (count > 6) {
    return {
      allowed: false,
      error: "Repeated identical submissions were detected. Please revise your answer before sending again.",
      stage: "abuse",
    };
  }

  return { allowed: true };
}

