import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { FileText, BarChart3, Mic, TrendingUp, Plus, Flame, Crown, Target, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { faangSimulatorStore, type BillingPlan, type RoleTrack } from "@/lib/faang-simulator-store";

const DashboardHome = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    analysisCount: 0,
    bestScore: "—",
    interviewCount: 0,
    improvement: "—",
  });
  const [profile, setProfile] = useState(faangSimulatorStore.getProfile());

  useEffect(() => {
    setProfile(faangSimulatorStore.getProfile());
    if (!user) return;
    const fetchStats = async () => {
      const [analysisRes, interviewRes] = await Promise.all([
        supabase
          .from("analysis_history")
          .select("score")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("interview_history")
          .select("id")
          .eq("user_id", user.id),
      ]);

      const analyses = analysisRes.data || [];
      const interviews = interviewRes.data || [];
      const bestScore = analyses.length > 0 ? Math.max(...analyses.map((a) => a.score)) : null;
      let improvement = "—";
      if (analyses.length >= 2) {
        const diff = analyses[analyses.length - 1].score - analyses[0].score;
        improvement = diff > 0 ? `+${diff}` : `${diff}`;
      }

      setStats({
        analysisCount: analyses.length,
        bestScore: bestScore !== null ? String(bestScore) : "—",
        interviewCount: interviews.length,
        improvement,
      });
    };
    fetchStats();
  }, [user]);

  const usage = faangSimulatorStore.canStartInterview();

  const roleTracks: Array<{ label: string; value: RoleTrack }> = [
    { label: "SDE Intern", value: "sde-intern" },
    { label: "SDE 1", value: "sde-1" },
    { label: "SDE 2", value: "sde-2" },
    { label: "Backend", value: "backend" },
    { label: "Frontend", value: "frontend" },
    { label: "System Design", value: "system-design" },
  ];

  const statItems = [
    { label: "Resumes Analyzed", value: String(stats.analysisCount), icon: FileText },
    { label: "Best ATS Score", value: stats.bestScore, icon: BarChart3 },
    { label: "Mock Interviews", value: String(stats.interviewCount), icon: Mic },
    { label: "Improvement", value: stats.improvement, icon: TrendingUp },
    { label: "Current Streak", value: `${profile.streak}d`, icon: Flame },
    { label: "Simulator Level", value: `Lv ${profile.level}`, icon: Target },
  ];

  const isFirstTimeUser = stats.analysisCount === 0 && stats.interviewCount === 0;

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold font-display mb-2">Welcome Back 👋</h1>
        <p className="text-muted-foreground">Start by uploading your resume and a job description.</p>
      </motion.div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {statItems.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="gradient-card rounded-xl border border-border p-5 shadow-card"
          >
            <stat.icon className="w-5 h-5 text-primary mb-2" />
            <p className="text-2xl font-bold font-display text-foreground">{stat.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
          </motion.div>
        ))}
      </div>

      {isFirstTimeUser ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="gradient-card rounded-xl border border-primary/20 p-6 shadow-glow"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Guided Setup</p>
              <h2 className="mt-2 font-display text-2xl font-semibold text-foreground">Let’s get your simulator ready</h2>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                We’ll keep this simple: pick a role track, upload your resume, and run your first mock interview. After that, the dashboard will start showing trends, weak areas, and replay history automatically.
              </p>
            </div>
            <Button variant="hero" asChild>
              <Link to="/dashboard/upload">
                <Plus className="mr-2 h-4 w-4" />
                Start Setup
              </Link>
            </Button>
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {[
              "Choose your role track",
              "Upload your resume and job description",
              "Run your first mock interview",
            ].map((step) => (
              <div key={step} className="rounded-2xl border border-border bg-background/70 px-4 py-4 text-sm text-foreground">
                <div className="mb-2 flex items-center gap-2 text-primary">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-[0.16em]">Step</span>
                </div>
                {step}
              </div>
            ))}
          </div>
        </motion.div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="gradient-card rounded-xl border border-border p-6 shadow-card"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Daily Challenge</p>
              <h3 className="mt-2 font-display text-xl font-semibold text-foreground">{profile.dailyChallenge?.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{profile.dailyChallenge?.prompt}</p>
            </div>
            <Flame className="h-8 w-8 text-warning" />
          </div>
          <div className="mt-4 inline-flex rounded-full border border-warning/20 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">
            Focus: {profile.dailyChallenge?.focusArea || "impact"}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="gradient-card rounded-xl border border-border p-6 shadow-card"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Plan</p>
              <h3 className="mt-2 font-display text-xl font-semibold text-foreground">
                {profile.billingPlan === "pro" ? "Pro Simulator" : "Free Simulator"}
              </h3>
            </div>
            <Crown className={`h-7 w-7 ${profile.billingPlan === "pro" ? "text-warning" : "text-muted-foreground"}`} />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {profile.billingPlan === "pro"
              ? "Unlimited interviews, recruiter-ready reports, advanced AI rounds, and system design practice."
              : `${usage.remaining ?? 0} mock interviews left this week. Upgrade for unlimited sessions and advanced interviewer modes.`}
          </p>
          <div className="mt-4 flex gap-2">
            {(["free", "pro"] as BillingPlan[]).map((plan) => (
              <button
                key={plan}
                onClick={() => setProfile(faangSimulatorStore.setBillingPlan(plan))}
                className={`rounded-xl border px-4 py-2 text-xs font-bold uppercase transition ${
                  profile.billingPlan === plan ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground"
                }`}
              >
                {plan}
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45 }}
        className="gradient-card rounded-xl border border-border p-6 shadow-card"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Role Track</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {roleTracks.map((track) => (
            <button
              key={track.value}
              onClick={() => setProfile(faangSimulatorStore.setActiveTrack(track.value))}
              className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                profile.activeTrack === track.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              {track.label}
            </button>
          ))}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="gradient-card rounded-xl border border-primary/20 p-8 text-center shadow-glow"
      >
        <h2 className="text-xl font-display font-semibold mb-2">Start a New Analysis</h2>
        <p className="text-muted-foreground mb-6">Upload your resume and a job description to get your ATS score.</p>
        <Button variant="hero" size="lg" asChild>
          <Link to="/dashboard/upload">
            <Plus className="w-5 h-5 mr-2" />
            Upload Resume
          </Link>
        </Button>
      </motion.div>
    </div>
  );
};

export default DashboardHome;
