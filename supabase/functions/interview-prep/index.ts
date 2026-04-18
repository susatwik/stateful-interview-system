import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js";
import {
  callGeminiInterviewEngine,
  type FocusMode,
  type GeminiQuestion,
  type InterviewCategory,
} from "../_shared/gemini-engine.ts";
import {
  extractStructuredResumeData,
  generateInterviewPrep,
  pickRole,
} from "../_shared/career-tools.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const RESPONSE_VERSION = 1;
const FOCUS_MODES: FocusMode[] = ["delivery", "challenges", "optimization", "system-design"];
const STRICT_STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have", "if", "in", "into", "is",
  "it", "its", "of", "on", "or", "that", "the", "their", "there", "these", "this", "to", "was", "were", "will",
  "with", "you", "your", "about", "after", "all", "also", "any", "been", "being", "but", "can", "did", "do",
  "does", "each", "few", "had", "her", "here", "him", "his", "how", "into", "just", "more", "most", "our",
  "over", "such", "than", "them", "then", "they", "too", "very", "what", "when", "where", "which", "while", "who",
]);

type AiRow = {
  id: string;
  response: { questions?: GeminiQuestion[] } | null;
  confidence: number | null;
  low_reliability: boolean | null;
  focus_mode: string | null;
  status: string;
  created_at: string;
  latency_ms: number | null;
};

type InterviewPrepResponseBody = ReturnType<typeof buildFallbackResponse> | {
  success: true;
  questions: GeminiQuestion[];
  mode: "gemini";
  provider: "gemini";
  confidence: number;
  cached: false;
  focusMode: FocusMode;
  timestamp: string;
  latencyMs: number;
  slowResponse: boolean;
  lowReliability: boolean;
  regenerated: boolean;
  version: number;
};

console.log("FUNCTION DEPLOYED VERSION: GEMINI_DIRECT_V1");

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function debugErrorResponse(message: string, stage: "auth" | "request" | "cache" | "gemini" | "db" | "server", debug: string) {
  return jsonResponse({
    success: false,
    error: message,
    stage,
    debug,
  }, 200);
}

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+\s.#/-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeMeaningful(value: string) {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length > 2 && !STRICT_STOPWORDS.has(token));
}

