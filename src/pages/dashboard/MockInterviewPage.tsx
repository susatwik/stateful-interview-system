import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Bot, Loader2, RotateCcw, Send, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { uploadStore } from "@/lib/upload-store";
import { faangSimulatorStore, type RoleTrack } from "@/lib/faang-simulator-store";
import { useAuth } from "@/contexts/AuthContext";
import { trackProductEvent } from "@/lib/product-analytics";
import { API_BASE } from "@/lib/api-config";

type InterviewTone = "pressure" | "neutral" | "positive";
type CompanyMode = "google" | "amazon" | "meta";
type Intensity = "standard" | "extreme";

type InterviewMessage = {
  role: "assistant" | "user";
  content: string;
  meta?: {
    tone?: InterviewTone;
    score?: number | null;
    feedback?: string;
    strengths?: string[];
    weaknesses?: string[];
    improvement?: string;
    interrupt?: boolean;
  };
};

type InterviewSession = {
  id?: string;
  history: Array<Record<string, unknown>>;
  extracted: {
    projects: string[];
    skills: string[];
    weakAreas: string[];
    role?: string;
  };
  claims?: Array<{ type: string; value: string }>;
  decisions?: { component: string; tradeoff: string; alternative: string }[];
  liveSignals?: { strengths: string[]; risks: string[]; confidence: number; status?: string };
  currentTopic?: string;
  topicDepthScore?: number;
  currentQuestion: string;
  lastAnswerScore: number | null;
  askedQuestions: string[];
  turn: number;
  verbosityLimit?: number | null;
  isSilentJudgment?: boolean;
  path?: string;
};

type TurnResponse = {
  success: boolean;
  sessionId?: string;
  session?: InterviewSession;
  interrupt?: boolean;
  feedback?: string;
  interviewerResponse?: string;
  followUpQuestion?: string;
  nextQuestion?: string;
  score?: number | null;
  decision?: string;
  strengths?: string[];
  weaknesses?: string[];
  improvement?: string;
  tone?: InterviewTone;
  verdict?: {
    verdict: string;
    confidence?: number;
    recruiterSummary?: {
      executiveSummary?: string;
      buySignals?: string[];
      sellSignals?: string[];
      recommendation?: string;
    };
  };
  currentTopic?: string;
  liveSignals?: { strengths: string[]; risks: string[]; confidence: number; status?: string };
  error?: string;
  turn?: number;
  stage?: string;
  extracted?: {
    projects?: string[];
    skills?: string[];
    componentsMentioned?: string[];
    role?: string;
  };
  verbosityLimit?: number | null;
  isSilentJudgment?: boolean;
};

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const toneStyles: Record<InterviewTone, string> = {
  positive: "border-success/30 bg-success/8 text-success",
  neutral: "border-primary/20 bg-primary/8 text-primary",
  pressure: "border-warning/30 bg-warning/8 text-warning",
};

const DEFAULT_SESSION: InterviewSession = {
  history: [],
  extracted: {
    projects: [],
    skills: [],
    weakAreas: [],
  },
  liveSignals: {
    strengths: [],
    risks: [],
    confidence: 50,
    status: "neutral",
  },
  currentTopic: "Introduction",
  currentQuestion: "Tell me about yourself.",
  lastAnswerScore: null,
  askedQuestions: [],
  turn: 0,
};

async function parseJsonResponse(response: Response) {
  const text = await response.text();
  console.log("RAW RESPONSE:", text);
  if (!text.trim().startsWith("{")) {
    throw new Error("Backend did not return JSON");
  }

  try {
    const data = JSON.parse(text) as TurnResponse;
    console.log("PARSED RESPONSE:", data);
    return data;
  } catch {
    console.error("Invalid JSON:", text);
    throw new Error("Backend returned non-JSON response");
  }
}

function mapErrorMessage(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("redis")) return "Interview memory is temporarily unavailable. Please try again shortly.";
  if (normalized.includes("log in") || normalized.includes("auth")) return "Please log in again to continue your interview.";
  if (normalized.includes("daily interview request limit")) return "You've hit today's interview usage cap. Please come back tomorrow.";
  if (normalized.includes("monthly ai usage cap")) return "This account has reached its monthly AI budget. Please upgrade or contact support.";
  if (normalized.includes("session expired")) return "Your interview session expired. Start a new session to continue.";
  if (normalized.includes("backend")) return "The interview service is currently unavailable. Please retry in a moment.";
  return message;
}

