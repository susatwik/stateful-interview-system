import type { ResumeProfile } from "@/lib/resume-file";
import type { StructuredResumeModel } from "@/lib/resume-export";

export interface AtsAnalysisResult {
  score: number;
  keywordScore: number;
  phraseScore: number;
  semanticScore: number;
  sectionScore: number;
  skillMatchScore?: number;
  conceptMatchScore?: number;
  impactScore?: number;
  ownershipScore?: number;
  roleLevel?: "intern" | "entry" | "experienced";
  parsingStatus?: "ok" | "fallback_used";
  matchedKeywords: string[];
  missingKeywords: string[];
  missingSignals?: string[];
  matchedPhrases: string[];
  missingPhrases: string[];
  impactDiagnostics?: string[];
  weakBullets?: string[];
  signalDensity?: number;
  densityLabel?: "Low" | "Medium" | "High";
  debug?: {
    totalBullets: number;
    bulletsWithMetrics: number;
    bulletsWithOwnership: number;
    bulletsWithOutcome: number;
    suspiciousMetrics?: string[];
    exaggeratedOwnership?: string[];
  };
  diagnosticBreakdown?: {
    impactIssues: string[];
    ownershipIssues: string[];
  };
  signalConfidence?: {
    level: "low" | "medium" | "high";
    reason: string;
  };
  scoreStatus?: "valid" | "low_signal" | "pipeline_error";
  scoreReason?: string;
  sections: {
    skills: number;
    experience: number;
    projects: number;
    education: number;
    contact: number;
  };
  keywordCoverage: number;
  phraseCoverage: number;
  sectionScores: {
    skills: number;
    experience: number;
    projects: number;
    education: number;
    contact: number;
  };
  suggestions: string[];
  totalKeywords: number;
  matchedKeywordCount: number;
}

export interface ResumeOptimizationDraft {
  finalText: string;
  structuredDocument?: StructuredResumeModel;
  beforeScore: number;
  afterScore: number;
  atsScoreBreakdown: {
    overall: number;
    skillMatch: number;
    conceptMatch: number;
    impact: number;
    structure: number;
    ownership: number;
  };
  confidence: number;
  confidenceLabel: string;
  recruiterVerdict: string;
  topStrengths: string[];
  topRisks: string[];
  acceptedCount: number;
  reviewedCount: number;
  signalDensity?: number;
  densityLabel?: "Low" | "Medium" | "High";
  scoreStatus?: "valid" | "low_signal" | "pipeline_error";
  scoreReason?: string;
  fixedWeakBullets?: number;
  totalWeakBullets?: number;
  fixProgress?: number;
  needsFixBeforeExport?: boolean;
  exportOverride?: boolean;
  updatedAt: string;
}

const DEFAULT_ANALYSIS_RESULT: AtsAnalysisResult = {
  score: 0,
  keywordScore: 0,
  phraseScore: 0,
  semanticScore: 0,
  sectionScore: 0,
  skillMatchScore: 0,
  conceptMatchScore: 0,
  impactScore: 0,
  ownershipScore: 0,
  roleLevel: "entry",
  parsingStatus: "ok",
  matchedKeywords: [],
  missingKeywords: [],
  missingSignals: [],
  matchedPhrases: [],
  missingPhrases: [],
  impactDiagnostics: [],
  weakBullets: [],
  signalDensity: 0,
  densityLabel: "Low",
  debug: {
    totalBullets: 0,
    bulletsWithMetrics: 0,
    bulletsWithOwnership: 0,
    bulletsWithOutcome: 0,
    suspiciousMetrics: [],
    exaggeratedOwnership: [],
  },
  diagnosticBreakdown: {
    impactIssues: [],
    ownershipIssues: [],
  },
  signalConfidence: {
    level: "low",
    reason: "",
  },
  scoreStatus: "valid",
  scoreReason: "",
  sections: {
    skills: 0,
    experience: 0,
    projects: 0,
    education: 0,
    contact: 0,
  },
  keywordCoverage: 0,
  phraseCoverage: 0,
  sectionScores: {
    skills: 0,
    experience: 0,
    projects: 0,
    education: 0,
    contact: 0,
  },
  suggestions: [],
  totalKeywords: 0,
  matchedKeywordCount: 0,
};

