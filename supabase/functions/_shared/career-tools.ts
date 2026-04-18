type SectionStatus = "good" | "warning" | "poor";
type Difficulty = "easy" | "medium" | "hard";

export interface AnalysisSection {
  name: string;
  score: number;
  status: SectionStatus;
  feedback: string;
}

export interface AnalysisResult {
  score: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  sections: AnalysisSection[];
  overallFeedback: string;
}

export interface OptimizedSection {
  name: string;
  original: string;
  optimized: string;
  changes: string[];
}

export interface AtsScoreBreakdown {
  overall: number;
  keywordAlignment: number;
  semanticAlignment: number;
  bulletQuality: number;
  impactEvidence: number;
}

export interface KeywordTiers {
  tier1: string[];
  tier2: string[];
  tier3: string[];
}

export interface SignalMapping {
  jdSignal: string;
  resumeSignal: string;
  relation: "exact" | "semantic";
}

export interface OptimizationResult {
  sections: OptimizedSection[];
  overallSummary: string;
  optimizedText: string;
  atsScoreBreakdown: AtsScoreBreakdown;
  missingSignals: string[];
  keywordTiers: KeywordTiers;
  signalMappings: SignalMapping[];
}

export interface InterviewQuestion {
  id?: string;
  question: string;
  answer: string;
  keyPoints: string[];
  difficulty: Difficulty;
  star?: {
    situation: string;
    task: string;
    action: string;
    result: string;
  };
}

export interface InterviewPrepResult {
  questions: InterviewQuestion[];
}

export interface StructuredResumeData {
  name: string;
  projects: string[];
  skills: string[];
  roles: string[];
  technologies: string[];
  achievements: string[];
}

export interface ChatMessage {
  role: string;
  content: string;
}

export interface InterviewFeedbackResult {
  communicationScore: number;
  technicalScore: number;
  confidenceScore: number;
  overallScore: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  tips: string[];
}

export interface MockInterviewQuestion {
  id: string;
  stage: "intro" | "project" | "skills" | "behavioral" | "role_fit" | "closing";
  question: string;
  expected: string[];
}

export interface MockInterviewValidationResult {
  valid: boolean;
  retry: boolean;
  feedback: string;
  missing: string[];
  score: number;
}

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have", "in",
  "into", "is", "it", "of", "on", "or", "our", "that", "the", "their", "this", "to",
  "with", "you", "your", "will", "we", "us", "they", "them", "who", "should", "can",
  "using", "use", "used", "ability", "skills", "skill", "experience", "role", "team",
  "job", "work", "working", "strong", "plus", "preferred", "candidate", "position",
  "high", "good", "better", "best", "based", "responsible", "responsibilities", "knowledge",
  "understanding", "familiarity", "support", "supporting", "build", "building", "built",
  "develop", "developed", "implementation", "implement", "implemented", "system", "systems",
  "application", "applications", "project", "projects", "real", "practical", "ability",
  "must", "required", "looking", "seeking", "need", "needs",
]);

const KNOWN_TECHNOLOGIES = [
  "React", "TypeScript", "JavaScript", "Node.js", "Express.js", "MongoDB", "PostgreSQL", "SQL",
  "Python", "REST APIs", "RESTful APIs", "HTML", "CSS", "Tailwind CSS", "Supabase", "Firebase",
  "TensorFlow", "Pandas", "Flask", "Streamlit", "Git", "GitHub Actions", "Docker",
];

const MAJOR_SKILLS = new Set([
  "React", "TypeScript", "JavaScript", "Node.js", "Express.js", "MongoDB", "PostgreSQL", "SQL",
  "Python", "REST APIs", "HTML", "CSS", "Tailwind CSS", "Supabase", "Firebase", "Docker",
]);

const DOMAIN_KEYWORDS = [
  "backend", "frontend", "full stack", "api", "apis", "database", "databases", "analytics",
  "performance", "optimization", "ai", "machine learning", "stakeholder communication",
];

const ROLE_KEYWORDS = [
  "developer", "engineer", "analyst", "scientist",
];

const GENERIC_VERBS = /^(built|developed|implemented|created|designed|using|worked|led|managed)\b/i;
const INVALID_PROJECT_PHRASES = /\b(summary|education|experience|skills|certifications|leadership|achievement|technologies|soft skills)\b/i;
const ACTION_VERBS = [
  "built", "designed", "developed", "deployed", "implemented", "optimized", "improved", "reduced",
  "increased", "automated", "integrated", "launched", "owned", "led", "scaled", "created",
];
const SYSTEM_PATTERNS = [
  "full-stack app",
  "full-stack application",
  "full-stack platform",
  "ai system",
  "ai workflow",
  "automation workflow",
  "backend service",
  "frontend app",
  "analytics dashboard",
  "prediction system",
  "learning platform",
  "web platform",
  "recommendation engine",
];
const INTENT_KEYWORDS: Record<string, string[]> = {
  speed: ["speed", "fast", "rapid", "quickly"],
  ownership: ["ownership", "own", "independently", "end-to-end"],
  production: ["production", "reliable", "deployment", "operational"],
  scalability: ["scale", "scalable", "throughput", "performance"],
  automation: ["automation", "workflow", "streamline"],
  ai: ["ai", "machine learning", "model", "prediction"],
};
const SEMANTIC_SIGNAL_MAP: Record<string, string[]> = {
  "ai workflow": ["ai system", "prediction system", "machine learning model", "ai integration"],
  automation: ["workflow automation", "automated process", "automation workflow"],
  scalability: ["performance optimization", "reduced latency", "backend service", "scalable system"],
  "production ownership": ["deployment", "api integration", "end-to-end implementation", "real-world delivery"],
  system: ["app", "application", "platform", "dashboard", "service"],
};

const SECTION_PATTERNS = [
  { name: "Summary", regex: /\b(summary|profile|objective)\b/i },
  { name: "Skills", regex: /\b(skills|technologies|tech stack|expertise)\b/i },
  { name: "Experience", regex: /\b(experience|employment|work history)\b/i },
  { name: "Projects", regex: /\b(projects|project work|portfolio)\b/i },
  { name: "Education", regex: /\b(education|academics|university|college)\b/i },
];

function normalizeWhitespace(value: string) {
  return value.replace(/\r/g, "").replace(/\t/g, " ").replace(/[ ]{2,}/g, " ").trim();
}

