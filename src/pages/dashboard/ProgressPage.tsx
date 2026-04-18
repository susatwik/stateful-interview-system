import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { TrendingUp, FileText, Mic, Target, Loader2, Flame, Crown, Brain } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { faangSimulatorStore } from "@/lib/faang-simulator-store";
import { useNavigate } from "react-router-dom";
import { API_BASE } from "@/lib/api-config";

type InterviewHistoryItem = {
  id: string;
  created_at: string;
  verdict: string | null;
  feedback: string | null;
  total_turns: number | null;
  estimated_ai_cost_usd: number | null;
  communication_score: number | null;
  technical_score: number | null;
  confidence_score: number | null;
};

const ProgressPage = () => {
  const { user, session } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [scores, setScores] = useState<number[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [resumeCount, setResumeCount] = useState(0);
  const [interviewCount, setInterviewCount] = useState(0);
  const [avgInterviewScore, setAvgInterviewScore] = useState<number | null>(null);
  const [profile, setProfile] = useState(faangSimulatorStore.getProfile());
  const [recentInterviews, setRecentInterviews] = useState<InterviewHistoryItem[]>([]);

  useEffect(() => {
    setProfile(faangSimulatorStore.getProfile());
    if (!user) return;
    const fetch = async () => {
      const [analysisRes, interviewRes, resumeRes] = await Promise.all([
        supabase
          .from("analysis_history")
          .select("score, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("interview_history")
          .select("communication_score, technical_score, confidence_score")
          .eq("user_id", user.id),
        supabase
          .from("resume_versions")
          .select("id")
          .eq("user_id", user.id),
      ]);

      const analyses = analysisRes.data || [];
      setScores(analyses.map((a) => a.score));
      setLabels(analyses.map((_, i) => `v${i + 1}`));
      setResumeCount(resumeRes.data?.length || 0);

      const interviews = interviewRes.data || [];
      setInterviewCount(interviews.length);
      if (interviews.length > 0) {
        const avg = interviews.reduce((sum, i) => {
          const s = ((i.communication_score || 0) + (i.technical_score || 0) + (i.confidence_score || 0)) / 3;
          return sum + s;
        }, 0) / interviews.length;
        setAvgInterviewScore(Math.round(avg));
      }

      if (session?.access_token) {
        const historyRes = await fetch(`${API_BASE}/mock-interviews?limit=6`, {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        const historyData = await historyRes.json().catch(() => ({ success: false }));
        if (historyData.success && Array.isArray(historyData.interviews)) {
          setRecentInterviews(historyData.interviews);
        }
      }

      setLoading(false);
    };
    fetch();
  }, [user, session]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto flex items-center justify-center py-32">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  const latestScore = scores.length > 0 ? scores[scores.length - 1] : null;
  const readiness = latestScore
    ? latestScore >= 80 ? "Excellent" : latestScore >= 60 ? "Good" : "Needs Work"
    : "—";

  const topWeakAreas = Object.entries(profile.weaknessCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const latestImprovement = profile.interviewHistory[profile.interviewHistory.length - 1]?.improvementPercentage ?? 0;
  const lastFiveInterviewScores = profile.interviewHistory.slice(-5).map((item) => item.overallScore);

  const statCards = [
    { icon: FileText, label: "Resume Versions", value: String(resumeCount), sub: latestScore ? `Latest score: ${latestScore}` : "No scores yet" },
    { icon: Mic, label: "Mock Interviews", value: String(interviewCount), sub: avgInterviewScore ? `Avg score: ${avgInterviewScore}%` : "No interviews yet" },
    { icon: Target, label: "Interview Readiness", value: readiness, sub: latestScore ? "Based on latest ATS score" : "Upload a resume to start" },
    { icon: Flame, label: "Daily Streak", value: `${profile.streak} days`, sub: `Track: ${profile.activeTrack}` },
    { icon: Crown, label: "Plan", value: profile.billingPlan === "pro" ? "Pro" : "Free", sub: profile.billingPlan === "pro" ? "Unlimited interviews enabled" : "Weekly interview limit applies" },
    { icon: Brain, label: "Improvement", value: `${latestImprovement >= 0 ? "+" : ""}${latestImprovement}%`, sub: "Compared with your previous mock interview" },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold font-display mb-2">Progress Dashboard</h1>
        <p className="text-muted-foreground">Track your improvement over time.</p>
      </motion.div>

      <div className="grid md:grid-cols-3 gap-6">
        {statCards.map((item, i) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="gradient-card rounded-xl border border-border p-6 shadow-card"
          >
            <item.icon className="w-6 h-6 text-primary mb-3" />
            <p className="text-3xl font-bold font-display text-foreground">{item.value}</p>
            <p className="text-sm font-medium text-foreground mt-1">{item.label}</p>
            <p className="text-xs text-muted-foreground mt-1">{item.sub}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="gradient-card rounded-xl border border-border p-8 shadow-card"
        >
          <h3 className="font-display font-semibold text-foreground mb-4">Weakness-Based Drills</h3>
          {topWeakAreas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Complete a few mock interviews to unlock personalized drills.</p>
          ) : (
            <ul className="space-y-3">
              {topWeakAreas.map(([area, count]) => (
                <li key={area} className="flex items-center justify-between rounded-xl border border-border bg-background/70 px-4 py-3 text-sm">
                  <span className="text-foreground">{area}</span>
                  <span className="text-muted-foreground">{count} sessions</span>
                </li>
              ))}
            </ul>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="gradient-card rounded-xl border border-border p-8 shadow-card"
        >
          <h3 className="font-display font-semibold text-foreground mb-4">Skill Progression</h3>
          <div className="space-y-4">
            {[
              { label: "Communication", values: profile.skillTrend.communication },
              { label: "Technical", values: profile.skillTrend.technical },
              { label: "Confidence", values: profile.skillTrend.confidence },
            ].map((item) => {
              const latest = item.values[item.values.length - 1] || 0;
              return (
                <div key={item.label}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="text-foreground">{item.label}</span>
                    <span className="text-muted-foreground">{latest}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${latest}%` }}
                      className="h-full rounded-full gradient-primary"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.32 }}
        className="gradient-card rounded-xl border border-border p-8 shadow-card"
      >
        <h3 className="mb-4 font-display font-semibold text-foreground">Last 5 Interview Scores</h3>
        {lastFiveInterviewScores.length === 0 ? (
          <p className="text-sm text-muted-foreground">Complete a mock interview to start tracking score momentum.</p>
        ) : (
          <div className="flex items-end gap-3">
            {lastFiveInterviewScores.map((score, index) => (
              <div key={`${score}-${index}`} className="flex-1">
                <div className="mb-2 text-center text-xs text-muted-foreground">#{index + 1}</div>
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(score, 10)}px` }}
                  className="flex items-end justify-center rounded-t-xl gradient-primary px-2 pb-2 text-xs font-semibold text-primary-foreground"
                  style={{ minHeight: `${Math.max(score, 10)}px` }}
                >
                  {score}
                </motion.div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
        className="gradient-card rounded-xl border border-border p-8 shadow-card"
      >
        <h3 className="font-display font-semibold text-foreground mb-4">Interview Replay</h3>
        {recentInterviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">Complete a mock interview to unlock replay and mistake review.</p>
        ) : (
          <div className="space-y-3">
            {recentInterviews.map((item) => (
              <button
                key={item.id}
                onClick={() => navigate(`/dashboard/feedback?historyId=${item.id}`)}
                className="w-full rounded-xl border border-border bg-background/70 px-4 py-3 text-left transition hover:border-primary/40"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {item.verdict || "In Progress"} • {item.total_turns || 0} turns
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.feedback || "Replay the interview to review questions, answers, and signals."}
                    </p>
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <p>{new Date(item.created_at).toLocaleDateString()}</p>
                    <p>${Number(item.estimated_ai_cost_usd || 0).toFixed(4)}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="gradient-card rounded-xl border border-border p-8 shadow-card"
      >
        <h3 className="font-display font-semibold text-foreground mb-6 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-primary" />
          ATS Score Trend
        </h3>
        {scores.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">No analysis history yet. Run your first ATS analysis to see trends.</p>
        ) : (
          <>
            <div className="flex items-end gap-3 h-40">
              {scores.map((score, i) => (
                <motion.div
                  key={i}
                  initial={{ height: 0 }}
                  animate={{ height: `${score}%` }}
                  transition={{ delay: 0.5 + i * 0.1, duration: 0.5 }}
                  className="flex-1 gradient-primary rounded-t-md relative group"
                >
                  <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                    {score}
                  </span>
                </motion.div>
              ))}
            </div>
            <div className="flex gap-3 mt-2">
              {labels.map((v) => (
                <span key={v} className="flex-1 text-center text-xs text-muted-foreground">{v}</span>
              ))}
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
};

export default ProgressPage;
