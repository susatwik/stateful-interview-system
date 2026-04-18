import type { AtsAnalysisResult } from "@/lib/upload-store";
import { rewriteResumeBullet } from "@/lib/resume-export";

type SectionKey = "skills" | "experience" | "projects" | "education" | "contact";

type KeywordCandidate = {
  surface: string;
  lemma: string;
  score: number;
};

type PhraseCandidate = {
  surface: string;
  lemma: string;
  score: number;
};

type ParsedJobDescription = {
  cleaned: string;
  tokens: string[];
  keywords: KeywordCandidate[];
  phrases: PhraseCandidate[];
  parsingStatus: "ok" | "fallback_used";
};

const STOP_WORDS = new Set([
  "a", "about", "after", "all", "also", "am", "an", "and", "any", "are", "as", "at", "be",
  "because", "been", "before", "being", "between", "both", "but", "by", "can", "could",
  "did", "do", "does", "doing", "done", "during", "each", "for", "from", "further", "had",
  "has", "have", "having", "he", "her", "here", "hers", "herself", "him", "himself", "his",
  "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just", "me", "more", "most",
  "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once", "only", "or", "other",
  "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should", "so", "some",
  "such", "than", "that", "the", "their", "theirs", "them", "themselves", "then", "there",
  "these", "they", "this", "those", "through", "to", "too", "under", "until", "up", "very",
  "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom", "why", "will",
  "with", "you", "your", "yours", "yourself", "yourselves",
]);

const GENERIC_TERMS = new Set([
  "looking", "look", "experience", "strong", "candidate", "position", "role", "work", "working",
  "responsible", "required", "preferred", "knowledge", "understanding", "ability", "high",
  "this", "that", "these", "those", "team", "teams", "using", "used",
]);

const ROLE_TERMS = new Set(["developer", "engineer", "analyst", "scientist"]);
const DOMAIN_TERMS = new Set([
  "backend", "frontend", "database", "databases", "performance", "optimization", "analytics",
  "integration", "integrations", "api", "apis", "restapi", "restapis", "automation",
]);

const SKILL_ALIASES: Record<string, string[]> = {
  react: ["react", "react.js", "reactjs"],
  nodejs: ["node", "node.js", "nodejs"],
  mongodb: ["mongodb", "mongo db"],
  restapis: ["rest", "rest api", "rest apis", "restful api", "restful apis", "api", "apis"],
  ai: ["ai", "artificial intelligence", "ai/ml", "ml", "machine learning"],
  python: ["python"],
  fullstack: ["full stack", "full-stack", "mern"],
  integration: ["integration", "integrations"],
};

const CONCEPT_ALIASES: Record<string, string[]> = {
  backend: ["backend", "server", "service", "api", "apis", "rest api", "rest apis"],
  frontend: ["frontend", "ui", "ux", "client", "component", "page"],
  ml: ["ml", "machine learning", "model", "inference", "prediction", "ai"],
  scalability: ["scalability", "scalable", "throughput", "high-throughput", "distributed"],
  automation: ["automation", "automated", "workflow", "pipeline"],
  reliability: ["reliability", "reliable", "availability", "resilience"],
};

const JD_CONNECTORS = new Set(["with", "experience", "looking", "for", "and", "in", "ai/ml", "aiml"]);

function canonicalizeLemma(lemma: string) {
  if (lemma === "nodej") return "nodejs";
  if (lemma === "api" || lemma === "apis") return "restapis";
  if (lemma === "aiml" || lemma === "ai/ml") return "ai";
  if (lemma === "fullstack") return "fullstack";
  if (lemma === "backend") return "backend";
  if (lemma === "frontend") return "frontend";
  return lemma;
}

function normalizeWhitespace(text: string) {
  return text.replace(/\r/g, "\n").replace(/[^\S\n]+/g, " ").trim();
}

function normalizeText(text: string) {
  return normalizeWhitespace(text.toLowerCase())
    .replace(/[^a-z0-9+#./&\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string) {
  return normalizeText(text)
    .split(" ")
    .map((token) => token.trim())
    .filter(Boolean);
}

function lemmatizeWord(word: string) {
  const token = word.toLowerCase().replace(/[.]+$/g, "");
  if (token === "node.js" || token === "nodejs") return "nodejs";
  if (token === "react.js" || token === "reactjs") return "react";
  if (token.length <= 3) return token;
  if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith("sses")) return token.slice(0, -2);
  if (token.endsWith("ing") && token.length > 5) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s") && token.length > 3 && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function isMeaningfulLemma(lemma: string) {
  return ROLE_TERMS.has(lemma) || DOMAIN_TERMS.has(lemma) || Object.keys(SKILL_ALIASES).includes(lemma);
}

function isMeaningfulPhraseWindow(tokens: string[]) {
  const normalized = tokens.map((token) => canonicalizeLemma(lemmatizeWord(token)));
  const allowedPhraseTerms = new Set(["full", "stack"]);
  return normalized.every((token) => isMeaningfulLemma(token) || allowedPhraseTerms.has(token));
}

function contentTokens(text: string) {
  return tokenize(text)
    .map((token) => ({ surface: token, lemma: canonicalizeLemma(lemmatizeWord(token)) }))
    .filter(({ lemma }) => lemma.length > 2 && !STOP_WORDS.has(lemma) && (!GENERIC_TERMS.has(lemma) || isMeaningfulLemma(lemma)));
}

function titleCase(value: string) {
  return value
    .split(" ")
    .map((token) => token ? token[0].toUpperCase() + token.slice(1) : token)
    .join(" ");
}

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function normalizeDisplayLabel(value: string) {
  return value
    .replace(/\bNodejs\b/gi, "Node.js")
    .replace(/\bApis\b/g, "APIs")
    .replace(/\bAi\b/g, "AI")
    .replace(/\bAi\/ml\b/gi, "AI/ML")
    .replace(/^Rest APIs$/i, "REST APIs");
}

function buildResumeAliasSet(text: string) {
  const normalized = normalizeText(text);
  const aliases = new Set<string>();

  for (const variations of Object.values(SKILL_ALIASES)) {
    for (const alias of variations) {
      if (normalized.includes(alias)) {
        aliases.add(alias);
      }
    }
  }

  return aliases;
}

function buildResumeCanonicalSet(text: string) {
  const normalized = normalizeText(text);
  const canonicals = new Set<string>();

  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    if (aliases.some((alias) => normalized.includes(alias))) {
      canonicals.add(canonical);
    }
  }

  return canonicals;
}

