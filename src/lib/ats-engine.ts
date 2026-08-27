import type { AtsAnalysisResult } from "@/lib/upload-store";
import {
  analyzeResumeText as coreAnalyzeResumeText,
  parseJobDescription,
  detectSections,
  computeSectionScore,
  determineRoleLevel,
  buildSuggestions,
  STOP_WORDS,
  GENERIC_TERMS,
  ROLE_TERMS,
  DOMAIN_TERMS,
  SKILL_ALIASES,
  CONCEPT_ALIASES,
  JD_CONNECTORS,
  canonicalizeLemma,
  normalizeWhitespace,
  normalizeText,
  tokenize,
  lemmatizeWord,
  isMeaningfulLemma,
  isMeaningfulPhraseWindow,
  contentTokens,
  titleCase,
  unique,
  normalizeDisplayLabel,
  buildResumeAliasSet,
  buildResumeCanonicalSet,
  canonicalSkillCandidates,
  tfidfKeywordCandidates,
  extractKeywordCandidates,
  extractPhraseCandidates,
  dedupeCandidates,
  fallbackKeywordCandidates,
  seedKeywordCandidates,
  fallbackPhraseCandidates,
  seedPhraseCandidates,
  ensureMinimumKeywords,
  ensureMinimumPhrases,
  cosineSimilarity,
  buildVector,
  clamp,
  safeNumber,
  safeRoundedPercentage,
  weightedNormalizedScore,
  computeSemanticScore,
  hasContactInfo,
  scoreCoverage,
  computeImpactDiagnostics,
  computeImpactScoreFromResume,
  computeOwnershipScore,
  detectExplicitMissingSignals,
  detectWeakBullets,
} from "./shared-ats-core.mjs";

export {
  parseJobDescription,
  detectSections,
  computeSectionScore,
  determineRoleLevel,
  buildSuggestions,
  STOP_WORDS,
  GENERIC_TERMS,
  ROLE_TERMS,
  DOMAIN_TERMS,
  SKILL_ALIASES,
  CONCEPT_ALIASES,
  JD_CONNECTORS,
  canonicalizeLemma,
  normalizeWhitespace,
  normalizeText,
  tokenize,
  lemmatizeWord,
  isMeaningfulLemma,
  isMeaningfulPhraseWindow,
  contentTokens,
  titleCase,
  unique,
  normalizeDisplayLabel,
  buildResumeAliasSet,
  buildResumeCanonicalSet,
  canonicalSkillCandidates,
  tfidfKeywordCandidates,
  extractKeywordCandidates,
  extractPhraseCandidates,
  dedupeCandidates,
  fallbackKeywordCandidates,
  seedKeywordCandidates,
  fallbackPhraseCandidates,
  seedPhraseCandidates,
  ensureMinimumKeywords,
  ensureMinimumPhrases,
  cosineSimilarity,
  buildVector,
  clamp,
  safeNumber,
  safeRoundedPercentage,
  weightedNormalizedScore,
  computeSemanticScore,
  hasContactInfo,
  scoreCoverage,
  computeImpactDiagnostics,
  computeImpactScoreFromResume,
  computeOwnershipScore,
  detectExplicitMissingSignals,
  detectWeakBullets,
};

export interface UnifiedAtsScoreBreakdown {
  overall: number;
  skillMatch: number;
  conceptMatch: number;
  impact: number;
  structure: number;
  ownership: number;
  roleLevel: "intern" | "entry" | "experienced";
  weights: {
    skill: number;
    concept: number;
    impact: number;
    structure: number;
    ownership: number;
  };
}

export interface RecruiterSignalSummary {
  confidence: number;
  confidenceLabel: "High confidence" | "Moderate confidence" | "Low confidence" | "Score unreliable";
  verdict: "Likely shortlisted" | "Borderline" | "Weak" | "Invalid score";
  strengths: string[];
  risks: string[];
}

export interface AtsSignalConfidence {
  level: "low" | "medium" | "high";
  reason: string;
}

export function buildUnifiedAtsBreakdown(result: AtsAnalysisResult): UnifiedAtsScoreBreakdown {
  const roleLevel = result.roleLevel || "entry";
  const weights = roleLevel === "intern"
    ? { skill: 0.3, concept: 0.25, impact: 0.2, structure: 0.15, ownership: 0.1 }
    : roleLevel === "experienced"
      ? { skill: 0.24, concept: 0.22, impact: 0.24, structure: 0.12, ownership: 0.18 }
      : { skill: 0.28, concept: 0.24, impact: 0.22, structure: 0.14, ownership: 0.12 };

  const rawSkillMatch = safeNumber(result.skillMatchScore ?? result.keywordScore, Number.NaN);
  const rawConceptMatch = safeNumber(result.conceptMatchScore ?? result.semanticScore, Number.NaN);
  const rawImpact = safeNumber(result.impactScore, Number.NaN);
  const rawStructure = safeNumber(result.sectionScore, Number.NaN);
  const rawOwnership = safeNumber(result.ownershipScore, Number.NaN);

  const skillMatch = Number.isNaN(rawSkillMatch) ? safeRoundedPercentage(result.keywordScore ?? 0) : safeRoundedPercentage(rawSkillMatch);
  const conceptMatch = Number.isNaN(rawConceptMatch) ? safeRoundedPercentage(result.semanticScore ?? 0) : safeRoundedPercentage(rawConceptMatch);
  const impact = Number.isNaN(rawImpact) ? safeRoundedPercentage(result.impactScore ?? 0) : safeRoundedPercentage(rawImpact);
  const structure = Number.isNaN(rawStructure) ? safeRoundedPercentage(result.sectionScore ?? 0) : safeRoundedPercentage(rawStructure);
  const ownership = Number.isNaN(rawOwnership) ? safeRoundedPercentage(result.ownershipScore ?? 0) : safeRoundedPercentage(rawOwnership);

  const inputs = { skillMatch, conceptMatch, impact, structure, ownership, weights };
  let overall = weightedNormalizedScore([
    { label: "skillMatch", value: rawSkillMatch, weight: weights.skill },
    { label: "conceptMatch", value: rawConceptMatch, weight: weights.concept },
    { label: "impact", value: rawImpact, weight: weights.impact },
    { label: "structure", value: rawStructure, weight: weights.structure },
    { label: "ownership", value: rawOwnership, weight: weights.ownership },
  ], result.score ?? 0);

  if (skillMatch >= 80 && conceptMatch >= 80) {
    overall = Math.max(overall, 60);
  }

  if (Number.isNaN(overall)) {
    console.error("ATS calculation failed", inputs);
    overall = safeRoundedPercentage(result.score ?? 0);
  }

  return {
    overall: safeRoundedPercentage(overall),
    skillMatch,
    conceptMatch,
    impact,
    structure,
    ownership,
    roleLevel,
    weights,
  };
}