const MockInterviewPage = () => {
  console.log("MockInterviewPage loaded");
  const navigate = useNavigate();
  const { session: authSession } = useAuth();
  const hasData = uploadStore.hasData();
  const resumeText = uploadStore.getResumeText();
  const jobDescription = uploadStore.getJobDescription();
  const parsedResume = typeof uploadStore?.getParsedResume === "function"
    ? uploadStore.getParsedResume()
    : (uploadStore as { parsedResume?: { projects?: string[]; skills?: string[] } | null })?.parsedResume;

  const resume = parsedResume || { projects: [], skills: [] };

  const [started, setStarted] = useState(false);
  const [company, setCompany] = useState<CompanyMode>("google");
  const [intensity, setIntensity] = useState<Intensity>("standard");
  const [messages, setMessages] = useState<InterviewMessage[]>([]);
  const [session, setSession] = useState<InterviewSession>(DEFAULT_SESSION);
  const [sessionId, setSessionId] = useState("");
  const [answer, setAnswer] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [profile, setProfile] = useState(faangSimulatorStore.getProfile());

  const currentQuestion = session?.currentQuestion || "Tell me about yourself.";
  const memory = useMemo(() => session?.extracted || { projects: [], skills: [], weakAreas: [] }, [session]);
  
  const wordCount = useMemo(() => answer.trim().split(/\s+/).filter(Boolean).length, [answer]);

  useEffect(() => {
    console.log("Page loaded only");
    setProfile(faangSimulatorStore.getProfile());
  }, []);

  useEffect(() => {
    return () => {
      if (started && messages.length > 0 && session.currentQuestion !== "End of Session") {
        void trackProductEvent(authSession?.access_token, "interview_dropoff", {
          sessionId,
          turn: session.turn,
          currentQuestion: session.currentQuestion,
        }, { critical: true });
      }
    };
  }, [authSession?.access_token, messages.length, session.currentQuestion, session.turn, sessionId, started]);

  const startInterview = async () => {
    const usage = faangSimulatorStore.canStartInterview();
    if (!usage.allowed) {
      const message = "Free tier limit reached. Upgrade to Pro for unlimited interviews, recruiter reports, and advanced rounds.";
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    setStarted(true);
    setIsLoading(true);
    setMessages([]);
    setErrorMessage("");

    try {
      if (!API_BASE) {
        throw new Error("API URL not set");
      }

      console.log("Calling backend:", `${API_BASE}/mock-interview-turn`);
      const res = await fetch(`${API_BASE}/mock-interview-turn`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
        },
        body: JSON.stringify({
          isStart: true,
          sessionId: sessionId || session.id || "",
          answer: "",
          resumeText,
          jobDescription,
          mode: company,
          intensity,
          roleTrack: profile.activeTrack,
        }),
      });
      console.log("Response:", res.status);

      if (!res.ok) {
        console.error("Backend failed once");
        setErrorMessage("Backend not available");
        setStarted(false);
        return;
      }

      const data = await parseJsonResponse(res);
      if (data.success === false) {
        throw new Error(data.error || "Backend error");
      }
      if (!data || !data.session) {
        console.error("Bad response:", data);
        throw new Error("Backend did not return session");
      }

      await delay(randomBetween(800, 1400));
      setSessionId(data.sessionId || data.session.id || "");

      setSession({
        ...DEFAULT_SESSION,
        ...data.session,
        currentQuestion: data.followUpQuestion || data.nextQuestion || data.session.currentQuestion || DEFAULT_SESSION.currentQuestion,
        askedQuestions: data.session.askedQuestions || [],
        history: data.session.history || [],
        turn: data.session.turn ?? data.turn ?? 1,
        currentTopic: data.currentTopic || data.session.currentTopic || DEFAULT_SESSION.currentTopic,
        liveSignals: data.liveSignals || data.session.liveSignals || DEFAULT_SESSION.liveSignals,
        extracted: {
          ...DEFAULT_SESSION.extracted,
          ...(data.session.extracted || {}),
        },
      });
      setMessages([
        {
          role: "assistant",
          content: data.followUpQuestion || data.nextQuestion || data.session.currentQuestion || DEFAULT_SESSION.currentQuestion,
          meta: {
            tone: data.tone || "neutral",
            score: data.score ?? null,
            feedback: data.feedback,
          },
        },
      ]);
    } catch (error) {
      console.error("Mock interview start failed:", error);
      const message = mapErrorMessage(error instanceof Error ? error.message : "Backend not available");
      setErrorMessage(message);
      toast.error(message);
      setStarted(false);
    } finally {
      setIsLoading(false);
    }
  };

  const resetInterview = () => {
    setStarted(false);
    setMessages([]);
    setSession(DEFAULT_SESSION);
    setSessionId("");
    setAnswer("");
    setIsLoading(false);
    setErrorMessage("");
  };

  const submitAnswer = async () => {
    if (!answer.trim()) {
      toast.error("Please enter an answer.");
      return;
    }

    const userMessage: InterviewMessage = {
      role: "user",
      content: answer.trim(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setAnswer("");
    setIsLoading(true);
    setErrorMessage("");

    try {
      if (!API_BASE) {
        throw new Error("API URL not set");
      }

      console.log("Calling backend:", `${API_BASE}/mock-interview-turn`);
      const res = await fetch(`${API_BASE}/mock-interview-turn`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authSession?.access_token ? { Authorization: `Bearer ${authSession.access_token}` } : {}),
        },
        body: JSON.stringify({
          sessionId,
          answer: userMessage.content,
        }),
      });
      console.log("Response:", res.status);

      if (!res.ok) {
        console.error("Backend failed once");
        setErrorMessage("Backend not available");
        return;
      }

      const data = await parseJsonResponse(res);
      if (data.success === false) {
        throw new Error(data.error || "Backend error");
      }
      if (!data || !data.session) {
        console.error("Bad response:", data);
        throw new Error("Invalid backend response structure");
      }

      await delay(randomBetween(800, 2000));
      setSessionId(data.sessionId || data.session.id || sessionId);

      setSession({
        ...DEFAULT_SESSION,
        ...data.session,
        currentQuestion: data.followUpQuestion || data.nextQuestion || data.session.currentQuestion || session?.currentQuestion,
        askedQuestions: data.session.askedQuestions || [],
        history: data.session.history || [],
        turn: data.session.turn ?? data.turn ?? (session?.turn || 0) + 1,
        currentTopic: data.currentTopic || data.session.currentTopic || session?.currentTopic,
        liveSignals: data.liveSignals || data.session.liveSignals || session?.liveSignals,
        extracted: {
          ...DEFAULT_SESSION.extracted,
          ...(data.session.extracted || {}),
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.interviewerResponse || `${data.feedback || ""}\n\n${data.followUpQuestion || data.nextQuestion || data.session?.currentQuestion || session?.currentQuestion}`.trim(),
          meta: {
            tone: data.tone || "neutral",
            score: data.score ?? null,
            feedback: data.feedback,
            strengths: data.strengths,
            weaknesses: data.weaknesses,
            improvement: data.improvement,
            interrupt: data.interrupt,
          },
        },
      ]);
    } catch (error) {
      console.error("Mock interview submit failed:", error);
      const message = mapErrorMessage(error instanceof Error ? error.message : "Backend not available");
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const endInterview = () => {
    navigate("/dashboard/feedback", {
      state: {
        sessionId: sessionId || session.id || undefined,
        messages: messages.map((message) => ({ role: message.role, content: message.content })),
      },
    });
  };

  if (!hasData) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center justify-center space-y-4 py-32">
        <AlertCircle className="h-10 w-10 text-warning" />
        <p className="text-lg text-muted-foreground">Upload your resume and job description first.</p>
        <Button variant="hero" onClick={() => navigate("/dashboard/upload")}>Go to Upload</Button>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col items-center justify-center space-y-6 py-24">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full gradient-primary">
            <Bot className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="font-display text-3xl font-bold">Adaptive Mock Interview</h1>
          <p className="mx-auto max-w-2xl text-muted-foreground">
            This interviewer reacts to your answers, interrupts when you stay vague, remembers what you mentioned earlier, and pushes deeper where your explanation still feels high level.
          </p>
        </motion.div>

        <div className="grid w-full gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-border bg-card/70 p-6 shadow-soft">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Select Company Mode</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(["google", "amazon", "meta"] as CompanyMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setCompany(m)}
                  className={`rounded-xl border py-2 text-xs font-bold uppercase transition ${
                    company === m ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-border hover:border-primary/40"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[10px] text-muted-foreground italic">
              {company === "google" && "Calm, probing approach focusing on edge cases."}
              {company === "amazon" && "High pressure, focus on ownership and leadership."}
              {company === "meta" && "Rapid-fire questions focusing on speed and clarity."}
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-card/70 p-6 shadow-soft">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Simulator Intensity</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {(["standard", "extreme"] as Intensity[]).map((i) => (
                <button
                  key={i}
                  onClick={() => setIntensity(i)}
                  className={`rounded-xl border py-2 text-xs font-bold uppercase transition ${
                    intensity === i ? "bg-warning text-warning-foreground border-warning" : "bg-background text-muted-foreground border-border hover:border-warning/40"
                  }`}
                >
                  {i}
                </button>
              ))}
            </div>
            <p className="mt-4 text-[10px] text-muted-foreground italic">
              {intensity === "standard" && "Normal interview pace and feedback."}
              {intensity === "extreme" && "Aggressive interruptions and silent judgment."}
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-card/70 p-6 shadow-soft lg:col-span-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Role Track</p>
                <p className="mt-2 text-sm text-muted-foreground">Choose the loop you want to train for. The simulator will persist this track for daily challenges and feedback trends.</p>
              </div>
              <div className="rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold text-muted-foreground">
                {profile.billingPlan === "pro" ? "Pro: Unlimited Interviews" : `${faangSimulatorStore.canStartInterview().remaining ?? 0} free interviews left`}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                { label: "SDE Intern", value: "sde-intern" },
                { label: "SDE 1", value: "sde-1" },
                { label: "SDE 2", value: "sde-2" },
                { label: "Backend", value: "backend" },
                { label: "Frontend", value: "frontend" },
                { label: "System Design", value: "system-design" },
              ].map((track) => (
                <button
                  key={track.value}
                  onClick={() => setProfile(faangSimulatorStore.setActiveTrack(track.value as RoleTrack))}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                    profile.activeTrack === track.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
                  }`}
                >
                  {track.label}
                </button>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              {(["free", "pro"] as const).map((plan) => (
                <button
                  key={plan}
                  onClick={() => setProfile(faangSimulatorStore.setBillingPlan(plan))}
                  className={`rounded-xl border px-4 py-2 text-xs font-bold uppercase transition ${
                    profile.billingPlan === plan ? "border-warning bg-warning text-warning-foreground" : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {plan}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Button variant="hero" size="lg" onClick={() => void startInterview()} disabled={isLoading} className="px-10">
          {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Start Interview
        </Button>
      </div>
    );
  }

  if (started && !session?.currentQuestion && isLoading) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col items-center justify-center space-y-4 py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <div className="text-sm text-muted-foreground">Loading interview...</div>
      </div>
    );
  }

  try {
    return (
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-start justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold">Mock Interview</h1>
            <div className="flex items-center gap-2">
              <p className="text-sm text-muted-foreground whitespace-nowrap">Topic:</p>
              <div className="rounded-full border border-primary/20 bg-primary/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                {session?.currentTopic || "Introduction"}
              </div>
            </div>
            {errorMessage ? (
              <p className="mt-2 text-sm font-medium text-warning">{errorMessage}</p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={resetInterview} className="text-muted-foreground">
              <RotateCcw className="mr-1 h-4 w-4" /> Restart
            </Button>
            {messages.length >= 2 ? (
              <Button variant="hero-outline" size="sm" onClick={endInterview}>
                End & Review
              </Button>
            ) : null}
          </div>
        </motion.div>

        <div className="space-y-4 rounded-3xl border border-border bg-card/70 p-5 shadow-soft">
          {messages.map((message, index) => (
            <motion.div
              key={`${message.role}-${index}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex gap-3 ${message.role === "user" ? "flex-row-reverse" : ""}`}
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${message.role === "assistant" ? "gradient-primary" : "bg-secondary"}`}>
                {message.role === "assistant" ? <Bot className="h-4 w-4 text-primary-foreground" /> : <User className="h-4 w-4 text-secondary-foreground" />}
              </div>
              <div className={`max-w-[85%] rounded-2xl border px-4 py-3 text-sm leading-7 ${
                message.role === "assistant"
                  ? "border-border bg-background text-foreground"
                  : "border-primary/20 bg-primary text-primary-foreground"
              }`}>
                {message.content.split("\n").map((line, lineIndex) => (
                  <p key={`${index}-${lineIndex}`}>{line}</p>
                ))}
                
                {(message.meta?.strengths?.length || 0) > 0 || (message.meta?.weaknesses?.length || 0) > 0 ? (
                  <div className="mt-4 space-y-3 border-t border-border pt-3">
                    {message.meta?.strengths?.length ? (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-success">Strengths</p>
                        <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                          {message.meta.strengths.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                      </div>
                    ) : null}
                    {message.meta?.weaknesses?.length ? (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-warning">Weaknesses</p>
                        <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                          {message.meta.weaknesses.slice(0, 2).map((w, i) => <li key={i}>{w}</li>)}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {message.role === "assistant" && message.meta?.tone ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <div className={`inline-flex rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] ${toneStyles[message.meta.tone]}`}>
                      {message.meta.interrupt ? "⚠️ INTERRUPTED • " : ""}{message.meta.tone}
                      {typeof message.meta.score === "number" && !session.isSilentJudgment ? ` • ${message.meta.score}/10` : ""}
                      {session.isSilentJudgment && message.role === "assistant" && " • SILENT JUDGMENT"}
                    </div>
                  </div>
                ) : null}
              </div>
            </motion.div>
          ))}

          {isLoading ? (
            <div className="flex gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full gradient-primary">
                <Bot className="h-4 w-4 text-primary-foreground" />
              </div>
              <div className="rounded-2xl border border-border bg-background px-4 py-3">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            </div>
          ) : null}
        </div>

        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-soft">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Current question</p>
          <p className="text-base font-medium text-foreground">{currentQuestion}</p>
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
               <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                 Verbosity: {wordCount} words {session.verbosityLimit ? `/ ${session.verbosityLimit} limit` : ""}
               </p>
               {session.verbosityLimit && wordCount > session.verbosityLimit && (
                 <p className="text-[10px] font-bold uppercase tracking-wider text-destructive">OVER LIMIT</p>
               )}
            </div>
            <textarea
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder="Type your answer..."
              className={`min-h-[140px] flex-1 rounded-2xl border bg-background px-4 py-3 text-sm text-foreground outline-none ring-0 transition ${
                session.verbosityLimit && wordCount > session.verbosityLimit ? "border-destructive/40" : "border-border focus:border-primary/40"
              } focus:shadow-soft`}
            />
          </div>
          <div className="mt-4 flex gap-3">
            <Button variant="hero" onClick={() => void submitAnswer()} disabled={isLoading || !answer.trim() || (!!session.verbosityLimit && wordCount > session.verbosityLimit)}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Send Answer
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="rounded-3xl border border-primary/20 bg-primary/5 p-5 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Live Hiring Signal</p>
          <div className="mt-4 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-muted-foreground">Confidence</span>
                <span className="font-bold text-primary">{session?.liveSignals?.confidence || 50}%</span>
              </div>
              <div className="h-1.5 w-full bg-primary/10 rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${session?.liveSignals?.confidence || 50}%` }}
                  className={`h-full ${session?.liveSignals?.status === "overconfident" ? "bg-destructive" : session?.liveSignals?.status === "uncertain but correct" ? "bg-warning" : "bg-primary"}`}
                />
              </div>
              {session?.liveSignals?.status && (
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Status: <span className={session.liveSignals.status === "overconfident" ? "text-destructive" : "text-warning"}>{session.liveSignals.status}</span>
                </p>
              )}
            </div>

            {session?.liveSignals?.strengths?.length ? (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-success mb-2">Strengths Identified</p>
                <div className="flex flex-wrap gap-1">
                  {session.liveSignals.strengths.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-success/10 border border-success/20 text-success text-[10px] rounded-full font-medium">{s}</span>
                  ))}
                </div>
              </div>
            ) : null}

            {session?.liveSignals?.risks?.length ? (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-warning mb-2">Open Risks</p>
                <div className="flex flex-wrap gap-1">
                  {session.liveSignals.risks.map((r, i) => (
                    <span key={i} className="px-2 py-0.5 bg-warning/10 border border-warning/20 text-warning text-[10px] rounded-full font-medium">{r}</span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Extracted Claims</p>
          <div className="mt-4 space-y-3 text-sm text-muted-foreground">
            {session?.claims?.length ? (
              session.claims.map((c, i) => (
                <div key={i} className="flex justify-between border-b border-border/50 pb-1">
                  <span className="font-medium text-foreground capitalize">{c.type}:</span>
                  <span>{c.value}</span>
                </div>
              ))
            ) : <p>No architectural claims yet.</p>}
          </div>
        </div>

        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">Historical Weaknesses</p>
          <div className="mt-4 space-y-2 text-sm text-muted-foreground">
            {session?.extracted?.weakAreas?.length ? (
              session.extracted.weakAreas.map((w, i) => (
                <div key={i} className="flex items-center gap-2 text-warning">
                  <AlertCircle className="h-3 w-3" />
                  <span>{w}</span>
                </div>
              ))
            ) : <p>No repeated weaknesses detected.</p>}
          </div>
        </div>

        {messages[messages.length - 1]?.content?.includes("complete") || messages[messages.length - 1]?.content?.includes("stop you there") ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-3xl border border-primary/30 bg-primary/10 p-5 shadow-soft"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Recruiter Summary Report</p>
            <div className="mt-2 flex items-center justify-between">
              <p className="text-xl font-bold text-foreground">
                {session.lastAnswerScore && session.lastAnswerScore >= 6.5 ? "✅ HIRE" : "❌ NO HIRE"}
              </p>
              <div className="rounded-full bg-primary/20 px-3 py-1 text-[10px] font-bold">
                 INTENSITY: {intensity.toUpperCase()}
              </div>
            </div>
            
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Executive Summary</p>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  {session.lastAnswerScore && session.lastAnswerScore >= 6.5 
                    ? "Candidate demonstrated parity with senior engineering standards. Strongest signals in architecture and scale transitions."
                    : "Candidate failed to demonstrate necessary technical depth. Significant risk identified in fundamental implementation logic."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-success">Buy Signals</p>
                  <ul className="mt-1 space-y-1 text-xs text-muted-foreground list-inside list-disc">
                    {session.liveSignals?.strengths?.map((s, i) => <li key={i}>{s}</li>) || <li>No strong signals</li>}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-warning">Sell Signals</p>
                  <ul className="mt-1 space-y-1 text-xs text-muted-foreground list-inside list-disc">
                    {session.liveSignals?.risks?.map((r, i) => <li key={i}>{r}</li>) || <li>No major risks</li>}
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl bg-background/40 p-3 border border-primary/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Actionable Recommendation</p>
                <p className="mt-1 text-xs text-muted-foreground italic">
                   {session.lastAnswerScore && session.lastAnswerScore >= 6.5 
                     ? "Proceed to team matching. Focus on teams requiring high-scale distributed expertise."
                     : "Do not move forward. Candidate requires deeper focus on operational resilience and failure mode analysis."}
                </p>
              </div>
            </div>
          </motion.div>
        ) : null}

        <div className="rounded-3xl border border-border bg-card/70 p-5 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary/80">How to handle the pressure</p>
          <ul className="mt-4 space-y-3 text-sm leading-7 text-muted-foreground">
            <li>Answer the exact question first.</li>
            <li>Say what you built or changed, not what the team did.</li>
            <li>Add metrics when you have them.</li>
            <li>Expect the interviewer to go deeper on anything interesting you mention.</li>
          </ul>
        </div>
      </div>
      </div>
    );
  } catch (e) {
    console.error("Crash:", e);
    return <div>UI crashed</div>;
  }
};

export default MockInterviewPage;