function canonicalSkillCandidates(jobDescription: string) {
  const normalized = normalizeText(jobDescription);
  const found: KeywordCandidate[] = [];

  for (const [canonical, variations] of Object.entries(SKILL_ALIASES)) {
    const matched = variations.find((alias) => normalized.includes(alias));
    if (!matched) continue;

    const labelMap: Record<string, string> = {
      react: "React",
      nodejs: "Node.js",
      mongodb: "MongoDB",
      restapis: "APIs",
      ai: "AI",
      python: "Python",
      fullstack: "Full Stack",
      integration: "Integration",
    };

    found.push({
      surface: labelMap[canonical] || titleCase(canonical),
      lemma: canonical,
      score: variations.length + matched.length / 10,
    });
  }

  if (found.some((item) => item.lemma === "ai") && !found.some((item) => item.lemma === "python")) {
    found.push({ surface: "Python", lemma: "python", score: 2.5 });
  }

  return found;
}

function tfidfKeywordCandidates(jobDescription: string) {
  const tokens = contentTokens(jobDescription);
  const counts = new Map<string, number>();
  const surfaces = new Map<string, string>();
  const labelMap: Record<string, string> = {
    nodejs: "Node.js",
    restapis: "APIs",
    ai: "AI",
    mongodb: "MongoDB",
    fullstack: "Full Stack",
  };

  for (const token of tokens) {
    counts.set(token.lemma, (counts.get(token.lemma) || 0) + 1);
    if (!surfaces.has(token.lemma)) {
      surfaces.set(token.lemma, token.surface);
    }
  }

  return [...counts.entries()]
    .filter(([lemma, count]) => count > 1 || isMeaningfulLemma(lemma))
    .map(([lemma, count]) => ({
      lemma,
      surface: labelMap[lemma] || titleCase((surfaces.get(lemma) || lemma).replace(/\./g, "")),
      score: count + lemma.length / 20,
    }))
    .sort((a, b) => b.score - a.score || a.surface.localeCompare(b.surface));
}

function extractKeywordCandidates(jobDescription: string) {
  const merged = [...canonicalSkillCandidates(jobDescription), ...tfidfKeywordCandidates(jobDescription)];
  const seen = new Set<string>();

  return merged.filter((item) => {
    if (seen.has(item.lemma)) return false;
    seen.add(item.lemma);
    return item.surface.length > 1
      && !JD_CONNECTORS.has(item.lemma)
      && !GENERIC_TERMS.has(item.lemma)
      && !["looking", "rest", "full", "stack", "ai/ml", "nodej"].includes(item.lemma)
      && (isMeaningfulLemma(item.lemma) || item.score > 1.05);
  }).slice(0, 12);
}

function extractPhraseCandidates(jobDescription: string) {
  const normalized = normalizeText(jobDescription);
  const phrases: PhraseCandidate[] = [];

  const candidatePatterns = [
    /full[- ]stack developer/g,
    /node\.?js/g,
    /rest(?:ful)? apis?/g,
    /ai\/ml integration/g,
    /machine learning integration/g,
    /machine learning model/g,
    /react node\.?js/g,
    /node\.?js mongodb/g,
    /frontend engineer/g,
    /backend engineer/g,
    /software engineer/g,
    /performance optimization/g,
    /stakeholder communication/g,
  ];

  for (const pattern of candidatePatterns) {
    const matches = normalized.match(pattern);
    if (!matches) continue;
    for (const match of matches) {
      const cleaned = match.replace(/\./g, "");
      if (cleaned.split(" ").length < 2) continue;
      let surface = titleCase(cleaned);
      surface = surface.replace(/\bApis\b/g, "APIs").replace(/\bAi\/ml\b/g, "AI/ML").replace(/\bNode Js\b/g, "Node.js");
      phrases.push({ surface, lemma: cleaned, score: cleaned.split(" ").length });
    }
  }

  const commaSegments = normalized
    .split(",")
    .map((segment) => segment.trim())
    .filter(Boolean);

  for (const segment of commaSegments) {
    if (segment.includes("node js")) {
      phrases.push({ surface: "Node.js", lemma: "node js", score: 3 });
    }
    if (segment.includes("rest apis")) {
      phrases.push({ surface: "REST APIs", lemma: "rest apis", score: 3 });
    }
    if (segment.includes("ai ml integration")) {
      phrases.push({ surface: "AI/ML Integration", lemma: "ai ml integration", score: 4 });
    }
    if (segment.includes("react") && segment.includes("node js")) {
      phrases.push({ surface: "React Node.js", lemma: "react node js", score: 3 });
    }
  }

  const unique = new Map<string, PhraseCandidate>();
  for (const phrase of phrases) {
    if (!unique.has(phrase.lemma)) {
      unique.set(phrase.lemma, phrase);
    }
  }

  const finalPhrases = [...unique.values()].sort((a, b) => b.score - a.score || a.surface.localeCompare(b.surface));
  return finalPhrases.slice(0, 10);
}

function dedupeCandidates<T extends { lemma: string }>(items: T[]) {
  const unique = new Map<string, T>();
  for (const item of items) {
    if (!unique.has(item.lemma)) {
      unique.set(item.lemma, item);
    }
  }
  return [...unique.values()];
}