export function buildRecruiterSignalSummary(result: AtsAnalysisResult): RecruiterSignalSummary {
  const breakdown = buildUnifiedAtsBreakdown(result);
  const strengths: string[] = [];
  const risks: string[] = [];
  const scoreComponents = [
    result.skillMatchScore,
    result.conceptMatchScore,
    result.impactScore,
    result.sectionScore,
    result.ownershipScore,
  ];
  const validComponents = scoreComponents.filter((value) => typeof value === "number" && Number.isFinite(value) && !Number.isNaN(value));
  const completenessRatio = validComponents.length / scoreComponents.length;
  const metricEvidence = result.impactDiagnostics?.length === 0 ? 1 : result.impactDiagnostics?.length === 1 ? 0.66 : result.impactDiagnostics?.length === 2 ? 0.4 : 0.2;
  const parsingConfidence = result.parsingStatus === "ok" ? 1 : 0.55;
  const validDataExists = (
    (result.matchedKeywords?.length || 0) > 0
    || (result.matchedPhrases?.length || 0) > 0
    || (result.sectionScore || 0) > 0
    || (result.skillMatchScore || 0) > 0
    || (result.conceptMatchScore || 0) > 0
  );

  if (breakdown.skillMatch >= 75) strengths.push("Strong tech-stack alignment with the role");
  if (breakdown.conceptMatch >= 72) strengths.push("Good alignment on concepts and systems thinking");
  if (breakdown.ownership >= 65) strengths.push("Resume shows clear ownership and execution verbs");
  if (breakdown.impact >= 70) strengths.push("Resume communicates measurable outcomes");
  if (breakdown.structure >= 80) strengths.push("Sections are easy for recruiters and ATS to scan");

  if (breakdown.impact < 60) risks.push("Impact is under-evidenced compared with the tools listed");
  if (breakdown.ownership < 55) risks.push("Bullets still read collaborative rather than clearly owned");
  if ((result.missingSignals || []).length > 0) risks.push(`Missing meaningful signals: ${(result.missingSignals || []).slice(0, 2).join(", ")}`);
  if ((result.impactDiagnostics || []).length > 0) risks.push((result.impactDiagnostics || [])[0]);
  if ((result.weakBullets || []).length >= 3) risks.push("Several bullets are still weak on numbers, ownership, or outcomes");
  if (result.parsingStatus === "fallback_used") risks.push("Parsing confidence is lower because semantic fallback was used");

  const reliabilityFactor = Math.min(1, Math.max(0.15, (completenessRatio * 0.45) + (metricEvidence * 0.3) + (parsingConfidence * 0.25)));
  let confidence = clamp(Math.round(
    (breakdown.overall * 0.6 * reliabilityFactor)
    + (Math.min(strengths.length, 3) * 8)
    - (Math.min(risks.length, 3) * 7),
  ), 0, 95);

  let confidenceLabel: RecruiterSignalSummary["confidenceLabel"];
  let verdict: RecruiterSignalSummary["verdict"];

  if (breakdown.overall === 0 && validDataExists) {
    confidence = Math.min(confidence, 12);
    confidenceLabel = "Score unreliable";
    verdict = "Invalid score";
    risks.unshift("Score is unreliable because resume data exists but the ATS score resolved to zero");
  } else {
    confidenceLabel = confidence >= 80
      ? "High confidence"
      : confidence >= 65
        ? "Moderate confidence"
        : "Low confidence";

    verdict = breakdown.overall >= 78
      ? "Likely shortlisted"
      : breakdown.overall >= 64
        ? "Borderline"
        : "Weak";

    if (confidenceLabel === "High confidence" && breakdown.overall < 64) {
      confidence = Math.min(confidence, 58);
      confidenceLabel = "Low confidence";
    }
    if (confidenceLabel === "Moderate confidence" && breakdown.overall < 45) {
      confidence = Math.min(confidence, 44);
      confidenceLabel = "Low confidence";
    }
  }

  return {
    confidence,
    confidenceLabel,
    verdict,
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
  };
}

export function analyzeResumeText(resumeText: string, jobDescription: string): AtsAnalysisResult {
  return coreAnalyzeResumeText(resumeText, jobDescription) as AtsAnalysisResult;
}