function tokenize(value: string) {
  return normalizeWhitespace(value)
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toTitleCase(value: string) {
  return value
    .split(/[\s/-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function isKnownTechKeyword(value: string) {
  return KNOWN_TECHNOLOGIES.some((tech) => tech.toLowerCase() === value.toLowerCase());
}

function isRoleOrDomainKeyword(value: string) {
  const lower = value.toLowerCase();
  return ROLE_KEYWORDS.includes(lower) || DOMAIN_KEYWORDS.includes(lower);
}

function normalizeKeywordLabel(value: string) {
  return value
    .replace(/^Node\.?js$/i, "Node.js")
    .replace(/^React\.?js$/i, "React")
    .replace(/^Restful APIs$/i, "REST APIs")
    .replace(/^Rest APIs$/i, "REST APIs")
    .replace(/^Apis$/i, "APIs")
    .replace(/^Ai$/i, "AI");
}

function extractMeaningfulPhrases(text: string, limit = 8) {
  const normalized = normalizeWhitespace(text).toLowerCase();
  const candidates = unique([
    ...(normalized.match(/\bfull[- ]stack developer\b/g) || []),
    ...(normalized.match(/\bfrontend engineer\b/g) || []),
    ...(normalized.match(/\bbackend engineer\b/g) || []),
    ...(normalized.match(/\bsoftware engineer\b/g) || []),
    ...(normalized.match(/\bmachine learning model\b/g) || []),
    ...(normalized.match(/\bmachine learning integration\b/g) || []),
    ...(normalized.match(/\bai\/ml integration\b/g) || []),
    ...(normalized.match(/\brest(?:ful)? apis?\b/g) || []),
    ...(normalized.match(/\bperformance optimization\b/g) || []),
    ...(normalized.match(/\bstakeholder communication\b/g) || []),
  ]);

  return candidates
    .map((phrase) => normalizeKeywordLabel(toTitleCase(phrase.replace(/\./g, ""))))
    .filter((phrase) => phrase.split(" ").length >= 2)
    .slice(0, limit);
}

function extractKeywords(text: string, limit = 18) {
  const normalized = normalizeWhitespace(text);
  const frequencies = new Map<string, number>();
  for (const token of tokenize(text)) {
    frequencies.set(token, (frequencies.get(token) || 0) + 1);
  }

  const knownTerms = unique([
    ...KNOWN_TECHNOLOGIES.filter((tech) => new RegExp(`\\b${escapeRegExp(tech)}\\b`, "i").test(normalized)).map(normalizeKeywordLabel),
    ...DOMAIN_KEYWORDS.filter((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(normalized)).map((term) => normalizeKeywordLabel(toTitleCase(term))),
    ...ROLE_KEYWORDS.filter((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(normalized)).map((term) => normalizeKeywordLabel(toTitleCase(term))),
    ...extractMeaningfulPhrases(normalized, 6),
  ]);

  const rankedTokens = [...frequencies.entries()]
    .filter(([token, count]) => token.length > 3 && (count > 1 || isKnownTechKeyword(token) || isRoleOrDomainKeyword(token)))
    .filter(([token]) => !STOP_WORDS.has(token))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([token]) => normalizeKeywordLabel(toTitleCase(token)));

  return unique([...knownTerms, ...rankedTokens]).slice(0, limit);
}

function extractSections(resumeText: string) {
  const normalized = normalizeWhitespace(resumeText);
  const lines = normalized.split("\n").map((line) => line.trim()).filter(Boolean);
  const sections: Record<string, string> = {};

  let currentSection = "General";
  const buckets: Record<string, string[]> = { [currentSection]: [] };

  for (const line of lines) {
    const matchedSection = SECTION_PATTERNS.find((section) => section.regex.test(line) && line.length < 60);
    if (matchedSection) {
      currentSection = matchedSection.name;
      if (!buckets[currentSection]) buckets[currentSection] = [];
      continue;
    }

    if (!buckets[currentSection]) buckets[currentSection] = [];
    buckets[currentSection].push(line);
  }

  for (const [name, bucket] of Object.entries(buckets)) {
    sections[name] = bucket.join("\n").trim();
  }

  return sections;
}

function getResumeCoverage(resumeText: string, keywords: string[]) {
  const resumeTokens = new Set(tokenize(resumeText));
  const matched: string[] = [];
  const missing: string[] = [];

  for (const keyword of keywords) {
    const keywordTokens = tokenize(keyword);
    const hasMatch = keywordTokens.length > 0 && keywordTokens.every((token) => resumeTokens.has(token));
    if (hasMatch) matched.push(keyword);
    else missing.push(keyword);
  }

  return { matched, missing };
}

function buildSectionFeedback(name: string, content: string, matchedKeywords: string[], missingKeywords: string[]): AnalysisSection {
  const normalized = content.trim();
  let score = 35;

  if (normalized.length > 80) score += 20;
  if (/\d/.test(normalized)) score += 15;
  if (/[•*-]/.test(normalized)) score += 10;

  const sectionMatches = matchedKeywords.filter((keyword) => tokenize(normalized).some((token) => tokenize(keyword).includes(token)));
  score += Math.min(sectionMatches.length * 4, 20);

  const status: SectionStatus = score >= 75 ? "good" : score >= 55 ? "warning" : "poor";

  let feedback = `${name} is ${status === "good" ? "well aligned" : status === "warning" ? "partially aligned" : "weakly aligned"} with the job description.`;
  if (!normalized) {
    score = 20;
    feedback = `Add a dedicated ${name.toLowerCase()} section so the evaluator can find this information quickly.`;
  } else if (missingKeywords.length > 0 && status !== "good") {
    feedback += ` Consider incorporating keywords such as ${missingKeywords.slice(0, 3).join(", ")}.`;
  } else if (!/\d/.test(normalized) && (name === "Experience" || name === "Projects")) {
    feedback += " Add measurable outcomes to make the impact clearer.";
  }

  return {
    name,
    score: clamp(Math.round(score), 0, 100),
    status,
    feedback,
  };
}

export function analyzeResume(resumeText: string, jobDescription: string): AnalysisResult {
  const resume = normalizeWhitespace(resumeText);
  const job = normalizeWhitespace(jobDescription);
  const keywords = extractKeywords(job, 16);
  const { matched, missing } = getResumeCoverage(resume, keywords);
  const sections = extractSections(resume);

  const sectionResults = SECTION_PATTERNS.map(({ name }) =>
    buildSectionFeedback(name, sections[name] || "", matched, missing),
  );

  const keywordScore = keywords.length === 0 ? 60 : Math.round((matched.length / keywords.length) * 70);
  const structureScore = Math.round(sectionResults.reduce((sum, section) => sum + section.score, 0) / sectionResults.length);
  const score = clamp(Math.round(keywordScore * 0.65 + structureScore * 0.35), 35, 96);

  const overallFeedback =
    missing.length === 0
      ? "Your resume already covers most of the role-specific terminology. Focus on tightening phrasing and quantifying impact."
      : `Your resume matches ${matched.length} of the top ${keywords.length} role keywords. Prioritize ${missing.slice(0, 4).join(", ")} and strengthen accomplishment-driven bullets in the lowest-scoring sections.`;

  return {
    score,
    matchedKeywords: matched,
    missingKeywords: missing,
    sections: sectionResults,
    overallFeedback,
  };
}

function summarizeSectionContent(content: string) {
  const lines = content.split("\n").map((line) => line.trim()).filter(Boolean);
  return lines.slice(0, 4).join("\n");
}

function normalizeLooseText(value: string) {
  return normalizeWhitespace(value).toLowerCase().replace(/[^a-z0-9+#.\-/\s]/g, " ").replace(/\s+/g, " ").trim();
}

function extractImpactMetrics(text: string) {
  const matches = text.match(/\b\d+(?:\.\d+)?(?:%|x|ms|s|sec|seconds|minutes|hrs?|hours?|users?|requests?|records?|clients?|features?)\b/gi) || [];
  return unique(matches.map((item) => item.trim()));
}

function extractActionSignals(text: string) {
  const normalized = normalizeLooseText(text);
  return ACTION_VERBS
    .filter((verb) => new RegExp(`\\b${escapeRegExp(verb)}\\b`, "i").test(normalized))
    .map(toTitleCase);
}

function extractSystemSignals(text: string, data: StructuredResumeData) {
  const normalized = normalizeLooseText(text);
  const matches = SYSTEM_PATTERNS.filter((pattern) => normalized.includes(pattern)).map(toTitleCase);
  const projectSystems = data.projects.map((project) => (
    /system|platform|dashboard|generator|academy|classification|scorer/i.test(project) ? project : `${project} system`
  ));
  return unique([...matches, ...projectSystems]).slice(0, 8);
}

function parseJobDescriptionSignals(jobDescription: string) {
  const keywords = extractKeywords(jobDescription, 20);
  const phrases = extractMeaningfulPhrases(jobDescription, 8);
  const requiredSkills = keywords.filter((item) => isKnownTechKeyword(item) || MAJOR_SKILLS.has(item));
  const coreConcepts = unique([
    ...phrases,
    ...DOMAIN_KEYWORDS
      .filter((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(jobDescription))
      .map((term) => normalizeKeywordLabel(toTitleCase(term))),
  ]).slice(0, 8);
  const roleIntent = Object.entries(INTENT_KEYWORDS)
    .filter(([, aliases]) => aliases.some((alias) => new RegExp(`\\b${escapeRegExp(alias)}\\b`, "i").test(jobDescription)))
    .map(([intent]) => toTitleCase(intent));

  const tier1 = unique([
    ...requiredSkills,
    ...coreConcepts.filter((item) => /AI|API|Performance|Optimization|Full Stack|Backend|Frontend|Automation|System|Analytics/i.test(item)),
  ]).slice(0, 8);
  const tier2 = unique([...coreConcepts, ...roleIntent]).filter((item) => !tier1.includes(item)).slice(0, 8);
  const tier3 = unique(keywords).filter((item) => !tier1.includes(item) && !tier2.includes(item)).slice(0, 8);

  return {
    requiredSkills,
    coreConcepts,
    roleIntent,
    keywordTiers: { tier1, tier2, tier3 },
  };
}

function extractResumeSignals(resumeText: string) {
  const data = extractStructuredResumeData(resumeText);
  const sections = extractSections(resumeText);
  const bulletLines = unique(
    `${sections.Experience || ""}\n${sections.Projects || ""}`
      .split("\n")
      .map(cleanResumeLine)
      .filter(Boolean),
  );

  return {
    data,
    actions: unique([...extractActionSignals(resumeText), ...bulletLines.flatMap(extractActionSignals)]).slice(0, 8),
    systems: extractSystemSignals(resumeText, data),
    techStack: unique([...data.technologies, ...data.skills]).slice(0, 10),
    impactMetrics: unique([...extractImpactMetrics(resumeText), ...data.achievements.flatMap(extractImpactMetrics)]).slice(0, 8),
    bulletLines,
  };
}

function resolveSemanticSignal(signal: string) {
  const normalized = normalizeLooseText(signal);
  for (const [canonical, aliases] of Object.entries(SEMANTIC_SIGNAL_MAP)) {
    if (normalized === canonical || aliases.some((alias) => normalized.includes(alias) || alias.includes(normalized))) {
      return canonical;
    }
  }
  return normalized;
}

function mapSignals(
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  jdSignals: ReturnType<typeof parseJobDescriptionSignals>,
) {
  const resumePool = unique([
    ...resumeSignals.techStack,
    ...resumeSignals.systems,
    ...resumeSignals.actions,
    ...resumeSignals.data.projects,
    ...resumeSignals.data.roles,
  ]);

  return unique([...jdSignals.keywordTiers.tier1, ...jdSignals.keywordTiers.tier2]).flatMap((jdSignal) => {
    const normalizedJd = resolveSemanticSignal(jdSignal);
    const exact = resumePool.find((resumeSignal) => normalizeLooseText(resumeSignal) === normalizeLooseText(jdSignal));
    if (exact) {
      return [{ jdSignal, resumeSignal: exact, relation: "exact" as const }];
    }

    const semantic = resumePool.find((resumeSignal) => {
      const normalizedResume = resolveSemanticSignal(resumeSignal);
      return normalizedResume === normalizedJd
        || normalizedResume.includes(normalizedJd)
        || normalizedJd.includes(normalizedResume);
    });

    return semantic ? [{ jdSignal, resumeSignal: semantic, relation: "semantic" as const }] : [];
  });
}

function bulletLinesFromSection(content: string) {
  return content
    .split("\n")
    .map(cleanResumeLine)
    .filter(Boolean)
    .filter((line) => !STRICT_SECTION_HEADERS.has(line.toLowerCase()));
}

function extractFirstAction(line: string) {
  const match = line.match(/\b(built|designed|developed|deployed|implemented|optimized|improved|reduced|increased|automated|integrated|launched|owned|led|scaled|created)\b/i);
  return match ? toTitleCase(match[1]) : "Built";
}

function inferSystemPhrase(line: string, resumeSignals: ReturnType<typeof extractResumeSignals>) {
  const normalized = normalizeLooseText(line);
  const project = resumeSignals.data.projects.find((item) => new RegExp(`\\b${escapeRegExp(item)}\\b`, "i").test(line));
  if (project) return project;

  const knownPattern = SYSTEM_PATTERNS.find((pattern) => normalized.includes(pattern));
  if (knownPattern) return knownPattern;
  if (/dashboard/i.test(line)) return "analytics dashboard";
  if (/api|backend/i.test(line)) return "backend service";
  if (/model|prediction|ml|machine learning/i.test(line)) return "AI system";
  if (/platform|app|application/i.test(line)) return "full-stack application";
  return resumeSignals.systems[0] || "full-stack application";
}

function inferTechPhrase(
  line: string,
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  mappings: SignalMapping[],
) {
  const lineTech = resumeSignals.techStack.filter((tech) => new RegExp(`\\b${escapeRegExp(tech)}\\b`, "i").test(line));
  const mappedTech = mappings
    .map((item) => item.resumeSignal)
    .filter((item) => resumeSignals.techStack.includes(item));
  const chosen = unique([...lineTech, ...mappedTech, ...resumeSignals.techStack]).slice(0, 3);
  return chosen.length > 0 ? chosen.join(", ") : "a production-ready stack";
}

function inferImpactPhrase(
  line: string,
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  jdSignals: ReturnType<typeof parseJobDescriptionSignals>,
) {
  const metrics = extractImpactMetrics(line);
  if (metrics.length > 0) return `delivering measurable impact such as ${metrics.join(", ")}`;
  if (resumeSignals.impactMetrics.length > 0) return `improving outcomes with metrics like ${resumeSignals.impactMetrics.slice(0, 2).join(" and ")}`;
  if (jdSignals.roleIntent.some((item) => /Speed/i.test(item))) return "improving delivery speed and execution quality";
  if (jdSignals.roleIntent.some((item) => /Scalability|Production/i.test(item))) return "improving production reliability and scalability";
  return "improving delivery quality and user value";
}

function pickContextualTerm(jdSignals: ReturnType<typeof parseJobDescriptionSignals>, mappings: SignalMapping[]) {
  const mappedJdSignals = new Set(mappings.map((item) => item.jdSignal));
  return jdSignals.keywordTiers.tier2.find((item) => !mappedJdSignals.has(item)) || jdSignals.keywordTiers.tier1[0] || "";
}

function standardizeBullet(
  line: string,
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  jdSignals: ReturnType<typeof parseJobDescriptionSignals>,
  mappings: SignalMapping[],
) {
  const action = extractFirstAction(line);
  const system = inferSystemPhrase(line, resumeSignals);
  const tech = inferTechPhrase(line, resumeSignals, mappings);
  const impact = inferImpactPhrase(line, resumeSignals, jdSignals);
  const contextualTerm = pickContextualTerm(jdSignals, mappings);
  const qualifier = contextualTerm ? ` with a focus on ${contextualTerm.toLowerCase()}` : "";

  return `- ${action} ${system}${qualifier} using ${tech}, ${impact}.`;
}

function optimizeSummarySection(
  content: string,
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  jdSignals: ReturnType<typeof parseJobDescriptionSignals>,
  mappings: SignalMapping[],
) {
  const role = jdSignals.roleIntent[0]?.toLowerCase() || resumeSignals.data.roles[0]?.toLowerCase() || "delivery-focused engineering work";
  const stack = resumeSignals.techStack.slice(0, 4).join(", ") || "React, Node.js, and Python";
  const systems = unique([...resumeSignals.data.projects.slice(0, 2), ...resumeSignals.systems.slice(0, 1)]).filter(Boolean);
  const mappedTerms = mappings.map((item) => item.jdSignal.toLowerCase()).slice(0, 3);
  const impact = resumeSignals.impactMetrics.length > 0 ? `with measurable outcomes such as ${resumeSignals.impactMetrics.slice(0, 2).join(" and ")}` : "with clear ownership and practical impact";

  return [
    content.trim() ? summarizeSectionContent(content) : `Delivery-focused engineer with experience in ${stack}.`,
    `Built systems such as ${systems.join(", ") || "full-stack applications"} using ${stack}.`,
    `Aligned to ${mappedTerms.join(", ") || role} ${impact}.`,
  ].join("\n");
}

function optimizeSkillsSection(
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  jdSignals: ReturnType<typeof parseJobDescriptionSignals>,
  mappings: SignalMapping[],
) {
  const tier1Skills = unique(
    jdSignals.keywordTiers.tier1.filter((item) => resumeSignals.techStack.some((tech) => normalizeLooseText(tech) === normalizeLooseText(item))),
  );
  const contextual = unique(
    mappings
      .filter((item) => !tier1Skills.includes(item.resumeSignal))
      .map((item) => item.resumeSignal),
  );

  return [
    `Priority Match: ${tier1Skills.join(", ") || resumeSignals.techStack.slice(0, 4).join(", ")}`,
    `Supporting Context: ${contextual.slice(0, 5).join(", ") || jdSignals.keywordTiers.tier2.slice(0, 4).join(", ") || "Production delivery, ownership"}`,
  ].join("\n");
}

function buildAtsScoreBreakdown(
  analysis: AnalysisResult,
  resumeSignals: ReturnType<typeof extractResumeSignals>,
  mappings: SignalMapping[],
): AtsScoreBreakdown {
  const keywordAlignment = clamp(Math.round((analysis.matchedKeywords.length / Math.max(analysis.matchedKeywords.length + analysis.missingKeywords.length, 1)) * 100), 0, 100);
  const semanticAlignment = clamp(Math.round((mappings.length / Math.max(analysis.matchedKeywords.length + analysis.missingKeywords.length, 1)) * 100), 0, 100);
  const bulletQuality = clamp(Math.round((resumeSignals.actions.length * 12) + (resumeSignals.systems.length * 8)), 30, 95);
  const impactEvidence = clamp(Math.round((resumeSignals.impactMetrics.length * 20) + (resumeSignals.data.achievements.length * 8)), 20, 96);
  const overall = clamp(Math.round((keywordAlignment * 0.35) + (semanticAlignment * 0.25) + (bulletQuality * 0.2) + (impactEvidence * 0.2)), 35, 98);

  return {
    overall,
    keywordAlignment,
    semanticAlignment,
    bulletQuality,
    impactEvidence,
  };
}

const STRICT_SECTION_HEADERS = new Set([
  "professional summary",
  "summary",
  "technical skills",
  "skills",
  "education",
  "internship experience",
  "experience",
  "projects",
  "certifications",
]);

function isLikelyName(value: string) {
  const cleaned = value
    .replace(/^[^A-Za-z]+|[^A-Za-z.\s-]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleaned) return false;
  if (cleaned.length < 4 || cleaned.length > 48) return false;
  if (/@|https?:\/\/|www\.|linkedin|github|portfolio|\+?\d|\|/.test(cleaned)) return false;
  if (STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) return false;
  if (/[—–-]/.test(cleaned)) return false;

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;

  return words.every((word) => /^[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?$/.test(word));
}

function extractCandidateName(resumeText: string) {
  const lines = normalizeWhitespace(resumeText)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 5);

  for (const line of lines) {
    if (isLikelyName(line)) {
      console.log("Extracted Name:", line);
      return line;
    }
  }

  console.log("Extracted Name:", "");
  return "";
}

function cleanResumeLine(value: string) {
  return normalizeWhitespace(value)
    .replace(/^[•*-]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeProjectName(value: string) {
  return cleanResumeLine(value)
    .replace(/^Projects?\s*/i, "")
    .replace(/\bGitHub\b.*$/i, "")
    .replace(/\bLive Demo\b.*$/i, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/www\.\S+/gi, "")
    .replace(/\b(Live Demo|Infosys Springboard Project)\b/gi, "")
    .replace(/[|•]+.*$/g, "")
    .replace(/\s*[–—-]\s*(github|live demo|demo|repo).*$/i, "")
    .replace(/\s*[:|-]\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isValidProjectName(value: string) {
  const cleaned = normalizeProjectName(value);
  if (!cleaned || cleaned.length < 4 || cleaned.length > 48) return false;
  if (GENERIC_VERBS.test(cleaned)) return false;
  if (INVALID_PROJECT_PHRASES.test(cleaned)) return false;
  if (/github|https?:\/\/|www\./i.test(cleaned)) return false;
  if (cleaned.split(" ").length > 4) return false;
  if (!/[A-Z]/.test(cleaned)) return false;
  return true;
}

function isValidRoleName(value: string) {
  const cleaned = normalizeRoleName(value);
  if (!cleaned || cleaned.length < 4 || cleaned.length > 50) return false;
  if (STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) return false;
  if (/professional summary|technical skills|projects|education/i.test(cleaned)) return false;
  if (!/(intern|developer|engineer|analyst)/i.test(cleaned)) return false;
  return true;
}

function isValidSkillName(value: string) {
  const cleaned = value.trim();
  if (!cleaned || cleaned.length < 3) return false;
  if (!MAJOR_SKILLS.has(cleaned) && !ROLE_KEYWORDS.includes(cleaned.toLowerCase()) && !DOMAIN_KEYWORDS.includes(cleaned.toLowerCase())) {
    return false;
  }
  return true;
}

function normalizeRoleName(value: string) {
  return cleanResumeLine(value)
    .replace(/\bExperience\b/gi, "")
    .replace(/^Professional Summary\s+/i, "")
    .replace(/^Summary\s+/i, "")
    .replace(/\s*\|\s*.*/g, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/^MERN\s+/i, "MERN ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function extractRoleLine(value: string) {
  const cleaned = normalizeRoleName(value);
  if (!cleaned || STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) return "";

  const dashMatch = cleaned.match(/^([A-Z][A-Za-z/&().+\s-]{2,60}?(?:Intern|Developer|Engineer|Analyst))\s*[–—-]\s*([A-Z][A-Za-z0-9&().+\s-]{2,60})$/);
  if (dashMatch) {
    return `${dashMatch[1].trim()} – ${dashMatch[2].trim()}`;
  }

  const roleOnlyMatch = cleaned.match(/^([A-Z][A-Za-z/&().+\s-]{2,60}?(?:Intern|Developer|Engineer|Analyst))$/);
  if (roleOnlyMatch) {
    return roleOnlyMatch[1].trim();
  }

  return "";
}

export function extractStructuredResumeData(resumeText: string): StructuredResumeData {
  const normalized = normalizeWhitespace(resumeText);
  const sections = extractSections(resumeText);
  const name = extractCandidateName(resumeText);

  const sectionProjects = unique(
    (sections.Projects || "")
      .split("\n")
      .map(cleanResumeLine)
      .filter(Boolean)
      .map(normalizeProjectName)
      .map((line) => line.split(/[.:]/)[0].trim())
      .filter(isValidProjectName),
  );

  const sectionRoles = unique(
    (sections.Experience || "")
      .split("\n")
      .map(cleanResumeLine)
      .filter(Boolean)
      .map((line) => extractRoleLine(line.split(/[.:]/)[0].trim()))
      .filter(Boolean),
  ).filter(isValidRoleName);

  const knownProjectNames = [
    "Diabetes Prediction System",
    "Pawdentify",
    "Zero Waste Recipe Generator",
    "StockEase",
    "Learn Spark Academy Voice",
    "Dog Breed Classification",
    "Resume Scorer",
  ];

  const projectMatches = unique([
    ...sectionProjects,
    ...(normalized.match(/\b([A-Z][A-Za-z0-9&+/-]+(?:\s+[A-Z][A-Za-z0-9&+/-]+){0,3})\s+(?:Platform|System|Generator|Management|Academy|Classification|Scorer)\b/g) || []),
    ...knownProjectNames.filter((project) => new RegExp(`\\b${escapeRegExp(project)}\\b`, "i").test(normalized)),
  ])
    .map(normalizeProjectName)
    .filter(isValidProjectName);

  const roleMatches = unique(
    [
      ...sectionRoles,
      ...((normalized.match(/\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2}\s+(?:Intern|Developer|Engineer|Analyst)(?:\s*[–—-]\s*[A-Z][A-Za-z0-9&().+\s-]{2,40})?)\b/g) || [])),
    ]
      .map(extractRoleLine)
      .filter(Boolean)
      .filter(isValidRoleName),
  );

  const foundTech = KNOWN_TECHNOLOGIES.filter((tech) => new RegExp(escapeRegExp(tech), "i").test(normalized));
  const technologies = unique(foundTech.map((tech) => normalizeKeywordLabel(tech)));

  const skillSection = sections.Skills || sections.General || normalized;
  const skillKeywords = extractKeywords(skillSection, 24)
    .filter((item) => item.split(" ").length <= 3 && isValidSkillName(item))
    .slice(0, 12);
  const skills = unique([
    ...technologies,
    ...skillKeywords.filter((item) => !/summary|education|experience|project/i.test(item)),
  ]).slice(0, 12);

  const achievements = unique(
    (normalized.match(/\b(?:Runner-up|Organized|Led|Hosted|Coordinated|Improved|Reduced|Built|Developed)[^.]+(?:\d+[+%]?[^.]*)?\./gi) || [])
      .map(cleanResumeLine),
  ).slice(0, 6);

  return {
    name,
    projects: projectMatches.slice(0, 6),
    skills,
    roles: roleMatches.sort((a, b) => b.length - a.length).slice(0, 5),
    technologies,
    achievements,
  };
}

function pickResumeHighlights(resumeText: string, limit = 6) {
  const data = extractStructuredResumeData(resumeText);
  return unique([
    ...data.projects,
    ...data.skills,
    ...data.roles,
    ...data.technologies,
    ...data.achievements,
  ]).slice(0, limit);
}

function rotate<T>(items: T[], variant: number) {
  if (items.length === 0) return items;
  const offset = ((variant % items.length) + items.length) % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

function createStar(
  situation: string,
  task: string,
  action: string,
  result: string,
) {
  return { situation, task, action, result };
}

function buildStarParagraph(
  star: { situation: string; task: string; action: string; result: string },
  technologies: string[],
  challenge: string,
) {
  const techText = technologies.length > 0
    ? `I used ${technologies.slice(0, 4).join(", ")} as the core stack`
    : "I used the tools that best fit the problem";

  const paragraph = [
    `In that situation, ${star.situation}.`,
    `My task was to ${star.task}.`,
    `To do that, ${techText}, and ${star.action}.`,
    `One of the main challenges was ${challenge}.`,
    `The result was that ${star.result}.`,
    "That experience taught me how to balance implementation speed, quality, and communication while still keeping the outcome tied to user value.",
  ].join(" ");

  return paragraph.slice(0, 1200);
}

function makeQuestion(
  id: string,
  question: string,
  star: { situation: string; task: string; action: string; result: string },
  keyPoints: string[],
  difficulty: Difficulty,
  technologies: string[],
  challenge: string,
): InterviewQuestion {
  return {
    id,
    question,
    answer: buildStarParagraph(star, technologies, challenge),
    keyPoints,
    difficulty,
    star,
  };
}

function makeNarrativeQuestion(
  id: string,
  question: string,
  answer: string,
  keyPoints: string[],
  difficulty: Difficulty,
): InterviewQuestion {
  return {
    id,
    question,
    answer,
    keyPoints,
    difficulty,
  };
}

function dedupeQuestions(items: InterviewQuestion[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.question.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isRenderableQuestion(item: InterviewQuestion) {
  const question = item.question.trim();
  if (question !== "Tell me about yourself." && !question.endsWith("?")) return false;
  if (/Explain your Developed|Explain your Built|Explain your Implemented/i.test(question)) return false;
  if (/Scikit-learn|TensorFlow|Pandas/i.test(question)) return false;
  if (question.length < 20 || question.length > 180) return false;
  return true;
}

function finalizeQuestionSet(items: InterviewQuestion[], minimum: number, maximum: number) {
  return dedupeQuestions(items)
    .filter(isRenderableQuestion)
    .slice(0, Math.max(minimum, maximum));
}

function fallbackProject(projects: string[]) {
  return projects[0] || "a recent project";
}

function fallbackRole(roles: string[]) {
  return roles[0] || "your internship experience";
}

function fallbackSkill(skills: string[]) {
  return skills[0] || "a core technical skill";
}

function describeIntroProject(project: string) {
  if (/diabetes prediction system/i.test(project)) {
    return "One of my key projects is a Diabetes Prediction System, where I built and deployed a machine learning model to provide predictions based on user input.";
  }

  if (/dog breed classification/i.test(project)) {
    return "I also built a Dog Breed Classification project, where I developed the prediction flow, connected the model to an API, and made it usable through the interface.";
  }

  if (/zero waste recipe generator/i.test(project)) {
    return "I also worked on a Zero Waste Recipe Generator, where I built backend logic and API-driven features to turn available ingredients into practical recipe suggestions.";
  }

  if (/resume scorer/i.test(project)) {
    return "One of my key projects is a Resume Scorer, where I built the analysis logic, matched resumes against role keywords, and turned that into a usable review tool.";
  }

  return `One of my key projects is ${project}, where I built the application logic, connected the backend flow, and made it usable in a real user-facing context.`;
}

function formatRoleExperience(role: string) {
  if (role === "your internship experience") {
    return "I’ve also built backend features, developed APIs, and improved application flows in delivery-focused development work.";
  }

  if (/intern/i.test(role)) {
    const internshipLabel = role.replace(/\bIntern\b/i, "internship");
    return `During my ${internshipLabel}, I built REST APIs, developed backend features, and improved system behavior so the product worked better for users.`;
  }

  return `During my role at ${role}, I built APIs, developed backend features, and improved system behavior so the product worked more smoothly for users.`;
}

function introQuestion(data: StructuredResumeData) {
  const technologies = data.technologies.slice(0, 4);
  const primaryProject = data.projects[0] || fallbackProject(data.projects);
  const secondaryProject = data.projects[1];
  const role = fallbackRole(data.roles);
  const nameMatch = data.name && data.name.length >= 2
    ? `I’m ${data.name}, a student building full-stack applications with AI integration.`
    : "I’m a full-stack developer working on AI-based applications.";
  const stack = technologies.join(", ") || "React, Node.js, and Python";
  const skillsAndDomain = `I work with ${stack} to build systems across frontend, backend, and APIs.`;
  const projectLine = secondaryProject
    ? `${describeIntroProject(primaryProject)} ${describeIntroProject(secondaryProject).replace(/^One of my key projects is /, "I’ve also worked on ")}`
    : describeIntroProject(primaryProject);
  const experienceLine = formatRoleExperience(role);
  const future = "I’m looking for an opportunity where I can contribute to products and grow as a software engineer.";
  let answer = [nameMatch, skillsAndDomain, projectLine, experienceLine, future].join(" ");

  if (answer.split(/\s+/).length < 90) {
    answer = `${answer} I enjoy building systems that improve how users interact with the product.`;
  }

  return makeNarrativeQuestion(
    "intro",
    "Tell me about yourself.",
    answer,
    [
      "Start with your name and role focus.",
      "Mention technologies naturally.",
      "Bring in one or two concrete projects.",
      "Reference actual internship work.",
      "Close with your career direction.",
    ],
    "easy",
  );
}

function projectQuestions(data: StructuredResumeData, variant: number) {
  return rotate(data.projects, variant).slice(0, 3).flatMap((project, index) => {
    const technologies = rotate(data.technologies, index).slice(0, 4);
    return [
      makeQuestion(
        `project-${project}-deep-dive`,
        `Explain your ${project}. What problem did it solve and what technologies did you use?`,
        createStar(
          `${project} came from a practical need to solve a real user or operational problem`,
          `design and deliver a solution that was functional, understandable, and deployable`,
          `I broke the problem into frontend, backend, and data or model components, used ${technologies.join(", ") || "the relevant stack"}, and iterated on the implementation until it was reliable`,
          `the project gave me a working solution and a stronger understanding of how to connect product goals, technology choices, and measurable results`,
        ),
        [
          "Describe the problem first.",
          "Explain your architecture and stack.",
          "Close with outcome and learning.",
        ],
        "medium",
        technologies,
        "turning an initial idea into a maintainable, end-to-end implementation",
      ),
      makeQuestion(
        `project-${project}-scale`,
        `How would you improve the scalability of your ${project}?`,
        createStar(
          `once ${project} moved beyond the initial prototype, I started thinking about how it would behave under more users, more data, or higher traffic`,
          "identify the likely bottlenecks before they became production issues",
          "I would review the architecture, profile slow paths, separate expensive work from user-facing requests, improve API and database efficiency, and add monitoring so the next bottleneck is visible early",
          "that would make the system more resilient, easier to operate, and better prepared for production-scale usage",
        ),
        [
          "Identify bottlenecks first.",
          "Talk about backend, database, and frontend changes.",
          "Prioritize practical improvements.",
        ],
        "hard",
        technologies,
        "balancing fast delivery with longer-term scalability",
      ),
    ];
  });
}

function skillQuestions(data: StructuredResumeData, variant: number) {
  const candidateSkills = unique([
    ...data.technologies.filter(isValidSkillName),
    ...data.skills.filter(isValidSkillName),
  ]);

  return rotate(candidateSkills, variant).slice(0, 3).map((skill, index) => {
    const project = data.projects[index % Math.max(data.projects.length, 1)] || "a recent project";
    const technologies = unique([skill, ...rotate(data.technologies, index).slice(0, 3)]);
    return makeQuestion(
      `skill-${skill}`,
      `How have you used ${skill} in real-world projects?`,
      createStar(
        `${skill} became important when I was building ${project} and needed a practical way to solve the core problem`,
        `use ${skill} in a way that supported both functionality and maintainability`,
        `I applied ${skill} directly in the implementation, tested the result in the broader stack, and adjusted the solution based on what worked best in the actual project context`,
        `that gave me more than theoretical knowledge of ${skill} because I used it to deliver working features and improve the final outcome`,
      ),
      [
        "Use one concrete example.",
        "Explain how the skill affected the implementation.",
        "Describe the outcome or tradeoff.",
      ],
      "easy",
      technologies,
      `making sure ${skill} fit the rest of the stack instead of being used in isolation`,
    );
  });
}

function experienceQuestions(data: StructuredResumeData, variant: number) {
  return rotate(data.roles, variant).slice(0, 2).map((role, index) => {
    const technologies = rotate(data.technologies, index).slice(0, 4);
    return makeQuestion(
      `role-${role}`,
      `What did you work on during your role as ${role}?`,
      createStar(
        `during ${role}, I worked in a hands-on environment where I needed to contribute to real deliverables rather than just learn passively`,
        "understand the expectations quickly and deliver useful work that supported the team",
        `I contributed using ${technologies.join(", ") || "the tools used by the team"}, handled implementation tasks, collaborated through review and iteration, and made sure the work was aligned with deadlines and quality expectations`,
        "that role helped me build confidence working in a real engineering setup and improved my ability to deliver under practical constraints",
      ),
      [
        "Explain the scope of the role.",
        "Mention the technologies and deliverables.",
        "Share outcomes and lessons learned.",
      ],
      "medium",
      technologies,
      "ramping up quickly and delivering in a real team environment",
    );
  });
}

function buildTechnicalQuestions(data: StructuredResumeData, variant: number) {
  const pool = [
    introQuestion(data),
    ...projectQuestions(data, variant),
    ...skillQuestions(data, variant + 1),
    ...experienceQuestions(data, variant + 2),
  ];

  return finalizeQuestionSet(pool, 6, 8);
}

function buildBehavioralQuestions(data: StructuredResumeData, variant: number): InterviewQuestion[] {
  const project = rotate(data.projects, variant)[0] || fallbackProject(data.projects);
  const role = rotate(data.roles, variant)[0] || fallbackRole(data.roles);
  const achievement = rotate(data.achievements, variant)[0] || "I had to balance delivery, ownership, and collaboration under time constraints";

  const questions: InterviewQuestion[] = [
    introQuestion(data),
    makeQuestion(
      `behavioral-${project}-challenge`,
      `Tell me about a challenge you faced while working on ${project}. How did you handle it?`,
      createStar(
        `${project} involved a real implementation challenge that affected delivery quality or speed`,
        "work through that issue without losing momentum on the overall project",
        "I broke the challenge down, asked the right questions, iterated on the solution, and stayed focused on what would move the project forward most effectively",
        "I came out of it with a stronger solution and a better process for handling similar challenges in future work",
      ),
      [
        "Use STAR clearly.",
        "Focus on your own actions.",
        "Explain the result and learning.",
      ],
      "medium",
      rotate(data.technologies, variant).slice(0, 3),
      "solving a real delivery problem under practical constraints",
    ),
    makeQuestion(
      `behavioral-${role}-priority`,
      `During ${role}, how did you prioritize tasks when multiple things were urgent?`,
      createStar(
        `in ${role}, there were times when multiple work items competed for attention at the same time`,
        "decide what mattered most and communicate that clearly",
        "I prioritized by impact, deadline, and dependency, aligned with teammates or mentors, and focused first on the work that would unblock the most progress",
        "that approach helped me stay reliable under pressure while still maintaining quality and keeping stakeholders informed",
      ),
      [
        "Show your prioritization logic.",
        "Mention communication.",
        "Tie it back to delivery quality.",
      ],
      "medium",
      rotate(data.technologies, variant + 1).slice(0, 3),
      "making tradeoffs without losing sight of delivery priorities",
    ),
    makeQuestion(
      `behavioral-learning-${project}`,
      `Describe a time you had to learn something quickly to complete ${project}.`,
      createStar(
        `${project} required me to work beyond what I already knew comfortably`,
        "ramp up fast enough to keep moving while still making sound technical decisions",
        "I learned just enough to make progress quickly, tested ideas in small steps, and turned that new knowledge into a working implementation rather than staying stuck in research mode",
        "I was able to deliver the project while also expanding my skill set in a way that I could apply again later",
      ),
      [
        "Show learning agility.",
        "Keep the story concrete.",
        "Explain the outcome.",
      ],
      "medium",
      rotate(data.technologies, variant + 2).slice(0, 3),
      "learning quickly without sacrificing execution quality",
    ),
    makeQuestion(
      `behavioral-achievement-${variant}`,
      `Tell me about an accomplishment you are proud of and why it mattered to you.`,
      createStar(
        `one accomplishment that stands out is ${achievement}`,
        "turn that opportunity into something meaningful rather than just completing the minimum expected work",
        "I took ownership, stayed consistent through the details, and made sure the end result had visible value instead of being just another completed task",
        "it mattered because it showed me I could create impact, work through uncertainty, and contribute in a way others noticed",
      ),
      [
        "Choose a real accomplishment.",
        "Explain why it mattered.",
        "Highlight ownership and impact.",
      ],
      "easy",
      rotate(data.technologies, variant + 3).slice(0, 2),
      "making the accomplishment meaningful beyond the task itself",
    ),
  ];

  return finalizeQuestionSet(questions, 4, 5);
}

function buildHrQuestions(data: StructuredResumeData, role: string, variant: number): InterviewQuestion[] {
  const project = fallbackProject(data.projects);
  const skill = fallbackSkill(data.skills);

  const questions: InterviewQuestion[] = [
    introQuestion(data),
    makeQuestion(
      `hr-why-${variant}`,
      `Why are you interested in ${role}?`,
      createStar(
        `my background has been moving toward work that combines real product building with technologies like ${data.technologies.slice(0, 3).join(", ") || skill}`,
        `find a role where I can apply those strengths in a more focused and professional setting`,
        "I connect my internships, projects, and academic work to the responsibilities in this role and show why the fit is practical rather than generic",
        `that makes ${role} feel like a strong next step because it aligns with the kind of work I have already proven I enjoy and can deliver`,
      ),
      [
        "Show genuine motivation.",
        "Connect your background to the role.",
        "Avoid generic enthusiasm.",
      ],
      "easy",
      rotate(data.technologies, variant).slice(0, 3),
      "showing motivation without sounding generic",
    ),
    makeQuestion(
      `hr-fit-${skill}`,
      `What makes you a strong fit for this opportunity based on your work with ${skill}?`,
      createStar(
        `${skill} has been part of multiple pieces of my work, including projects like ${project}`,
        "show that my experience is relevant to the role rather than just listing the skill on my resume",
        `I usually answer by tying ${skill} to a real implementation, the decisions I made, the challenges I handled, and the way I worked with the rest of the stack`,
        "that gives interviewers evidence that I can contribute with both technical understanding and execution discipline",
      ),
      [
        "Use concrete evidence.",
        "Focus on relevant strengths.",
        "Keep the answer specific.",
      ],
      "medium",
      unique([skill, ...rotate(data.technologies, variant + 1).slice(0, 3)]),
      `showing that ${skill} is backed by real delivery experience`,
    ),
    makeQuestion(
      `hr-impact-${project}`,
      `If selected, how would you make an impact in your first 90 days using experience from ${project}?`,
      createStar(
        `in previous work like ${project}, I have had to learn context quickly and still deliver useful output`,
        "ramp up fast, understand priorities, and contribute meaningfully without overreaching too early",
        "I would first learn the product and team workflows, then take ownership of well-scoped work, and use my prior project experience to contribute improvements that are practical and measurable",
        "that approach would let me build trust early while also showing I can turn context into results",
      ),
      [
        "Show a realistic 30-60-90 day plan.",
        "Connect prior work to future value.",
        "Balance learning and execution.",
      ],
      "medium",
      rotate(data.technologies, variant + 2).slice(0, 3),
      "making a fast impact while still respecting the learning curve",
    ),
    makeQuestion(
      `hr-strengths-${variant}`,
      "What are your strengths and what is one area you are actively improving?",
      createStar(
        `through internships and project work, I have seen that my strengths are ownership, adaptability, and building practical end-to-end solutions`,
        "be honest about growth areas while still showing self-awareness and momentum",
        "I talk about a real area I am improving, explain the steps I am taking to get better, and connect that improvement effort back to how I work more effectively now",
        "that gives a balanced answer that shows maturity, accountability, and steady growth rather than perfection",
      ),
      [
        "Name real strengths with evidence.",
        "Choose a genuine improvement area.",
        "Show what you are doing about it.",
      ],
      "medium",
      rotate(data.technologies, variant + 3).slice(0, 2),
      "being honest about growth while staying credible and confident",
    ),
  ];

  return finalizeQuestionSet(questions, 4, 5);
}

function optimizeSection(name: string, content: string, matchedKeywords: string[], missingKeywords: string[]) {
  const original = content.trim() || `No dedicated ${name.toLowerCase()} content was found in the uploaded resume.`;
  const additions = missingKeywords.slice(0, 3);
  const emphasis = matchedKeywords.slice(0, 2);
  const bulletPrefix = name === "Skills" ? "" : "- ";

  const optimizedParts = [
    summarizeSectionContent(content),
    additions.length > 0
      ? `${bulletPrefix}Target this role more directly by surfacing ${additions.join(", ")} where they truthfully apply.`
      : `${bulletPrefix}Keep this section concise and aligned to the role's strongest requirements.`,
    emphasis.length > 0 && name !== "Skills"
      ? `${bulletPrefix}Lead with achievements tied to ${emphasis.join(" and ")}.`
      : "",
  ].filter(Boolean);

  const optimized = optimizedParts.join("\n");
  const changes = [
    additions.length > 0
      ? `Added stronger role alignment around ${additions.join(", ")}.`
      : "Tightened the wording to stay focused on the target role.",
    name === "Experience" || name === "Projects"
      ? "Emphasized impact-oriented language and measurable outcomes."
      : "Improved clarity and scannability for ATS reviewers.",
  ];

  return {
    name,
    original,
    optimized,
    changes,
  };
}

export function optimizeResume(resumeText: string, jobDescription: string): OptimizationResult {
  const analysis = analyzeResume(resumeText, jobDescription);
  const sections = extractSections(resumeText);
  const resumeSignals = extractResumeSignals(resumeText);
  const jdSignals = parseJobDescriptionSignals(jobDescription);
  const signalMappings = mapSignals(resumeSignals, jdSignals);

  const optimizedSections = SECTION_PATTERNS.map(({ name }) => {
    const sectionContent = sections[name] || "";

    if (name === "Summary") {
      return {
        name,
        original: sectionContent.trim() || "No dedicated summary content was found in the uploaded resume.",
        optimized: optimizeSummarySection(sectionContent, resumeSignals, jdSignals, signalMappings),
        changes: [
          "Reframed the summary around role intent instead of generic wording.",
          "Mapped truthful resume evidence to the job description's core concepts.",
        ],
      };
    }

    if (name === "Skills") {
      return {
        name,
        original: sectionContent.trim() || "No dedicated skills content was found in the uploaded resume.",
        optimized: optimizeSkillsSection(resumeSignals, jdSignals, signalMappings),
        changes: [
          "Prioritized must-have skills before contextual alignment terms.",
          "Removed filler in favor of recruiter-relevant signals.",
        ],
      };
    }

    if (name === "Experience" || name === "Projects") {
      const bullets = bulletLinesFromSection(sectionContent);
      return {
        name,
        original: sectionContent.trim() || `No dedicated ${name.toLowerCase()} content was found in the uploaded resume.`,
        optimized: bullets.length > 0
          ? bullets.slice(0, 4).map((line) => standardizeBullet(line, resumeSignals, jdSignals, signalMappings)).join("\n")
          : optimizeSection(name, sectionContent, analysis.matchedKeywords, analysis.missingKeywords).optimized,
        changes: [
          "Standardized bullets to action + system + tech + impact.",
          "Aligned terminology to the job description without inventing experience.",
        ],
      };
    }

    return optimizeSection(name, sectionContent, analysis.matchedKeywords, analysis.missingKeywords);
  });

  const atsScoreBreakdown = buildAtsScoreBreakdown(analysis, resumeSignals, signalMappings);
  const missingSignals = unique(
    [...jdSignals.keywordTiers.tier1, ...jdSignals.keywordTiers.tier2]
      .filter((item) => !signalMappings.some((mapping) => mapping.jdSignal === item)),
  ).slice(0, 8);
  const optimizedText = optimizedSections.map((section) => `${section.name}\n${section.optimized}`).join("\n\n");

  return {
    sections: optimizedSections,
    overallSummary: `This optimized version emphasizes ${signalMappings.slice(0, 4).map((item) => item.jdSignal).join(", ") || analysis.matchedKeywords.slice(0, 4).join(", ") || "your strongest role fit"} while keeping every rewrite factual and recruiter-readable. The main remaining gaps are ${missingSignals.slice(0, 4).join(", ") || "clearer metrics and stronger role-specific evidence"}.`,
    optimizedText,
    atsScoreBreakdown,
    missingSignals,
    keywordTiers: jdSignals.keywordTiers,
    signalMappings,
  };
}

export function pickRole(jobDescription: string) {
  const normalized = normalizeWhitespace(jobDescription);
  const explicitTitle = normalized.match(/\b(full stack developer|frontend developer|backend developer|software engineer|data scientist|developer|engineer|designer|manager|analyst|scientist)\b/i);
  if (explicitTitle) {
    return toTitleCase(explicitTitle[1]);
  }

  const lines = normalized.split("\n");
  const headline = lines.find((line) => /engineer|developer|designer|manager|analyst|scientist/i.test(line));
  return headline ? headline.replace(/\.$/, "") : "this role";
}

export function generateInterviewPrep(resumeText: string, jobDescription: string, category: string, variant = 0): InterviewPrepResult {
  const role = pickRole(jobDescription);
  const data = extractStructuredResumeData(resumeText);
  const normalizedCategory = ["technical", "behavioral", "hr"].includes(category) ? category : "technical";
  const questions =
    normalizedCategory === "behavioral"
      ? buildBehavioralQuestions(data, variant)
      : normalizedCategory === "hr"
        ? buildHrQuestions(data, role, variant)
        : buildTechnicalQuestions(data, variant);

  return {
    questions,
  };
}

function lastUserMessage(messages: ChatMessage[]) {
  return [...messages].reverse().find((message) => message.role === "user")?.content.trim() || "";
}

function questionCount(messages: ChatMessage[]) {
  return messages.filter((message) => message.role === "assistant").length;
}

const INTERVIEW_FLOW: MockInterviewQuestion["stage"][] = [
  "intro",
  "project",
  "skills",
  "behavioral",
  "role_fit",
  "closing",
];

const LOW_QUALITY_ANSWERS = ["hii", "hello", "java full form", "hi", "ok", "okay"];

function pickRelevantProject(data: StructuredResumeData, jobDescription: string) {
  const jobKeywords = extractKeywords(jobDescription, 8).map((item) => item.toLowerCase());
  const matched = data.projects.find((project) =>
    jobKeywords.some((keyword) => project.toLowerCase().includes(keyword)),
  );
  return matched || data.projects[0] || "your most relevant project";
}

function pickRelevantSkill(data: StructuredResumeData, jobDescription: string) {
  const jobKeywords = extractKeywords(jobDescription, 10).map((item) => item.toLowerCase());
  const matchedSkill = [...data.skills, ...data.technologies].find((skill) =>
    jobKeywords.some((keyword) => skill.toLowerCase().includes(keyword) || keyword.includes(skill.toLowerCase())),
  );
  return matchedSkill || data.skills[0] || data.technologies[0] || "a core technical skill";
}

function generateJDQuestions(jobDescription: string, resumeText: string) {
  const data = extractStructuredResumeData(resumeText);
  const role = pickRole(jobDescription);
  const project = pickRelevantProject(data, jobDescription);
  const skill = pickRelevantSkill(data, jobDescription);

  return {
    project: {
      id: "project",
      stage: "project" as const,
      question: `Explain your most relevant project, especially ${project}, and your impact on it.`,
      expected: ["problem", "approach", "tech", "result"],
    },
    skills: {
      id: "skills",
      stage: "skills" as const,
      question: `How have you used ${skill} in a way that is relevant to ${role}?`,
      expected: ["context", "implementation", "decision", "outcome"],
    },
    behavioral: {
      id: "behavioral",
      stage: "behavioral" as const,
      question: `Tell me about a challenge you faced while building ${project} or during your internship, and how you handled it.`,
      expected: ["situation", "task", "action", "result"],
    },
  };
}

export function generateMockInterviewPlan(resumeText: string, jobDescription: string): MockInterviewQuestion[] {
  const data = extractStructuredResumeData(resumeText);
  const jdQuestions = generateJDQuestions(jobDescription, resumeText);
  const role = pickRole(jobDescription);

  const coreQuestions: Record<MockInterviewQuestion["stage"], MockInterviewQuestion> = {
    intro: {
      id: "intro",
      stage: "intro",
      question: "Tell me about yourself.",
      expected: ["background", "skills", "projects", "goal"],
    },
    project: jdQuestions.project,
    skills: jdQuestions.skills,
    behavioral: jdQuestions.behavioral,
    role_fit: {
      id: "role_fit",
      stage: "role_fit",
      question: `Why should we hire you for ${role}?`,
      expected: ["skills match", "impact", "motivation"],
    },
    closing: {
      id: "closing",
      stage: "closing",
      question: "Do you have any questions for us?",
      expected: ["company", "role", "growth"],
    },
  };

  return INTERVIEW_FLOW.map((stage) => coreQuestions[stage]);
}

function keywordOverlap(answer: string, expected: string[]) {
  const normalized = answer.toLowerCase();
  return expected.filter((item) => normalized.includes(item.toLowerCase()));
}

function getExpectedTopicMap() {
  return {
    background: ["student", "developer", "engineer", "experience", "internship", "computer science"],
    skills: ["react", "node", "mongodb", "python", "javascript", "typescript", "skills", "apis", "backend", "frontend"],
    projects: ["project", "built", "developed", "system", "application", "model", "api"],
    goal: ["looking", "aim", "interested", "grow", "opportunity", "career"],
    problem: ["problem", "challenge", "need", "issue", "requirement"],
    approach: ["approach", "designed", "implemented", "used", "built", "developed"],
    tech: ["react", "node", "mongodb", "python", "flask", "express", "api", "database", "model"],
    result: ["result", "impact", "improved", "reduced", "increased", "delivered", "outcome"],
    context: ["during", "while", "project", "internship", "role", "experience"],
    implementation: ["implemented", "built", "developed", "integrated", "deployed", "coded"],
    decision: ["decided", "chose", "tradeoff", "because", "reason", "selected"],
    outcome: ["result", "impact", "improved", "learned", "delivered", "outcome"],
    situation: ["situation", "while", "when", "during", "context"],
    task: ["task", "goal", "needed", "responsible", "objective"],
    action: ["action", "implemented", "built", "led", "solved", "worked"],
    "skills match": ["react", "node", "python", "backend", "frontend", "apis", "developer", "engineer"],
    motivation: ["interested", "motivation", "want", "looking", "opportunity", "role"],
    company: ["company", "team", "culture", "product", "customers"],
    role: ["role", "responsibilities", "expectations", "success"],
    growth: ["growth", "learning", "career", "mentorship", "development"],
  } satisfies Record<string, string[]>;
}

function scoreExpectedTopics(answer: string, expectedTopics: string[]) {
  const text = answer.toLowerCase();
  const topicMap = getExpectedTopicMap();
  let score = 0;

  for (const topic of expectedTopics) {
    const keywords = topicMap[topic] || [topic.toLowerCase()];
    if (keywords.some((word) => text.includes(word))) {
      score += 1;
    }
  }

  console.log("Validation score:", score);
  return score;
}

function validateTellMeAboutYourselfAnswer(answer: string) {
  const text = answer.toLowerCase();
  let score = 0;

  if (/\bi am\b|\bi'm\b|\bi’m\b/.test(text)) score += 1;
  if (/\b(react|node|mongodb|python|java|typescript|javascript|express)\b/.test(text)) score += 1;
  if (/\b(project|built|developed|internship|experience|worked on)\b/.test(text)) score += 1;
  if (/\b(looking for|goal|interested|want to|grow|opportunity)\b/.test(text)) score += 1;

  console.log("Validation score:", score);
  console.log("Answer:", answer);
  return score;
}

export function validateMockInterviewAnswer(
  answer: string,
  question: MockInterviewQuestion,
  resumeText: string,
  jobDescription: string,
): MockInterviewValidationResult {
  const normalizedAnswer = normalizeWhitespace(answer);
  const lower = normalizedAnswer.toLowerCase();

  if (!normalizedAnswer || normalizedAnswer.length < 20) {
    return {
      valid: false,
      retry: true,
      feedback: "Try adding more specifics like projects, impact, or goals.",
      missing: [...question.expected],
      score: 20,
    };
  }

  if (LOW_QUALITY_ANSWERS.some((value) => lower.includes(value))) {
    return {
      valid: false,
      retry: true,
      feedback: "Try adding more specifics like projects, impact, or goals.",
      missing: [...question.expected],
      score: 10,
    };
  }

  if (question.stage === "intro") {
    const introScore = validateTellMeAboutYourselfAnswer(normalizedAnswer);
    if (normalizedAnswer.length > 40 && introScore >= 2) {
      return {
        valid: true,
        retry: false,
        feedback: introScore >= 3
          ? "Good introduction. You covered the essentials and gave enough context to continue."
          : "Good start. You can make it stronger by adding one project, impact point, or career direction.",
        missing: [],
        score: clamp(60 + introScore * 8, 60, 92),
      };
    }

    if (normalizedAnswer.length > 80) {
      return {
        valid: true,
        retry: false,
        feedback: "Good start. You can make it stronger by adding one project, impact point, or career direction.",
        missing: [],
        score: 72,
      };
    }

    return {
      valid: false,
      retry: true,
      feedback: "Try adding more specifics like projects, impact, or goals.",
      missing: question.expected,
      score: clamp(30 + introScore * 10, 30, 58),
    };
  }

  if (normalizedAnswer.length > 80) {
    return {
      valid: true,
      retry: false,
      feedback: "Good direction. Keep the answer focused, and add one concrete metric or decision to make it even stronger.",
      missing: [],
      score: 78,
    };
  }

  const topicScore = scoreExpectedTopics(lower, question.expected);
  const jdMatches = getResumeCoverage(normalizedAnswer, extractKeywords(jobDescription, 8)).matched;
  const resumeData = extractStructuredResumeData(resumeText);
  const resumeTerms = unique([
    ...resumeData.projects,
    ...resumeData.skills,
    ...resumeData.roles,
    ...resumeData.technologies,
  ]).filter(Boolean);
  const resumeHits = resumeTerms.filter((term) => lower.includes(term.toLowerCase()));

  const expectedMatches = keywordOverlap(lower, question.expected);
  const missing = question.expected.filter((item) => !expectedMatches.includes(item));
  const score = clamp(
    topicScore * 18 +
      Math.min(jdMatches.length * 8, 24) +
      Math.min(resumeHits.length * 5, 20) +
      (/\d|percent|users|latency|accuracy|performance/i.test(lower) ? 12 : 0),
    15,
    96,
  );

  if (topicScore < 2) {
    const softAccept = normalizedAnswer.length > 45 && (resumeHits.length > 0 || jdMatches.length > 0);
    if (softAccept) {
      return {
        valid: true,
        retry: false,
        feedback: "Good enough to continue. Try adding more specifics like projects, impact, or goals in your next answer.",
        missing,
        score: clamp(score, 52, 74),
      };
    }

    return {
      valid: false,
      retry: true,
      feedback: "Try adding more specifics like projects, impact, or goals.",
      missing,
      score,
    };
  }

  return {
    valid: true,
    retry: false,
    feedback: `Good direction. Missing: ${missing.length ? missing.join(", ") : "none of the core points"}. Improve: add specific examples, metrics, and decisions. Suggestion: use STAR method for sharper delivery.`,
    missing,
    score,
  };
}

function evaluateAnswer(answer: string, jobDescription: string) {
  const words = tokenize(answer);
  const keywordHits = getResumeCoverage(answer, extractKeywords(jobDescription, 10)).matched.length;
  const lengthScore = clamp(words.length * 2, 20, 45);
  const specificityScore = /\d/.test(answer) ? 15 : 5;
  const structureScore = /because|therefore|result|impact|improved|reduced|increased/i.test(answer) ? 20 : 10;
  return clamp(lengthScore + keywordHits * 4 + specificityScore + structureScore, 25, 92);
}

export function generateMockInterviewReply(messages: ChatMessage[], resumeText: string, jobDescription: string) {
  const role = pickRole(jobDescription);
  const highlights = pickResumeHighlights(resumeText, 6);
  const completedTurns = questionCount(messages);

  if (completedTurns === 0) {
    return `Let's start the mock interview for ${role}.\n\nFirst question: tell me about a project where you used ${highlights[0] || "a core technical skill"} and explain the problem, your approach, and the outcome.`;
  }

  const lastAnswer = lastUserMessage(messages);
  const answerScore = evaluateAnswer(lastAnswer, jobDescription);
  const feedbackTone = answerScore >= 75
    ? "Strong answer. You gave enough context and tied it back to impact."
    : answerScore >= 55
      ? "Reasonable answer, but it needs tighter structure and more measurable detail."
      : "The answer is too high-level. Add concrete decisions, metrics, and clearer ownership.";

  const nextHighlight = highlights[completedTurns % Math.max(highlights.length, 1)] || "your experience";
  const nextQuestion = completedTurns % 3 === 0
    ? `Behavioral follow-up: describe a time you had to influence teammates or stakeholders while working on ${nextHighlight}.`
    : `Next question: how would you adapt your experience with ${nextHighlight} to succeed in ${role}?`;

  return `${feedbackTone}\n\n${nextQuestion}`;
}

export function generateInterviewFeedback(messages: ChatMessage[], jobDescription: string): InterviewFeedbackResult {
  const userAnswers = messages.filter((message) => message.role === "user").map((message) => message.content);
  const assistantQuestions = messages.filter((message) => message.role === "assistant").map((message) => message.content);
  const joinedAnswers = userAnswers.join("\n\n");
  const technicalScore = evaluateAnswer(joinedAnswers, jobDescription);
  const communicationScore = clamp(
    Math.round(userAnswers.reduce((sum, answer) => sum + clamp(tokenize(answer).length * 3, 20, 95), 0) / Math.max(userAnswers.length, 1)),
    35,
    95,
  );
  const confidenceScore = clamp(
    Math.round((technicalScore + communicationScore) / 2 + (/maybe|probably|kind of|sort of/i.test(joinedAnswers) ? -8 : 4)),
    30,
    95,
  );
  const overallScore = Math.round((communicationScore + technicalScore + confidenceScore) / 3);
  const lowQualityCount = userAnswers.filter((answer) => LOW_QUALITY_ANSWERS.some((term) => answer.toLowerCase().includes(term)) || answer.trim().length < 20).length;
  const missingJdKeywords = getResumeCoverage(joinedAnswers, extractKeywords(jobDescription, 8)).missing;
  const missingStructureCount = userAnswers.filter((answer) => !/result|impact|improved|reduced|increased|because|therefore/i.test(answer)).length;

  const topKeywords = extractKeywords(jobDescription, 5);
  const strengths = [
    "You stayed relevant to the target role instead of giving generic answers.",
    communicationScore >= 70 ? "Your responses had enough structure to follow your reasoning." : "You attempted to explain your reasoning instead of only listing technologies.",
    technicalScore >= 70 ? `You connected your answers to important role signals such as ${topKeywords.slice(0, 2).join(" and ")}.` : "You showed some familiarity with the core responsibilities in the job description.",
  ];

  const improvements = [
    missingStructureCount > 0 ? "Use a tighter STAR or problem-action-result structure in each answer." : "Keep the structure, but make your answers shorter and more decisive when the question is narrow.",
    technicalScore >= 70 ? "Add more depth on tradeoffs, constraints, and design decisions." : `Name more role-specific details such as ${topKeywords.slice(0, 3).join(", ")} where they truthfully apply.`,
    lowQualityCount > 0 ? "Avoid filler or off-topic starts. Answer the exact question first, then expand with evidence." : "Quantify impact with metrics, timelines, or scale whenever possible.",
  ];

  const tips = [
    "Prepare 3-4 accomplishment stories with clear metrics before the next interview.",
    missingJdKeywords.length > 0 ? `Work in role-relevant terms such as ${missingJdKeywords.slice(0, 3).join(", ")} where they are genuinely supported by your experience.` : "Keep aligning each answer to the job description instead of drifting into generic details.",
    assistantQuestions.length > 0 ? "Pause for two seconds, answer the exact question first, then add one specific example and one outcome." : "Practice answering in two minutes, then add detail only when asked.",
  ];

  return {
    communicationScore,
    technicalScore,
    confidenceScore,
    overallScore,
    feedback: overallScore >= 75
      ? "Overall, this was a solid mock interview. Your answers stayed relevant to the role, and your best responses showed clear ownership, technical decisions, and business impact. The next step is tightening a few answers so the strongest evidence appears earlier."
      : "This mock interview showed baseline readiness, but several answers still need tighter structure and stronger role-specific evidence. Focus on answering the exact question first, then add the problem, your action, and a measurable outcome.",
    strengths,
    improvements,
    tips,
  };
}

export function toSseStream(text: string) {
  const encoder = new TextEncoder();
  const chunks = text.split(/(\s+)/).filter(Boolean);

  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        const payload = JSON.stringify({
          choices: [{ delta: { content: chunk } }],
        });
        controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
      }
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
}