function fallbackKeywordCandidates(jobDescription: string) {
  const tokens = contentTokens(jobDescription);
  const counts = new Map<string, number>();
  const surfaces = new Map<string, string>();

  for (const token of tokens) {
    if (token.lemma.length <= 2) continue;
    counts.set(token.lemma, (counts.get(token.lemma) || 0) + 1);
    if (!surfaces.has(token.lemma)) {
      surfaces.set(token.lemma, normalizeDisplayLabel(titleCase(token.surface.replace(/\./g, ""))));
    }
  }

  const ranked = [...counts.entries()]
    .map(([lemma, count]) => ({
      lemma,
      surface: normalizeDisplayLabel(titleCase((surfaces.get(lemma) || lemma).replace(/\./g, ""))),
      score: count + lemma.length / 20,
    }))
    .sort((a, b) => b.score - a.score || a.surface.localeCompare(b.surface));

  return ranked.slice(0, 12);
}

function seedKeywordCandidates(jobDescription: string) {
  const tokens = tokenize(jobDescription)
    .map((token) => token.replace(/[.]/g, ""))
    .map((token) => ({ raw: token, lemma: canonicalizeLemma(lemmatizeWord(token)) }))
    .filter((token) => token.lemma.length > 3 && !STOP_WORDS.has(token.lemma) && !JD_CONNECTORS.has(token.lemma) && !GENERIC_TERMS.has(token.lemma))
    .filter((token) => isMeaningfulLemma(token.lemma));

  return tokens.slice(0, 8).map((token, index) => ({
    lemma: token.lemma,
    surface: normalizeDisplayLabel(titleCase(token.raw)),
    score: 1 - (index / 100),
  }));
}

function fallbackPhraseCandidates(jobDescription: string) {
  const tokens = contentTokens(jobDescription).map((token) => token.surface.replace(/\./g, ""));
  const phrases: PhraseCandidate[] = [];

  for (let size = 3; size >= 2; size -= 1) {
    for (let index = 0; index <= tokens.length - size; index += 1) {
      const windowTokens = tokens.slice(index, index + size);
      if (windowTokens.some((token) => token.length <= 2)) continue;
      const lemma = windowTokens.map((token) => canonicalizeLemma(lemmatizeWord(token))).join(" ");
      const surface = normalizeDisplayLabel(titleCase(windowTokens.join(" ")));
      phrases.push({ surface, lemma, score: size });
    }
  }

  return dedupeCandidates(phrases)
    .filter((phrase) => phrase.lemma.split(" ").length >= 2)
    .slice(0, 10);
}

function seedPhraseCandidates(jobDescription: string) {
  const normalized = normalizeText(jobDescription);
  const phrases: PhraseCandidate[] = [];

  if (/full[- ]stack/.test(normalized) && /developer|engineer/.test(normalized)) {
    phrases.push({ surface: "Full Stack Developer", lemma: "full stack developer", score: 3 });
  }
  if (/react/.test(normalized) && /node\.?js/.test(normalized)) {
    phrases.push({ surface: "React Node.js", lemma: "react node js", score: 3 });
  }
  if (/node\.?js/.test(normalized) && /mongodb/.test(normalized)) {
    phrases.push({ surface: "Node.js MongoDB", lemma: "node js mongodb", score: 3 });
  }
  if (/rest(?:ful)? apis?/.test(normalized)) {
    phrases.push({ surface: "REST APIs", lemma: "rest apis", score: 3 });
  }
  if (/ai\/ml integration|machine learning integration/.test(normalized)) {
    phrases.push({ surface: "AI/ML Integration", lemma: "ai ml integration", score: 3 });
  }

  const tokens = tokenize(jobDescription)
    .map((token) => token.replace(/[.]/g, ""))
    .filter((token) => token.length > 2 && !STOP_WORDS.has(canonicalizeLemma(lemmatizeWord(token))) && !GENERIC_TERMS.has(canonicalizeLemma(lemmatizeWord(token))));

  for (let index = 0; index <= tokens.length - 2; index += 1) {
    const pair = tokens.slice(index, index + Math.min(3, tokens.length - index));
    if (pair.length < 2 || !isMeaningfulPhraseWindow(pair)) continue;
    const lemma = pair.map((token) => canonicalizeLemma(lemmatizeWord(token))).join(" ");
    const surface = normalizeDisplayLabel(titleCase(pair.join(" ")));
    phrases.push({ surface, lemma, score: pair.length - (index / 100) });
  }

  return dedupeCandidates(phrases).slice(0, 10);
}

function ensureMinimumKeywords(jobDescription: string, candidates: KeywordCandidate[]) {
  if (candidates.length >= 5) {
    return candidates.slice(0, 12);
  }
  const fallback = fallbackKeywordCandidates(jobDescription);
  const seeded = seedKeywordCandidates(jobDescription);
  const merged = dedupeCandidates([...candidates, ...fallback, ...seeded]).filter((item) => (
    !GENERIC_TERMS.has(item.lemma) && !JD_CONNECTORS.has(item.lemma) && (isMeaningfulLemma(item.lemma) || item.score > 1.2)
  ));
  return merged.slice(0, Math.min(12, Math.max(5, merged.length)));
}

function ensureMinimumPhrases(jobDescription: string, candidates: PhraseCandidate[]) {
  if (candidates.length >= 3) {
    return candidates.slice(0, 10);
  }
  const fallback = fallbackPhraseCandidates(jobDescription);
  const seeded = seedPhraseCandidates(jobDescription);
  const merged = dedupeCandidates([...candidates, ...fallback, ...seeded]);
  return merged.slice(0, Math.min(10, Math.max(3, merged.length)));
}