async function hashResume(resumeText: string) {
  const normalized = tokenizeMeaningful(resumeText).join(" ");
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function pickFocusMode(variant: number): FocusMode {
  const normalizedVariant = Number.isFinite(variant) ? Math.abs(variant) : 0;
  return FOCUS_MODES[normalizedVariant % FOCUS_MODES.length];
}

function getWordCount(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function uniqueLower(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getResumeKeywords(resumeText: string) {
  const data = extractStructuredResumeData(resumeText);
  return uniqueLower([
    data.name,
    ...data.projects,
    ...data.skills,
    ...data.roles,
    ...data.technologies,
    ...data.achievements,
  ].filter(Boolean));
}

function looksLikePlaceholder(value: string) {
  return /lorem ipsum|placeholder|your answer|insert|example answer|to be filled/i.test(value);
}

function mentionsUnknownResumeEntities(questions: GeminiQuestion[], resumeKeywords: string[]) {
  const resumeSet = new Set(resumeKeywords.map((item) => item.toLowerCase()));
  const suspiciousTerms = ["kubernetes", "aws", "azure", "gcp", "langchain", "redis", "graphql", "next.js"];

  return questions.some((question) => {
    const text = `${question.question} ${question.answer}`.toLowerCase();
    return suspiciousTerms.some((term) => text.includes(term) && !resumeSet.has(term.toLowerCase()));
  });
}

function validateQuestions(questions: GeminiQuestion[]) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { valid: false, reason: "No questions returned" };
  }

  const filtered = questions.filter((question) =>
    typeof question.question === "string" &&
    typeof question.answer === "string" &&
    Array.isArray(question.keyPoints) &&
    question.question.trim().length > 10 &&
    getWordCount(question.answer) >= 80 &&
    !looksLikePlaceholder(question.question) &&
    !looksLikePlaceholder(question.answer)
  );

  if (filtered.length < Math.min(questions.length, 4)) {
    return { valid: false, reason: "Gemini returned incomplete or shallow questions" };
  }

  const questionSet = new Set(filtered.map((item) => item.question.trim().toLowerCase()));
  if (questionSet.size !== filtered.length) {
    return { valid: false, reason: "Gemini returned duplicate questions" };
  }

  return { valid: true, questions: filtered.slice(0, 8) };
}

function computeConfidence(questions: GeminiQuestion[], resumeKeywords: string[]) {
  const answers = questions.map((item) => item.answer).join(" ");
  const answerWords = getWordCount(answers);
  const completeness = Math.min(100, Math.round((answerWords / Math.max(questions.length * 90, 1)) * 100));

  const answerText = `${questions.map((item) => `${item.question} ${item.answer}`).join(" ")}`.toLowerCase();
  const overlapHits = resumeKeywords.filter((keyword) => answerText.includes(keyword.toLowerCase())).length;
  const overlap = resumeKeywords.length === 0 ? 60 : Math.min(100, Math.round((overlapHits / resumeKeywords.length) * 100));

  const starHits = questions.filter((question) => {
    const answer = question.answer.toLowerCase();
    return answer.includes("situation") && answer.includes("task") && answer.includes("action") && answer.includes("result");
  }).length;
  const starStructure = Math.round((starHits / questions.length) * 100);

  const uniqueQuestions = new Set(questions.map((item) => item.question.trim().toLowerCase())).size;
  const uniqueness = Math.round((uniqueQuestions / questions.length) * 100);

  return Math.max(
    0,
    Math.min(
      100,
      Math.round((completeness * 0.3) + (overlap * 0.3) + (starStructure * 0.2) + (uniqueness * 0.2)),
    ),
  );
}

async function persistAiResponse(
  supabase: ReturnType<typeof createClient>,
  payload: Record<string, unknown>,
) {
  console.log("STEP 3: DB insert starting");
  console.log("DB insert payload:", payload);

  const { error } = await supabase.from("ai_responses").insert(payload);
  if (error) {
    console.error("DB ERROR:", error);
    return {
      ok: false as const,
      response: debugErrorResponse("Database insert failed", "db", error.message),
    };
  }

  return { ok: true as const };
}

async function pruneOldResponses(supabase: ReturnType<typeof createClient>, userId: string) {
  const { data, error } = await supabase
    .from("ai_responses")
    .select("id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .range(50, 500);

  if (error || !data || data.length === 0) return;

  const ids = data.map((item) => item.id);
  await supabase.from("ai_responses").delete().in("id", ids);
}

async function lookupCache(args: {
  supabase: ReturnType<typeof createClient>;
  userId: string;
  resumeHash: string;
  resumeUpdatedAt: string;
  role: string;
  category: InterviewCategory;
  focusMode: FocusMode;
}) {
  console.log("STEP 2: Cache lookup starting");
  const { supabase, userId, resumeHash, resumeUpdatedAt, role, category, focusMode } = args;

  const exact = await supabase
    .from("ai_responses")
    .select("id,response,confidence,low_reliability,focus_mode,status,created_at,latency_ms")
    .eq("user_id", userId)
    .eq("resume_hash", resumeHash)
    .eq("resume_updated_at", resumeUpdatedAt)
    .eq("version", RESPONSE_VERSION)
    .eq("role", role)
    .eq("category", category)
    .eq("focus_mode", focusMode)
    .eq("status", "success")
    .gte("confidence", 85)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<AiRow>();

  if (exact.data?.response?.questions?.length) {
    return { hit: true as const, partial: false, row: exact.data };
  }

  const partial = await supabase
    .from("ai_responses")
    .select("id,response,confidence,low_reliability,focus_mode,status,created_at,latency_ms")
    .eq("user_id", userId)
    .eq("resume_hash", resumeHash)
    .eq("resume_updated_at", resumeUpdatedAt)
    .eq("version", RESPONSE_VERSION)
    .eq("role", role)
    .eq("category", category)
    .eq("status", "success")
    .gte("confidence", 90)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<AiRow>();

  if (partial.data?.response?.questions?.length) {
    return { hit: true as const, partial: true, row: partial.data };
  }

  if (exact.error) {
    console.error("Cache lookup failed:", exact.error);
  }

  return { hit: false as const };
}

async function enforceRateLimits(args: {
  supabase: ReturnType<typeof createClient>;
  userId: string;
  sessionId: string;
}) {
  console.log("STEP 1.5: Rate limit check starting");
  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();

  const recentRequests = await args.supabase
    .from("ai_responses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", args.userId)
    .gte("created_at", oneMinuteAgo);

  if ((recentRequests.count ?? 0) >= 5) {
    return debugErrorResponse(
      "Rate limit exceeded. Please wait a minute before generating more interview questions.",
      "request",
      "Per-user limit is 5 requests per minute.",
    );
  }

  const sessionRequests = await args.supabase
    .from("ai_responses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", args.userId)
    .eq("session_id", args.sessionId);

  if ((sessionRequests.count ?? 0) >= 20) {
    return debugErrorResponse(
      "Session generation limit reached. Start a new session or try again later.",
      "request",
      "Per-session limit is 20 interview generations.",
    );
  }

  return null;
}

function buildFallbackResponse(args: {
  resumeText: string;
  jobDescription: string;
  category: InterviewCategory;
  variant: number;
  focusMode: FocusMode;
  reason: string;
}) {
  const local = generateInterviewPrep(args.resumeText, args.jobDescription, args.category, args.variant);

  return {
    questions: local.questions,
    mode: "fallback",
    provider: "local",
    reason: args.reason,
    confidence: 58,
    cached: false,
    focusMode: args.focusMode,
    timestamp: new Date().toISOString(),
    latencyMs: 0,
    slowResponse: false,
    lowReliability: false,
    regenerated: false,
    version: RESPONSE_VERSION,
    success: true,
  };
}

async function mainHandler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  console.log("STEP 1: request received");
  console.log("ENV CHECK:", {
    hasGeminiKey: !!Deno.env.get("GEMINI_API_KEY"),
    hasSupabaseUrl: !!Deno.env.get("SUPABASE_URL"),
    hasServiceRoleKey: !!Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  });
  const authHeader = req.headers.get("Authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "");
  if (!token) {
    return debugErrorResponse("Authorization token is required", "auth", "Missing Bearer token in Authorization header.");
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return debugErrorResponse("Supabase admin configuration is missing", "server", "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set.");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser(token);

  if (userError || !user?.id) {
    console.error("Auth validation failed:", userError);
    return debugErrorResponse("Unauthorized user", "auth", userError?.message || "Supabase auth.getUser returned no user.");
  }
  console.log("STEP 2: auth passed");

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (error) {
    console.error("Payload parse failed:", error);
    return debugErrorResponse(
      "Invalid JSON payload",
      "request",
      error instanceof Error ? error.message : "Failed to parse request body.",
    );
  }

  const {
    resumeText,
    jobDescription,
    category,
    variant,
    userId,
    resumeUpdatedAt,
    sessionId,
  } = body;

  console.log("STEP 1: Payload received", {
    hasResumeText: Boolean(resumeText),
    hasJobDescription: Boolean(jobDescription),
    hasUserId: Boolean(userId),
    hasResumeUpdatedAt: Boolean(resumeUpdatedAt),
    hasSessionId: Boolean(sessionId),
    category,
    variant,
  });

  if (!resumeText || !jobDescription || !userId || !resumeUpdatedAt || !sessionId) {
    return debugErrorResponse(
      "Missing required fields",
      "request",
      `Required: resumeText, jobDescription, userId, resumeUpdatedAt, sessionId`,
    );
  }

  if (user.id !== String(userId)) {
    return debugErrorResponse(
      "Authenticated user does not match request userId",
      "auth",
      `Auth user ${user.id} does not match payload user ${String(userId)}`,
    );
  }

  const safeCategory: InterviewCategory =
    category === "behavioral" || category === "hr" ? category : "technical";
  const safeVariant = Number.isFinite(Number(variant)) ? Number(variant) : 0;
  const focusMode = pickFocusMode(safeVariant);
  const role = pickRole(String(jobDescription));
  const resumeHash = await hashResume(String(resumeText));
  const resumeKeywords = getResumeKeywords(String(resumeText));

  const rateLimitResponse = await enforceRateLimits({
    supabase,
    userId: user.id,
    sessionId: String(sessionId),
  });

  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const cacheHit = await lookupCache({
    supabase,
    userId: user.id,
    resumeHash,
    resumeUpdatedAt: String(resumeUpdatedAt),
    role,
    category: safeCategory,
    focusMode,
  });

  if (cacheHit.hit) {
    const questions = cacheHit.row.response?.questions ?? [];
    return jsonResponse({
      success: true,
      questions,
      mode: "gemini",
      provider: "gemini",
      confidence: cacheHit.row.confidence ?? 0,
      cached: true,
      focusMode: cacheHit.row.focus_mode ?? focusMode,
      timestamp: cacheHit.row.created_at,
      latencyMs: cacheHit.row.latency_ms ?? 0,
      slowResponse: false,
      lowReliability: Boolean(cacheHit.row.low_reliability),
      regenerated: cacheHit.partial,
      version: RESPONSE_VERSION,
    });
  }

  console.log("STEP 3: gemini call starting");
  const geminiResult = await callGeminiInterviewEngine({
    resumeText: String(resumeText),
    jobDescription: String(jobDescription),
    category: safeCategory,
    focusMode,
    retries: 2,
  });

  let responseBody: InterviewPrepResponseBody | undefined;

  if (!geminiResult.success) {
    console.error("Gemini failure:", geminiResult);
    responseBody = buildFallbackResponse({
      resumeText: String(resumeText),
      jobDescription: String(jobDescription),
      category: safeCategory,
      variant: safeVariant,
      focusMode,
      reason: geminiResult.error,
    });
  } else {
    console.log("STEP 4: gemini response received");
    const validated = validateQuestions(geminiResult.data.questions);
    const hallucinated = mentionsUnknownResumeEntities(geminiResult.data.questions, resumeKeywords);

    if (!validated.valid) {
      console.error("Gemini validation failure:", validated.reason);
      responseBody = buildFallbackResponse({
        resumeText: String(resumeText),
        jobDescription: String(jobDescription),
        category: safeCategory,
        variant: safeVariant,
        focusMode,
        reason: validated.reason,
      });
    } else {
      let confidence = computeConfidence(validated.questions, resumeKeywords);
      let regenerated = false;
      let lowReliability = hallucinated;

      if (hallucinated) {
        confidence = Math.max(35, confidence - 20);
      }

      if (confidence < 60) {
        const retryResult = await callGeminiInterviewEngine({
          resumeText: String(resumeText),
          jobDescription: String(jobDescription),
          category: safeCategory,
          focusMode,
          retries: 1,
        });

        if (retryResult.success) {
          const retryValidated = validateQuestions(retryResult.data.questions);
          const retryHallucinated = mentionsUnknownResumeEntities(retryResult.data.questions, resumeKeywords);
          if (retryValidated.valid) {
            const retryConfidence = computeConfidence(retryValidated.questions, resumeKeywords) - (retryHallucinated ? 20 : 0);
            if (retryConfidence >= confidence) {
              regenerated = true;
              confidence = Math.max(0, retryConfidence);
              lowReliability = retryHallucinated;
              responseBody = {
                success: true,
                questions: retryValidated.questions,
                mode: "gemini",
                provider: "gemini",
                confidence,
                cached: false,
                focusMode,
                timestamp: new Date().toISOString(),
                latencyMs: retryResult.latency,
                slowResponse: retryResult.latency > 3000,
                lowReliability,
                regenerated: true,
                version: RESPONSE_VERSION,
              };
            }
          }
        }
      }

      if (!responseBody) {
        if (confidence < 60) {
          responseBody = buildFallbackResponse({
            resumeText: String(resumeText),
            jobDescription: String(jobDescription),
            category: safeCategory,
            variant: safeVariant,
            focusMode,
            reason: "Low-confidence Gemini response",
          });
        } else {
          responseBody = {
            success: true,
            questions: validated.questions,
            mode: "gemini",
            provider: "gemini",
            confidence,
            cached: false,
            focusMode,
            timestamp: new Date().toISOString(),
            latencyMs: geminiResult.latency,
            slowResponse: geminiResult.latency > 3000,
            lowReliability,
            regenerated,
            version: RESPONSE_VERSION,
          };
        }
      }
    }
  }

  if (!responseBody) {
    return debugErrorResponse("Unexpected execution path", "server", "Response body was not assigned before persistence.");
  }

  const persistResult = await persistAiResponse(supabase, {
    user_id: user.id,
    resume_hash: resumeHash,
    resume_updated_at: String(resumeUpdatedAt),
    version: RESPONSE_VERSION,
    role,
    category: safeCategory,
    focus_mode: focusMode,
    session_id: String(sessionId),
    prompt: geminiResult.success ? geminiResult.prompt : `fallback:${"reason" in responseBody ? responseBody.reason : "local-generator"}`,
    response: { questions: responseBody.questions },
    confidence: responseBody.confidence ?? 0,
    status: responseBody.mode === "gemini" ? "success" : "fallback",
    low_reliability: Boolean(responseBody.lowReliability),
    latency_ms: responseBody.latencyMs ?? 0,
    tokens_used: geminiResult.success ? geminiResult.tokensUsed : 0,
  });

  if (!persistResult.ok) {
    return persistResult.response;
  }

  await pruneOldResponses(supabase, user.id);

  return jsonResponse(responseBody, 200);
}

serve(async (req) => {
  try {
    return await mainHandler(req);
  } catch (error) {
    console.error("FATAL ERROR:", error);
    return debugErrorResponse(
      error instanceof Error ? error.message : "Unknown failure",
      "server",
      error instanceof Error ? error.stack || error.message : "Unhandled non-Error exception",
    );
  }
});
