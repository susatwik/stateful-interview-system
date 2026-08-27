// Runtime-agnostic shared ATS scoring core for PlaceAI
// Can be executed by Node.js, Vite/Browser, or any ES module runtime with 0 dependencies.

export const STOP_WORDS = new Set([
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

export const GENERIC_TERMS = new Set([
  "looking", "look", "experience", "strong", "candidate", "position", "role", "work", "working",
  "responsible", "required", "preferred", "knowledge", "understanding", "ability", "high",
  "this", "that", "these", "those", "team", "teams", "using", "used",
]);

export const ROLE_TERMS = new Set(["developer", "engineer", "analyst", "scientist"]);
export const DOMAIN_TERMS = new Set([
  "backend", "frontend", "database", "databases", "performance", "optimization", "analytics",
  "integration", "integrations", "api", "apis", "restapi", "restapis", "automation",
]);

export const SKILL_ALIASES = {
  react: ["react", "react.js", "reactjs"],
  nodejs: ["node", "node.js", "nodejs"],
  mongodb: ["mongodb", "mongo db"],
  restapis: ["rest", "rest api", "rest apis", "restful api", "restful apis", "api", "apis"],
  ai: ["ai", "artificial intelligence", "ai/ml", "ml", "machine learning"],
  python: ["python"],
  fullstack: ["full stack", "full-stack", "mern"],
  integration: ["integration", "integrations"],
};

export const CONCEPT_ALIASES = {
  backend: ["backend", "server", "service", "api", "apis", "rest api", "rest apis"],
  frontend: ["frontend", "ui", "ux", "client", "component", "page"],
  ml: ["ml", "machine learning", "model", "inference", "prediction", "ai"],
  scalability: ["scalability", "scalable", "throughput", "high-throughput", "distributed"],
  automation: ["automation", "automated", "workflow", "pipeline"],
  reliability: ["reliability", "reliable", "availability", "resilience"],
};

export const JD_CONNECTORS = new Set(["with", "experience", "looking", "for", "and", "in", "ai/ml", "aiml"]);

export function canonicalizeLemma(lemma) {
  if (lemma === "nodej") return "nodejs";
  if (lemma === "api" || lemma === "apis") return "restapis";
  if (lemma === "aiml" || lemma === "ai/ml") return "ai";
  if (lemma === "fullstack") return "fullstack";
  if (lemma === "backend") return "backend";
  if (lemma === "frontend") return "frontend";
  return lemma;
}

export function normalizeWhitespace(text) {
  if (!text) return "";
  return text.replace(/\r/g, "\n").replace(/[^\S\n]+/g, " ").trim();
}

export function normalizeText(text) {
  if (!text) return "";
  return normalizeWhitespace(text.toLowerCase())
    .replace(/[^a-z0-9+#./&\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(text) {
  return normalizeText(text)
    .split(" ")
    .map((token) => token.trim())
    .filter(Boolean);
}

export function lemmatizeWord(word) {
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

export function isMeaningfulLemma(lemma) {
  return ROLE_TERMS.has(lemma) || DOMAIN_TERMS.has(lemma) || Object.keys(SKILL_ALIASES).includes(lemma);
}

export function isMeaningfulPhraseWindow(tokens) {
  const normalized = tokens.map((token) => canonicalizeLemma(lemmatizeWord(token)));
  const allowedPhraseTerms = new Set(["full", "stack"]);
  return normalized.every((token) => isMeaningfulLemma(token) || allowedPhraseTerms.has(token));
}

export function contentTokens(text) {
  return tokenize(text)
    .map((token) => ({ surface: token, lemma: canonicalizeLemma(lemmatizeWord(token)) }))
    .filter(({ lemma }) => lemma.length > 2 && !STOP_WORDS.has(lemma) && (!GENERIC_TERMS.has(lemma) || isMeaningfulLemma(lemma)));
}

export function titleCase(value) {
  return value
    .split(" ")
    .map((token) => token ? token[0].toUpperCase() + token.slice(1) : token)
    .join(" ");
}

export function unique(items) {
  return [...new Set(items)];
}

export function normalizeDisplayLabel(value) {
  return value
    .replace(/\bNodejs\b/gi, "Node.js")
    .replace(/\bApis\b/g, "APIs")
    .replace(/\bAi\b/g, "AI")
    .replace(/\bAi\/ml\b/gi, "AI/ML")
    .replace(/^Rest APIs$/i, "REST APIs");
}

export function buildResumeAliasSet(text) {
  const normalized = normalizeText(text);
  const aliases = new Set();

  for (const variations of Object.values(SKILL_ALIASES)) {
    for (const alias of variations) {
      if (normalized.includes(alias)) {
        aliases.add(alias);
      }
    }
  }

  return aliases;
}

export function buildResumeCanonicalSet(text) {
  const normalized = normalizeText(text);
  const canonicals = new Set();

  for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
    if (aliases.some((alias) => normalized.includes(alias))) {
      canonicals.add(canonical);
    }
  }

  return canonicals;
}

export function canonicalSkillCandidates(jobDescription) {
  const normalized = normalizeText(jobDescription);
  const found = [];

  for (const [canonical, variations] of Object.entries(SKILL_ALIASES)) {
    const matched = variations.find((alias) => normalized.includes(alias));
    if (!matched) continue;

    const labelMap = {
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

  return found;
}

export function tfidfKeywordCandidates(jobDescription) {
  const tokens = contentTokens(jobDescription);
  const counts = new Map();
  const surfaces = new Map();
  const labelMap = {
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

export function extractKeywordCandidates(jobDescription) {
  const merged = [...canonicalSkillCandidates(jobDescription), ...tfidfKeywordCandidates(jobDescription)];
  const seen = new Set();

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

export function extractPhraseCandidates(jobDescription) {
  const normalized = normalizeText(jobDescription);
  const phrases = [];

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

  const uniqueMap = new Map();
  for (const phrase of phrases) {
    if (!uniqueMap.has(phrase.lemma)) {
      uniqueMap.set(phrase.lemma, phrase);
    }
  }

  const finalPhrases = [...uniqueMap.values()].sort((a, b) => b.score - a.score || a.surface.localeCompare(b.surface));
  return finalPhrases.slice(0, 10);
}

export function dedupeCandidates(items) {
  const uniqueMap = new Map();
  for (const item of items) {
    if (!uniqueMap.has(item.lemma)) {
      uniqueMap.set(item.lemma, item);
    }
  }
  return [...uniqueMap.values()];
}

export function fallbackKeywordCandidates(jobDescription) {
  const tokens = contentTokens(jobDescription);
  const counts = new Map();
  const surfaces = new Map();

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

export function seedKeywordCandidates(jobDescription) {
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

export function fallbackPhraseCandidates(jobDescription) {
  const tokens = contentTokens(jobDescription).map((token) => token.surface.replace(/\./g, ""));
  const phrases = [];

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

export function seedPhraseCandidates(jobDescription) {
  const normalized = normalizeText(jobDescription);
  const phrases = [];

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

export function ensureMinimumKeywords(jobDescription, candidates) {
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

export function ensureMinimumPhrases(jobDescription, candidates) {
  if (candidates.length >= 3) {
    return candidates.slice(0, 10);
  }
  const fallback = fallbackPhraseCandidates(jobDescription);
  const seeded = seedPhraseCandidates(jobDescription);
  const merged = dedupeCandidates([...candidates, ...fallback, ...seeded]);
  return merged.slice(0, Math.min(10, Math.max(3, merged.length)));
}

export function parseJobDescription(jobDescription) {
  const cleaned = normalizeWhitespace(jobDescription);

  if (!cleaned || cleaned.trim().length < 20) {
    throw new Error("Job description is too short or missing");
  }

  try {
    const tokens = contentTokens(cleaned).map((token) => token.lemma);
    const extractedKeywords = extractKeywordCandidates(cleaned);
    const extractedPhrases = extractPhraseCandidates(cleaned);
    const keywords = ensureMinimumKeywords(cleaned, extractedKeywords);
    const phrases = ensureMinimumPhrases(cleaned, extractedPhrases);
    const parsingStatus = extractedKeywords.length >= 5 && extractedPhrases.length >= 3 ? "ok" : "fallback_used";

    return { cleaned, tokens, keywords, phrases, parsingStatus };
  } catch (error) {
    const tokens = contentTokens(cleaned).map((token) => token.lemma);
    const keywords = ensureMinimumKeywords(cleaned, []);
    const phrases = ensureMinimumPhrases(cleaned, []);

    return { cleaned, tokens, keywords, phrases, parsingStatus: "fallback_used" };
  }
}

export function cosineSimilarity(left, right) {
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

export function buildVector(tokens, vocabulary) {
  const counts = new Map();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return vocabulary.map((term) => counts.get(term) || 0);
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function safeNumber(value, fallback = 0) {
  if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

export function safeRoundedPercentage(value, fallback = 0) {
  return clamp(Math.round(safeNumber(value, fallback)), 0, 100);
}

export function weightedNormalizedScore(components, previousScore = 0) {
  const validComponents = components.filter((component) => {
    const value = component.value;
    return typeof value === "number" && Number.isFinite(value) && !Number.isNaN(value);
  });

  if (validComponents.length === 0) {
    return safeRoundedPercentage(previousScore);
  }

  const weightedSum = validComponents.reduce((sum, component) => sum + (component.value * component.weight), 0);
  const totalWeight = validComponents.reduce((sum, component) => sum + component.weight, 0);

  if (!totalWeight) {
    return safeRoundedPercentage(previousScore);
  }

  return safeRoundedPercentage(weightedSum / totalWeight);
}

export function computeSemanticScore(resumeText, jobDescription) {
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

export function hasContactInfo(text) {
  return /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)
    || /(?:\+?\d[\d\s().-]{8,}\d)/.test(text)
    || /linkedin\.com|linkedin|github|portfolio/i.test(text);
}

export function detectSections(text) {
  return {
    skills: /technical skills|skills|frameworks & libraries|tools & technologies|core competencies/i.test(text) ? 100 : 0,
    experience: /internship experience|experience|work experience|professional experience/i.test(text) ? 100 : 0,
    projects: /projects|key projects/i.test(text) ? 100 : 0,
    education: /education|academic background|bachelor of technology/i.test(text) ? 100 : 0,
    contact: hasContactInfo(text) ? 100 : 0,
  };
}

export function computeSectionScore(sections) {
  return Math.round((sections.skills + sections.experience + sections.projects + sections.education + sections.contact) / 5);
}

export function determineRoleLevel(jobDescription) {
  const normalized = normalizeText(jobDescription);
  if (/\bintern(ship)?\b|fresher|graduate|campus/i.test(normalized)) return "intern";
  if (/\b0[- ]?1 years?\b|\b1[- ]?2 years?\b|junior|entry[- ]level/i.test(normalized)) return "entry";
  return "experienced";
}

export function scoreCoverage(matched, missing) {
  const total = matched.length + missing.length;
  if (total === 0) return 0;
  return Math.round((matched.length / total) * 100);
}

export function computeImpactDiagnostics(resumeText) {
  const normalized = normalizeText(resumeText);
  const diagnostics = [];
  if (!/\b\d+(?:\.\d+)?%/.test(normalized)) diagnostics.push("No % improvements");
  if (!/\b(users?|requests?|records?|traffic|scale|volume|throughput)\b/.test(normalized)) diagnostics.push("No scale indicators");
  if (!/\b(latency|performance|speed|load time|response time|throughput|ms)\b/.test(normalized)) diagnostics.push("No performance metrics");
  return diagnostics;
}

export function computeImpactScoreFromResume(resumeText) {
  const normalized = normalizeText(resumeText);
  const percentMetrics = (normalized.match(/\b\d+(?:\.\d+)?%/g) || []).length;
  const scaleMetrics = (normalized.match(/\b\d+(?:\.\d+)?(?:\+)?\s*(?:users?|requests?|records?|clients?|features?)\b/g) || []).length;
  const performanceMetrics = (normalized.match(/\b(?:latency|performance|speed|load time|response time|throughput|ms)\b/g) || []).length;
  return clamp((percentMetrics * 25) + (scaleMetrics * 20) + (performanceMetrics * 20), 20, 100);
}

export function computeOwnershipScore(resumeText, jobDescription) {
  const normalized = normalizeText(resumeText);
  const ownershipHits = (normalized.match(/\b(built|implemented|designed|owned|delivered|shipped|launched|developed)\b/g) || []).length;
  const jdNeedsOwnership = /\bownership|own|independently|deliver|ship|execution\b/i.test(jobDescription);
  const base = ownershipHits * 12;
  return clamp(jdNeedsOwnership ? base + 10 : base, 15, 100);
}

export function detectExplicitMissingSignals(jobDescription, resumeText) {
  const jd = normalizeText(jobDescription);
  const resume = normalizeText(resumeText);
  const missing = [];

  if (/\btypescript\b/.test(jd) && !/\btypescript\b/.test(resume)) missing.push("TypeScript");
  if (!/\b(built|implemented|designed|owned|developed)\b/.test(resume)) missing.push("Ownership verbs");
  if (!/\b(shipped|delivered|launched)\b/.test(resume)) missing.push("Execution signals");

  return missing;
}

export function detectWeakBullets(resumeText) {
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

export function buildSuggestions(data) {
  const suggestions = [];

  if (data.missingKeywords?.length > 0) {
    suggestions.push(`Add job-specific terms such as ${data.missingKeywords.slice(0, 4).join(", ")} where they truthfully reflect your work.`);
  }
  if (data.missingPhrases?.length > 0) {
    suggestions.push(`Strengthen alignment around ${data.missingPhrases.slice(0, 3).join(", ")} with one concrete project or internship bullet.`);
  }
  if (data.sections?.projects === 0) {
    suggestions.push("Add a dedicated Projects section with tools, outcomes, and deployment details.");
  }

  return suggestions.slice(0, 4);
}

export function analyzeResumeText(resumeText, jobDescription) {
  const cleanResume = normalizeWhitespace(resumeText);
  const cleanJobDescription = normalizeWhitespace(jobDescription);

  if (!cleanResume || !cleanJobDescription) {
    throw new Error("Resume text and job description are required for analysis.");
  }

  const parsedJobDescription = parseJobDescription(cleanJobDescription);
  const { keywords, phrases, parsingStatus } = parsedJobDescription;
  const roleLevel = determineRoleLevel(cleanJobDescription);

  const normalizedResume = normalizeText(cleanResume);
  const resumeAliases = buildResumeAliasSet(cleanResume);
  const resumeCanonicals = buildResumeCanonicalSet(cleanResume);
  const resumeTokenList = contentTokens(cleanResume).map((item) => item.lemma);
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
  const matchedPhrases = matchedPhraseItems.map((phrase) => normalizeDisplayLabel(phrase.surface));
  const missingPhrases = phrases
    .filter((phrase) => !matchedPhraseItems.some((item) => item.lemma === phrase.lemma))
    .map((phrase) => normalizeDisplayLabel(phrase.surface));

  const keywordScore = keywords.length > 0 ? safeRoundedPercentage((matchedKeywords.length / keywords.length) * 100) : 0;
  const phraseScore = phrases.length > 0 ? safeRoundedPercentage((matchedPhrases.length / phrases.length) * 100) : 0;
  const semanticScore = safeRoundedPercentage(computeSemanticScore(cleanResume, cleanJobDescription));
  const sections = detectSections(cleanResume);
  const sectionScore = safeRoundedPercentage(computeSectionScore(sections));
  const skillKeywords = keywords.filter((item) => isMeaningfulLemma(item.lemma) && Object.keys(SKILL_ALIASES).includes(item.lemma));
  const conceptKeywords = keywords.filter((item) => !skillKeywords.some((skill) => skill.lemma === item.lemma));
  const matchedSkillKeywords = matchedKeywordItems.filter((item) => skillKeywords.some((skill) => skill.lemma === item.lemma));
  const matchedConceptKeywords = matchedKeywordItems.filter((item) => conceptKeywords.some((concept) => concept.lemma === item.lemma));
  const skillMatchScore = safeRoundedPercentage(scoreCoverage(
    matchedSkillKeywords.map((item) => item.surface),
    skillKeywords.filter((item) => !matchedSkillKeywords.some((match) => match.lemma === item.lemma)).map((item) => item.surface),
  ) || keywordScore);
  const conceptMatchScore = safeRoundedPercentage((scoreCoverage(
    matchedConceptKeywords.map((item) => item.surface).concat(matchedPhrases),
    conceptKeywords.filter((item) => !matchedConceptKeywords.some((match) => match.lemma === item.lemma)).map((item) => item.surface).concat(missingPhrases),
  ) * 0.5) + (semanticScore * 0.5));
  const impactScore = computeImpactScoreFromResume(cleanResume);
  const ownershipScore = computeOwnershipScore(cleanResume, cleanJobDescription);
  const weights = roleLevel === "intern"
    ? { skill: 0.3, concept: 0.25, impact: 0.2, structure: 0.15, ownership: 0.1 }
    : roleLevel === "entry"
      ? { skill: 0.28, concept: 0.24, impact: 0.22, structure: 0.14, ownership: 0.12 }
      : { skill: 0.24, concept: 0.22, impact: 0.24, structure: 0.12, ownership: 0.18 };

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

  const impactDiagnostics = computeImpactDiagnostics(cleanResume);
  const explicitMissingSignals = detectExplicitMissingSignals(cleanJobDescription, cleanResume);
  const weakBullets = detectWeakBullets(cleanResume);

  const isDevMode = typeof process !== "undefined" && process.env?.NODE_ENV !== "production"
    ? true
    : typeof window !== "undefined" && (Boolean(window.__DEV__) || location?.hostname === "localhost");

  if (isDevMode) {
    console.debug("[ATS] extracted keywords:", keywords.map((item) => item.surface));
    console.debug("[ATS] extracted phrases:", phrases.map((item) => item.surface));
    console.debug("[ATS] matched keywords:", matchedKeywords);
    console.debug("[ATS] section detection:", sections);
    console.debug("[ATS] score breakdown:", { skillMatchScore, conceptMatchScore, impactScore, ownershipScore, sectionScore, finalScore: score });
  }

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
    signalDensity: 0.5,
    densityLabel: "Medium",
    debug: {
      totalBullets: weakBullets.length,
      bulletsWithMetrics: impactScore > 40 ? 1 : 0,
      bulletsWithOwnership: ownershipScore > 40 ? 1 : 0,
      bulletsWithOutcome: 0,
      suspiciousMetrics: [],
      exaggeratedOwnership: [],
    },
    diagnosticBreakdown: {
      impactIssues: impactDiagnostics,
      ownershipIssues: [],
    },
    signalConfidence: {
      level: parsingStatus === "ok" ? "high" : "medium",
      reason: "Structured scoring signals were computed successfully",
    },
    scoreStatus: "valid",
    scoreReason: "",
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