const RESUME_KEY = "career-compass.resumeText";
const JD_KEY = "career-compass.jobDescription";
const ANALYSIS_KEY = "career-compass.analysisResult";
const RESUME_UPDATED_AT_KEY = "career-compass.resumeUpdatedAt";
const INTERVIEW_SESSION_KEY = "career-compass.interviewSessionId";
const PARSED_RESUME_KEY = "career-compass.parsedResume";
const OPTIMIZATION_DRAFT_KEY = "career-compass.optimizationDraft";

const memoryStore = {
  resumeText: "",
  jobDescription: "",
  analysisResult: "",
  resumeUpdatedAt: "",
  interviewSessionId: "",
  parsedResume: "",
  optimizationDraft: "",
};

function canUseStorage() {
  return typeof window !== "undefined" && !!window.sessionStorage;
}

function readValue(key: string, fallback: keyof typeof memoryStore) {
  if (canUseStorage()) {
    return window.sessionStorage.getItem(key) || "";
  }
  return memoryStore[fallback];
}

function writeValue(key: string, fallback: keyof typeof memoryStore, value: string) {
  if (canUseStorage()) {
    window.sessionStorage.setItem(key, value);
    return;
  }
  memoryStore[fallback] = value;
}

function numberOrDefault(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stringArrayOrDefault(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function normalizeParsedResume(raw: unknown): ResumeProfile | null {
  if (!raw || typeof raw !== "object") return null;

  const source = raw as Partial<ResumeProfile>;
  return {
    name: typeof source.name === "string" ? source.name : "",
    contactInfo: stringArrayOrDefault(source.contactInfo),
    skills: stringArrayOrDefault(source.skills),
    education: stringArrayOrDefault(source.education),
    experience: stringArrayOrDefault(source.experience),
    projects: stringArrayOrDefault(source.projects),
    certifications: stringArrayOrDefault(source.certifications),
    sections: {
      technicalSkills: source.sections?.technicalSkills ? 1 : 0,
      internshipExperience: source.sections?.internshipExperience ? 1 : 0,
      projects: source.sections?.projects ? 1 : 0,
      education: source.sections?.education ? 1 : 0,
      certifications: source.sections?.certifications ? 1 : 0,
    },
  };
}

function normalizeAnalysisResult(value: unknown): AtsAnalysisResult | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const raw = value as Partial<AtsAnalysisResult>;
  const sections = {
    skills: Math.max(0, Math.min(100, numberOrDefault(raw.sections?.skills, numberOrDefault(raw.sectionScores?.skills)))),
    experience: Math.max(0, Math.min(100, numberOrDefault(raw.sections?.experience, numberOrDefault(raw.sectionScores?.experience)))),
    projects: Math.max(0, Math.min(100, numberOrDefault(raw.sections?.projects, numberOrDefault(raw.sectionScores?.projects)))),
    education: Math.max(0, Math.min(100, numberOrDefault(raw.sections?.education, numberOrDefault(raw.sectionScores?.education)))),
    contact: Math.max(0, Math.min(100, numberOrDefault(raw.sections?.contact, numberOrDefault(raw.sectionScores?.contact)))),
  };
  const keywordScore = Math.max(0, Math.min(100, numberOrDefault(raw.keywordScore, numberOrDefault(raw.keywordCoverage))));
  const phraseScore = Math.max(0, Math.min(100, numberOrDefault(raw.phraseScore, numberOrDefault(raw.phraseCoverage))));
  const sectionScore = Math.max(
    0,
    Math.min(
      100,
      numberOrDefault(raw.sectionScore, Math.round((sections.skills + sections.experience + sections.projects + sections.education + sections.contact) / 5)),
    ),
  );
  const normalized: AtsAnalysisResult = {
    ...DEFAULT_ANALYSIS_RESULT,
    score: Math.max(0, Math.min(100, numberOrDefault(raw.score))),
    keywordScore,
    phraseScore,
    semanticScore: Math.max(0, Math.min(100, numberOrDefault(raw.semanticScore))),
    sectionScore,
    skillMatchScore: Math.max(0, Math.min(100, numberOrDefault(raw.skillMatchScore, keywordScore))),
    conceptMatchScore: Math.max(0, Math.min(100, numberOrDefault(raw.conceptMatchScore, phraseScore || numberOrDefault(raw.semanticScore)))),
    impactScore: Math.max(0, Math.min(100, numberOrDefault(raw.impactScore))),
    ownershipScore: Math.max(0, Math.min(100, numberOrDefault(raw.ownershipScore))),
    roleLevel: raw.roleLevel === "intern" || raw.roleLevel === "experienced" ? raw.roleLevel : "entry",
    parsingStatus: raw.parsingStatus === "fallback_used" ? "fallback_used" : "ok",
    matchedKeywords: stringArrayOrDefault(raw.matchedKeywords),
    missingKeywords: stringArrayOrDefault(raw.missingKeywords),
    missingSignals: stringArrayOrDefault(raw.missingSignals),
    matchedPhrases: stringArrayOrDefault(raw.matchedPhrases),
    missingPhrases: stringArrayOrDefault(raw.missingPhrases),
    impactDiagnostics: stringArrayOrDefault(raw.impactDiagnostics),
    weakBullets: stringArrayOrDefault(raw.weakBullets),
    signalDensity: Math.max(0, Math.min(1, numberOrDefault(raw.signalDensity))),
    densityLabel: raw.densityLabel === "High" ? "High" : raw.densityLabel === "Medium" ? "Medium" : "Low",
    debug: raw.debug && typeof raw.debug === "object"
      ? {
        totalBullets: Math.max(0, numberOrDefault((raw.debug as Record<string, unknown>).totalBullets)),
        bulletsWithMetrics: Math.max(0, numberOrDefault((raw.debug as Record<string, unknown>).bulletsWithMetrics)),
        bulletsWithOwnership: Math.max(0, numberOrDefault((raw.debug as Record<string, unknown>).bulletsWithOwnership)),
        bulletsWithOutcome: Math.max(0, numberOrDefault((raw.debug as Record<string, unknown>).bulletsWithOutcome)),
        suspiciousMetrics: stringArrayOrDefault((raw.debug as Record<string, unknown>).suspiciousMetrics),
        exaggeratedOwnership: stringArrayOrDefault((raw.debug as Record<string, unknown>).exaggeratedOwnership),
      }
      : DEFAULT_ANALYSIS_RESULT.debug,
    diagnosticBreakdown: raw.diagnosticBreakdown && typeof raw.diagnosticBreakdown === "object"
      ? {
        impactIssues: stringArrayOrDefault((raw.diagnosticBreakdown as Record<string, unknown>).impactIssues),
        ownershipIssues: stringArrayOrDefault((raw.diagnosticBreakdown as Record<string, unknown>).ownershipIssues),
      }
      : DEFAULT_ANALYSIS_RESULT.diagnosticBreakdown,
    signalConfidence: raw.signalConfidence && typeof raw.signalConfidence === "object"
      ? {
        level: (raw.signalConfidence as Record<string, unknown>).level === "high"
          ? "high"
          : (raw.signalConfidence as Record<string, unknown>).level === "medium"
            ? "medium"
            : "low",
        reason: typeof (raw.signalConfidence as Record<string, unknown>).reason === "string"
          ? (raw.signalConfidence as Record<string, unknown>).reason as string
          : "",
      }
      : DEFAULT_ANALYSIS_RESULT.signalConfidence,
    scoreStatus: raw.scoreStatus === "low_signal"
      ? "low_signal"
      : raw.scoreStatus === "pipeline_error"
        ? "pipeline_error"
        : "valid",
    scoreReason: typeof raw.scoreReason === "string" ? raw.scoreReason : "",
    keywordCoverage: Math.max(0, Math.min(100, numberOrDefault(raw.keywordCoverage, keywordScore))),
    phraseCoverage: Math.max(0, Math.min(100, numberOrDefault(raw.phraseCoverage, phraseScore))),
    sections,
    sectionScores: sections,
    suggestions: stringArrayOrDefault(raw.suggestions),
    totalKeywords: Math.max(0, numberOrDefault(raw.totalKeywords)),
    matchedKeywordCount: Math.max(0, numberOrDefault(raw.matchedKeywordCount)),
  };

  return normalized;
}

function normalizeOptimizationDraft(raw: unknown): ResumeOptimizationDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Partial<ResumeOptimizationDraft>;
  const breakdown = source.atsScoreBreakdown;
  if (!breakdown || typeof breakdown !== "object") return null;

  return {
    finalText: typeof source.finalText === "string" ? source.finalText : "",
    structuredDocument: source.structuredDocument && typeof source.structuredDocument === "object"
      ? source.structuredDocument as StructuredResumeModel
      : undefined,
    beforeScore: Math.max(0, Math.min(100, numberOrDefault(source.beforeScore))),
    afterScore: Math.max(0, Math.min(100, numberOrDefault(source.afterScore, numberOrDefault(breakdown.overall)))),
    atsScoreBreakdown: {
      overall: Math.max(0, Math.min(100, numberOrDefault(breakdown.overall))),
      skillMatch: Math.max(0, Math.min(100, numberOrDefault(breakdown.skillMatch, numberOrDefault((breakdown as any).keywordAlignment)))),
      conceptMatch: Math.max(0, Math.min(100, numberOrDefault(breakdown.conceptMatch, numberOrDefault((breakdown as any).semanticAlignment)))),
      impact: Math.max(0, Math.min(100, numberOrDefault(breakdown.impact, numberOrDefault((breakdown as any).impactEvidence)))),
      structure: Math.max(0, Math.min(100, numberOrDefault(breakdown.structure, numberOrDefault((breakdown as any).bulletQuality)))),
      ownership: Math.max(0, Math.min(100, numberOrDefault(breakdown.ownership))),
    },
    confidence: Math.max(0, Math.min(100, numberOrDefault(source.confidence))),
    confidenceLabel: typeof source.confidenceLabel === "string" ? source.confidenceLabel : "Moderate confidence",
    recruiterVerdict: typeof source.recruiterVerdict === "string" ? source.recruiterVerdict : "Borderline",
    topStrengths: stringArrayOrDefault(source.topStrengths),
    topRisks: stringArrayOrDefault(source.topRisks),
    acceptedCount: Math.max(0, numberOrDefault(source.acceptedCount)),
    reviewedCount: Math.max(0, numberOrDefault(source.reviewedCount)),
    signalDensity: Math.max(0, Math.min(1, numberOrDefault(source.signalDensity))),
    densityLabel: source.densityLabel === "High" ? "High" : source.densityLabel === "Medium" ? "Medium" : "Low",
    scoreStatus: source.scoreStatus === "low_signal"
      ? "low_signal"
      : source.scoreStatus === "pipeline_error"
        ? "pipeline_error"
        : "valid",
    scoreReason: typeof source.scoreReason === "string" ? source.scoreReason : "",
    fixedWeakBullets: Math.max(0, numberOrDefault(source.fixedWeakBullets)),
    totalWeakBullets: Math.max(0, numberOrDefault(source.totalWeakBullets)),
    fixProgress: Math.max(0, Math.min(1, numberOrDefault(source.fixProgress))),
    needsFixBeforeExport: Boolean(source.needsFixBeforeExport),
    exportOverride: Boolean(source.exportOverride),
    updatedAt: typeof source.updatedAt === "string" ? source.updatedAt : new Date().toISOString(),
  };
}

