import dotenv from "dotenv";
import cors from "cors";
import express from "express";
import crypto from "node:crypto";
import { analyzeResumeText } from "./ats-engine.mjs";
import { evaluateAnswer } from "./evaluator.mjs";
import { generateInterviewQuestions } from "./interview-engine.mjs";
import { runMockInterviewTurn } from "./mock-interviewer.mjs";
import { getAuthenticatedUser } from "./auth.mjs";
import { checkAbuse, checkRateLimits, getClientIp } from "./rate-limit.mjs";
import { getSupabaseAdmin } from "./supabase-admin.mjs";
import { getMockInterviewMetrics, recordMockInterviewRequest } from "./observability.mjs";
import { checkUsageLimits } from "./mock-interview-usage.mjs";
import { getAdminMetrics, submitProductFeedback, trackProductError, trackProductEvent } from "./analytics.mjs";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 8787);
const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }

      if (process.env.NODE_ENV !== "production") {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("CORS origin not allowed"));
    },
  }),
);
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "career-compass-api",
    environment: process.env.NODE_ENV || "development",
  });
});

app.get("/health/mock-interview", (_req, res) => {
  try {
    if (!process.env.UPSTASH_REDIS_REST_URL && !process.env.REDIS_REST_URL) {
      return res.json({
        success: false,
        error: "Redis is not configured",
        stage: "redis",
      });
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)) {
      return res.json({
        success: false,
        error: "Supabase admin persistence is not configured",
        stage: "database",
      });
    }

    return res.json({
      success: true,
      server: "running",
      dependencies: {
        redis: "configured",
        supabaseAdmin: "configured",
      },
      metrics: getMockInterviewMetrics(),
    });
  } catch (error) {
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Health check failed",
      stage: "server",
    });
  }
});

app.get("/health/interview", async (_req, res) => {
  console.log("[INTERVIEW HEALTH] health check started");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("[INTERVIEW HEALTH] error:", "Missing GEMINI_API_KEY");
    return res.json({
      success: false,
      error: "Missing GEMINI_API_KEY",
      stage: "env",
    });
  }

  return res.json({
    success: true,
    server: "running",
    gemini: {
      configured: true,
    },
    env: {
      hasGeminiKey: true,
    },
  });
});

app.post("/analyze", (req, res) => {
  const { resumeText, jobDescription } = req.body || {};

  if (typeof resumeText !== "string" || !resumeText.trim()) {
    return res.status(400).json({ error: "resumeText is required" });
  }

  if (typeof jobDescription !== "string" || !jobDescription.trim()) {
    return res.status(400).json({ error: "jobDescription is required" });
  }

  try {
    const result = analyzeResumeText(resumeText, jobDescription);
    return res.json(result);
  } catch (error) {
    console.error("[ATS] analyze failed:", error);
    const message = error instanceof Error ? error.message : "ATS analysis failed";
    const status = message === "Job description parsing failed" ? 422 : 500;
    return res.status(status).json({ error: message });
  }
});

app.post("/generate-interview", async (req, res) => {
  const { resumeText, jobDescription, category, variant } = req.body || {};
  console.log("[INTERVIEW API] request received");
  console.log("[INTERVIEW API] body:", {
    hasResumeText: typeof resumeText === "string" && resumeText.trim().length > 0,
    resumeLength: typeof resumeText === "string" ? resumeText.length : 0,
    hasJobDescription: typeof jobDescription === "string" && jobDescription.trim().length > 0,
    jobDescriptionLength: typeof jobDescription === "string" ? jobDescription.length : 0,
    category,
    variant,
  });

  try {
    const result = await generateInterviewQuestions({
      resumeText,
      jobDescription,
      category,
      variant,
    });

    console.log("[INTERVIEW API] response:", {
      success: result.success,
      questionCount: Array.isArray(result.questions) ? result.questions.length : 0,
      source: result.source,
      cached: result.cached,
      error: result.success ? undefined : result.error,
      stage: result.success ? undefined : result.stage,
    });

    return res.json(result);
  } catch (error) {
    console.error("[INTERVIEW API] error:", error);
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Interview generation failed",
      stage: "server",
    });
  }
});

app.post("/evaluate-answer", async (req, res) => {
  console.log("[EVALUATION API] request received");

  try {
    const { question, answer, role, category } = req.body || {};
    console.log("[EVALUATION API] body:", {
      hasQuestion: typeof question === "string" && question.trim().length > 0,
      hasAnswer: typeof answer === "string" && answer.trim().length > 0,
      role,
      category,
    });

    if (!answer || !String(answer).trim() || String(answer).trim().length < 10) {
      return res.json({
        success: false,
        error: "Answer too short",
        stage: "validation",
      });
    }

    const result = await evaluateAnswer({
      question: String(question || ""),
      answer: String(answer || ""),
      role: String(role || "target role"),
      category: String(category || "technical"),
    });

    if (!result.success) {
      return res.json(result);
    }

    return res.json({
      success: true,
      evaluation: result.evaluation,
    });
  } catch (err) {
    console.error("Evaluation error:", err);
    return res.status(500).json({
      success: false,
      error: "Evaluation failed",
      stage: "server",
    });
  }
});