function parseJobDescription(jobDescription: string): ParsedJobDescription {
  const cleaned = normalizeWhitespace(jobDescription);
  console.debug("[ATS] JD INPUT:", jobDescription);

  if (!cleaned || cleaned.trim().length < 20) {
    throw new Error("Job description is too short or missing");
  }

  try {
    const normalized = normalizeText(cleaned);
    const tokens = contentTokens(cleaned).map((token) => token.lemma);
    const extractedKeywords = extractKeywordCandidates(cleaned);
    const extractedPhrases = extractPhraseCandidates(cleaned);
    const keywords = ensureMinimumKeywords(cleaned, extractedKeywords);
    const phrases = ensureMinimumPhrases(cleaned, extractedPhrases);
    const parsingStatus = extractedKeywords.length >= 5 && extractedPhrases.length >= 3 ? "ok" : "fallback_used";

    console.debug("[ATS] cleaned JD:", normalized);
    console.debug("[ATS] extracted tokens:", tokens);
    console.debug("[ATS] PARSED KEYWORDS:", keywords.map((item) => item.surface));
    console.debug("[ATS] PARSED PHRASES:", phrases.map((item) => item.surface));

    return { cleaned, tokens, keywords, phrases, parsingStatus };
  } catch (error) {
    console.warn("[ATS] JD parsing failed, using simplified extraction:", error);
    const normalized = normalizeText(cleaned);
    const tokens = contentTokens(cleaned).map((token) => token.lemma);
    const keywords = ensureMinimumKeywords(cleaned, []);
    const phrases = ensureMinimumPhrases(cleaned, []);

    console.debug("[ATS] cleaned JD:", normalized);
    console.debug("[ATS] extracted tokens:", tokens);
    console.debug("[ATS] PARSED KEYWORDS:", keywords.map((item) => item.surface));
    console.debug("[ATS] PARSED PHRASES:", phrases.map((item) => item.surface));

    return { cleaned, tokens, keywords, phrases, parsingStatus: "fallback_used" };
  }
}

function cosineSimilarity(left: number[], right: number[]) {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] ** 2;
    rightNorm += right[index] ** 2;
  }

  if (!leftNorm || !rightNorm) return 0;
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

function buildVector(tokens: string[], vocabulary: string[]) {
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return vocabulary.map((term) => counts.get(term) || 0);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function safeNumber(value: unknown, fallback = 0) {
  if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function safeRoundedPercentage(value: unknown, fallback = 0) {
  return clamp(Math.round(safeNumber(value, fallback)), 0, 100);
}

function weightedNormalizedScore(
  components: Array<{ label: string; value: unknown; weight: number }>,
  previousScore = 0,
) {
  const validComponents = components.filter((component) => {
    const value = component.value;
    return typeof value === "number" && Number.isFinite(value) && !Number.isNaN(value);
  }) as Array<{ label: string; value: number; weight: number }>;

  if (validComponents.length === 0) {
    console.warn("[ATS] weightedNormalizedScore fallback: all components invalid", {
      missing: components.map((component) => component.label),
      previousScore,
    });
    return safeRoundedPercentage(previousScore);
  }

  const missing = components
    .filter((component) => !validComponents.some((valid) => valid.label === component.label))
    .map((component) => component.label);

  if (missing.length > 0) {
    console.warn("[ATS] weightedNormalizedScore partial data", { missing, previousScore });
  }

  const weightedSum = validComponents.reduce((sum, component) => sum + (component.value * component.weight), 0);
  const totalWeight = validComponents.reduce((sum, component) => sum + component.weight, 0);

  if (!totalWeight) {
    console.warn("[ATS] weightedNormalizedScore fallback: zero valid weight", {
      missing,
      previousScore,
    });
    return safeRoundedPercentage(previousScore);
  }

  return safeRoundedPercentage(weightedSum / totalWeight);
}

function computeSemanticScore(resumeText: string, jobDescription: string) {
  const resumeTokens = contentTokens(resumeText).map((item) => item.lemma);
  const jdTokens = contentTokens(jobDescription).map((item) => item.lemma);
  const vocabulary = [...new Set([...resumeTokens, ...jdTokens])];
  const similarity = cosineSimilarity(buildVector(resumeTokens, vocabulary), buildVector(jdTokens, vocabulary));
  const overlap = vocabulary.length === 0
    ? 0
    : jdTokens.filter((token) => resumeTokens.includes(token)).length / Math.max(jdTokens.length, 1);
  const hybrid = similarity > 0 ? (similarity * 0.7) + (overlap * 0.3) : overlap;
  return Math.round(hybrid * 100);
}

function hasContactInfo(text: string) {
  return /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)
    || /(?:\+?\d[\d\s().-]{8,}\d)/.test(text)
    || /linkedin\.com|linkedin|github|portfolio/i.test(text);
}

function detectSections(text: string) {
  return {
    skills: /technical skills|skills|frameworks & libraries|tools & technologies|core competencies/i.test(text) ? 100 : 0,
    experience: /internship experience|experience|work experience|professional experience/i.test(text) ? 100 : 0,
    projects: /projects|key projects/i.test(text) ? 100 : 0,
    education: /education|academic background|bachelor of technology/i.test(text) ? 100 : 0,
    contact: hasContactInfo(text) ? 100 : 0,
  };
}

type BulletSignalResult = ReturnType<typeof rewriteResumeBullet>;

function extractBulletCandidates(resumeText: string) {
  return normalizeWhitespace(resumeText)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => (
      /^[•*-]/.test(line)
      || /\b(built|developed|implemented|designed|worked on|helped|collaborated|contributed to|assisted in|participated|shipped|delivered)\b/i.test(line)
    ));
}

function extractStructuredBulletSignals(resumeText: string) {
  return extractBulletCandidates(resumeText)
    .map((line) => rewriteResumeBullet(line))
    .filter((item) => item.finalBullet);
}

function buildRewrittenBulletText(bullets: BulletSignalResult[]) {
  return bullets.map((bullet) => bullet.finalBullet).join("\n");
}

