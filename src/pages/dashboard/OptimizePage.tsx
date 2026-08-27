import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Loader2, ArrowRight, AlertCircle, RefreshCw, ChevronDown, Save, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { uploadStore } from "@/lib/upload-store";
import { useAuth } from "@/contexts";
import { toast } from "sonner";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { optimizeResume } from "@/lib/career-engine";
import { isSupabaseConfigured } from "@/integrations/supabase/client";
import { analyzeResumeText, buildRecruiterSignalSummary, buildUnifiedAtsBreakdown } from "@/lib/ats-engine";
import { parseStructuredResume, rewriteResumeBullet } from "@/lib/resume-export";

interface Section {
  name: string;
  original: string;
  optimized: string;
  changes: string[];
}

interface OptimizationData {
  sections: Section[];
  overallSummary: string;
  optimizedText?: string;
  atsScoreBreakdown?: {
    overall: number;
    keywordAlignment: number;
    semanticAlignment: number;
    bulletQuality: number;
    impactEvidence: number;
  };
  missingSignals?: string[];
  keywordTiers?: {
    tier1: string[];
    tier2: string[];
    tier3: string[];
  };
  signalMappings?: {
    jdSignal: string;
    resumeSignal: string;
    relation: "exact" | "semantic";
  }[];
}

type BulletDecision = "pending" | "accepted" | "rejected";

interface BulletReview {
  id: string;
  sectionName: string;
  original: string;
  optimized: string;
  alignedSignals: string[];
  rationale: string;
  weaknesses: string[];
}

interface BulletReviewState {
  decision: BulletDecision;
  edited: string;
}

type VersionPreset = "balanced" | "impact" | "scalability";

function extractBulletLines(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => line.startsWith("-") || line.startsWith("•") || /^[A-Za-z]/.test(line));
}

function detectWeaknesses(text: string) {
  const normalized = text.toLowerCase();
  const weaknesses: string[] = [];
  if (!/\b\d+(?:\.\d+)?(?:%|x|ms|s|sec|seconds|minutes|hrs?|hours?|users?|requests?|records?|clients?|features?)\b/i.test(normalized)) {
    weaknesses.push("No numbers");
  }
  if (!/\b(i |my |led|owned|designed|built|developed|implemented|optimized|automated|launched)\b/i.test(normalized)) {
    weaknesses.push("No ownership");
  }
  if (!/\b(improved|reduced|increased|delivered|result|impact|outcome|enabled|so that)\b/i.test(normalized)) {
    weaknesses.push("No outcome");
  }
  return weaknesses;
}

function replaceWeakVerbs(text: string) {
  return text
    .replace(/\bworked on\b/gi, "built")
    .replace(/\bhelped\b/gi, "developed")
    .replace(/\bengaged in\b/gi, "implemented");
}

function normalizeBulletPrefix(text: string) {
  return text.trim().replace(/^[•*-]\s*/, "").trim();
}

function buildImpactSuffix(weaknesses: string[], preset: VersionPreset) {
  const fragments: string[] = [];
  if (weaknesses.includes("No outcome")) {
    fragments.push(
      preset === "impact"
        ? "driving measurable product outcomes"
        : preset === "scalability"
          ? "improving scalability and reliability"
          : "improving performance and delivery quality",
    );
  }
  if (weaknesses.includes("No numbers")) {
    fragments.push(
      preset === "impact"
        ? "with clearer measurable impact"
        : preset === "scalability"
          ? "while reducing response time under load"
          : "with visible execution improvements",
    );
  }
  return fragments.length > 0 ? fragments.join(", ") : "";
}

function buildRewriteVariant(review: BulletReview, preset: VersionPreset) {
  const optimized = normalizeBulletPrefix(replaceWeakVerbs(review.optimized || review.original));
  const base = optimized.endsWith(".") ? optimized.slice(0, -1) : optimized;
  const suffix = buildImpactSuffix(review.weaknesses, preset);
  if (!suffix) {
    return base;
  }
  return `${base}, ${suffix}.`;
}

