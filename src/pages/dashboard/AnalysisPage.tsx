import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { analyzeResume } from "@/lib/ats-api";
import { uploadStore, type AtsAnalysisResult } from "@/lib/upload-store";

type Status = "idle" | "loading" | "success" | "error";

function getInitialState() {
  const storedResult = uploadStore.getAnalysisResult();
  return {
    result: storedResult,
    status: storedResult ? "success" as Status : "idle" as Status,
    error: "",
  };
}

function AnimatedNumber({ value, suffix = "" }: { value: number; suffix?: string }) {
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, { stiffness: 90, damping: 18 });
  const rounded = useTransform(spring, (latest) => Math.round(latest));
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    motionValue.set(value);
  }, [motionValue, value]);

  useEffect(() => rounded.on("change", (latest) => setDisplay(latest)), [rounded]);

  return <span>{display}{suffix}</span>;
}

function AnalysisSkeleton() {
  return (
    <div className="space-y-6">
      <div className="panel-surface premium-card p-6">
        <Skeleton className="mb-3 h-5 w-40" />
        <Skeleton className="h-10 w-72" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1.8fr]">
        <div className="panel-surface premium-card flex min-h-[320px] items-center justify-center p-8">
          <div className="space-y-4 text-center">
            <Skeleton className="mx-auto h-44 w-44 rounded-full" />
            <Skeleton className="mx-auto h-4 w-28" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="panel-surface premium-card p-5">
              <Skeleton className="mb-3 h-4 w-28" />
              <Skeleton className="mb-2 h-10 w-20" />
              <Skeleton className="h-3 w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="panel-surface premium-card p-6">
            <Skeleton className="mb-4 h-5 w-36" />
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 8 }).map((__, tagIndex) => (
                <Skeleton key={tagIndex} className="h-8 w-24 rounded-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 px-6 py-10 text-center">
      <p className="text-lg font-medium text-foreground">{message}</p>
      <p className="mt-2 text-sm text-muted-foreground">Go back to upload and add the required inputs before running ATS analysis.</p>
    </div>
  );
}