export const uploadStore = {
  setResumeText(text: string) {
    writeValue(RESUME_KEY, "resumeText", text);
    writeValue(RESUME_UPDATED_AT_KEY, "resumeUpdatedAt", new Date().toISOString());
  },
  getResumeText() {
    return readValue(RESUME_KEY, "resumeText");
  },
  getResumeUpdatedAt() {
    const value = readValue(RESUME_UPDATED_AT_KEY, "resumeUpdatedAt");
    if (value) return value;
    const timestamp = new Date().toISOString();
    writeValue(RESUME_UPDATED_AT_KEY, "resumeUpdatedAt", timestamp);
    return timestamp;
  },
  setJobDescription(text: string) {
    writeValue(JD_KEY, "jobDescription", text);
  },
  getJobDescription() {
    return readValue(JD_KEY, "jobDescription");
  },
  setAnalysisResult(result: AtsAnalysisResult | null) {
    const normalized = result ? normalizeAnalysisResult(result) : null;
    writeValue(ANALYSIS_KEY, "analysisResult", normalized ? JSON.stringify(normalized) : "");
  },
  setParsedResume(parsedResume: ResumeProfile | null) {
    const normalized = parsedResume ? normalizeParsedResume(parsedResume) : null;
    writeValue(PARSED_RESUME_KEY, "parsedResume", normalized ? JSON.stringify(normalized) : "");
  },
  setOptimizationDraft(draft: ResumeOptimizationDraft | null) {
    const normalized = draft ? normalizeOptimizationDraft(draft) : null;
    writeValue(OPTIMIZATION_DRAFT_KEY, "optimizationDraft", normalized ? JSON.stringify(normalized) : "");
  },
  getOptimizationDraft(): ResumeOptimizationDraft | null {
    const value = readValue(OPTIMIZATION_DRAFT_KEY, "optimizationDraft");
    if (!value) return null;

    try {
      return normalizeOptimizationDraft(JSON.parse(value));
    } catch {
      return null;
    }
  },
  getParsedResume(): ResumeProfile | null {
    const value = readValue(PARSED_RESUME_KEY, "parsedResume");
    if (!value) return null;

    try {
      return normalizeParsedResume(JSON.parse(value));
    } catch {
      return null;
    }
  },
  getAnalysisResult(): AtsAnalysisResult | null {
    const value = readValue(ANALYSIS_KEY, "analysisResult");
    if (!value) return null;

    try {
      return normalizeAnalysisResult(JSON.parse(value));
    } catch {
      return null;
    }
  },
  clear() {
    writeValue(RESUME_KEY, "resumeText", "");
    writeValue(JD_KEY, "jobDescription", "");
    writeValue(ANALYSIS_KEY, "analysisResult", "");
    writeValue(RESUME_UPDATED_AT_KEY, "resumeUpdatedAt", "");
    writeValue(INTERVIEW_SESSION_KEY, "interviewSessionId", "");
    writeValue(PARSED_RESUME_KEY, "parsedResume", "");
    writeValue(OPTIMIZATION_DRAFT_KEY, "optimizationDraft", "");
  },
  getInterviewSessionId() {
    const value = readValue(INTERVIEW_SESSION_KEY, "interviewSessionId");
    if (value) return value;
    const sessionId = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `session-${Date.now()}`;
    writeValue(INTERVIEW_SESSION_KEY, "interviewSessionId", sessionId);
    return sessionId;
  },
  hasData() {
    return !!this.getResumeText().trim() && !!this.getJobDescription().trim();
  },
};
