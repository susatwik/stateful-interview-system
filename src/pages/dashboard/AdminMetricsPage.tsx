import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, BarChart3, Bug, Coins, Radar, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { API_BASE } from "@/lib/api-config";

type AdminMetrics = {
  activeUsers: number;
  dailyActiveUsers: number;
  interviewsPerDay: number;
  interviewsPerUser: number;
  averageSessionLength: number;
  errorRate: number;
  costUsage: number;
  costPerUser: number;
  funnel: {
    startRate: number;
    completionRate: number;
    replayRate: number;
    shareRate: number;
  };
  counts: {
    interviewStarts: number;
    interviewCompletions: number;
    replayOpens: number;
    shareCreates: number;
    shareOpens: number;
    dropOffs: number;
    errors: number;
  };
  insights: {
    highestDropoffStage: string;
    mostCommonErrorType: string;
    averageCompletionRate: number;
    replayUsagePercent: number;
  };
  alerts: Array<{
    severity: string;
    type: string;
    message: string;
  }>;
  runtime: {
    avgLatencyMs: number;
    aiFailureRate: number;
    rateLimitTriggers: number;
    totalRequests: number;
  };
  errors: Array<{
    error_type: string;
    route: string;
    created_at: string;
  }>;
};

const AdminMetricsPage = () => {
  const { user, session } = useAuth();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [error, setError] = useState("");
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  const isAdmin = Boolean(
    user?.app_metadata?.is_admin === true ||
    user?.app_metadata?.role === "admin" ||
    user?.user_metadata?.role === "admin" ||
    user?.user_metadata?.is_admin === true
  );

  useEffect(() => {
    const load = async () => {
      if (!session?.access_token) return;

      if (!isAdmin) {
        setIsUnauthorized(true);
        return;
      }

      try {
        const response = await fetch(`${API_BASE}/admin/metrics`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });

        if (response.status === 403 || response.status === 401) {
          setIsUnauthorized(true);
          return;
        }

        const data = await response.json().catch(() => ({ success: false }));
        if (!data.success) {
          throw new Error(data.error || "Failed to load admin metrics.");
        }
        setMetrics(data.metrics);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load admin metrics.");
      }
    };

    void load();
  }, [session?.access_token, isAdmin]);

  if (isUnauthorized) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-20 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-warning/10 text-warning">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h1 className="font-display text-2xl font-bold text-foreground">Access Restricted</h1>
        <p className="text-muted-foreground">
          You do not have administrator permissions to view system analytics and metrics.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="font-display text-3xl font-bold text-foreground">Admin Metrics</h1>
        <p className="mt-2 text-muted-foreground">Track funnel health, failures, and cost so we can iterate based on real usage.</p>
      </motion.div>

      {error ? (
        <div className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Active Users", value: metrics ? String(metrics.activeUsers) : "—", icon: Users },
          { label: "Daily Active Users", value: metrics ? String(metrics.dailyActiveUsers) : "—", icon: Users },
          { label: "Interviews / Day", value: metrics ? String(metrics.interviewsPerDay) : "—", icon: Radar },
          { label: "Avg Session Length", value: metrics ? `${metrics.averageSessionLength} turns` : "—", icon: BarChart3 },
          { label: "Error Rate", value: metrics ? `${Math.round(metrics.errorRate * 100)}%` : "—", icon: Bug },
          { label: "Cost Usage", value: metrics ? `$${metrics.costUsage.toFixed(4)}` : "—", icon: Coins },
        ].map((card, index) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            className="gradient-card rounded-2xl border border-border p-5 shadow-card"
          >
            <card.icon className="mb-3 h-5 w-5 text-primary" />
            <p className="font-display text-2xl font-bold text-foreground">{card.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{card.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="gradient-card rounded-2xl border border-border p-6 shadow-card">
          <h2 className="font-display text-xl font-semibold text-foreground">Funnel</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between"><span>Starts</span><span>{metrics?.counts.interviewStarts ?? "—"}</span></div>
            <div className="flex items-center justify-between"><span>Completion Rate</span><span>{metrics ? `${Math.round(metrics.funnel.completionRate * 100)}%` : "—"}</span></div>
            <div className="flex items-center justify-between"><span>Replay Rate</span><span>{metrics ? `${Math.round(metrics.funnel.replayRate * 100)}%` : "—"}</span></div>
            <div className="flex items-center justify-between"><span>Share Rate</span><span>{metrics ? `${Math.round(metrics.funnel.shareRate * 100)}%` : "—"}</span></div>
            <div className="flex items-center justify-between"><span>Drop-offs</span><span>{metrics?.counts.dropOffs ?? "—"}</span></div>
            <div className="flex items-center justify-between"><span>Interviews / User</span><span>{metrics?.interviewsPerUser ?? "—"}</span></div>
            <div className="flex items-center justify-between"><span>Cost / User</span><span>{metrics ? `$${metrics.costPerUser.toFixed(4)}` : "—"}</span></div>
          </div>
        </div>

        <div className="gradient-card rounded-2xl border border-border p-6 shadow-card">
          <h2 className="font-display text-xl font-semibold text-foreground">Recent Errors</h2>
          <div className="mt-4 space-y-3">
            {(metrics?.errors || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent errors recorded.</p>
            ) : (
              metrics?.errors.map((item, index) => (
                <div key={`${item.route}-${index}`} className="rounded-xl border border-border bg-background/70 px-4 py-3 text-sm">
                  <p className="font-medium text-foreground">{item.error_type}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{item.route} • {new Date(item.created_at).toLocaleString()}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="gradient-card rounded-2xl border border-border p-6 shadow-card">
          <h2 className="font-display text-xl font-semibold text-foreground">Insights</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between"><span>Highest Drop-off Stage</span><span>{metrics?.insights.highestDropoffStage ?? "—"}</span></div>
            <div className="flex items-center justify-between"><span>Most Common Error</span><span>{metrics?.insights.mostCommonErrorType ?? "—"}</span></div>
            <div className="flex items-center justify-between"><span>Avg Completion Rate</span><span>{metrics ? `${Math.round(metrics.insights.averageCompletionRate * 100)}%` : "—"}</span></div>
            <div className="flex items-center justify-between"><span>Replay Usage</span><span>{metrics ? `${Math.round(metrics.insights.replayUsagePercent * 100)}%` : "—"}</span></div>
            <div className="flex items-center justify-between"><span>Runtime AI Failure</span><span>{metrics ? `${Math.round(metrics.runtime.aiFailureRate * 100)}%` : "—"}</span></div>
            <div className="flex items-center justify-between"><span>Runtime Avg Latency</span><span>{metrics ? `${metrics.runtime.avgLatencyMs} ms` : "—"}</span></div>
          </div>
        </div>

        <div className="gradient-card rounded-2xl border border-border p-6 shadow-card">
          <h2 className="font-display text-xl font-semibold text-foreground">Alerts</h2>
          <div className="mt-4 space-y-3">
            {(metrics?.alerts || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No alerts are currently active.</p>
            ) : (
              metrics?.alerts.map((alert, index) => (
                <div key={`${alert.type}-${index}`} className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
                  <p className="font-semibold uppercase tracking-[0.14em]">{alert.severity}</p>
                  <p className="mt-1">{alert.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminMetricsPage;