function buildBulletReviews(data: OptimizationData) {
  const reviewableSections = new Set(["Experience", "Projects"]);
  const reviewsBySection: Record<string, BulletReview[]> = {};

  for (const section of data.sections) {
    if (!reviewableSections.has(section.name)) continue;

    const originalLines = extractBulletLines(section.original);
    const optimizedLines = extractBulletLines(section.optimized);
    const length = Math.max(originalLines.length, optimizedLines.length);

    reviewsBySection[section.name] = Array.from({ length }, (_, index) => {
      const original = originalLines[index] || "";
      const optimized = optimizedLines[index] || section.optimized;
      const matchingSignals = (data.signalMappings || [])
        .filter((mapping) => {
          const combined = `${original} ${optimized}`.toLowerCase();
          return combined.includes(mapping.resumeSignal.toLowerCase()) || combined.includes(mapping.jdSignal.toLowerCase());
        })
        .map((mapping) => mapping.jdSignal);
      const alignedSignals = [...new Set([
        ...matchingSignals,
        ...(matchingSignals.length === 0 ? data.keywordTiers?.tier1.slice(0, 2) || [] : []),
      ])].slice(0, 3);

      return {
        id: `${section.name}-${index}`,
        sectionName: section.name,
        original,
        optimized,
        alignedSignals,
        rationale: section.changes[0] || "Rewritten to align more closely with the job description while staying factual.",
        weaknesses: detectWeaknesses(original || optimized),
      };
    }).filter((item) => item.original || item.optimized);
  }

  return reviewsBySection;
}