app.post("/mock-interview-turn", async (req, res) => {
  console.log("✅ /mock-interview-turn HIT");
  const startedAt = Date.now();

  try {
    const { sessionId = "", answer, resumeText = "", jobDescription = "", isStart = false } = req.body || {};
    const ip = getClientIp(req);
    const { user, error: authError } = await getAuthenticatedUser(req);

    if (authError) {
      await trackProductError({
        route: "/mock-interview-turn",
        userId: null,
        errorType: "auth_failure",
        metadata: { authError },
      });
      return res.json({
        success: false,
        error: authError,
        stage: "auth",
      });
    }

    const rateLimit = checkRateLimits({ ip, userId: user?.id || null });
    if (!rateLimit.allowed) {
      recordMockInterviewRequest(Date.now() - startedAt, { failed: true, rateLimited: true });
      await trackProductError({
        route: "/mock-interview-turn",
        userId: user?.id || null,
        errorType: "rate_limit",
        metadata: { ip, sessionId },
      });
      return res.json({
        success: false,
        error: rateLimit.error,
        stage: rateLimit.stage,
      });
    }

    const abuseCheck = checkAbuse({ ip, answer });
    if (!abuseCheck.allowed) {
      recordMockInterviewRequest(Date.now() - startedAt, { failed: true });
      await trackProductError({
        route: "/mock-interview-turn",
        userId: user?.id || null,
        errorType: "abuse_block",
        metadata: { ip },
      });
      return res.json({
        success: false,
        error: abuseCheck.error,
        stage: abuseCheck.stage,
      });
    }

    const usageCheck = await checkUsageLimits(user?.id || null);
    if (!usageCheck.allowed) {
      recordMockInterviewRequest(Date.now() - startedAt, { failed: true, rateLimited: true });
      await trackProductError({
        route: "/mock-interview-turn",
        userId: user?.id || null,
        errorType: "usage_limit",
        metadata: usageCheck.stats || {},
      });
      return res.json({
        success: false,
        error: usageCheck.error,
        stage: usageCheck.stage,
      });
    }

    console.log("[MOCK INTERVIEW API] body:", {
      hasAnswer: typeof answer === "string" && answer.trim().length > 0,
      sessionId: sessionId || null,
      userId: user?.id || null,
      hasResumeText: typeof resumeText === "string" && resumeText.trim().length > 0,
      hasJobDescription: typeof jobDescription === "string" && jobDescription.trim().length > 0,
      isStart: Boolean(isStart),
    });

    const result = await runMockInterviewTurn({
      sessionId: typeof sessionId === "string" ? sessionId : "",
      answer: typeof answer === "string" ? answer : "",
      resumeText,
      jobDescription,
      isStart: Boolean(isStart),
      userId: user?.id || null,
    });

    recordMockInterviewRequest(Date.now() - startedAt, {
      failed: result.success === false,
      aiFailed: result.feedback?.includes("fallback") || result.error?.includes("Gemini") || false,
    });

    if (isStart && result.success) {
      await trackProductEvent({
        userId: user?.id || null,
        event: "interview_started",
        metadata: {
          sessionId: result.sessionId || sessionId || null,
          role: result.session?.extracted?.role || null,
        },
      });
    }

    if (result.followUpQuestion === "End of Session" || result.verdict?.verdict) {
      await trackProductEvent({
        userId: user?.id || null,
        event: "interview_completed",
        metadata: {
          sessionId: result.sessionId || sessionId || null,
          verdict: result.verdict?.verdict || null,
          turns: result.session?.turn || null,
        },
      });
    }

    return res.json(result);
  } catch (err) {
    console.error("Mock interview error:", err);
    recordMockInterviewRequest(Date.now() - startedAt, { failed: true });
    await trackProductError({
      route: "/mock-interview-turn",
      userId: null,
      errorType: "server_failure",
      metadata: { message: err instanceof Error ? err.message : "Unknown error" },
    });

    return res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
});

app.get("/mock-interviews", async (req, res) => {
  try {
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (authError || !user?.id) {
      return res.json({
        success: false,
        error: authError || "Please log in to view interview history.",
        stage: "auth",
      });
    }

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(Math.max(1, Number(req.query.limit || 10)), 50);
    const role = typeof req.query.role === "string" && req.query.role !== "all" ? req.query.role : "";
    const minScore = Number.isFinite(Number(req.query.minScore)) ? Number(req.query.minScore) : null;
    const maxScore = Number.isFinite(Number(req.query.maxScore)) ? Number(req.query.maxScore) : null;
    const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : "";
    const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : "";
    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("interview_history")
      .select("id, session_id, created_at, feedback, strengths, improvements, communication_score, technical_score, confidence_score, overall_score, interview_role, verdict, total_turns, estimated_ai_cost_usd, requests_count, ai_model, signals", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (role) query = query.eq("interview_role", role);
    if (minScore !== null) query = query.gte("overall_score", minScore);
    if (maxScore !== null) query = query.lte("overall_score", maxScore);
    if (dateFrom) query = query.gte("created_at", dateFrom);
    if (dateTo) query = query.lte("created_at", dateTo);

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const { data, error, count } = await query.range(from, to);

    if (error) {
      return res.json({
        success: false,
        error: error.message,
        stage: "database",
      });
    }

    return res.json({
      success: true,
      interviews: data || [],
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: count ? Math.max(1, Math.ceil(count / limit)) : 1,
      },
    });
  } catch (error) {
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to load interview history",
      stage: "server",
    });
  }
});

