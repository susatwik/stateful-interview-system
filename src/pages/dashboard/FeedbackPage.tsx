import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, ArrowRight, CheckCircle2, AlertTriangle, MessageSquare, Brain, Shield, TrendingUp, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { uploadStore } from "@/lib/upload-store";
import { toast } from "sonner";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts";
import { generateInterviewFeedback } from "@/lib/career-engine";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { faangSimulatorStore } from "@/lib/faang-simulator-store";
import { API_BASE } from "@/lib/api-config";

interface FeedbackData {
  communicationScore: number;
  technicalScore: number;
  confidenceScore: number;
  overallScore: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  tips: string[];
}

const scoreColor = (s: number) => s >= 80 ? "text-success" : s >= 60 ? "text-warning" : "text-destructive";
const scoreBarColor = (s: number) => s >= 80 ? "bg-success" : s >= 60 ? "bg-warning" : "bg-destructive";

const FeedbackPage = () => {
  const [data, setData] = useState<FeedbackData | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, session } = useAuth();
  const locationState = (location.state as { messages?: Array<{ role: string; content: string }>; sessionId?: string } | null) || {};
  const messages = useMemo(() => locationState.messages || [], [locationState.messages]);
  const incomingSessionId = locationState.sessionId;
  const searchParams = new URLSearchParams(location.search);
  const historyId = searchParams.get("historyId");

  const fetchFeedback = useCallback(async () => {
    setLoading(true);
    try {
      if (historyId && user?.id) {
        const token = session?.access_token;
        const replayRes = await fetch(`${API_BASE}/mock-interviews/${historyId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const replayData = await replayRes.json().catch(() => ({ success: false }));

        if (!replayData.success || !replayData.interview) {
          throw new Error(replayData.error || "Failed to load interview replay.");
        }

        const interview = replayData.interview;
        const communication = interview.communication_score || 0;
        const technical = interview.technical_score || 0;
        const confidence = interview.confidence_score || 0;
        const overallScore = interview.overall_score || Math.round((communication + technical + confidence) / 3);

        setData({
          communicationScore: communication,
          technicalScore: technical,
          confidenceScore: confidence,
          overallScore,
          feedback: interview.feedback || "Replay loaded.",
          strengths: interview.strengths || [],
          improvements: interview.improvements || [],
          tips: (interview.signals?.liveSignals?.risks || interview.improvements || []).slice(0, 3),
        });
        setLoading(false);
        return;
      }

      const jobDescription = uploadStore.getJobDescription();
      let feedback: FeedbackData;

      if (isSupabaseConfigured) {
        try {
          const response = await supabase.functions.invoke("interview-feedback", {
            body: {
              messages,
              resumeText: uploadStore.getResumeText(),
              jobDescription,
            },
          });
          if (response.error) throw response.error;
          if (response.data?.error) throw new Error(response.data.error);
          feedback = response.data as FeedbackData;
        } catch (error) {
          console.warn("Falling back to local interview feedback:", error);
          feedback = generateInterviewFeedback(messages, jobDescription) as FeedbackData;
          toast.info("Using local interview feedback fallback.");
        }
      } else {
        feedback = generateInterviewFeedback(messages, jobDescription) as FeedbackData;
      }

      setData(feedback);

      const activeProfile = faangSimulatorStore.getProfile();
      faangSimulatorStore.recordInterview({
        roleTrack: activeProfile.activeTrack,
        overallScore: feedback.overallScore,
        communicationScore: feedback.communicationScore,
        technicalScore: feedback.technicalScore,
        confidenceScore: feedback.confidenceScore,
        weakAreas: feedback.improvements,
        strengths: feedback.strengths,
      });

      // If the session originated from the stateful mock interview engine (incomingSessionId is present),
      // it was already persisted by Express persistInterviewSnapshot. Do not create a duplicate row.
      if (user && !incomingSessionId && !historyId) {
        const { error: saveError } = await supabase.from("interview_history").insert({
          user_id: user.id,
          job_description: jobDescription || null,
          messages,
          communication_score: feedback.communicationScore,
          technical_score: feedback.technicalScore,
          confidence_score: feedback.confidenceScore,
          overall_score: feedback.overallScore,
          interview_role: activeProfile.activeTrack || null,
          is_public: false,
          feedback: feedback.feedback,
          strengths: feedback.strengths,
          improvements: feedback.improvements,
        });

        if (saveError) {
          console.error("Failed to save interview feedback:", saveError);
        }
      }
    } catch (e: unknown) {
      console.error(e);
      const errorMessage = e instanceof Error ? e.message : "Failed to generate feedback.";
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [historyId, incomingSessionId, messages, session?.access_token, user]);

  useEffect(() => {
    if (!messages.length && !historyId) {
      toast.error("No interview data. Complete a mock interview first.");
      navigate("/dashboard/mock-interview");
      return;
    }
    void fetchFeedback();
  }, [fetchFeedback, historyId, messages.length, navigate]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto flex flex-col items-center justify-center py-32 space-y-4">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
        <p className="text-muted-foreground text-lg">Evaluating your interview performance…</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-4xl mx-auto text-center py-32 space-y-4">
        <p className="text-muted-foreground">Feedback generation failed.</p>
        <Button variant="hero" onClick={fetchFeedback}>Retry</Button>
      </div>
    );
  }

  const scores = [
    { label: "Communication", score: data.communicationScore, icon: MessageSquare },
    { label: "Technical Accuracy", score: data.technicalScore, icon: Brain },
    { label: "Confidence", score: data.confidenceScore, icon: Shield },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold font-display mb-2">Interview Feedback</h1>
        <p className="text-muted-foreground">AI evaluation of your mock interview performance.</p>
      </motion.div>

      {/* Overall Score */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
        className="gradient-card rounded-xl border border-border p-8 text-center shadow-glow"
      >
        <p className="text-sm text-muted-foreground mb-2">Overall Score</p>
        <p className={`text-7xl font-bold font-display ${scoreColor(data.overallScore)}`}>{data.overallScore}</p>
        <p className="text-muted-foreground mt-1">/ 100</p>
      </motion.div>

      {/* Score Breakdown */}
      <div className="grid md:grid-cols-3 gap-4">
        {scores.map((item, i) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 + i * 0.1 }}
            className="gradient-card rounded-xl border border-border p-6 shadow-card"
          >
            <div className="flex items-center gap-2 mb-3">
              <item.icon className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium text-foreground">{item.label}</span>
            </div>
            <p className={`text-3xl font-bold font-display ${scoreColor(item.score)}`}>{item.score}</p>
            <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${item.score}%` }}
                transition={{ delay: 0.5, duration: 0.8 }}
                className={`h-full rounded-full ${scoreBarColor(item.score)}`}
              />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Feedback */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
        className="gradient-card rounded-xl border border-border p-6 shadow-card">
        <p className="text-sm text-foreground leading-relaxed">{data.feedback}</p>
      </motion.div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Strengths */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}
          className="gradient-card rounded-xl border border-border p-6 shadow-card">
          <h3 className="font-display font-semibold text-foreground mb-4 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" /> Strengths
          </h3>
          <ul className="space-y-2">
            {data.strengths.map((s, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <TrendingUp className="w-3 h-3 text-success mt-1 shrink-0" />
                {s}
              </li>
            ))}
          </ul>
        </motion.div>

        {/* Improvements */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }}
          className="gradient-card rounded-xl border border-border p-6 shadow-card">
          <h3 className="font-display font-semibold text-foreground mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-warning" /> Areas to Improve
          </h3>
          <ul className="space-y-2">
            {data.improvements.map((s, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <ArrowRight className="w-3 h-3 text-warning mt-1 shrink-0" />
                {s}
              </li>
            ))}
          </ul>
        </motion.div>
      </div>

      {/* Tips */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}
        className="gradient-card rounded-xl border border-primary/20 p-6 shadow-glow">
        <h3 className="font-display font-semibold text-foreground mb-4 flex items-center gap-2">
          <Lightbulb className="w-5 h-5 text-primary" /> Tips for Next Time
        </h3>
        <ul className="space-y-2">
          {data.tips.map((t, i) => (
            <li key={i} className="text-sm text-foreground flex items-start gap-2">
              <span className="text-primary font-bold shrink-0">{i + 1}.</span>
              {t}
            </li>
          ))}
        </ul>
      </motion.div>

      <div className="flex gap-4">
        <Button variant="hero" size="lg" className="flex-1 py-6" onClick={() => navigate("/dashboard/mock-interview")}>
          Practice Again
        </Button>
        <Button variant="hero-outline" size="lg" className="flex-1 py-6" onClick={() => navigate("/dashboard/progress")}>
          View Progress
        </Button>
      </div>
    </div>
  );
};

export default FeedbackPage;