function ErrorUI({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-warning/30 bg-warning/10 px-6 py-10 text-center">
      <p className="text-lg font-medium text-foreground">{message}</p>
      <p className="mt-2 text-sm text-muted-foreground">Analysis failed. Check console.</p>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const size = 208;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useMotionValue(0);
  const animatedProgress = useSpring(progress, { stiffness: 70, damping: 20 });
  const dashOffset = useTransform(animatedProgress, (latest) => (
    circumference - (circumference * latest) / 100
  ));

  useEffect(() => {
    progress.set(score);
  }, [progress, score]);

  return (
    <div className="relative flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(148,163,184,0.14)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#score-gradient)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          style={{ strokeDashoffset: dashOffset }}
        />
        <defs>
          <linearGradient id="score-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute text-center">
        <div className="font-display text-6xl font-bold text-foreground">
          <AnimatedNumber value={score} />
        </div>
        <p className="mt-2 text-xs uppercase tracking-[0.24em] text-muted-foreground">ATS Score</p>
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  suffix = "%",
  description,
  accent,
}: {
  title: string;
  value: number;
  suffix?: string;
  description: string;
  accent: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="panel-surface premium-card p-5"
    >
      <p className="mb-3 text-sm font-medium text-muted-foreground">{title}</p>
      <div className="mb-3 font-display text-4xl font-semibold text-foreground">
        <AnimatedNumber value={value} suffix={suffix} />
      </div>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-secondary">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className={`h-full rounded-full ${accent}`}
        />
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </motion.div>
  );
}

const GENERIC_SIGNAL_WORDS = new Set([
  "people", "want", "need", "needs", "looking", "role", "candidate", "preferred", "strong", "years",
  "application", "applications", "link", "links", "resume", "job",
]);

const TECH_SIGNAL_PATTERNS = [
  /react/i,
  /typescript/i,
  /javascript/i,
  /node\.?js/i,
  /mongodb/i,
  /postgresql|sql/i,
  /python/i,
  /docker/i,
  /supabase/i,
  /firebase/i,
  /rest(?:ful)? apis?/i,
];

const CONCEPT_SIGNAL_PATTERNS = [
  /ai|machine learning/i,
  /scalab|performance|optimization/i,
  /automation|workflow/i,
  /analytics/i,
  /ownership|production/i,
];

const SYSTEM_SIGNAL_PATTERNS = [
  /system|platform|dashboard|service|workflow|engine/i,
];

function filterMeaningfulSignals(signals: string[]) {
  return [...new Set(signals)]
    .map((signal) => signal.trim())
    .filter(Boolean)
    .filter((signal) => !/https?:\/\/|www\.|linkedin|github/i.test(signal))
    .filter((signal) => !/apply|application form|submit here|click here|careers page|job portal/i.test(signal))
    .filter((signal) => !signal.split(/\s+/).every((part) => GENERIC_SIGNAL_WORDS.has(part.toLowerCase())))
    .filter((signal) => !/sde intern years/i.test(signal))
    .filter((signal) => signal.length >= 3 && signal.length <= 48);
}

function classifySignal(signal: string) {
  if (TECH_SIGNAL_PATTERNS.some((pattern) => pattern.test(signal))) return "technology";
  if (CONCEPT_SIGNAL_PATTERNS.some((pattern) => pattern.test(signal))) return "concept";
  if (SYSTEM_SIGNAL_PATTERNS.some((pattern) => pattern.test(signal))) return "system";
  return null;
}

function coverageScore(matched: string[], missing: string[]) {
  const total = matched.length + missing.length;
  if (total === 0) return 0;
  return Math.round((matched.length / total) * 100);
}

function computeImpactScore(resumeText: string) {
  const metricHits = resumeText.match(/\b\d+(?:\.\d+)?(?:%|x|ms|s|sec|seconds|minutes|hrs?|hours?|users?|requests?|records?|clients?|features?)\b/gi) || [];
  const impactVerbs = resumeText.match(/\b(improved|reduced|increased|optimized|scaled|automated|delivered|launched)\b/gi) || [];
  return Math.max(20, Math.min(100, (metricHits.length * 22) + (impactVerbs.length * 10)));
}

function buildImpactDiagnostics(resumeText: string) {
  const normalized = resumeText.toLowerCase();
  const diagnostics: string[] = [];

  if (!/\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?(?:x|ms|s|sec|seconds|minutes|hrs?|hours?|users?|requests?|records?|clients?|features?)\b/i.test(normalized)) {
    diagnostics.push("No % improvements");
  }
  if (!/\b(users?|requests?|records?|traffic|scale|volume|throughput|latency|ms)\b/i.test(normalized)) {
    diagnostics.push("No scale indicators");
  }
  if (!/\b(improved|reduced|optimized|faster|performance|latency|throughput)\b/i.test(normalized)) {
    diagnostics.push("No performance improvements");
  }

  return diagnostics;
}

const AnalysisPage = () => {
  const initialState = useMemo(getInitialState, []);
  const [result, setResult] = useState<AtsAnalysisResult | null>(initialState.result);
  const [status, setStatus] = useState<Status>(initialState.status);
  const [error, setError] = useState(initialState.error);
  const navigate = useNavigate();

  const resumeText = uploadStore.getResumeText();
  const jobDescription = uploadStore.getJobDescription();

  useEffect(() => {
    console.log("AnalysisPage loaded");
    console.log("Resume length:", resumeText?.length);
    console.log("JD length:", jobDescription?.length);
  }, [resumeText, jobDescription]);

  const runAnalysis = useCallback(async () => {
    const cleanResumeText = resumeText?.trim() || "";
    const cleanJobDescription = jobDescription?.trim() || "";

    if (cleanResumeText.length < 20) {
      const message = "Upload your resume before running analysis.";
      setError(message);
      setStatus("error");
      toast.error(message);
      return;
    }

    if (cleanJobDescription.length < 20) {
      const message = "Add a job description to analyze against.";
      setError(message);
      setStatus("error");
      toast.error(message);
      return;
    }

    setStatus("loading");
    setError("");

    try {
      let analysis: AtsAnalysisResult;
      try {
        analysis = await analyzeResume(cleanResumeText, cleanJobDescription);
      } catch (e) {
        console.error("ATS analysis failed", e);
        throw e;
      }
      if (!analysis) {
        throw new Error("Analysis returned no data.");
      }

      uploadStore.setAnalysisResult(analysis);
      setResult(analysis);
      setStatus("success");
    } catch (analysisError) {
      console.error("Failed to render ATS analysis", analysisError);
      const message = analysisError instanceof Error ? analysisError.message : "Something went wrong. Try again or use manual input.";
      setResult(null);
      setError(message);
      setStatus("error");
      toast.error(message);
    }
  }, [jobDescription, resumeText]);

  useEffect(() => {
    if (status === "idle" && resumeText?.trim().length >= 20 && jobDescription?.trim().length >= 20) {
      void runAnalysis();
    }
  }, [jobDescription, resumeText, runAnalysis, status]);

  if (!resumeText || resumeText.trim().length < 20) {
    return <EmptyState message="Upload your resume before running analysis." />;
  }

  if (!jobDescription || jobDescription.trim().length < 20) {
    return <EmptyState message="Add a job description to analyze against." />;
  }

  if (status === "loading") {
    return <AnalysisSkeleton />;
  }

  if (!result && status === "success") {
    return <EmptyState message="No analysis result is available yet." />;
  }

  if (status === "error" || !result) {
    if (status === "error" && error) {
      return <ErrorUI message={error} />;
    }
    return (
      <div className="space-y-6">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-warning/15 text-warning">
                <AlertCircle className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-semibold text-foreground">
                  Something interrupted the ATS analysis
                </h1>
                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  {error || "The ATS analysis could not be completed safely. Your resume text and job description are still available, so you can retry or return to the input step."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button variant="hero" onClick={() => void runAnalysis()}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry Analysis
              </Button>
              <Button variant="outline" onClick={() => navigate("/dashboard/upload")}>
                Back to Input
              </Button>
            </div>
          </div>
        </motion.div>

        <div className="grid gap-4 md:grid-cols-3">
          {[
            { label: "Resume text", value: resumeText.trim() ? "Available" : "Missing" },
            { label: "Job description", value: jobDescription.trim() ? "Available" : "Missing" },
            { label: "Stored analysis", value: uploadStore.getAnalysisResult() ? "Available" : "Missing" },
          ].map((item) => (
            <div key={item.label} className="panel-surface premium-card p-5">
              <p className="mb-2 text-sm text-muted-foreground">{item.label}</p>
              <p className="font-medium text-foreground">{item.value}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  console.log("Analysis result:", result);
  if (result && result.impactScore === undefined) {
    console.warn("impactScore missing from ATS result");
  }
  if (result && result.skillMatchScore === undefined) {
    console.warn("skillMatchScore missing from ATS result");
  }
  if (result && result.conceptMatchScore === undefined) {
    console.warn("conceptMatchScore missing from ATS result");
  }
  if (result && result.ownershipScore === undefined) {
    console.warn("ownershipScore missing from ATS result");
  }

  const {
    impactScore = 0,
    skillMatchScore: resultSkillMatchScore = 0,
    conceptMatchScore: resultConceptMatchScore = 0,
    ownershipScore = 0,
    sectionScore: structureScore = 0,
  } = result || {};

  const matchedSignals = filterMeaningfulSignals([...result.matchedKeywords, ...result.matchedPhrases]).filter((signal) => classifySignal(signal));
  const missingSignals = filterMeaningfulSignals([...result.missingKeywords, ...result.missingPhrases]).filter((signal) => classifySignal(signal));
  const matchedTechnologies = matchedSignals.filter((signal) => classifySignal(signal) === "technology");
  const missingTechnologies = missingSignals.filter((signal) => classifySignal(signal) === "technology");
  const matchedConcepts = matchedSignals.filter((signal) => {
    const kind = classifySignal(signal);
    return kind === "concept" || kind === "system";
  });
  const missingConcepts = missingSignals.filter((signal) => {
    const kind = classifySignal(signal);
    return kind === "concept" || kind === "system";
  });
  const skillMatchScore = resultSkillMatchScore || coverageScore(matchedTechnologies, missingTechnologies);
  const conceptMatchScore = resultConceptMatchScore || coverageScore(matchedConcepts, missingConcepts) || result.semanticScore;
  const weightedBreakdown = [
    { label: "Skill Match", value: skillMatchScore, weight: 0.3 },
    { label: "Concept Match", value: conceptMatchScore, weight: 0.25 },
    { label: "Impact Score", value: impactScore, weight: 0.25 },
    { label: "Structure Score", value: structureScore, weight: 0.2 },
  ];
  const weakestMetric = [...weightedBreakdown].sort((left, right) => left.value - right.value)[0];
  const scoreStatusLabel = result.scoreStatus === "pipeline_error"
    ? "Pipeline Error"
    : result.scoreStatus === "low_signal"
      ? "Low Signal"
      : "Valid";
  const densityTone = result.densityLabel === "High"
    ? "text-success"
    : result.densityLabel === "Medium"
      ? "text-warning"
      : "text-destructive";

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="panel-surface premium-card p-6 sm:p-7"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.24em] text-primary/80">ATS Review</p>
            <h1 className="font-display text-3xl font-semibold text-foreground">Resume match overview</h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              This score reflects how well your resume communicates real-world systems, impact, and alignment with the role.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => navigate("/dashboard/upload")}>Edit Inputs</Button>
            <Button asChild variant="hero">
              <Link to="/dashboard/optimize">
                Continue to Optimization
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </motion.div>

      {result.parsingStatus === "fallback_used" ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card border-warning/30 bg-warning/10 p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 text-warning" />
            <div>
              <p className="font-medium text-foreground">Using semantic alignment</p>
              <p className="mt-1 text-sm text-muted-foreground">Using semantic alignment to evaluate your resume against job requirements.</p>
            </div>
          </div>
        </motion.div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1.85fr]">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-8">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Overall resume fit</p>
              <p className="mt-1 text-lg font-medium text-foreground">Weighted ATS match score</p>
            </div>
            <div className="rounded-2xl border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-primary">
              Live
            </div>
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className="w-full text-left">
                <ScoreRing score={result.score} />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-foreground">
                  <Info className="h-4 w-4 text-primary" />
                  <p className="text-sm font-medium">How this score is calculated</p>
                </div>
                <div className="space-y-2 text-sm text-muted-foreground">
                  {weightedBreakdown.map((item) => (
                    <div key={item.label} className="flex items-center justify-between">
                      <span>{item.label}</span>
                      <span className="font-medium text-foreground">{item.value}% · {Math.round(item.weight * 100)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <div className="mt-6 rounded-2xl border border-border/70 bg-background/45 p-4 text-sm leading-relaxed text-muted-foreground">
            Your resume matched <span className="font-semibold text-foreground">{matchedSignals.length}</span> meaningful signals across technologies, concepts, and systems.
          </div>
          <div className="mt-4 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm leading-relaxed text-foreground/90">
            <span className="font-medium">{weakestMetric.label}</span> is lowering your overall result right now.
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/70 bg-background/45 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Signal density</p>
              <p className={`mt-2 text-lg font-semibold ${densityTone}`}>
                {result.densityLabel} ({Math.round((result.signalDensity || 0) * 100)}%)
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Measures how consistently your bullets carry metric, ownership, and outcome signals.
              </p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-background/45 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Score state</p>
              <p className="mt-2 text-lg font-semibold text-foreground">{scoreStatusLabel}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {result.scoreReason || "The ATS score was computed successfully from extracted bullet signals."}
              </p>
            </div>
          </div>
        </motion.div>

        <div className="grid gap-4 sm:grid-cols-2">
          <MetricCard
            title="Skill Match"
            value={skillMatchScore}
            description="Tech-stack alignment between the role and the skills your resume already proves."
            accent="bg-primary"
          />
          <MetricCard
            title="Concept Match"
            value={conceptMatchScore}
            description="Semantic alignment on themes like AI, scalability, automation, and systems thinking."
            accent="bg-warning"
          />
          <MetricCard
            title="Impact Score"
            value={impactScore}
            description="Measures whether your resume shows outcomes, metrics, and real delivery evidence."
            accent="bg-success"
          />
          <MetricCard
            title="Structure Score"
            value={structureScore}
            description="Checks whether skills, projects, experience, education, and contact info are easy to find."
            accent="bg-indigo-400"
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-success/15 text-success">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Matched Signals</h3>
              <p className="text-sm text-muted-foreground">Meaningful technologies, concepts, and systems your resume already covers.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {matchedSignals.length > 0 ? matchedSignals.map((keyword, index) => (
              <motion.span
                key={keyword}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className="rounded-full border border-success/20 bg-success/12 px-3 py-2 text-xs font-medium text-success"
              >
                {keyword}
              </motion.span>
            )) : <p className="text-sm text-muted-foreground">No meaningful matches found yet.</p>}
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
              <XCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Missing Signals</h3>
              <p className="text-sm text-muted-foreground">Add these only where they truthfully reflect your work.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {missingSignals.length > 0 ? missingSignals.map((keyword, index) => (
              <motion.span
                key={keyword}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03 }}
                className="rounded-full border border-destructive/20 bg-destructive/12 px-3 py-2 text-xs font-medium text-destructive"
              >
                {keyword}
              </motion.span>
            )) : <p className="text-sm text-muted-foreground">No missing meaningful signals detected.</p>}
          </div>
        </motion.section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1.85fr]">
        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Section Coverage</h3>
              <p className="text-sm text-muted-foreground">How easy it is for ATS reviewers to find the right evidence.</p>
            </div>
          </div>

          <div className="space-y-4">
            {Object.entries(result.sectionScores).map(([section, value]) => (
              <div key={section} className="rounded-2xl border border-border/70 bg-background/45 p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="capitalize text-foreground">{section}</span>
                  <span className="font-medium text-muted-foreground"><AnimatedNumber value={value} suffix="%" /></span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${value}%` }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className={`h-full rounded-full ${value >= 100 ? "bg-success" : value >= 60 ? "bg-primary" : "bg-warning"}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Improvement Suggestions</h3>
              <p className="text-sm text-muted-foreground">Turn these into stronger resume bullets and section edits.</p>
            </div>
          </div>

          <div className="grid gap-3">
            {result.suggestions.length > 0 ? result.suggestions.map((suggestion, index) => (
              <motion.div
                key={suggestion}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                className="rounded-2xl border border-primary/15 bg-primary/8 p-4 text-sm leading-relaxed text-foreground/88"
              >
                {suggestion}
              </motion.div>
            )) : (
              <div className="rounded-2xl border border-success/20 bg-success/10 p-4 text-sm text-foreground/88">
                Your resume already covers the main ATS checks for this role.
              </div>
            )}
          </div>
        </motion.section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-warning/15 text-warning">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Impact Missing</h3>
              <p className="text-sm text-muted-foreground">These gaps are often what keep strong technical resumes from converting.</p>
            </div>
          </div>
          <div className="grid gap-3">
            {(result.diagnosticBreakdown?.impactIssues?.length || result.impactDiagnostics?.length) ? (result.diagnosticBreakdown?.impactIssues || result.impactDiagnostics || []).map((item) => (
              <div key={item} className="rounded-2xl border border-warning/20 bg-warning/10 p-4 text-sm text-foreground/88">
                {item}
              </div>
            )) : (
              <div className="rounded-2xl border border-success/20 bg-success/10 p-4 text-sm text-foreground/88">
                Your resume already shows measurable impact signals.
              </div>
            )}
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-warning/15 text-warning">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Ownership Diagnostics</h3>
              <p className="text-sm text-muted-foreground">Why the ATS engine considers ownership evidence strong or weak.</p>
            </div>
          </div>
          <div className="grid gap-3">
            {(result.diagnosticBreakdown?.ownershipIssues?.length || 0) > 0 ? result.diagnosticBreakdown?.ownershipIssues.map((item) => (
              <div key={item} className="rounded-2xl border border-warning/20 bg-warning/10 p-4 text-sm text-foreground/88">
                {item}
              </div>
            )) : (
              <div className="rounded-2xl border border-success/20 bg-success/10 p-4 text-sm text-foreground/88">
                Your bullets show clear ownership signals.
              </div>
            )}
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">Why It Matters</h3>
              <p className="text-sm text-muted-foreground">Sharper explanation for what recruiters are actually scanning for.</p>
            </div>
          </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
            Recruiters look for proof of impact, not just technologies. Your resume shows tools, but not outcomes.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="hero">
              <Link to="/dashboard/optimize?focus=impact">Improve Impact</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/dashboard/optimize?focus=metrics">Add Metrics</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/dashboard/optimize?focus=weak-bullets">Rewrite Weak Bullets</Link>
            </Button>
          </div>
        </motion.section>
      </div>

      <div className="grid gap-6 lg:grid-cols-1">
        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="panel-surface premium-card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-foreground">What Makes This Analysis Different?</h3>
              <p className="text-sm text-muted-foreground">Positioning grounded in semantic matching and recruiter-style evaluation.</p>
            </div>
          </div>
          <div className="grid gap-3">
            {[
              "Semantic matching across technologies, concepts, and systems instead of raw keyword counting.",
              "No keyword stuffing: only meaningful, recruiter-relevant signals are highlighted.",
              "Evaluation reflects practical delivery, impact, and role alignment rather than junk phrases.",
            ].map((item) => (
              <div key={item} className="rounded-2xl border border-border/70 bg-background/45 p-4 text-sm text-muted-foreground">
                {item}
              </div>
            ))}
          </div>
        </motion.section>
      </div>
    </div>
  );
};

export default AnalysisPage;