app.get("/mock-interviews/:id", async (req, res) => {
  try {
    const shareToken = typeof req.query.share === "string" ? req.query.share : "";
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (!shareToken && (authError || !user?.id)) {
      return res.json({
        success: false,
        error: authError || "Please log in to view interview details.",
        stage: "auth",
      });
    }

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("interview_history")
      .select("*")
      .eq("id", req.params.id);

    if (shareToken) {
      query = query.eq("share_token", shareToken).eq("is_public", true);
    } else {
      query = query.eq("user_id", user.id);
    }

    const { data, error } = await query.maybeSingle();

    if (error) {
      return res.json({
        success: false,
        error: error.message,
        stage: "database",
      });
    }

    if (!data) {
      return res.json({
        success: false,
        error: "Interview record not found.",
        stage: "database",
      });
    }

    await trackProductEvent({
      userId: shareToken ? null : user?.id || null,
      event: shareToken ? "share_link_opened" : "replay_opened",
      metadata: {
        interviewId: data.id,
        shareTokenUsed: Boolean(shareToken),
      },
    });

    return res.json({
      success: true,
      interview: data,
    });
  } catch (error) {
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to load interview replay",
      stage: "server",
    });
  }
});

app.post("/mock-interviews/:id/share", async (req, res) => {
  try {
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (authError || !user?.id) {
      return res.json({
        success: false,
        error: authError || "Please log in to generate a share link.",
        stage: "auth",
      });
    }

    const supabase = getSupabaseAdmin();
    const shareToken = crypto.randomUUID();
    const { data, error } = await supabase
      .from("interview_history")
      .update({ is_public: true, share_token: shareToken })
      .eq("user_id", user.id)
      .eq("id", req.params.id)
      .select("id, share_token")
      .maybeSingle();

    if (error || !data?.share_token) {
      return res.json({
        success: false,
        error: error?.message || "Failed to create share link.",
        stage: "database",
      });
    }

    await trackProductEvent({
      userId: user.id,
      event: "share_link_created",
      metadata: {
        interviewId: req.params.id,
      },
    });

    return res.json({
      success: true,
      shareToken: data.share_token,
    });
  } catch (error) {
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to create share link",
      stage: "server",
    });
  }
});

app.post("/analytics/event", async (req, res) => {
  try {
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (authError) {
      return res.json({ success: false, error: authError, stage: "auth" });
    }

    const { event, metadata = {} } = req.body || {};
    if (!event) {
      return res.json({ success: false, error: "event is required", stage: "validation" });
    }

    await trackProductEvent({
      userId: user?.id || null,
      event: String(event),
      metadata,
    });

    return res.json({ success: true });
  } catch (error) {
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to track event",
      stage: "server",
    });
  }
});

app.post("/product-feedback", async (req, res) => {
  try {
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (authError || !user?.id) {
      return res.json({ success: false, error: authError || "Please log in to send feedback.", stage: "auth" });
    }

    const { interviewId = null, helpful, feedbackText = "" } = req.body || {};
    if (typeof helpful !== "boolean") {
      return res.json({ success: false, error: "helpful must be boolean", stage: "validation" });
    }

    await submitProductFeedback({
      userId: user.id,
      interviewId,
      helpful,
      feedbackText,
    });

    await trackProductEvent({
      userId: user.id,
      event: "feedback_submitted",
      metadata: { interviewId, helpful },
    });

    return res.json({ success: true });
  } catch (error) {
    return res.json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to submit feedback",
      stage: "server",
    });
  }
});

app.get("/admin/metrics", async (req, res) => {
  try {
    const { user, error: authError } = await getAuthenticatedUser(req);
    if (authError || !user?.id) {
      return res.status(401).json({ success: false, error: authError || "Please log in to view admin metrics.", stage: "auth" });
    }

    const adminEmails = (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    const isAdmin = Boolean(
      user.app_metadata?.is_admin === true ||
      user.app_metadata?.role === "admin" ||
      user.user_metadata?.role === "admin" ||
      user.user_metadata?.is_admin === true ||
      (user.email && adminEmails.includes(user.email.toLowerCase()))
    );

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        error: "Access denied. Administrator privileges required.",
        stage: "auth",
      });
    }

    const fromIso = typeof req.query.from === "string" ? req.query.from : undefined;
    const metrics = await getAdminMetrics({ fromIso });
    return res.json({ success: true, metrics });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Failed to load admin metrics",
      stage: "server",
    });
  }
});

app.listen(PORT, () => {
  console.log(`ATS API listening on port ${PORT}`);
});
