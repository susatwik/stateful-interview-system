import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Copy, Loader2, Share2, ShieldAlert, TimerReset, TrendingUp } from "lucide-react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/contexts";
import { Button } from "@/components/ui/button";
import { submitHelpfulFeedback } from "@/lib/product-analytics";
import { API_BASE } from "@/lib/api-config";

type ReplayRecord = {
  id: string;
  created_at: string;
  verdict?: string | null;
  overall_score?: number | null;
  interview_role?: string | null;
  total_turns?: number | null;
  estimated_ai_cost_usd?: number | null;
  ai_model?: string | null;
  feedback?: string | null;
  signals?: {
    history?: Array<{
      question?: string;
      answer?: string;
      feedback?: string;
      followUpQuestion?: string;
      score?: number;
      topic?: string;
      signals?: {
        depth?: string;
        metrics?: string;
        technicalCorrectness?: {
          score?: number;
          reason?: string;
        };
      };
    }>;
    liveSignals?: {
      strengths?: string[];
      risks?: string[];
      confidence?: number;
    };
    recruiterSummary?: {
      executiveSummary?: string;
      recommendation?: string;
    };
  };
};

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function mapErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("not found")) return "This replay link is no longer available.";
  if (normalized.includes("log in")) return "Please log in to view this replay.";
  if (normalized.includes("share")) return "This share link is invalid or no longer public.";
  return message;
}