const OptimizePage = () => {
  const [data, setData] = useState<OptimizationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedSection, setExpandedSection] = useState<number | null>(null);
  const [bulletState, setBulletState] = useState<Record<string, BulletReviewState>>({});
  const [selectedPreset, setSelectedPreset] = useState<VersionPreset>("balanced");
  const [exportOverride, setExportOverride] = useState(false);
  const [searchParams] = useSearchParams();
  const weakBulletRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const navigate = useNavigate();
  const { user } = useAuth();

  const runOptimization = useCallback(async () => {
    setLoading(true);
    try {
      const resumeText = uploadStore.getResumeText();
      const jobDescription = uploadStore.getJobDescription();

      let result: OptimizationData;
      if (isSupabaseConfigured) {
        try {
          const response = await supabase.functions.invoke("optimize-resume", {
            body: { resumeText, jobDescription },
          });
          if (response.error) throw response.error;
          if (response.data?.error) throw new Error(response.data.error);
          result = response.data as OptimizationData;
        } catch (error) {
          console.warn("Falling back to local resume optimization:", error);
          result = optimizeResume(resumeText, jobDescription) as OptimizationData;
          toast.info("Using local optimization engine with signal-based ATS scoring.");
        }
      } else {
        result = optimizeResume(resumeText, jobDescription) as OptimizationData;
      }

      setData(result);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || "Optimization failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!uploadStore.hasData()) {
      toast.error("Please upload a resume and job description first.");
      navigate("/dashboard/upload");
      return;
    }
    void runOptimization();
  }, [navigate, runOptimization]);

  const bulletReviews = useMemo(() => (data ? buildBulletReviews(data) : {}), [data]);
  const weakBulletIds = useMemo(
    () => Object.values(bulletReviews).flat().filter((review) => review.weaknesses.length > 0).map((review) => review.id),
    [bulletReviews],
  );
  const baselineAnalysis = useMemo(() => {
    const analysis = uploadStore.getAnalysisResult();
    return analysis || analyzeResumeText(uploadStore.getResumeText(), uploadStore.getJobDescription());
  }, []);
  const beforeBreakdown = useMemo(() => buildUnifiedAtsBreakdown(baselineAnalysis), [baselineAnalysis]);

  useEffect(() => {
    if (!data) return;
    const nextState: Record<string, BulletReviewState> = {};
    Object.values(buildBulletReviews(data)).flat().forEach((review) => {
      nextState[review.id] = {
        decision: "pending",
        edited: review.optimized,
      };
    });
    setBulletState(nextState);
  }, [data]);

  useEffect(() => {
    const focus = searchParams.get("focus");
    if (!focus || weakBulletIds.length === 0 || !data) return;

    const firstWeak = Object.values(bulletReviews).flat().find((review) => review.id === weakBulletIds[0]);
    const sectionIndex = data.sections.findIndex((section) => section.name === firstWeak?.sectionName);
    if (sectionIndex >= 0) {
      setExpandedSection(sectionIndex);
    }
    const targetId = weakBulletIds[0];
    const element = weakBulletRefs.current[targetId];
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [searchParams, weakBulletIds, data, bulletReviews]);

  const getSectionOutput = useCallback((section: Section) => {
    const reviews = bulletReviews[section.name];
    if (!reviews || reviews.length === 0) {
      return section.optimized;
    }

    return reviews
      .map((review) => {
        const state = bulletState[review.id];
        if (state?.decision === "accepted") {
          return state.edited.trim() || review.optimized;
        }
        return review.original || review.optimized;
      })
      .filter(Boolean)
      .join("\n");
  }, [bulletReviews, bulletState]);

  const buildFinalResumeText = useCallback(() => {
    if (!data) return "";
    return data.sections
      .map((section) => `${section.name}\n${getSectionOutput(section)}`)
      .join("\n\n");
  }, [data, getSectionOutput]);

  const acceptedCount = Object.values(bulletState).filter((item) => item.decision === "accepted").length;
  const reviewedCount = Object.values(bulletState).filter((item) => item.decision !== "pending").length;
  const finalResumeText = useMemo(() => buildFinalResumeText(), [buildFinalResumeText]);
  const liveAnalysis = useMemo(() => {
    if (!data) return null;
    return analyzeResumeText(finalResumeText, uploadStore.getJobDescription());
  }, [data, finalResumeText]);
  const liveBreakdown = useMemo(
    () => (liveAnalysis ? buildUnifiedAtsBreakdown(liveAnalysis) : null),
    [liveAnalysis],
  );
  const recruiterSummary = useMemo(
    () => (liveAnalysis ? buildRecruiterSignalSummary(liveAnalysis) : null),
    [liveAnalysis],
  );
  const scoreDelta = liveBreakdown ? liveBreakdown.overall - beforeBreakdown.overall : 0;
  const weakReviews = useMemo(
    () => Object.values(bulletReviews).flat().filter((review) => review.weaknesses.length > 0),
    [bulletReviews],
  );
  const fixStats = useMemo(() => {
    const fixedWeakBullets = weakReviews.filter((review) => {
      const state = bulletState[review.id];
      const currentText = (state?.decision === "accepted" ? state.edited : review.original || review.optimized).trim();
      const originalSignals = rewriteResumeBullet(review.original || review.optimized).signals;
      const updatedSignals = rewriteResumeBullet(currentText).signals;
      return (
        (!originalSignals.hasMetric && updatedSignals.hasMetric)
        || (!originalSignals.hasOwnership && updatedSignals.hasOwnership)
        || (!originalSignals.hasOutcome && updatedSignals.hasOutcome)
      );
    }).length;
    const totalWeakBullets = weakReviews.length;
    return {
      fixedWeakBullets,
      totalWeakBullets,
      fixProgress: totalWeakBullets > 0 ? fixedWeakBullets / totalWeakBullets : 1,
    };
  }, [weakReviews, bulletState]);
  const densityDelta = (liveAnalysis?.signalDensity || 0) - (baselineAnalysis.signalDensity || 0);
  const needsFixBeforeExport = liveAnalysis?.scoreStatus === "low_signal" && (liveAnalysis?.signalDensity || 0) < 0.4;
  const exportUnlocked = (liveAnalysis?.signalDensity || 0) >= 0.5 || exportOverride;

  useEffect(() => {
    if (!data || !liveBreakdown) return;
    const structuredDocument = parseStructuredResume(finalResumeText, uploadStore.getParsedResume());
    uploadStore.setOptimizationDraft({
      finalText: finalResumeText,
      structuredDocument,
      beforeScore: beforeBreakdown.overall,
      afterScore: liveBreakdown.overall,
      atsScoreBreakdown: liveBreakdown,
      confidence: recruiterSummary?.confidence || 0,
      confidenceLabel: recruiterSummary?.confidenceLabel || "Moderate confidence",
      recruiterVerdict: recruiterSummary?.verdict || "Borderline",
      topStrengths: recruiterSummary?.strengths || [],
      topRisks: recruiterSummary?.risks || [],
      acceptedCount,
      reviewedCount,
      signalDensity: liveAnalysis?.signalDensity || 0,
      densityLabel: liveAnalysis?.densityLabel || "Low",
      scoreStatus: liveAnalysis?.scoreStatus || "valid",
      scoreReason: liveAnalysis?.scoreReason || "",
      fixedWeakBullets: fixStats.fixedWeakBullets,
      totalWeakBullets: fixStats.totalWeakBullets,
      fixProgress: fixStats.fixProgress,
      needsFixBeforeExport,
      exportOverride,
      updatedAt: new Date().toISOString(),
    });
  }, [data, liveBreakdown, finalResumeText, acceptedCount, reviewedCount, beforeBreakdown.overall, recruiterSummary, liveAnalysis, fixStats, needsFixBeforeExport, exportOverride]);

  const applyPresetToWeakBullets = (preset: VersionPreset) => {
    setSelectedPreset(preset);
    setBulletState((current) => {
      const next = { ...current };
      Object.values(bulletReviews).flat().forEach((review) => {
        if (review.weaknesses.length === 0) return;
        next[review.id] = {
          decision: "accepted",
          edited: buildRewriteVariant(review, preset),
        };
      });
      return next;
    });
    toast.success(preset === "balanced" ? "Applied balanced fixes to weak bullets." : `Applied ${preset} rewrite preset.`);
  };

  const saveVersion = async () => {
    if (!user || !data) return;
    setSaving(true);
    try {
      const optimizedText = finalResumeText
        .split("\n\n")
        .map((section) => `## ${section}`)
        .join("\n\n");
      const { error } = await supabase.from("resume_versions").insert({
        user_id: user.id,
        original_text: uploadStore.getResumeText(),
        optimized_text: optimizedText,
        job_description: uploadStore.getJobDescription(),
        version_name: `Optimized v${Date.now().toString(36)}`,
      });
      if (error) throw error;
      toast.success("Resume version saved!");
    } catch (e: any) {
      console.error(e);
      toast.error("Failed to save version.");
    } finally {
      setSaving(false);
    }
  };

  const downloadResume = () => {
    if (!data) return;
    const optimizedText = finalResumeText;
    const blob = new Blob([optimizedText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "optimized-resume.txt";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Optimized resume downloaded.");
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto flex flex-col items-center justify-center py-32 space-y-4">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
        <p className="text-muted-foreground text-lg">Optimizing your resume with AI…</p>
        <p className="text-muted-foreground text-sm">This may take 15-30 seconds</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-5xl mx-auto text-center py-32 space-y-4">
        <AlertCircle className="w-10 h-10 text-warning mx-auto" />
        <p className="text-muted-foreground text-lg">Optimization failed.</p>
        <Button variant="hero" onClick={runOptimization}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold font-display mb-2">Resume Optimization</h1>
          <p className="text-muted-foreground">AI-optimized sections with side-by-side comparison.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={runOptimization} className="text-muted-foreground">
            <RefreshCw className="w-4 h-4 mr-1" /> Re-optimize
          </Button>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="gradient-card rounded-xl border border-primary/20 p-6 shadow-glow"
      >
        <p className="text-sm text-foreground">{data.overallSummary}</p>
      </motion.div>

      {liveBreakdown && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="grid gap-4 md:grid-cols-6"
        >
          {[
            ["ATS Score", liveBreakdown.overall],
            ["Skill Match", liveBreakdown.skillMatch],
            ["Concept Match", liveBreakdown.conceptMatch],
            ["Impact", liveBreakdown.impact],
            ["Structure", liveBreakdown.structure],
            ["Ownership", liveBreakdown.ownership],
          ].map(([label, value]) => (
            <div key={label} className="gradient-card rounded-xl border border-border p-4 shadow-card">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
            </div>
          ))}
        </motion.div>
      )}

      {liveBreakdown && recruiterSummary && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.13 }}
          className="grid gap-4 lg:grid-cols-[1.2fr_1fr]"
        >
          <div className="gradient-card rounded-xl border border-primary/20 p-6 shadow-card">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Single source of truth</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">
              ATS Score improved from {beforeBreakdown.overall} → {liveBreakdown.overall}
            </p>
            <p className={`mt-2 text-sm ${scoreDelta >= 0 ? "text-success" : "text-destructive"}`}>
              {scoreDelta >= 0 ? "+" : ""}{scoreDelta} point change based on accepted rewrites.
            </p>
            <p className={`mt-1 text-sm ${densityDelta >= 0 ? "text-success" : "text-destructive"}`}>
              Impact density changed from {(baselineAnalysis.signalDensity || 0).toFixed(2)} → {(liveAnalysis?.signalDensity || 0).toFixed(2)}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-card/40 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Confidence</p>
                <p className="mt-2 text-lg font-semibold text-foreground">{recruiterSummary.confidenceLabel}</p>
                <p className="text-sm text-muted-foreground">{recruiterSummary.confidence}% confidence this version clears ATS screening.</p>
              </div>
              <div className="rounded-xl border border-border bg-card/40 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Recruiter simulation</p>
                <p className="mt-2 text-lg font-semibold text-foreground">{recruiterSummary.verdict}</p>
                <p className="text-sm text-muted-foreground">Based on alignment, impact evidence, structure, and ownership signals.</p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-card/40 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Signal density</p>
                <p className="mt-2 text-lg font-semibold text-foreground">
                  {liveAnalysis?.densityLabel || "Low"} ({Math.round((liveAnalysis?.signalDensity || 0) * 100)}%)
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card/40 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Fix progress</p>
                <p className="mt-2 text-lg font-semibold text-foreground">{fixStats.fixedWeakBullets}/{fixStats.totalWeakBullets || 0}</p>
                <p className="text-sm text-muted-foreground">You have fixed {fixStats.fixedWeakBullets}/{fixStats.totalWeakBullets || 0} weak bullets.</p>
              </div>
              <div className="rounded-xl border border-border bg-card/40 p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Score state</p>
                <p className="mt-2 text-lg font-semibold text-foreground">{liveAnalysis?.scoreStatus || "valid"}</p>
                <p className="text-sm text-muted-foreground">{liveAnalysis?.scoreReason || "Signals are strong enough for export review."}</p>
              </div>
            </div>
            {needsFixBeforeExport && (
              <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
                <p className="text-sm font-medium text-foreground">
                  This resume will likely be rejected because it lacks measurable impact and ownership signals.
                </p>
              </div>
            )}
          </div>

          <div className="gradient-card rounded-xl border border-border p-6 shadow-card">
            <p className="text-sm font-medium text-foreground">Power actions</p>
            <div className="mt-4 grid gap-3">
              <Button variant="hero" onClick={() => applyPresetToWeakBullets("balanced")}>Auto-fix all weak bullets</Button>
              <Button variant="outline" onClick={() => applyPresetToWeakBullets("impact")}>Generate 3 versions: impact-first</Button>
              {!exportUnlocked && (
                <Button variant={exportOverride ? "secondary" : "outline"} onClick={() => setExportOverride(true)}>
                  Export Anyway
                </Button>
              )}
              <div className="flex flex-wrap gap-2">
                {(["balanced", "impact", "scalability"] as VersionPreset[]).map((preset) => (
                  <Button
                    key={preset}
                    variant={selectedPreset === preset ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setSelectedPreset(preset)}
                  >
                    {preset === "balanced" ? "Balanced" : preset === "impact" ? "Frontend / Impact" : "Backend / Scalability"}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {data.missingSignals && data.missingSignals.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14 }}
          className="gradient-card rounded-xl border border-border p-6 shadow-card"
        >
          <p className="text-sm font-medium text-foreground">Missing meaningful signals</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.missingSignals.map((signal) => (
              <span key={signal} className="rounded-full border border-border bg-card/60 px-3 py-1 text-xs text-muted-foreground">
                {signal}
              </span>
            ))}
          </div>
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.16 }}
        className="gradient-card rounded-xl border border-border p-6 shadow-card space-y-4"
      >
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">Final output builder</p>
            <p className="text-sm text-muted-foreground">
              Accepted rewrites replace the original bullet. Rejected or untouched bullets stay as they were.
            </p>
          </div>
        <div className="text-sm text-muted-foreground">
          Accepted: <span className="font-medium text-foreground">{acceptedCount}</span> / Reviewed: <span className="font-medium text-foreground">{reviewedCount}</span>
        </div>
      </div>
      {needsFixBeforeExport && !exportOverride && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground">
          Needs Fix Before Export. Raise signal density to at least 0.5 or choose Export Anyway.
        </div>
      )}
      <Textarea value={finalResumeText} readOnly className="min-h-[220px] bg-card/40 text-sm" />
        {recruiterSummary && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-success/20 bg-success/10 p-4">
              <p className="text-sm font-medium text-foreground">Top strengths</p>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {recruiterSummary.strengths.map((item) => <li key={item}>• {item}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-warning/20 bg-warning/10 p-4">
              <p className="text-sm font-medium text-foreground">Top risks</p>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {recruiterSummary.risks.map((item) => <li key={item}>• {item}</li>)}
              </ul>
            </div>
          </div>
        )}
      </motion.div>

      {weakBulletIds.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18 }}
          className="gradient-card rounded-xl border border-warning/30 bg-warning/10 p-6 shadow-card"
        >
          <p className="text-sm font-medium text-foreground">Weak bullet focus</p>
          <p className="mt-1 text-sm text-muted-foreground">
            These bullets are missing one or more core signals: numbers, ownership, or outcome.
          </p>
        </motion.div>
      )}

      <div className="space-y-4">
        {data.sections.map((section, i) => (
          <motion.div
            key={section.name}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.05 }}
            className="gradient-card rounded-xl border border-border shadow-card overflow-hidden"
          >
            <button
              onClick={() => setExpandedSection(expandedSection === i ? null : i)}
              className="w-full flex items-center justify-between p-5 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="font-display font-semibold text-foreground">{section.name}</span>
                <span className="text-xs text-muted-foreground">
                  {section.changes.length} change{section.changes.length !== 1 ? "s" : ""}
                </span>
              </div>
              <ChevronDown className={`w-5 h-5 text-muted-foreground transition-transform ${expandedSection === i ? "rotate-180" : ""}`} />
            </button>

            <AnimatePresence>
              {expandedSection === i && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-5 pb-5 border-t border-border pt-4 space-y-4">
                    {bulletReviews[section.name]?.length ? (
                      <div className="space-y-4">
                        {bulletReviews[section.name].map((review) => {
                          const state = bulletState[review.id];
                          const isWeak = review.weaknesses.length > 0;
                          const isFocused = !!searchParams.get("focus") && isWeak;
                          return (
                            <div
                              key={review.id}
                              ref={(element) => {
                                weakBulletRefs.current[review.id] = element;
                              }}
                              className={`rounded-xl border bg-card/40 p-4 space-y-4 ${
                                isFocused ? "border-warning shadow-[0_0_0_1px_rgba(245,158,11,0.35)]" : "border-border"
                              }`}
                            >
                              <div className="grid gap-4 md:grid-cols-2">
                                <div className="rounded-lg border border-border bg-card/50 p-4">
                                  <p className="text-xs font-medium text-destructive mb-2 flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-destructive" /> Original bullet
                                  </p>
                                  <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{review.original}</p>
                                </div>
                                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
                                <p className="text-xs font-medium text-success mb-2 flex items-center gap-2">
                                  <span className="w-2 h-2 rounded-full bg-success" /> Optimized bullet
                                </p>
                                  <Textarea
                                    value={state?.edited || review.optimized}
                                    onChange={(event) => setBulletState((current) => ({
                                      ...current,
                                      [review.id]: {
                                        decision: current[review.id]?.decision || "pending",
                                        edited: event.target.value,
                                      },
                                    }))}
                                    className="min-h-[120px] bg-transparent text-sm"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {review.alignedSignals.map((signal) => (
                                  <span key={signal} className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs text-foreground">
                                    Aligns to: {signal}
                                  </span>
                                ))}
                                {review.weaknesses.map((weakness) => (
                                  <span key={weakness} className="rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs text-foreground">
                                    Weak: {weakness}
                                  </span>
                                ))}
                              </div>

                              <div className="rounded-lg border border-border bg-card/50 p-3">
                                <p className="text-xs font-medium text-foreground">Why this was rewritten</p>
                                <p className="mt-1 text-sm text-muted-foreground">{review.rationale}</p>
                                {isWeak && (
                                  <p className="mt-2 text-sm text-muted-foreground">
                                    Rewrite suggestion: add ownership, a concrete metric, and the resulting outcome in one line.
                                  </p>
                                )}
                              </div>

                              {(() => {
                                const state = bulletState[review.id];
                                const currentText = (state?.decision === "accepted" ? state.edited : review.original || review.optimized).trim();
                                const originalResult = rewriteResumeBullet(review.original || review.optimized);
                                const updatedResult = rewriteResumeBullet(currentText);
                                const originalSignals = originalResult.signals;
                                const updatedSignals = updatedResult.signals;
                                const fixed = (
                                  (!originalSignals.hasMetric && updatedSignals.hasMetric)
                                  || (!originalSignals.hasOwnership && updatedSignals.hasOwnership)
                                  || (!originalSignals.hasOutcome && updatedSignals.hasOutcome)
                                );

                                return (
                                  <div className="rounded-lg border border-border bg-card/50 p-3">
                                    <p className="text-xs font-medium text-foreground">{fixed ? "Bullet fixed" : "Bullet still weak"}</p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                      Original signals: metric {originalSignals.hasMetric ? "yes" : "no"}, ownership {originalSignals.hasOwnership ? "yes" : "no"}, outcome {originalSignals.hasOutcome ? "yes" : "no"}.
                                    </p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                      Updated signals: metric {updatedSignals.hasMetric ? "yes" : "no"}, ownership {updatedSignals.hasOwnership ? "yes" : "no"}, outcome {updatedSignals.hasOutcome ? "yes" : "no"}.
                                    </p>
                                    {updatedSignals.suspiciousReasons.length > 0 && (
                                      <p className="mt-2 text-sm text-warning">
                                        This improvement looks exaggerated or unsupported. Recruiters may question this.
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}

                              <div className="flex flex-wrap gap-2">
                                {(["balanced", "impact", "scalability"] as VersionPreset[]).map((preset) => (
                                  <Button
                                    key={`${review.id}-${preset}`}
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setBulletState((current) => ({
                                      ...current,
                                      [review.id]: {
                                        decision: current[review.id]?.decision || "pending",
                                        edited: buildRewriteVariant(review, preset),
                                      },
                                    }))}
                                  >
                                    {preset === "balanced" ? "Balanced version" : preset === "impact" ? "Version A" : "Version B"}
                                  </Button>
                                ))}
                                <Button
                                  variant={state?.decision === "accepted" ? "hero" : "outline"}
                                  size="sm"
                                  onClick={() => setBulletState((current) => ({
                                    ...current,
                                    [review.id]: {
                                      decision: "accepted",
                                      edited: current[review.id]?.edited || review.optimized,
                                    },
                                  }))}
                                >
                                  <Check className="mr-2 h-4 w-4" /> Accept rewrite
                                </Button>
                                <Button
                                  variant={state?.decision === "rejected" ? "destructive" : "outline"}
                                  size="sm"
                                  onClick={() => setBulletState((current) => ({
                                    ...current,
                                    [review.id]: {
                                      decision: "rejected",
                                      edited: current[review.id]?.edited || review.optimized,
                                    },
                                  }))}
                                >
                                  <X className="mr-2 h-4 w-4" /> Reject rewrite
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setBulletState((current) => ({
                                    ...current,
                                    [review.id]: {
                                      decision: "pending",
                                      edited: review.optimized,
                                    },
                                  }))}
                                >
                                  Reset
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="rounded-lg border border-border bg-card/50 p-4">
                          <p className="text-xs font-medium text-destructive mb-2 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-destructive" /> Original
                          </p>
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">{section.original}</p>
                        </div>
                        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
                          <p className="text-xs font-medium text-success mb-2 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-success" /> Optimized
                          </p>
                          <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{section.optimized}</p>
                        </div>
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-medium text-foreground mb-2">Changes Made:</p>
                      <ul className="space-y-1">
                        {section.changes.map((change, ci) => (
                          <li key={ci} className="text-xs text-muted-foreground flex items-start gap-2">
                            <ArrowRight className="w-3 h-3 text-primary mt-0.5 shrink-0" />
                            {change}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>

      <div className="flex gap-4">
        <Button variant="hero" size="lg" className="flex-1 py-6" onClick={saveVersion} disabled={saving}>
          <Save className="w-5 h-5 mr-2" />
          {saving ? "Saving…" : "Save Version"}
        </Button>
        <Button asChild variant="outline" size="lg" className="flex-1 py-6" disabled={!exportUnlocked}>
          <Link to="/dashboard/preview">Preview Resume</Link>
        </Button>
        <Button variant="hero-outline" size="lg" className="flex-1 py-6" onClick={downloadResume} disabled={!exportUnlocked}>
          <Download className="w-5 h-5 mr-2" />
          Download Resume
        </Button>
      </div>
    </div>
  );
};

export default OptimizePage;
