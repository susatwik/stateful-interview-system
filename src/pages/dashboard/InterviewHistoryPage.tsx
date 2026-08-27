import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Filter, History, RefreshCcw, ShieldAlert, TrendingUp, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts";
import { Button } from "@/components/ui/button";
import { API_BASE } from "@/lib/api-config";

type InterviewSummary = {
  id: string;
  created_at: string;
  feedback?: string | null;
  improvements?: string[] | null;
  verdict?: string | null;
  total_turns?: number | null;
  estimated_ai_cost_usd?: number | null;
  requests_count?: number | null;
  overall_score?: number | null;
  interview_role?: string | null;
};

type HealthMetrics = {
  avgLatencyMs: number;
  aiFailureRate: number;
  rateLimitTriggers: number;
  totalRequests: number;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function mapErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("redis")) return "Interview history is temporarily unavailable while the session service reconnects.";
  if (normalized.includes("log in")) return "Please log in again to access your interview history.";
  if (normalized.includes("supabase")) return "Interview history storage is temporarily unavailable.";
  return message;
}

const InterviewHistoryPage = () => {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [items, setItems] = useState<InterviewSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [scoreFilter, setScoreFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [health, setHealth] = useState<HealthMetrics | null>(null);

  const dateFrom = useMemo(() => {
    if (dateFilter === "7d") return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    if (dateFilter === "30d") return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    return "";
  }, [dateFilter]);

  const scoreRange = useMemo(() => {
    if (scoreFilter === "high") return { min: 80, max: "" };
    if (scoreFilter === "mid") return { min: 60, max: 79 };
    if (scoreFilter === "low") return { min: "", max: 59 };
    return { min: "", max: "" };
  }, [scoreFilter]);

  const loadHistory = useCallback(async (page = pagination.page) => {
    if (!session?.access_token) {
      setError("Please log in to access interview history.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pagination.limit),
      });
      if (roleFilter !== "all") params.set("role", roleFilter);
      if (scoreRange.min !== "") params.set("minScore", String(scoreRange.min));
      if (scoreRange.max !== "") params.set("maxScore", String(scoreRange.max));
      if (dateFrom) params.set("dateFrom", dateFrom);

      const [historyRes, healthRes] = await Promise.all([
        fetch(`${API_BASE}/mock-interviews?${params.toString()}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
        fetch(`${API_BASE}/health/mock-interview`).catch(() => null),
      ]);

      const historyData = await historyRes.json().catch(() => ({ success: false, error: "History service unavailable." }));
      if (!historyData.success) {
        throw new Error(historyData.error || "Failed to load interview history.");
      }

      setItems(historyData.interviews || []);
      setPagination(historyData.pagination || { page, limit: 10, total: 0, totalPages: 1 });

      if (healthRes) {
        const healthData = await healthRes.json().catch(() => null);
        if (healthData?.success && healthData.metrics) {
          setHealth(healthData.metrics);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load interview history.";
      setError(mapErrorMessage(message));
    } finally {
      setLoading(false);
    }
  }, [dateFrom, pagination.limit, pagination.page, roleFilter, scoreRange.max, scoreRange.min, session?.access_token]);

  useEffect(() => {
    void loadHistory(1);
  }, [loadHistory]);

  const roleOptions = useMemo(() => {
    return Array.from(new Set(items.map((item) => item.interview_role).filter((value): value is string => Boolean(value))));
  }, [items]);

  const averageScore = items.length
    ? Math.round(items.reduce((sum, item) => sum + Number(item.overall_score || 0), 0) / items.length)
    : 0;
  const averageCost = items.length
    ? items.reduce((sum, item) => sum + Number(item.estimated_ai_cost_usd || 0), 0) / items.length
    : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-foreground">Interview History</h1>
          <p className="mt-2 text-muted-foreground">Browse your sessions, filter the list, and jump into full replay for any interview.</p>
        </div>
        <Button variant="hero-outline" onClick={() => void loadHistory()} disabled={loading}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </motion.div>

      {error ? (
        <div className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Average Score", value: items.length ? `${averageScore}%` : "—", icon: TrendingUp },
          { label: "Average Cost", value: `$${averageCost.toFixed(4)}`, icon: Wallet },
          { label: "AI Failure Rate", value: health ? `${Math.round(health.aiFailureRate * 100)}%` : "—", icon: ShieldAlert },
          { label: "Rate Limit Events", value: health ? String(health.rateLimitTriggers) : "—", icon: History },
        ].map((card, index) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="gradient-card rounded-2xl border border-border p-5 shadow-card"
          >
            <card.icon className="mb-3 h-5 w-5 text-primary" />
            <p className="font-display text-2xl font-bold text-foreground">{card.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{card.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="gradient-card rounded-2xl border border-border p-5 shadow-card">
        <div className="mb-4 flex items-center gap-2">
          <Filter className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold text-foreground">Server Filters</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground">
            <option value="all">All Roles</option>
            {roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>
          <select value={scoreFilter} onChange={(e) => setScoreFilter(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground">
            <option value="all">All Scores</option>
            <option value="high">80% and above</option>
            <option value="mid">60% - 79%</option>
            <option value="low">Below 60%</option>
          </select>
          <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground">
            <option value="all">All Dates</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
          </select>
        </div>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="rounded-2xl border border-border bg-card/60 px-6 py-10 text-center text-sm text-muted-foreground">Loading interview history...</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card/60 px-6 py-10 text-center text-sm text-muted-foreground">No interviews match your current filters.</div>
        ) : (
          items.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="gradient-card rounded-2xl border border-border p-5 shadow-card"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {item.verdict || "In Progress"} • {item.overall_score || 0}%
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.interview_role || "target role"} • {formatDate(item.created_at)} • {item.total_turns || 0} turns
                  </p>
                  <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
                    {item.feedback || "Open the replay to inspect the full question, answer, and feedback sequence."}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <div className="rounded-full border border-border px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                    ${(Number(item.estimated_ai_cost_usd || 0)).toFixed(4)}
                  </div>
                  <Button variant="hero-outline" onClick={() => navigate(`/interview/${item.id}`)}>
                    Open Replay
                  </Button>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-border bg-card/60 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          Page {pagination.page} of {pagination.totalPages} • {pagination.total} total sessions
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => void loadHistory(Math.max(1, pagination.page - 1))} disabled={pagination.page <= 1 || loading}>
            Previous
          </Button>
          <Button variant="ghost" onClick={() => void loadHistory(Math.min(pagination.totalPages, pagination.page + 1))} disabled={pagination.page >= pagination.totalPages || loading}>
            Next
          </Button>
        </div>
      </div>
    </div>
  );
};

export default InterviewHistoryPage;