function detectStructuredSkills(bullets: BulletSignalResult[]) {
  const normalizedBullets = bullets.map((bullet) => normalizeText(bullet.finalBullet));
  const matched = new Set<string>();

  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    if (normalizedBullets.some((bullet) => aliases.some((alias) => bullet.includes(alias)))) {
      matched.add(canonical);
    }
  }

  return matched;
}

function detectStructuredConcepts(bullets: BulletSignalResult[]) {
  const normalizedBullets = bullets.map((bullet) => normalizeText(bullet.finalBullet));
  const matched = new Set<string>();

  for (const [canonical, aliases] of Object.entries(CONCEPT_ALIASES)) {
    if (normalizedBullets.some((bullet) => aliases.some((alias) => bullet.includes(alias)))) {
      matched.add(canonical);
    }
  }

  return matched;
}

function scoreImpactFromSignals(bullets: BulletSignalResult[]) {
  if (bullets.length === 0) return Number.NaN;
  const values = bullets.map((bullet) => {
    const credibilityFactor = bullet.signals.metricCredibility === "low" ? 0.5 : 1;
    if (bullet.signals.hasMetric && bullet.signals.hasOutcome) return 100 * credibilityFactor;
    if (bullet.signals.hasMetric || bullet.signals.hasOutcome) return 60 * credibilityFactor;
    return 25;
  });
  return safeRoundedPercentage(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function scoreOwnershipFromSignals(bullets: BulletSignalResult[]) {
  if (bullets.length === 0) return Number.NaN;
  const ownershipHits = bullets.reduce((sum, bullet) => {
    if (!bullet.signals.hasOwnership) return sum;
    return sum + (bullet.signals.ownershipCredibility === "low" ? 0.5 : 1);
  }, 0);
  return safeRoundedPercentage((ownershipHits / bullets.length) * 100);
}

function hasGrammarIssue(value: string) {
  return /^(implemented|developed|built|led|collaborated|assisted in|contributed to)\s+(developing|building|collaborating|leading|implementing|assisting in|contributing to)\b/i.test(value)
    || /^(led)\s+(collaborated)\b/i.test(value);
}

function scoreStructureFromSignals(bullets: BulletSignalResult[], sections: Record<SectionKey, number>) {
  if (bullets.length === 0) return safeRoundedPercentage(computeSectionScore(sections));
  const cleanBullets = bullets.filter((bullet) => {
    const text = bullet.finalBullet.trim();
    return text.length >= 12 && !hasGrammarIssue(text);
  }).length;
  const consistentBullets = bullets.filter((bullet) => /^[A-Z][^.]+(?:\.)?$/.test(bullet.finalBullet.trim())).length;
  const clarityScore = cleanBullets / bullets.length;
  const consistencyScore = consistentBullets / bullets.length;
  const sectionScore = computeSectionScore(sections) / 100;
  return safeRoundedPercentage(((clarityScore * 0.45) + (consistencyScore * 0.25) + (sectionScore * 0.3)) * 100);
}

function buildSignalDebug(bullets: BulletSignalResult[]) {
  const suspiciousMetrics = bullets.filter((bullet) => bullet.signals.metricCredibility === "low").map((bullet) => bullet.finalBullet);
  const exaggeratedOwnership = bullets.filter((bullet) => bullet.signals.ownershipCredibility === "low").map((bullet) => bullet.finalBullet);
  return {
    totalBullets: bullets.length,
    bulletsWithMetrics: bullets.filter((bullet) => bullet.signals.hasMetric).length,
    bulletsWithOwnership: bullets.filter((bullet) => bullet.signals.hasOwnership).length,
    bulletsWithOutcome: bullets.filter((bullet) => bullet.signals.hasOutcome).length,
    suspiciousMetrics,
    exaggeratedOwnership,
  };
}

function computeSignalDensity(bullets: BulletSignalResult[], debug: ReturnType<typeof buildSignalDebug>) {
  if (debug.totalBullets === 0) {
    return { weightedSignalDensity: 0, densityLabel: "Low" as const };
  }

  const totalSignalQuality = bullets.reduce((sum, bullet) => sum + bullet.signals.signalQuality, 0);
  const weightedSignalDensity = totalSignalQuality / (debug.totalBullets * 3);

  return {
    weightedSignalDensity: clamp(Number(weightedSignalDensity.toFixed(2)), 0, 1),
    densityLabel: weightedSignalDensity >= 0.7 ? "High" as const : weightedSignalDensity >= 0.4 ? "Medium" as const : "Low" as const,
  };
}

function buildDiagnosticBreakdown(bullets: BulletSignalResult[], debug: ReturnType<typeof buildSignalDebug>) {
  const total = Math.max(debug.totalBullets, 1);
  const impactIssueLines: string[] = [];
  const ownershipIssueLines: string[] = [];
  const bulletsWithImpactSignals = bullets.filter((bullet) => bullet.signals.hasMetric || bullet.signals.hasOutcome).length;

  const bulletsMissingImpact = total - bulletsWithImpactSignals;
  if (debug.totalBullets > 0) {
    impactIssueLines.push(`${bulletsMissingImpact}/${debug.totalBullets} bullets lack measurable outcomes`);
    impactIssueLines.push(`Only ${debug.bulletsWithMetrics} bullets contain metrics`);

    const bulletsWithoutOwnership = debug.totalBullets - debug.bulletsWithOwnership;
    ownershipIssueLines.push(`${Math.round((bulletsWithoutOwnership / total) * 100)}% bullets lack clear ownership verbs`);
  }

  return {
    impactIssues: impactIssueLines,
    ownershipIssues: ownershipIssueLines,
  };
}

function computeSectionScore(sections: Record<SectionKey, number>) {
  return Math.round((sections.skills + sections.experience + sections.projects + sections.education + sections.contact) / 5);
}

function determineRoleLevel(jobDescription: string) {
  const normalized = normalizeText(jobDescription);
  if (/\bintern(ship)?\b|fresher|graduate|campus/i.test(normalized)) return "intern" as const;
  if (/\b0[- ]?1 years?\b|\b1[- ]?2 years?\b|junior|entry[- ]level/i.test(normalized)) return "entry" as const;
  return "experienced" as const;
}

function scoreCoverage(matched: string[], missing: string[]) {
  const total = matched.length + missing.length;
  if (total === 0) return 0;
  return Math.round((matched.length / total) * 100);
}

function computeImpactDiagnostics(resumeText: string) {
  const normalized = normalizeText(resumeText);
  const diagnostics: string[] = [];
  if (!/\b\d+(?:\.\d+)?%/.test(normalized)) diagnostics.push("No % improvements");
  if (!/\b(users?|requests?|records?|traffic|scale|volume|throughput)\b/.test(normalized)) diagnostics.push("No scale indicators");
  if (!/\b(latency|performance|speed|load time|response time|throughput|ms)\b/.test(normalized)) diagnostics.push("No performance metrics");
  return diagnostics;
}

function computeImpactScoreFromResume(resumeText: string) {
  const normalized = normalizeText(resumeText);
  const percentMetrics = (normalized.match(/\b\d+(?:\.\d+)?%/g) || []).length;
  const scaleMetrics = (normalized.match(/\b\d+(?:\.\d+)?(?:\+)?\s*(?:users?|requests?|records?|clients?|features?)\b/g) || []).length;
  const performanceMetrics = (normalized.match(/\b(?:latency|performance|speed|load time|response time|throughput|ms)\b/g) || []).length;
  return clamp((percentMetrics * 25) + (scaleMetrics * 20) + (performanceMetrics * 20), 20, 100);
}

function computeOwnershipScore(resumeText: string, jobDescription: string) {
  const normalized = normalizeText(resumeText);
  const ownershipHits = (normalized.match(/\b(built|implemented|designed|owned|delivered|shipped|launched|developed)\b/g) || []).length;
  const jdNeedsOwnership = /\bownership|own|independently|deliver|ship|execution\b/i.test(jobDescription);
  const base = ownershipHits * 12;
  return clamp(jdNeedsOwnership ? base + 10 : base, 15, 100);
}

function detectExplicitMissingSignals(jobDescription: string, resumeText: string) {
  const jd = normalizeText(jobDescription);
  const resume = normalizeText(resumeText);
  const missing: string[] = [];

  if (/\btypescript\b/.test(jd) && !/\btypescript\b/.test(resume)) missing.push("TypeScript");
  if (!/\b(built|implemented|designed|owned|developed)\b/.test(resume)) missing.push("Ownership verbs");
  if (!/\b(shipped|delivered|launched)\b/.test(resume)) missing.push("Execution signals");

  return missing;
}

function detectWeakBullets(resumeText: string) {
  const lines = normalizeWhitespace(resumeText)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => /^[•*-]/.test(line) || /built|developed|designed|implemented|worked on|helped/i.test(line));

  return lines.filter((line) => {
    const normalized = normalizeText(line);
    const hasNumbers = /\b\d/.test(normalized);
    const hasOwnership = /\b(built|implemented|designed|owned|developed|led|shipped|delivered)\b/.test(normalized);
    const hasOutcome = /\b(improved|reduced|increased|enabled|result|impact|outcome)\b/.test(normalized);
    return !hasNumbers || !hasOwnership || !hasOutcome;
  }).slice(0, 6);
}

function buildSuggestions(data: {
  missingKeywords: string[];
  missingPhrases: string[];
  sections: Record<SectionKey, number>;
}) {
  const suggestions: string[] = [];

  if (data.missingKeywords.length > 0) {
    suggestions.push(`Add job-specific terms such as ${data.missingKeywords.slice(0, 4).join(", ")} where they truthfully reflect your work.`);
  }
  if (data.missingPhrases.length > 0) {
    suggestions.push(`Strengthen alignment around ${data.missingPhrases.slice(0, 3).join(", ")} with one concrete project or internship bullet.`);
  }
  if (data.sections.projects === 0) {
    suggestions.push("Add a dedicated Projects section with tools, outcomes, and deployment details.");
  }

  return suggestions.slice(0, 4);
}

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

  console.debug("[ATS] confidence inputs:", {
    completenessRatio,
    metricEvidence,
    parsingConfidence,
    validDataExists,
    overall: breakdown.overall,
    confidence,
    confidenceLabel,
    verdict,
  });

  return {
    confidence,
    confidenceLabel,
    verdict,
    strengths: strengths.slice(0, 3),
    risks: risks.slice(0, 3),
  };
}

