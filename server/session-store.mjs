import crypto from "node:crypto";

const SESSION_TTL_SECONDS = Number(process.env.MOCK_INTERVIEW_SESSION_TTL_SECONDS || 45 * 60);
const redisBaseUrl = process.env.UPSTASH_REDIS_REST_URL || process.env.REDIS_REST_URL || "";
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.REDIS_REST_TOKEN || "";
const isProduction = process.env.NODE_ENV === "production";
const memorySessions = new Map();
const memoryActiveSessions = new Map();

function hasRedisConfig() {
  return Boolean(redisBaseUrl && redisToken);
}

function isExpired(entry) {
  return !entry?.expiresAt || entry.expiresAt <= Date.now();
}

function pruneExpiredMemorySessions() {
  for (const [sessionId, entry] of memorySessions.entries()) {
    if (isExpired(entry)) {
      memorySessions.delete(sessionId);
    }
  }

  for (const [userId, entry] of memoryActiveSessions.entries()) {
    if (isExpired(entry) || !memorySessions.has(entry.sessionId)) {
      memoryActiveSessions.delete(userId);
    }
  }
}

if (!hasRedisConfig() && isProduction) {
  throw new Error("Redis is mandatory for mock interview sessions. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
}

if (!hasRedisConfig() && !isProduction) {
  console.warn("⚠️ Redis not configured — using in-memory store (dev only)");
}

function sessionKey(sessionId) {
  return `mock:session:${sessionId}`;
}

function activeSessionKey(userId) {
  return `mock:active:user:${userId}`;
}

async function redisCommand(path, body = undefined) {
  const response = await fetch(`${redisBaseUrl}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${redisToken}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Redis request failed (${response.status}): ${text || "unknown error"}`);
  }

  return response.json();
}

export function createSessionId() {
  return crypto.randomUUID();
}

export async function getSession(sessionId) {
  if (!sessionId) return null;
  if (!hasRedisConfig()) {
    pruneExpiredMemorySessions();
    const entry = memorySessions.get(sessionId);
    if (!entry) return null;
    entry.expiresAt = Date.now() + (SESSION_TTL_SECONDS * 1000);
    memorySessions.set(sessionId, entry);
    return entry;
  }

  const result = await redisCommand(`/get/${encodeURIComponent(sessionKey(sessionId))}`);
  const raw = result?.result;
  if (!raw) return null;
  const entry = typeof raw === "string" ? JSON.parse(raw) : raw;
  await redisCommand("/set", [
    sessionKey(sessionId),
    JSON.stringify(entry),
    "EX",
    String(SESSION_TTL_SECONDS),
  ]);
  return entry;
}

export async function getActiveSessionForUser(userId) {
  if (!userId) return null;
  if (!hasRedisConfig()) {
    pruneExpiredMemorySessions();
    const activeEntry = memoryActiveSessions.get(userId);
    if (!activeEntry) return null;
    return getSession(activeEntry.sessionId);
  }

  const activeResult = await redisCommand(`/get/${encodeURIComponent(activeSessionKey(userId))}`);
  const sessionId = activeResult?.result;
  if (!sessionId) return null;
  return getSession(sessionId);
}

export async function saveSession(session, metadata = {}) {
  if (!session?.id) {
    throw new Error("Cannot save session without id");
  }

  const entry = {
    session,
    userId: metadata.userId || null,
    metadata,
  };

  if (!hasRedisConfig()) {
    pruneExpiredMemorySessions();
    const expiresAt = Date.now() + (SESSION_TTL_SECONDS * 1000);
    const memoryEntry = { ...entry, expiresAt };
    memorySessions.set(session.id, memoryEntry);
    if (metadata.userId) {
      memoryActiveSessions.set(metadata.userId, { sessionId: session.id, expiresAt });
    }
    return memoryEntry;
  }

  await redisCommand("/set", [
    sessionKey(session.id),
    JSON.stringify(entry),
    "EX",
    String(SESSION_TTL_SECONDS),
  ]);

  if (metadata.userId) {
    await redisCommand("/set", [
      activeSessionKey(metadata.userId),
      session.id,
      "EX",
      String(SESSION_TTL_SECONDS),
    ]);
  }

  return entry;
}
