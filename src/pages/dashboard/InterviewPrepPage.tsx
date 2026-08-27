import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  Briefcase,
  ChevronDown,
  Code,
  Loader2,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { API_BASE } from "@/lib/api-config";
import { uploadStore } from "@/lib/upload-store";

type Category = "technical" | "behavioral" | "hr";
type Difficulty = "easy" | "medium" | "hard";
type BannerTone = "info" | "success" | "error";
interface Question {
  id?: string;
  question: string;
  answer: string | Record<string, unknown> | null | undefined;
  keyPoints: string[];
  difficulty: Difficulty;
  type?: "core" | "generated";
  star?: {
    situation: string;
    task: string;
    action: string;
    result: string;
  };
}

interface StatusBanner {
  tone: BannerTone;
  message: string;
}

interface RemoteInterviewResponse {
  success?: boolean;
  questions: Question[];
  cached?: boolean;
  source?: "gemini" | "fallback";
  fallbackReason?: string;
  error?: string;
  stage?: string;
}

interface InterviewHealthResponse {
  success: boolean;
  server?: string;
  gemini?: {
    reachable?: boolean;
    latency_ms?: number;
    parsed?: boolean;
  };
  env?: {
    hasGeminiKey?: boolean;
  };
  error?: string;
  stage?: string;
}

const tabs: { key: Category; label: string; icon: typeof Code; description: string }[] = [
  { key: "technical", label: "Technical", icon: Code, description: "Project deep dives, implementation tradeoffs, and stack usage." },
  { key: "behavioral", label: "Behavioral", icon: Users, description: "Challenges, collaboration, ownership, and delivery under pressure." },
  { key: "hr", label: "HR", icon: Briefcase, description: "Motivation, role fit, strengths, and professional direction." },
];

function normalizeQuestionPayload(input: unknown): Question {
  const record = (input && typeof input === "object") ? input as Record<string, unknown> : {};
  const starRecord = (record.star && typeof record.star === "object") ? record.star as Record<string, unknown> : undefined;

  return {
    id: typeof record.id === "string" ? record.id : undefined,
    question: typeof record.question === "string" ? record.question : "",
    answer:
      typeof record.answer === "string"
        ? record.answer
        : typeof record.response === "string"
          ? record.response
          : record.answer ?? "No answer available",
    keyPoints: Array.isArray(record.keyPoints)
      ? record.keyPoints.map((point) => String(point)).filter(Boolean)
      : [],
    difficulty:
      record.difficulty === "easy" || record.difficulty === "medium" || record.difficulty === "hard"
        ? record.difficulty
        : "medium",
    type: record.type === "core" ? "core" : "generated",
    star: starRecord
      ? {
        situation: typeof starRecord.situation === "string" ? starRecord.situation : "",
        task: typeof starRecord.task === "string" ? starRecord.task : "",
        action: typeof starRecord.action === "string" ? starRecord.action : "",
        result: typeof starRecord.result === "string" ? starRecord.result : "",
      }
      : undefined,
  };
}

const difficultyColor: Record<Difficulty, string> = {
  easy: "border-success/20 bg-success/12 text-success",
  medium: "border-warning/20 bg-warning/12 text-warning",
  hard: "border-destructive/20 bg-destructive/12 text-destructive",
};

function QuestionSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="panel-surface premium-card p-5">
          <div className="mb-4 flex items-center gap-3">
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-5 flex-1" />
          </div>
          <Skeleton className="mb-2 h-4 w-full" />
          <Skeleton className="mb-2 h-4 w-11/12" />
          <Skeleton className="h-4 w-8/12" />
        </div>
      ))}
    </div>
  );
}