const InterviewReplayPage = () => {
  const { id = "" } = useParams();
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const [record, setRecord] = useState<ReplayRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [feedbackText, setFeedbackText] = useState("");

  const shareToken = searchParams.get("share") || "";

  const loadReplay = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (shareToken) params.set("share", shareToken);

      const response = await fetch(`${API_BASE}/mock-interviews/${id}${params.toString() ? `?${params.toString()}` : ""}`, {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      });
      const data = await response.json().catch(() => ({ success: false, error: "Replay service unavailable." }));
      if (!data.success || !data.interview) {
        throw new Error(data.error || "Failed to load replay.");
      }
      setRecord(data.interview);
    } catch (err) {
      setError(mapErrorMessage(err instanceof Error ? err.message : "Failed to load replay."));
    } finally {
      setLoading(false);
    }
  }, [id, session?.access_token, shareToken]);

  useEffect(() => {
    void loadReplay();
  }, [loadReplay]);

  const interruptionCount = useMemo(() => {
    return (record?.signals?.history || []).filter((step) => Boolean(step.followUpQuestion && step.feedback)).length;
  }, [record]);

  const copyShareLink = async () => {
    if (!session?.access_token) {
      toast.error("Please log in to create a share link.");
      return;
    }

    setSharing(true);
    try {
      const response = await fetch(`${API_BASE}/mock-interviews/${id}/share`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const data = await response.json().catch(() => ({ success: false, error: "Failed to create share link." }));
      if (!data.success || !data.shareToken) {
        throw new Error(data.error || "Failed to create share link.");
      }

      const url = `${window.location.origin}/interview/${id}?share=${data.shareToken}`;
      await navigator.clipboard.writeText(url);
      toast.success("Replay link copied.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to copy share link.");
    } finally {
      setSharing(false);
    }
  };

  const handleHelpful = async (helpful: boolean) => {
    const data = await submitHelpfulFeedback(session?.access_token, {
      interviewId: id,
      helpful,
      feedbackText,
    });

    if (!data.success) {
      toast.error(data.error || "Failed to submit feedback.");
      return;
    }

    toast.success("Thanks. Your feedback was recorded.");
    setFeedbackText("");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-8">
      {loading ? (
        <div className="flex items-center justify-center py-32 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading replay...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </div>
      ) : record ? (
        <>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold text-foreground">Interview Replay</h1>
              <p className="mt-2 text-muted-foreground">
                {record.interview_role || "target role"} • {formatDate(record.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="hero-outline" onClick={() => void navigator.clipboard.writeText(window.location.href)}>
                <Copy className="mr-2 h-4 w-4" />
                Copy Link
              </Button>
              <Button variant="hero" onClick={() => void copyShareLink()} disabled={sharing}>
                <Share2 className="mr-2 h-4 w-4" />
                {sharing ? "Sharing..." : "Create Public Link"}
              </Button>
            </div>
          </motion.div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {[
              { label: "Verdict", value: record.verdict || "In Progress", icon: ShieldAlert },
              { label: "Overall Score", value: `${record.overall_score || 0}%`, icon: TrendingUp },
              { label: "Turns", value: String(record.total_turns || 0), icon: TimerReset },
              { label: "Interruptions", value: String(interruptionCount), icon: AlertCircle },
              { label: "AI Cost", value: `$${Number(record.estimated_ai_cost_usd || 0).toFixed(4)}`, icon: Share2 },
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

          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-4">
              {(record.signals?.history || []).map((step, index) => (
                <motion.div
                  key={`${index}-${step.question}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="gradient-card rounded-2xl border border-border p-5 shadow-card"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Turn {index + 1}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{step.topic || "Interview"}</p>
                    </div>
                    <div className="rounded-full border border-border px-3 py-1 text-[11px] font-semibold text-muted-foreground">
                      Score {typeof step.score === "number" ? `${step.score}/10` : "—"}
                    </div>
                  </div>

                  <div className="mt-4 space-y-4 text-sm leading-7">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Question</p>
                      <p className="mt-1 text-foreground">{step.question || "Question unavailable"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Answer</p>
                      <p className="mt-1 text-muted-foreground">{step.answer || "Answer unavailable"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Feedback</p>
                      <p className="mt-1 text-muted-foreground">{step.feedback || "No explicit feedback captured."}</p>
                    </div>
                    {step.followUpQuestion ? (
                      <div className="rounded-xl border border-warning/20 bg-warning/10 px-4 py-3 text-sm text-warning">
                        Interruption / next push: {step.followUpQuestion}
                      </div>
                    ) : null}
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full border border-border px-3 py-1 text-muted-foreground">Depth: {step.signals?.depth || "unknown"}</span>
                      <span className="rounded-full border border-border px-3 py-1 text-muted-foreground">Metrics: {step.signals?.metrics || "unknown"}</span>
                      <span className="rounded-full border border-border px-3 py-1 text-muted-foreground">Technical: {step.signals?.technicalCorrectness?.score ?? "—"}/10</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>

            <div className="space-y-4">
              <div className="gradient-card rounded-2xl border border-border p-5 shadow-card">
                <p className="text-sm font-semibold text-foreground">Signal Changes</p>
                <div className="mt-4 space-y-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Strengths</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(record.signals?.liveSignals?.strengths || []).map((item) => (
                        <span key={item} className="rounded-full border border-success/20 bg-success/10 px-3 py-1 text-xs font-medium text-success">{item}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Risks</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(record.signals?.liveSignals?.risks || []).map((item) => (
                        <span key={item} className="rounded-full border border-warning/20 bg-warning/10 px-3 py-1 text-xs font-medium text-warning">{item}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="gradient-card rounded-2xl border border-border p-5 shadow-card">
                <p className="text-sm font-semibold text-foreground">Final Verdict</p>
                <p className="mt-3 text-sm text-muted-foreground">
                  {record.signals?.recruiterSummary?.executiveSummary || record.feedback || "No recruiter summary was captured for this replay."}
                </p>
                {record.signals?.recruiterSummary?.recommendation ? (
                  <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-foreground">
                    {record.signals.recruiterSummary.recommendation}
                  </div>
                ) : null}
              </div>

              <div className="gradient-card rounded-2xl border border-border p-5 shadow-card">
                <p className="text-sm font-semibold text-foreground">Was this replay helpful?</p>
                <div className="mt-4 flex gap-2">
                  <Button variant="hero-outline" onClick={() => void handleHelpful(true)}>👍 Helpful</Button>
                  <Button variant="hero-outline" onClick={() => void handleHelpful(false)}>👎 Needs Work</Button>
                </div>
                <textarea
                  value={feedbackText}
                  onChange={(event) => setFeedbackText(event.target.value)}
                  placeholder="Optional feedback about replay quality, missing details, or confusing moments."
                  className="mt-4 min-h-[100px] w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none"
                />
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export default InterviewReplayPage;
