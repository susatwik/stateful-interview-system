import { getSupabaseAdmin } from "./supabase-admin.mjs";

const DAILY_REQUEST_CAP = Number(process.env.MOCK_INTERVIEW_DAILY_REQUEST_CAP || 120);
const MONTHLY_COST_CAP_USD = Number(process.env.MOCK_INTERVIEW_MONTHLY_COST_CAP_USD || 15);

function getRangeStartUtc(period) {
  const now = new Date();
  if (period === "day") {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export async function checkUsageLimits(userId) {
  if (!userId) {
    return { allowed: true };
  }

  const supabase = getSupabaseAdmin();
  const [dailyRes, monthlyRes] = await Promise.all([
    supabase
      .from("interview_history")
      .select("requests_count")
      .eq("user_id", userId)
      .gte("created_at", getRangeStartUtc("day")),
    supabase
      .from("interview_history")
      .select("estimated_ai_cost_usd")
      .eq("user_id", userId)
      .gte("created_at", getRangeStartUtc("month")),
  ]);

  if (dailyRes.error) {
    throw new Error(dailyRes.error.message);
  }

  if (monthlyRes.error) {
    throw new Error(monthlyRes.error.message);
  }

  const dailyRequests = (dailyRes.data || []).reduce((sum, row) => sum + (row.requests_count || 0), 0);
  const monthlyCost = (monthlyRes.data || []).reduce((sum, row) => sum + Number(row.estimated_ai_cost_usd || 0), 0);

  if (dailyRequests >= DAILY_REQUEST_CAP) {
    return {
      allowed: false,
      error: "Daily interview request limit reached. Please come back tomorrow.",
      stage: "usage_limit",
    };
  }

  if (monthlyCost >= MONTHLY_COST_CAP_USD) {
    return {
      allowed: false,
      error: "Monthly AI usage cap reached for this account. Please contact support or upgrade your plan.",
      stage: "usage_limit",
    };
  }

  return {
    allowed: true,
    stats: {
      dailyRequests,
      monthlyCost: Number(monthlyCost.toFixed(4)),
      dailyCap: DAILY_REQUEST_CAP,
      monthlyCostCap: MONTHLY_COST_CAP_USD,
    },
  };
}