const InterviewPrepPage = () => {
  const [activeTab, setActiveTab] = useState<Category>("technical");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [questionsMap, setQuestionsMap] = useState<Record<Category, Question[]>>({
    technical: [],
    behavioral: [],
    hr: [],
  });
  const [variantMap, setVariantMap] = useState<Record<Category, number>>({
    technical: 0,
    behavioral: 0,
    hr: 0,
  });
  const [loadingTab, setLoadingTab] = useState<Category | null>(null);
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);
  const [healthState, setHealthState] = useState<"loading" | "success" | "error">("loading");
  const [healthData, setHealthData] = useState<InterviewHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const hasData = uploadStore.hasData();

  const requestInterviewQuestions = useCallback(async (category: Category, variant: number) => {
    const resumeText = uploadStore.getResumeText();
    const jobDescription = uploadStore.getJobDescription();

    const body = { resumeText, jobDescription, category, variant };

    console.log("API URL:", API_BASE);
    console.log("Sending request:", body);

    console.log("Interview prep API request:", {
      category,
      variant,
      resumeLength: resumeText.length,
      jobDescriptionLength: jobDescription.length,
    });

    const res = await fetch(`${API_BASE}/generate-interview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error("Network error");
    }

    const data = await res.json() as RemoteInterviewResponse;
    console.log("Response:", data);
    if (!data.success) {
      throw new Error(data.error || "Interview generation failed.");
    }

    const questions = Array.isArray(data.questions) ? data.questions.map(normalizeQuestionPayload) : [];
    if (questions.length === 0) {
      throw new Error("Interview generation returned no questions.");
    }

    return {
      questions: questions as Question[],
      cached: Boolean(data.cached),
      source: data.source,
      fallbackReason: data.fallbackReason,
    } satisfies RemoteInterviewResponse;
  }, []);

  const fetchQuestions = useCallback(async (category: Category, variant = variantMap[category]) => {
    setLoadingTab(category);
    setStatusBanner(null);

    try {
      const result = await requestInterviewQuestions(category, variant);
      setQuestionsMap((prev) => ({ ...prev, [category]: result.questions }));
      setStatusBanner({
        tone: "success",
        message: result.cached
          ? "Interview questions loaded from cache."
          : "Interview questions generated successfully.",
      });
      const order: Category[] = ["technical", "behavioral", "hr"];
      const nextCategory = order[(order.indexOf(category) + 1) % order.length];
      if (questionsMap[nextCategory].length === 0 && loadingTab !== nextCategory) {
        void requestInterviewQuestions(nextCategory, variantMap[nextCategory])
          .then((nextResult) => {
            setQuestionsMap((prev) => ({ ...prev, [nextCategory]: nextResult.questions }));
          })
          .catch(() => null);
      }
    } catch (error) {
      console.error("Frontend error:", error);
      const message = error instanceof Error ? error.message : "Failed to generate questions.";
      setStatusBanner({ tone: "error", message });
      toast.error(message);
    } finally {
      setLoadingTab(null);
    }
  }, [loadingTab, questionsMap, requestInterviewQuestions, variantMap]);

  useEffect(() => {
    if (!hasData) return;
    if (questionsMap.technical.length === 0) {
      void fetchQuestions("technical");
    }
  }, [fetchQuestions, hasData, questionsMap.technical.length]);

  useEffect(() => {
    if (!hasData) return;
    if (questionsMap[activeTab].length === 0 && loadingTab !== activeTab) {
      void fetchQuestions(activeTab);
    }
  }, [activeTab, fetchQuestions, hasData, loadingTab, questionsMap]);

  useEffect(() => {
    const selectedQuestion = activeIndex !== null ? questionsMap[activeTab][activeIndex] ?? null : null;
    console.log("Selected question:", selectedQuestion);
  }, [activeIndex, activeTab, questionsMap]);

  const checkAiHealth = useCallback(async () => {
    setHealthState("loading");
    setHealthError(null);

    try {
      const res = await fetch(`${API_BASE}/health/interview`);
      if (!res.ok) {
        throw new Error("Network error");
      }

      const data = await res.json() as InterviewHealthResponse;
      console.log("AI health response:", data);

      if (!data.success) {
        throw new Error(data.error || "AI health check failed.");
      }

      setHealthData(data);
      setHealthState("success");
    } catch (error) {
      console.error("Frontend error:", error);
      setHealthData(null);
      setHealthError(error instanceof Error ? error.message : "AI health check failed.");
      setHealthState("error");
    }
  }, []);

  useEffect(() => {
    void checkAiHealth();
  }, [checkAiHealth]);

  const refreshQuestions = () => {
    setActiveIndex(null);
    const nextVariant = variantMap[activeTab] + 1;
    setVariantMap((prev) => ({ ...prev, [activeTab]: nextVariant }));
    void fetchQuestions(activeTab, nextVariant);
  };

  if (!hasData) {
    return (
      <div className="panel-surface premium-card flex min-h-[360px] flex-col items-center justify-center gap-5 p-10 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-warning/12 text-warning">
          <AlertCircle className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground">Resume and JD needed first</h1>
          <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
            Add your resume and target job description before generating personalized interview questions.
          </p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-background/60 px-4 py-3 text-sm text-muted-foreground">
          Open the input page from the dashboard sidebar to continue.
        </div>
      </div>
    );
  }

  const currentQuestions = questionsMap[activeTab];
  const isLoading = loadingTab === activeTab;
  const currentTab = tabs.find((tab) => tab.key === activeTab) || tabs[0];
  const aiLatency = healthData?.gemini?.latency_ms ?? 0;
  const aiSlow = aiLatency > 2000;

  return (
    <div className="space-y-6">
      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 items-center justify-center rounded-2xl ${
                healthState === "loading"
                  ? "bg-primary/10 text-primary"
                  : healthState === "error"
                    ? "bg-[#ef4444]/10 text-[#ef4444]"
                    : aiSlow
                      ? "bg-[#f59e0b]/10 text-[#f59e0b]"
                      : "bg-[#22c55e]/10 text-[#22c55e]"
              }`}
            >
              {healthState === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary/80">AI Health</p>
              {healthState === "loading" ? (
                <p className="mt-1 text-sm font-medium text-foreground">Checking AI status...</p>
              ) : healthState === "error" ? (
                <>
                  <div className="mt-1 inline-flex rounded-full border border-[#ef4444]/20 bg-[#ef4444]/10 px-3 py-1 text-xs font-semibold text-[#ef4444]">
                    AI Down
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">{healthError}</p>
                </>
              ) : (
                <>
                  <div className={`mt-1 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${
                    aiSlow
                      ? "border-[#f59e0b]/20 bg-[#f59e0b]/10 text-[#f59e0b]"
                      : "border-[#22c55e]/20 bg-[#22c55e]/10 text-[#22c55e]"
                  }`}>
                    {aiSlow ? "AI Slow" : "AI Ready"}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Latency: {aiLatency} ms
                  </p>
                </>
              )}
            </div>
          </div>

          <Button variant="outline" onClick={() => void checkAiHealth()} disabled={healthState === "loading"}>
            {healthState === "loading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Recheck AI
          </Button>
        </div>
      </motion.section>

      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-primary/80">
              <Sparkles className="h-3.5 w-3.5" />
              Interview Prep Studio
            </p>
            <h1 className="font-display text-3xl font-semibold text-foreground">Practice questions that match your resume</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Switch between technical, behavioral, and HR question sets. Expand any card to review the model answer and optional STAR breakdown.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="hero" onClick={refreshQuestions} disabled={isLoading}>
              {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
              Regenerate Questions
            </Button>
          </div>
        </div>
      </motion.section>

      {statusBanner ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={`panel-surface premium-card flex items-start gap-3 p-4 ${
            statusBanner.tone === "error"
              ? "border-destructive/30 bg-destructive/5"
              : statusBanner.tone === "success"
                ? "border-success/30 bg-success/5"
                : "border-primary/20 bg-primary/5"
          }`}
        >
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
              statusBanner.tone === "error"
                ? "bg-destructive/10 text-destructive"
                : statusBanner.tone === "success"
                  ? "bg-success/10 text-success"
                  : "bg-primary/10 text-primary"
            }`}
          >
            {statusBanner.tone === "error" ? (
              <AlertCircle className="h-4 w-4" />
            ) : statusBanner.tone === "success" ? (
              <Sparkles className="h-4 w-4" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{statusBanner.message}</p>
          </div>
        </motion.div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {tabs.map((tab, index) => (
          <motion.button
            key={tab.key}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            onClick={() => {
              setActiveTab(tab.key);
              setActiveIndex(null);
            }}
            className={`panel-surface premium-card p-5 text-left transition-all duration-300 ${
              activeTab === tab.key ? "border-primary/40 shadow-glow" : ""
            }`}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                activeTab === tab.key ? "gradient-primary text-white" : "bg-secondary text-muted-foreground"
              }`}>
                <tab.icon className="h-5 w-5" />
              </div>
              <span className="rounded-full border border-border/70 bg-background/50 px-3 py-1 text-xs font-medium text-muted-foreground">
                {questionsMap[tab.key].length || 0} questions
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-foreground">{tab.label}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{tab.description}</p>
          </motion.button>
        ))}
      </div>

      <motion.section
        key={activeTab}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="panel-surface premium-card p-6 sm:p-7"
      >
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary/80">{currentTab.label}</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-foreground">{currentTab.label} question set</h2>
            <p className="mt-1 text-sm text-muted-foreground">{currentTab.description}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-background/50 px-4 py-3 text-sm text-muted-foreground">
            Click any card to expand the model answer and breakdown.
          </div>
        </div>

        {isLoading ? <QuestionSkeleton /> : null}

        {!isLoading && currentQuestions.length > 0 ? (
          <div className="space-y-4">
            {currentQuestions.map((item, i) => (
              item && item.question ? (
              <motion.div
                key={`${activeTab}-${item.question}-${i}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="premium-card overflow-hidden rounded-3xl border border-border/80 bg-background/40 shadow-soft"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    console.log("Clicked item:", item);
                    setActiveIndex(activeIndex === i ? null : i);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      console.log("Clicked item:", item);
                      setActiveIndex(activeIndex === i ? null : i);
                    }
                  }}
                  className="flex w-full cursor-pointer items-start justify-between gap-4 p-5 text-left sm:p-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-3 flex flex-wrap items-center gap-3">
                      <span className={`rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] ${difficultyColor[item.difficulty]}`}>
                        {item.difficulty}
                      </span>
                      {item.type === "core" ? (
                        <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                          Important
                        </span>
                      ) : null}
                      <span className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                        {activeTab}
                      </span>
                    </div>
                    <h3 className="text-base font-medium leading-7 text-foreground whitespace-normal break-words">
                      {item.question}
                    </h3>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border/70 bg-card/70">
                    <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${activeIndex === i ? "rotate-180" : ""}`} />
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {activeIndex === i ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: "easeOut" }}
                      className="overflow-hidden border-t border-border/70"
                    >
                      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1.5fr_1fr]">
                        <div className="space-y-4">
                          <div className="rounded-2xl border border-border/70 bg-card/70 p-4">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary/80">Model Answer</p>
                            <p className="text-sm leading-7 text-foreground/88 whitespace-normal break-words">
                              {typeof item?.answer === "string"
                                ? item.answer
                                : item?.answer
                                  ? JSON.stringify(item.answer)
                                  : "No answer available"}
                            </p>
                          </div>

                          <div className="rounded-2xl border border-border/70 bg-card/60 p-4">
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary/80">Key Points</p>
                            <div className="flex flex-wrap gap-2">
                              {item.keyPoints.map((point) => (
                                <span
                                  key={point}
                                  className="rounded-full border border-primary/20 bg-primary/10 px-3 py-2 text-xs font-medium text-primary"
                                >
                                  {point}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {item.star ? (
                          <div className="rounded-2xl border border-border/70 bg-card/60 p-4">
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary/80">STAR Breakdown</p>
                            <div className="space-y-3 text-sm leading-6 text-muted-foreground">
                              <div>
                                <span className="font-medium text-foreground">Situation:</span> {item.star.situation}
                              </div>
                              <div>
                                <span className="font-medium text-foreground">Task:</span> {item.star.task}
                              </div>
                              <div>
                                <span className="font-medium text-foreground">Action:</span> {item.star.action}
                              </div>
                              <div>
                                <span className="font-medium text-foreground">Result:</span> {item.star.result}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-border/70 bg-card/60 p-4">
                            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-primary/80">Answer Style</p>
                            <p className="text-sm leading-6 text-muted-foreground">
                              This response is written in a conversational interview tone rather than a STAR breakdown, so it reads more naturally when spoken.
                            </p>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>
              ) : null
            ))}
          </div>
        ) : null}

        {!isLoading && currentQuestions.length === 0 ? (
          <div className="rounded-3xl border border-border/70 bg-background/40 p-8 text-center">
            <p className="text-sm text-muted-foreground">No questions generated yet for this category.</p>
            <Button variant="outline" className="mt-4" onClick={() => void fetchQuestions(activeTab)}>
              Generate now
            </Button>
          </div>
        ) : null}
      </motion.section>
    </div>
  );
};

export default InterviewPrepPage;
