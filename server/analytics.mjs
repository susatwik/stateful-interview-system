import { getSupabaseAdmin } from "./supabase-admin.mjs";
import { getMockInterviewMetrics } from "./observability.mjs";

export async function trackProductEvent({ userId = null, event, metadata = {} }) {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("product_events").insert({
      user_id: userId,
      event,
      metadata,
    });

    if (error) {
      console.error("[ANALYTICS] event insert failed:", error);
    }
  } catch (error) {
    console.error("[ANALYTICS] event tracking unavailable:", error);
  }
}

export async function trackProductError({ userId = null, route, errorType, metadata = {} }) {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("product_errors").insert({
      user_id: userId,
      route,
      error_type: errorType,
      metadata,
    });

    if (error) {
      console.error("[ANALYTICS] error insert failed:", error);
    }
  } catch (error) {
    console.error("[ANALYTICS] error tracking unavailable:", error);
  }
}

export async function submitProductFeedback({ userId = null, interviewId = null, helpful, feedbackText = "" }) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("product_feedback").insert({
    user_id: userId,
    interview_id: interviewId,
    helpful,
    feedback_text: feedbackText || null,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function getAdminMetrics({ fromIso }) {
  const supabase = getSupabaseAdmin();
  const since = fromIso || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [eventsRes, errorsRes, interviewsRes] = await Promise.all([
    supabase.from("product_events").select("event, user_id, created_at, metadata").gte("created_at", since),
    supabase.from("product_errors").select("error_type, route, created_at").gte("created_at", since),
    supabase
      .from("interview_history")
      .select("id, user_id, total_turns, estimated_ai_cost_usd, created_at, completed_at")
      .gte("created_at", since),
  ]);

  if (eventsRes.error) throw new Error(eventsRes.error.message);
  if (errorsRes.error) throw new Error(errorsRes.error.message);
  if (interviewsRes.error) throw new Error(interviewsRes.error.message);

  const events = eventsRes.data || [];
  const errors = errorsRes.data || [];
  const interviews = interviewsRes.data || [];
  const runtimeMetrics = getMockInterviewMetrics();

  const activeUsers = new Set(events.map((item) => item.user_id).filter(Boolean)).size;
  const dailyActiveUsers = new Set(
    events
      .filter((item) => item.created_at >= new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
      .map((item) => item.user_id)
      .filter(Boolean),
  ).size;
  const interviewStarts = events.filter((item) => item.event === "interview_started").length;
  const interviewCompletions = events.filter((item) => item.event === "interview_completed").length;
  const replayOpens = events.filter((item) => item.event === "replay_opened").length;
  const shareCreates = events.filter((item) => item.event === "share_link_created").length;
  const shareOpens = events.filter((item) => item.event === "share_link_opened").length;
  const dropOffs = events.filter((item) => item.event === "interview_dropoff").length;
  const averageSessionLength = interviews.length
    ? Math.round(interviews.reduce((sum, item) => sum + Number(item.total_turns || 0), 0) / interviews.length)
    : 0;
  const costUsage = Number(interviews.reduce((sum, item) => sum + Number(item.estimated_ai_cost_usd || 0), 0).toFixed(4));
  const interviewsPerUser = activeUsers ? Number((interviewStarts / activeUsers).toFixed(2)) : 0;
  const costPerUser = activeUsers ? Number((costUsage / activeUsers).toFixed(4)) : 0;

  const dropoffStageCounts = new Map();
  for (const item of events.filter((event) => event.event === "interview_dropoff")) {
    const stage = item.metadata?.currentQuestion || "unknown";
    dropoffStageCounts.set(stage, (dropoffStageCounts.get(stage) || 0) + 1);
  }

  const highestDropoffStage = Array.from(dropoffStageCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "none";

  const errorCounts = new Map();
  for (const item of errors) {
    errorCounts.set(item.error_type, (errorCounts.get(item.error_type) || 0) + 1);
  }
  const mostCommonErrorType = Array.from(errorCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "none";

  const averageCompletionRate = interviewStarts ? Number((interviewCompletions / interviewStarts).toFixed(3)) : 0;
  const replayUsagePercent = interviewCompletions ? Number((replayOpens / interviewCompletions).toFixed(3)) : 0;

  const alerts = [];
  const errorRate = interviewStarts ? Number((errors.length / interviewStarts).toFixed(3)) : 0;
  const errorThreshold = Number(process.env.ALERT_ERROR_RATE_THRESHOLD || 0.2);
  const aiFailureThreshold = Number(process.env.ALERT_AI_FAILURE_RATE_THRESHOLD || 0.15);
  const latencyThresholdMs = Number(process.env.ALERT_LATENCY_THRESHOLD_MS || 2500);

  if (errorRate > errorThreshold) {
    alerts.push({
      severity: "high",
      type: "error_rate",
      message: `Error rate is ${Math.round(errorRate * 100)}%, above the ${Math.round(errorThreshold * 100)}% threshold.`,
    });
  }

  if (runtimeMetrics.aiFailureRate > aiFailureThreshold) {
    alerts.push({
      severity: "high",
      type: "gemini_failures",
      message: `AI failure rate is ${Math.round(runtimeMetrics.aiFailureRate * 100)}%, indicating Gemini instability or quota issues.`,
    });
  }

  if (runtimeMetrics.avgLatencyMs > latencyThresholdMs) {
    alerts.push({
      severity: "medium",
      type: "latency",
      message: `Average mock interview latency is ${runtimeMetrics.avgLatencyMs} ms, above the ${latencyThresholdMs} ms threshold.`,
    });
  }

  if (!process.env.UPSTASH_REDIS_REST_URL && !process.env.REDIS_REST_URL) {
    alerts.push({
      severity: "critical",
      type: "redis_unavailable",
      message: "Redis is not configured. Mock interview sessions are not safe for production.",
    });
  }

  if (alerts.length > 0) {
    console.warn("[ALERTS] production monitoring alerts triggered:", alerts);
  }

  return {
    activeUsers,
    dailyActiveUsers,
    interviewsPerDay: interviewStarts,
    interviewsPerUser,
    averageSessionLength,
    errorRate,
    costUsage,
    costPerUser,
    funnel: {
      startRate: interviewStarts,
      completionRate: averageCompletionRate,
      replayRate: replayUsagePercent,
      shareRate: replayOpens ? Number((shareCreates / replayOpens).toFixed(3)) : 0,
    },
    insights: {
      highestDropoffStage,
      mostCommonErrorType,
      averageCompletionRate,
      replayUsagePercent,
    },
    alerts,
    runtime: runtimeMetrics,
    counts: {
      interviewStarts,
      interviewCompletions,
      replayOpens,
      shareCreates,
      shareOpens,
      dropOffs,
      errors: errors.length,
    },
    errors: errors.slice(0, 20),
  };
}