export function analyzeResumeText(resumeText: string, jobDescription: string): AtsAnalysisResult {
  const cleanResume = normalizeWhitespace(resumeText);
  const cleanJobDescription = normalizeWhitespace(jobDescription);

  if (!cleanResume || !cleanJobDescription) {
    throw new Error("Resume text and job description are required for analysis.");
  }

  const parsedJobDescription = parseJobDescription(cleanJobDescription);
  const { keywords, phrases, parsingStatus } = parsedJobDescription;
  const roleLevel = determineRoleLevel(cleanJobDescription);
  const structuredBullets = extractStructuredBulletSignals(cleanResume);
  const rewrittenBulletText = buildRewrittenBulletText(structuredBullets);

  const normalizedResume = normalizeText(rewrittenBulletText);
  const resumeAliases = buildResumeAliasSet(rewrittenBulletText);
  const resumeCanonicals = buildResumeCanonicalSet(rewrittenBulletText);
  const resumeTokenList = contentTokens(rewrittenBulletText).map((item) => item.lemma);
  const jdTokenList = contentTokens(cleanJobDescription).map((item) => item.lemma);
  const resumeTokenLemmas = new Set(resumeTokenList);

  const matchedKeywordItems = keywords.filter((keyword) => (
    resumeCanonicals.has(keyword.lemma)
    || resumeTokenLemmas.has(keyword.lemma)
    || resumeAliases.has(keyword.lemma)
    || normalizedResume.includes(keyword.lemma.replace(/js$/, " js"))
  ));
  const matchedKeywords = matchedKeywordItems.map((keyword) => normalizeDisplayLabel(keyword.surface));
  const missingKeywords = keywords
    .filter((keyword) => !matchedKeywordItems.some((item) => item.lemma === keyword.lemma))
    .map((keyword) => normalizeDisplayLabel(keyword.surface));

  const matchedPhraseItems = phrases.filter((phrase) => {
      if (normalizedResume.includes(phrase.lemma)) return true;
      if (phrase.lemma === "ai ml integration") return resumeCanonicals.has("ai") && (normalizedResume.includes("integration") || normalizedResume.includes("ai-powered"));
      if (phrase.lemma === "rest apis") return resumeCanonicals.has("restapis");
      if (phrase.lemma === "full stack developer") return resumeCanonicals.has("fullstack") && normalizedResume.includes("developer");
      if (phrase.lemma === "react node js") return resumeCanonicals.has("react") && resumeCanonicals.has("nodejs");
      return false;
    });
  const matchedPhrases = matchedPhraseItems
    .map((phrase) => normalizeDisplayLabel(phrase.surface));
  const missingPhrases = phrases
    .filter((phrase) => !matchedPhraseItems.some((item) => item.lemma === phrase.lemma))
    .map((phrase) => normalizeDisplayLabel(phrase.surface));

  const keywordScore = keywords.length > 0 ? safeRoundedPercentage((matchedKeywords.length / keywords.length) * 100) : 0;
  const phraseScore = phrases.length > 0 ? safeRoundedPercentage((matchedPhrases.length / phrases.length) * 100) : 0;
  const semanticScore = safeRoundedPercentage(computeSemanticScore(rewrittenBulletText || cleanResume, cleanJobDescription));
  const sections = detectSections(cleanResume);
  const signalDebug = buildSignalDebug(structuredBullets);
  const { weightedSignalDensity, densityLabel } = computeSignalDensity(structuredBullets, signalDebug);
  const diagnosticBreakdown = buildDiagnosticBreakdown(structuredBullets, signalDebug);
  const structuredSkills = detectStructuredSkills(structuredBullets);
  const structuredConcepts = detectStructuredConcepts(structuredBullets);
  const sectionScore = safeRoundedPercentage(scoreStructureFromSignals(structuredBullets, sections));
  const skillKeywords = keywords.filter((item) => isMeaningfulLemma(item.lemma) && Object.keys(SKILL_ALIASES).includes(item.lemma));
  const conceptKeywords = keywords.filter((item) => !skillKeywords.some((skill) => skill.lemma === item.lemma));
  const matchedSkillKeywords = skillKeywords.filter((item) => structuredSkills.has(item.lemma));
  const matchedConceptKeywords = conceptKeywords.filter((item) => structuredConcepts.has(item.lemma));
  const skillMatchScore = safeRoundedPercentage(scoreCoverage(
    matchedSkillKeywords.map((item) => item.surface),
    skillKeywords.filter((item) => !matchedSkillKeywords.some((match) => match.lemma === item.lemma)).map((item) => item.surface),
  ) || keywordScore);
  const conceptMatchScore = safeRoundedPercentage((scoreCoverage(
    matchedConceptKeywords.map((item) => item.surface).concat(matchedPhrases),
    conceptKeywords.filter((item) => !matchedConceptKeywords.some((match) => match.lemma === item.lemma)).map((item) => item.surface).concat(missingPhrases),
  ) * 0.5) + (semanticScore * 0.5));
  const impactScore = scoreImpactFromSignals(structuredBullets);
  const ownershipScore = scoreOwnershipFromSignals(structuredBullets);
  const weights = roleLevel === "intern"
    ? { skill: 0.3, concept: 0.25, impact: 0.2, structure: 0.15, ownership: 0.1 }
    : roleLevel === "entry"
      ? { skill: 0.28, concept: 0.24, impact: 0.22, structure: 0.14, ownership: 0.12 }
      : { skill: 0.24, concept: 0.22, impact: 0.24, structure: 0.12, ownership: 0.18 };

  const scoreInputs = {
    bulletsReceived: structuredBullets.length,
    signalsExtracted: signalDebug.bulletsWithMetrics + signalDebug.bulletsWithOwnership + signalDebug.bulletsWithOutcome,
    resumeTokenCount: resumeTokenList.length,
    jdTokenCount: jdTokenList.length,
    skillMatchScore,
    conceptMatchScore,
    impactScore,
    structureScore: sectionScore,
    ownershipScore,
    weights,
  };
  let score = weightedNormalizedScore([
    { label: "skillMatchScore", value: skillMatchScore, weight: weights.skill },
    { label: "conceptMatchScore", value: conceptMatchScore, weight: weights.concept },
    { label: "impactScore", value: impactScore, weight: weights.impact },
    { label: "structureScore", value: sectionScore, weight: weights.structure },
    { label: "ownershipScore", value: ownershipScore, weight: weights.ownership },
  ], 0);
  if (skillMatchScore >= 80 && conceptMatchScore >= 80) {
    score = Math.max(score, 60);
  }
  let scoreStatus: "valid" | "low_signal" | "pipeline_error" = "valid";
  let scoreReason = "";

  if (structuredBullets.length > 0 && jdTokenList.length > 0 && score <= 0) {
    console.warn("ATS_PIPELINE_BROKEN", {
      bulletsReceived: structuredBullets.length,
      resumeTokenCount: resumeTokenList.length,
      jdTokenCount: jdTokenList.length,
      scoreInputs,
    });
    scoreStatus = "pipeline_error";
    scoreReason = "signal extraction failure";
    score = Math.max(safeRoundedPercentage(40), safeRoundedPercentage(semanticScore || 40));
  }
  if (Number.isNaN(score)) {
    console.error("ATS calculation failed", scoreInputs);
    scoreStatus = "pipeline_error";
    scoreReason = "invalid aggregated score";
    score = Math.max(40, safeRoundedPercentage(semanticScore || 40));
  }
  if (scoreStatus !== "pipeline_error" && structuredBullets.length > 0 && weightedSignalDensity < 0.4) {
    scoreStatus = "low_signal";
    scoreReason = "Impact and ownership evidence are sparse or not credible enough across rewritten bullets";
  }
  const impactDiagnostics = computeImpactDiagnostics(cleanResume);
  const explicitMissingSignals = detectExplicitMissingSignals(cleanJobDescription, cleanResume);
  const weakBullets = detectWeakBullets(cleanResume);

  console.log("ATS token debug", {
    resumeTokens: resumeTokenList,
    jdTokens: jdTokenList,
  });
  console.log("ATS pipeline counts", {
    bulletsReceived: structuredBullets.length,
    signalsExtracted: signalDebug.bulletsWithMetrics + signalDebug.bulletsWithOwnership + signalDebug.bulletsWithOutcome,
    resumeTokenCount: resumeTokenList.length,
    jdTokenCount: jdTokenList.length,
    weightedSignalDensity,
    densityLabel,
  });
  console.log("ATS score components", {
    skillMatchScore,
    conceptMatchScore,
    impactScore,
    structureScore: sectionScore,
    ownershipScore,
  });
  console.log("ATS signal debug", signalDebug);
  if (signalDebug.suspiciousMetrics.length > 0) {
    console.warn("ATS suspicious metrics", signalDebug.suspiciousMetrics);
  }
  if (signalDebug.exaggeratedOwnership.length > 0) {
    console.warn("ATS exaggerated ownership", signalDebug.exaggeratedOwnership);
  }
  if (
    skillMatchScore === 0
    && conceptMatchScore === 0
    && impactScore === 0
    && sectionScore === 0
    && ownershipScore === 0
  ) {
    console.warn("ATS debug: all scoring components resolved to 0; likely upstream parsing or rewrite issue");
  }
  if (score === 0 && structuredBullets.length > 0) {
    console.error("signal extraction failure");
  }
  if (structuredBullets.length > 0 && resumeTokenList.length > 0 && score <= 0) {
    console.warn("ATS_PIPELINE_BROKEN");
  }
  if (
    [skillMatchScore, conceptMatchScore, impactScore, sectionScore, ownershipScore]
      .some((value) => typeof value === "undefined")
  ) {
    console.warn("ATS debug: one or more scoring components are undefined; likely mapping issue");
  }

  console.debug("[ATS] extracted keywords:", keywords.map((item) => item.surface));
  console.debug("[ATS] extracted phrases:", phrases.map((item) => item.surface));
  console.debug("[ATS] matched keywords:", matchedKeywords);
  console.debug("[ATS] section detection:", sections);
  console.debug("[ATS] score breakdown:", { skillMatchScore, conceptMatchScore, impactScore, ownershipScore, sectionScore, finalScore: score });
  console.debug("[ATS] resume length:", cleanResume.length, "jd length:", cleanJobDescription.length);

  return {
    score: safeRoundedPercentage(score || 40),
    keywordScore: safeRoundedPercentage(keywordScore),
    phraseScore: safeRoundedPercentage(phraseScore),
    semanticScore: safeRoundedPercentage(semanticScore),
    sectionScore: safeRoundedPercentage(sectionScore),
    skillMatchScore: safeRoundedPercentage(skillMatchScore),
    conceptMatchScore: safeRoundedPercentage(conceptMatchScore),
    impactScore: safeRoundedPercentage(impactScore),
    ownershipScore: safeRoundedPercentage(ownershipScore),
    roleLevel,
    parsingStatus,
    matchedKeywords,
    missingKeywords,
    missingSignals: unique([...explicitMissingSignals, ...missingKeywords, ...missingPhrases]).slice(0, 12),
    matchedPhrases,
    missingPhrases,
    impactDiagnostics,
    weakBullets,
    signalDensity: weightedSignalDensity,
    densityLabel,
    debug: signalDebug,
    diagnosticBreakdown,
    signalConfidence: {
      level: scoreStatus === "pipeline_error"
        ? "low"
        : structuredBullets.length === 0 || signalDebug.totalBullets === 0
        ? "low"
        : weightedSignalDensity >= 0.7
          ? "high"
          : weightedSignalDensity >= 0.4
            ? "medium"
            : "low",
      reason: scoreStatus === "pipeline_error"
        ? "The ATS pipeline fell back because valid bullets/tokens produced an invalid score"
        : structuredBullets.length === 0
        ? "No valid signals extracted from rewritten bullets"
        : scoreStatus === "low_signal"
          ? "Scoring is valid, but the rewritten bullets do not carry enough impact and ownership signals yet"
          : "Structured bullet signals were extracted successfully",
    },
    scoreStatus,
    scoreReason,
    sections,
    keywordCoverage: keywordScore,
    phraseCoverage: phraseScore,
    sectionScores: sections,
    suggestions: [
      ...buildSuggestions({ missingKeywords, missingPhrases, sections }),
      ...impactDiagnostics.map((item) => `Add impact evidence: ${item.toLowerCase()}.`),
      ...explicitMissingSignals.map((item) => `Add truthful evidence for ${item}.`),
    ].slice(0, 6),
    totalKeywords: keywords.length,
    matchedKeywordCount: matchedKeywords.length,
  };
}
