import type { ResumeProfile } from "@/lib/resume-file";

export interface StructuredResumeModel {
  name: string;
  contact: {
    email: string;
    phone: string;
    linkedin: string;
    github: string;
  };
  summary: string[];
  skills: string[];
  experience: Array<{
    role: string;
    company: string;
    duration: string;
    bullets: string[];
  }>;
  projects: Array<{
    title: string;
    bullets: string[];
  }>;
  education: string[];
}

const SECTION_MAP = [
  { key: "summary", aliases: /\b(summary|profile|objective)\b/i },
  { key: "skills", aliases: /\b(skills|technical skills|tech stack)\b/i },
  { key: "experience", aliases: /\b(experience|employment|work history|internship experience)\b/i },
  { key: "projects", aliases: /\b(projects|project work|portfolio)\b/i },
  { key: "education", aliases: /\b(education|academics|college|university)\b/i },
] as const;

type SectionKey = "summary" | "skills" | "experience" | "projects" | "education";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapePdfText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ -1) >>> 0;
}

function writeUint16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value, true);
}

function writeUint32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value, true);
}

function createStoredZip(files: Array<{ name: string; data: Uint8Array }>) {
  const encoder = new TextEncoder();
  let localOffset = 0;
  let centralSize = 0;
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const data = file.data;
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    writeUint32(localView, 0, 0x04034b50);
    writeUint16(localView, 4, 20);
    writeUint16(localView, 6, 0);
    writeUint16(localView, 8, 0);
    writeUint16(localView, 10, 0);
    writeUint16(localView, 12, 0);
    writeUint32(localView, 14, crc32(data));
    writeUint32(localView, 18, data.length);
    writeUint32(localView, 22, data.length);
    writeUint16(localView, 26, nameBytes.length);
    writeUint16(localView, 28, 0);
    localHeader.set(nameBytes, 30);
    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    writeUint32(centralView, 0, 0x02014b50);
    writeUint16(centralView, 4, 20);
    writeUint16(centralView, 6, 20);
    writeUint16(centralView, 8, 0);
    writeUint16(centralView, 10, 0);
    writeUint16(centralView, 12, 0);
    writeUint16(centralView, 14, 0);
    writeUint32(centralView, 16, crc32(data));
    writeUint32(centralView, 20, data.length);
    writeUint32(centralView, 24, data.length);
    writeUint16(centralView, 28, nameBytes.length);
    writeUint16(centralView, 30, 0);
    writeUint16(centralView, 32, 0);
    writeUint16(centralView, 34, 0);
    writeUint16(centralView, 36, 0);
    writeUint32(centralView, 38, 0);
    writeUint32(centralView, 42, localOffset);
    centralHeader.set(nameBytes, 46);
    centralParts.push(centralHeader);
    centralSize += centralHeader.length;

    localOffset += localHeader.length + data.length;
  }

  const endRecord = new Uint8Array(22);
  const endView = new DataView(endRecord.buffer);
  writeUint32(endView, 0, 0x06054b50);
  writeUint16(endView, 4, 0);
  writeUint16(endView, 6, 0);
  writeUint16(endView, 8, files.length);
  writeUint16(endView, 10, files.length);
  writeUint32(endView, 12, centralSize);
  writeUint32(endView, 16, localOffset);
  writeUint16(endView, 20, 0);

  return new Blob([...localParts, ...centralParts, endRecord], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

function normalizeWhitespace(value: string) {
  return value.replace(/\r/g, "\n").replace(/[^\S\n]+/g, " ").trim();
}

function cleanLine(value: string) {
  return value.replace(/^[•*-]\s*/, "").trim();
}

function hasNumber(value: string) {
  return /\b\d+(?:\.\d+)?(?:%|x|ms|s|sec|seconds|minutes|hrs?|hours?|users?|requests?|records?|clients?|features?)?\b/i.test(value);
}

function hasOwnership(value: string) {
  return /\b(built|implemented|designed|owned|developed|led|shipped|delivered|launched|optimized|automated)\b/i.test(value);
}

function hasOutcome(value: string) {
  return /\b(improved|reduced|increased|enabled|result(?:ing)?|impact|outcome|faster|reliable|performance|latency|throughput|accuracy|precision|responsiveness|load time)\b/i.test(value);
}

function hasTechnicalContext(value: string) {
  return /\b(api|apis|node|react|frontend|backend|service|system|platform|model|ml|machine learning|database|ui|component|docker|python|typescript|javascript|mongodb|postgres|cnn)\b/i.test(value);
}

function hasCollaborationSignal(value: string) {
  return /\b(collaborated|contributed to|assisted in|partnered|worked with|team)\b/i.test(value);
}

export interface BulletRewriteResult {
  finalBullet: string;
  type: "technical" | "impact" | "collaboration";
  signals: {
    hasMetric: boolean;
    hasOwnership: boolean;
    hasOutcome: boolean;
    metricCredibility: "high" | "low" | "none";
    ownershipCredibility: "high" | "low" | "none";
    signalQuality: number;
    suspiciousReasons: string[];
  };
  weak: boolean;
}

function detectBulletType(value: string): BulletRewriteResult["type"] {
  if (hasCollaborationSignal(value)) return "collaboration";
  if (hasNumber(value) && hasOutcome(value)) return "impact";
  return "technical";
}

function extractBulletSignals(value: string) {
  const metricCredibility = validateMetricCredibility(value);
  const ownershipCredibility = validateOwnershipCredibility(value);
  const suspiciousReasons = [
    ...(metricCredibility === "low" ? ["Suspicious metric"] : []),
    ...(ownershipCredibility === "low" ? ["Exaggerated ownership"] : []),
  ];
  const rawSignalCount = Number(hasNumber(value)) + Number(hasOwnership(value)) + Number(hasOutcome(value));
  const credibilityFactor = suspiciousReasons.length > 0 ? 0.5 : 1;

  return {
    hasMetric: hasNumber(value),
    hasOwnership: hasOwnership(value),
    hasOutcome: hasOutcome(value),
    metricCredibility,
    ownershipCredibility,
    signalQuality: rawSignalCount * credibilityFactor,
    suspiciousReasons,
  };
}

function validateMetricCredibility(value: string): "high" | "low" | "none" {
  if (!hasNumber(value)) return "none";
  const normalized = value.toLowerCase();
  const extremePercent = normalized.match(/\b(\d{3,})%/);
  const extremeMultiplier = normalized.match(/\b(\d{2,})x\b/);
  const hasSupportingContext = /\b(latency|load time|response time|users?|requests?|throughput|accuracy|precision|recall|inference|model|api|performance|conversion|uptime)\b/i.test(value);

  if ((extremePercent && Number(extremePercent[1]) >= 200) || (extremeMultiplier && Number(extremeMultiplier[1]) >= 10)) {
    return hasSupportingContext ? "high" : "low";
  }

  return hasSupportingContext ? "high" : "low";
}

function validateOwnershipCredibility(value: string): "high" | "low" | "none" {
  if (!hasOwnership(value)) return "none";
  const normalized = value.toLowerCase();
  const strongOwnership = /\b(led|built|designed)\b/.test(normalized);
  const collaborativeContext = /\b(collaborated|team|assisted|contributed|supported|alongside)\b/.test(normalized);
  const internshipContext = /\b(intern|internship)\b/.test(normalized);
  const explicitOwnership = /\b(independently|owned|end-to-end|personal project|solo project|my project)\b/.test(normalized);

  if (strongOwnership && (collaborativeContext || (internshipContext && !explicitOwnership))) {
    return "low";
  }

  return "high";
}

export function isStrongBullet(bullet: string) {
  const technicalBullet = hasOwnership(bullet) && hasTechnicalContext(bullet);
  const impactBullet = hasNumber(bullet) && hasOutcome(bullet);
  const collaborationBullet = hasCollaborationSignal(bullet) && (hasTechnicalContext(bullet) || /\b(feature|delivery|launch|implementation|integration)\b/i.test(bullet));
  const classicStrong = Number(hasNumber(bullet)) + Number(hasOwnership(bullet)) + Number(hasOutcome(bullet)) >= 2;
  return classicStrong || technicalBullet || impactBullet || collaborationBullet;
}

function pickRoleAwareVerb(value: string) {
  const normalized = value.toLowerCase();
  const collaborative = /\bcollaborated\b/.test(normalized);
  const contributing = /\bhelped\b|\bparticipated\b/.test(normalized);
  const explicitOwnership = /\b(independently|owned|built|designed|implemented|developed|created|launched|shipped|led)\b/.test(normalized);
  const soloProject = /\b(my project|personal project|solo project|independent project)\b/.test(normalized);

  if (/\bworked on\b/.test(normalized)) {
    if (explicitOwnership || soloProject) return "Built";
    if (/\bapi|backend|service|system|platform\b/.test(normalized)) return "Developed";
    return "Contributed to";
  }
  if (/\bhelped\b/.test(normalized)) {
    return explicitOwnership || soloProject ? "Developed" : "Assisted in";
  }
  if (/\bparticipated\b/.test(normalized)) {
    return soloProject ? "Developed" : "Contributed to";
  }
  if (collaborative) {
    return "Collaborated";
  }
  return explicitOwnership || soloProject ? "Built" : "";
}

function normalizeLeadingVerbPhrase(value: string) {
  const normalized = value.trim();
  const chainPattern = /^(implemented|developed|built|led|collaborated|assisted in|contributed to)\s+(developing|building|collaborating|leading|implementing|assisting in|contributing to)\b/i;
  const chainMatch = normalized.match(chainPattern);

  if (chainMatch) {
    const strongestVerb = chainMatch[1];
    return normalized.replace(chainPattern, strongestVerb);
  }

  return normalized
    .replace(/^(led)\s+(collaborated)\b/i, "$2")
    .replace(/^(implemented)\s+(developed)\b/i, "$1")
    .replace(/^(developed)\s+(implemented)\b/i, "$1")
    .replace(/^(built)\s+(developed)\b/i, "$1");
}

function enforceBulletGrammar(value: string) {
  let normalized = value.replace(/\s+/g, " ").trim();
  normalized = normalizeLeadingVerbPhrase(normalized);

  const actionVerbMatch = normalized.match(/^(Built|Developed|Implemented|Collaborated|Contributed to|Assisted in|Led)\b/i);
  if (!actionVerbMatch) {
    return normalized;
  }

  normalized = `${actionVerbMatch[0]} ${normalized.slice(actionVerbMatch[0].length).trim()}`.replace(/\s+,/g, ",");
  return normalized;
}

function shouldKeepOriginal(value: string) {
  const trimmed = cleanLine(value).trim();
  if (!trimmed) return false;
  if (isStrongBullet(trimmed)) return true;
  if (detectBulletType(trimmed) === "collaboration" && !/\b(helped|worked on|participated|engaged in)\b/i.test(trimmed)) {
    return true;
  }
  return false;
}

function buildFallbackRewrite(value: string) {
  const trimmed = cleanLine(value).replace(/[.]+$/, "").trim();
  if (!trimmed) return "";
  const preferredVerb = pickRoleAwareVerb(trimmed);
  const normalized = trimmed
    .replace(/\bworked on\b/gi, preferredVerb || "Developed")
    .replace(/\bhelped\b/gi, preferredVerb || "Assisted in")
    .replace(/\bparticipated\b/gi, preferredVerb || "Contributed to")
    .replace(/\bengaged in\b/gi, preferredVerb || "Implemented");

  return enforceBulletGrammar(normalized);
}

function rewriteWeakBullet(value: string) {
  const trimmed = cleanLine(value).replace(/[.]+$/, "").trim();
  if (!trimmed) return "";
  if (shouldKeepOriginal(trimmed)) return trimmed;

  const preferredVerb = pickRoleAwareVerb(trimmed);
  let rewritten = trimmed
    .replace(/\bworked on\b/gi, preferredVerb || "Developed")
    .replace(/\bhelped\b/gi, preferredVerb || "Assisted in")
    .replace(/\bparticipated\b/gi, preferredVerb || "Contributed to")
    .replace(/\bengaged in\b/gi, preferredVerb || "Implemented");

  if (!hasOwnership(rewritten) && preferredVerb && !/^\b(collaborated|assisted in|contributed to|developed|built|implemented)\b/i.test(rewritten)) {
    rewritten = `${preferredVerb} ${rewritten.charAt(0).toLowerCase()}${rewritten.slice(1)}`;
  }
  rewritten = enforceBulletGrammar(rewritten);

  if (!isStrongBullet(rewritten) && hasTechnicalContext(trimmed)) {
    const fallback = buildFallbackRewrite(trimmed);
    if (fallback && isStrongBullet(fallback)) {
      rewritten = fallback;
    }
  }

  return rewritten;
}

export function rewriteResumeBullet(value: string): BulletRewriteResult {
  const original = cleanLine(value).replace(/\s+/g, " ").trim();
  if (!original) {
    return {
      finalBullet: "",
      type: "technical",
      signals: {
        hasMetric: false,
        hasOwnership: false,
        hasOutcome: false,
        metricCredibility: "none",
        ownershipCredibility: "none",
        signalQuality: 0,
        suspiciousReasons: [],
      },
      weak: true,
    };
  }

  const candidate = rewriteWeakBullet(original);
  const finalBullet = candidate && candidate !== original && isStrongBullet(candidate)
    ? candidate
    : original;
  const signals = extractBulletSignals(finalBullet);

  return {
    finalBullet,
    type: detectBulletType(finalBullet),
    signals,
    weak: !isStrongBullet(finalBullet),
  };
}

function normalizeSectionLines(lines: string[]) {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const rawLine of lines) {
    const collapsed = cleanLine(rawLine).replace(/\s+/g, " ").trim();
    if (!collapsed) continue;
    const key = collapsed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(rawLine.trim());
  }

  return normalized;
}

function splitLines(value: string) {
  return normalizeWhitespace(value)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitSections(text: string) {
  const lines = normalizeSectionLines(splitLines(text));
  const sections: Record<SectionKey, string[]> = {
    summary: [],
    skills: [],
    experience: [],
    projects: [],
    education: [],
  };
  let current: SectionKey = "summary";

  for (const line of lines) {
    const matched = SECTION_MAP.find((item) => item.aliases.test(line) && line.length < 60);
    if (matched) {
      current = matched.key;
      continue;
    }
    sections[current].push(line);
  }

  return sections;
}

function parseExperienceHeader(line: string) {
  const normalized = cleanLine(line);
  const datePattern = /(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}(?:\s*[–-]\s*(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+)?(?:19|20)\d{2}|present|current)?/i;
  const dashParts = normalized.split(/\s*[–-]\s*/).map((part) => part.trim()).filter(Boolean);

  if (dashParts.length >= 3) {
    const role = dashParts[0] || "Role not provided";
    const trailing = dashParts.slice(1).join(" - ");
    const dateMatch = trailing.match(datePattern);
    const company = dateMatch
      ? trailing.slice(0, dateMatch.index).trim()
      : dashParts[1]?.trim();
    const duration = dateMatch?.[0]?.trim() || dashParts[dashParts.length - 1]?.trim() || "Duration not provided";

    if (company) {
      return {
        role,
        company,
        duration,
      };
    }
  }

  const patterns = [
    /^(?<role>.+?)\s*[–|-]\s*(?<company>.+?)\s*[|–-]\s*(?<duration>(?:19|20)\d{2}.*|present|current.*)$/i,
    /^(?<role>.+?)\s+at\s+(?<company>.+?)\s*[|–-]\s*(?<duration>(?:19|20)\d{2}.*|present|current.*)$/i,
    /^(?<role>.+?)\s*\|\s*(?<company>.+?)\s*\|\s*(?<duration>(?:19|20)\d{2}.*|present|current.*)$/i,
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (!match?.groups) continue;
    return {
      role: match.groups.role?.trim() || "Role not provided",
      company: match.groups.company?.trim() || "Company not provided",
      duration: match.groups.duration?.trim() || "Duration not provided",
    };
  }

  return null;
}

function extractName(text: string, parsedResume?: ResumeProfile | null) {
  if (parsedResume?.name?.trim()) return parsedResume.name.trim();
  const topLines = splitLines(text).slice(0, 5);
  const candidate = topLines.find((line) => (
    line.length >= 4
    && line.length <= 48
    && !/@|http|linkedin|github|\+?\d/.test(line)
    && line.split(/\s+/).length <= 4
  ));
  return candidate || "Name not provided";
}

function extractContact(text: string, parsedResume?: ResumeProfile | null) {
  const joinedContact = parsedResume?.contactInfo?.join(" ") || "";
  const source = `${text}\n${joinedContact}`;
  const email = source.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "Email not provided";
  const phone = source.match(/(?:\+?\d[\d\s().-]{8,}\d)/)?.[0]?.trim() || "Phone not provided";
  const linkedin = source.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/[^\s|,]+/i)?.[0] || (source.match(/\blinkedin\b/i) ? "LinkedIn not provided" : "LinkedIn not provided");
  const github = source.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s|,]+/i)?.[0] || (source.match(/\bgithub\b/i) ? "GitHub not provided" : "GitHub not provided");

  return { email, phone, linkedin, github };
}

function parseExperience(lines: string[]) {
  const items: StructuredResumeModel["experience"] = [];
  const seenEntries = new Set<string>();
  let current: StructuredResumeModel["experience"][number] | null = null;

  for (const rawLine of normalizeSectionLines(lines)) {
    const line = cleanLine(rawLine);
    if (!line) continue;

    const header = !/^[•*-]/.test(rawLine) ? parseExperienceHeader(line) : null;

    if (header) {
      if (current) {
        const entryKey = `${current.role}|${current.company}|${current.duration}`.toLowerCase();
        if (!seenEntries.has(entryKey)) {
          items.push(current);
          seenEntries.add(entryKey);
        }
      }
      const headerKey = `${header.role}|${header.company}|${header.duration}`.toLowerCase();
      if (seenEntries.has(headerKey)) {
        current = null;
        continue;
      }
      current = {
        role: header.role,
        company: header.company,
        duration: header.duration,
        bullets: [],
      };
      continue;
    }

    if (!current) {
      current = {
        role: "Experience",
        company: "Company not provided",
        duration: "Duration not provided",
        bullets: [],
      };
    }

    const headerEcho = current.role === line || `${current.role} ${current.company} ${current.duration}`.includes(line);
    if (!headerEcho && !current.bullets.some((bullet) => bullet.toLowerCase() === line.toLowerCase())) {
      current.bullets.push(line);
    }
  }

  if (current) {
    const entryKey = `${current.role}|${current.company}|${current.duration}`.toLowerCase();
    if (!seenEntries.has(entryKey)) {
      items.push(current);
    }
  }
  return items;
}

function parseProjects(lines: string[]) {
  const items: StructuredResumeModel["projects"] = [];
  let current: StructuredResumeModel["projects"][number] | null = null;

  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const isHeading = !/^[•*-]/.test(rawLine) && line.length < 90;

    if (isHeading) {
      if (current) items.push(current);
      current = {
        title: line,
        bullets: [],
      };
      continue;
    }

    if (!current) {
      current = { title: "Project", bullets: [] };
    }
    current.bullets.push(line);
  }

  if (current) items.push(current);
  return items;
}

function parseSkills(lines: string[], parsedResume?: ResumeProfile | null) {
  const raw = lines.length > 0 ? lines : (parsedResume?.skills || []);
  return raw
    .flatMap((line) => cleanLine(line).split(/,|•|\||·/))
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseSummary(lines: string[]) {
  return lines.map(cleanLine).filter(Boolean);
}

function parseEducation(lines: string[], parsedResume?: ResumeProfile | null) {
  const raw = lines.length > 0 ? lines : (parsedResume?.education || []);
  return raw.map(cleanLine).filter(Boolean);
}

export function parseStructuredResume(text: string, parsedResume?: ResumeProfile | null): StructuredResumeModel {
  const sections = splitSections(text);
  return {
    name: extractName(text, parsedResume),
    contact: extractContact(text, parsedResume),
    summary: parseSummary(sections.summary),
    skills: parseSkills(sections.skills, parsedResume),
    experience: parseExperience(sections.experience),
    projects: parseProjects(sections.projects),
    education: parseEducation(sections.education, parsedResume),
  };
}

export function validateStructuredResume(document: StructuredResumeModel) {
  if (!document.name || document.name === "Name not provided") {
    return { valid: false, message: "Incomplete resume data" };
  }
  if (!document.contact) {
    return { valid: false, message: "Incomplete resume data" };
  }
  if (document.experience.length === 0) {
    return { valid: false, message: "Incomplete resume data" };
  }
  return { valid: true, message: "" };
}

function renderList(values: string[]) {
  return values.map((value) => `<li style="font-size:12px; line-height:1.7; margin-bottom:6px;">${escapeXml(value)}</li>`).join("");
}

function renderSection(title: string, body: string) {
  return `
    <section style="margin-top:20px;">
      <h2 style="font-size:14px; letter-spacing:0.08em; text-transform:uppercase; font-weight:700; margin:0 0 10px; border-bottom:1px solid #d4d4d8; padding-bottom:6px;">${title}</h2>
      ${body}
    </section>
  `;
}

function isMeaningfulValue(value: string) {
  const normalized = value.trim().toLowerCase();
  return !!normalized
    && ![
      "name not provided",
      "email not provided",
      "phone not provided",
      "linkedin not provided",
      "github not provided",
      "role not provided",
      "company not provided",
      "duration not provided",
      "summary not provided",
      "skills not provided",
      "experience not provided",
      "project details not provided",
      "projects not provided",
      "education not provided",
    ].includes(normalized);
}

function visibleContactLine(document: StructuredResumeModel) {
  return [
    document.contact.email,
    document.contact.phone,
    document.contact.linkedin,
    document.contact.github,
  ].filter(isMeaningfulValue).join("  |  ");
}

function filterStrongBullets(values: string[]) {
  const seen = new Set<string>();
  const next: string[] = [];

  for (const value of values) {
    if (!isMeaningfulValue(value)) continue;
    const normalized = cleanLine(value).toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    const result = rewriteResumeBullet(value);
    if (!result.finalBullet) continue;
    next.push(result.finalBullet);
  }

  return next;
}

export function buildResumeHtml(document: StructuredResumeModel) {
  const contactLine = visibleContactLine(document);
  const visibleSummary = document.summary.filter(isMeaningfulValue);
  const visibleSkills = document.skills.filter(isMeaningfulValue);
  const visibleExperience = document.experience
    .map((item) => ({
      ...item,
      role: isMeaningfulValue(item.role) ? item.role : "",
      company: isMeaningfulValue(item.company) ? item.company : "",
      duration: isMeaningfulValue(item.duration) ? item.duration : "",
      bullets: filterStrongBullets(item.bullets),
    }))
    .filter((item) => item.role || item.company || item.duration || item.bullets.length > 0);
  const visibleProjects = document.projects
    .map((item) => ({
      title: isMeaningfulValue(item.title) ? item.title : "",
      bullets: filterStrongBullets(item.bullets),
    }))
    .filter((item) => item.title || item.bullets.length > 0);
  const visibleEducation = document.education.filter(isMeaningfulValue);

  return `
    <html>
      <body style="font-family: Arial, sans-serif; color:#111827; margin:40px;">
        <header style="margin-bottom:20px;">
          <h1 style="font-size:28px; font-weight:700; margin:0;">${escapeXml(isMeaningfulValue(document.name) ? document.name : "")}</h1>
          ${contactLine ? `<p style="font-size:12px; margin:8px 0 0;">${escapeXml(contactLine)}</p>` : ""}
        </header>
        ${visibleSummary.length ? renderSection("SUMMARY", `<ul style="margin:0; padding-left:18px;">${renderList(visibleSummary)}</ul>`) : ""}
        ${visibleSkills.length ? renderSection("SKILLS", `<p style="font-size:12px; line-height:1.7; margin:0;">${escapeXml(visibleSkills.join(", "))}</p>`) : ""}
        ${visibleExperience.length ? renderSection("EXPERIENCE", visibleExperience.map((item) => `
          <div style="margin-bottom:12px;">
            ${item.role || item.company ? `<p style="margin:0; font-size:12px; font-weight:700;">${escapeXml([item.role, item.company].filter(Boolean).join(" | "))}</p>` : ""}
            ${item.duration ? `<p style="margin:2px 0 6px; font-size:11px; color:#4b5563;">${escapeXml(item.duration)}</p>` : ""}
            ${item.bullets.length ? `<ul style="margin:0; padding-left:18px;">${renderList(item.bullets)}</ul>` : ""}
          </div>
        `).join("")) : ""}
        ${visibleProjects.length ? renderSection("PROJECTS", visibleProjects.map((item) => `
          <div style="margin-bottom:12px;">
            ${item.title ? `<p style="margin:0 0 6px; font-size:12px; font-weight:700;">${escapeXml(item.title)}</p>` : ""}
            ${item.bullets.length ? `<ul style="margin:0; padding-left:18px;">${renderList(item.bullets)}</ul>` : ""}
          </div>
        `).join("")) : ""}
        ${visibleEducation.length ? renderSection("EDUCATION", `<ul style="margin:0; padding-left:18px;">${renderList(visibleEducation)}</ul>`) : ""}
      </body>
    </html>
  `;
}

function paragraphXml(text: string, options?: { bold?: boolean; size?: number; spacingBefore?: number; spacingAfter?: number; indent?: number }) {
  const bold = options?.bold ? "<w:b/>" : "";
  const size = options?.size ? `<w:sz w:val="${options.size}"/><w:szCs w:val="${options.size}"/>` : "";
  const spacing = options?.spacingBefore || options?.spacingAfter
    ? `<w:spacing${options?.spacingBefore ? ` w:before="${options.spacingBefore}"` : ""}${options?.spacingAfter ? ` w:after="${options.spacingAfter}"` : ""}/>`
    : "";
  const indent = typeof options?.indent === "number" ? `<w:ind w:left="${options.indent}"/>` : "";
  return `
    <w:p>
      <w:pPr>${spacing}${indent}</w:pPr>
      <w:r><w:rPr>${bold}${size}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
    </w:p>
  `;
}

function bulletXml(text: string) {
  return `
    <w:p>
      <w:pPr><w:ind w:left="720" w:hanging="360"/><w:spacing w:after="120"/></w:pPr>
      <w:r><w:t>• </w:t></w:r>
      <w:r><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
    </w:p>
  `;
}

export function downloadDocxResume(document: StructuredResumeModel, fileName = "optimized-resume.docx") {
  const encoder = new TextEncoder();
  const contactLine = visibleContactLine(document);
  const visibleSummary = document.summary.filter(isMeaningfulValue);
  const visibleSkills = document.skills.filter(isMeaningfulValue);
  const visibleExperience = document.experience
    .map((item) => ({
      ...item,
      role: isMeaningfulValue(item.role) ? item.role : "",
      company: isMeaningfulValue(item.company) ? item.company : "",
      duration: isMeaningfulValue(item.duration) ? item.duration : "",
      bullets: filterStrongBullets(item.bullets),
    }))
    .filter((item) => item.role || item.company || item.duration || item.bullets.length > 0);
  const visibleProjects = document.projects
    .map((item) => ({
      title: isMeaningfulValue(item.title) ? item.title : "",
      bullets: filterStrongBullets(item.bullets),
    }))
    .filter((item) => item.title || item.bullets.length > 0);
  const visibleEducation = document.education.filter(isMeaningfulValue);

  const body = [
    ...(isMeaningfulValue(document.name) ? [paragraphXml(document.name, { bold: true, size: 32, spacingAfter: 120 })] : []),
    ...(contactLine ? [paragraphXml(contactLine, { spacingAfter: 240 })] : []),
    ...(visibleSummary.length ? [paragraphXml("SUMMARY", { bold: true, spacingBefore: 120, spacingAfter: 120 })] : []),
    ...visibleSummary.map((item) => bulletXml(item)),
    ...(visibleSkills.length ? [paragraphXml("SKILLS", { bold: true, spacingBefore: 120, spacingAfter: 120 })] : []),
    ...(visibleSkills.length ? [paragraphXml(visibleSkills.join(", "), { spacingAfter: 180 })] : []),
    ...(visibleExperience.length ? [paragraphXml("EXPERIENCE", { bold: true, spacingBefore: 120, spacingAfter: 120 })] : []),
    ...(visibleExperience.length
      ? visibleExperience.flatMap((item) => [
        ...([item.role, item.company].filter(Boolean).length ? [paragraphXml([item.role, item.company].filter(Boolean).join(" | "), { bold: true, spacingAfter: 60 })] : []),
        ...(item.duration ? [paragraphXml(item.duration, { spacingAfter: 60 })] : []),
        ...item.bullets.map((bullet) => bulletXml(bullet)),
      ])
      : []),
    ...(visibleProjects.length ? [paragraphXml("PROJECTS", { bold: true, spacingBefore: 120, spacingAfter: 120 })] : []),
    ...(visibleProjects.length
      ? visibleProjects.flatMap((item) => [
        ...(item.title ? [paragraphXml(item.title, { bold: true, spacingAfter: 60 })] : []),
        ...item.bullets.map((bullet) => bulletXml(bullet)),
      ])
      : []),
    ...(visibleEducation.length ? [paragraphXml("EDUCATION", { bold: true, spacingBefore: 120, spacingAfter: 120 })] : []),
    ...visibleEducation.map((item) => bulletXml(item)),
  ].join("");

  const files = [
    {
      name: "[Content_Types].xml",
      data: encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
          <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
          <Default Extension="xml" ContentType="application/xml"/>
          <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
        </Types>`),
    },
    {
      name: "_rels/.rels",
      data: encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
          <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
        </Relationships>`),
    },
    {
      name: "word/document.xml",
      data: encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
          <w:body>
            ${body}
            <w:sectPr />
          </w:body>
        </w:document>`),
    },
  ];

  const blob = createStoredZip(files);
  const url = URL.createObjectURL(blob);
  const anchor = documentRef.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function buildPdfLines(document: StructuredResumeModel) {
  const lines: Array<{ text: string; header?: boolean }> = [];
  const contactLine = visibleContactLine(document);
  const visibleSummary = document.summary.filter(isMeaningfulValue);
  const visibleSkills = document.skills.filter(isMeaningfulValue);
  const visibleExperience = document.experience
    .map((item) => ({
      ...item,
      role: isMeaningfulValue(item.role) ? item.role : "",
      company: isMeaningfulValue(item.company) ? item.company : "",
      duration: isMeaningfulValue(item.duration) ? item.duration : "",
      bullets: filterStrongBullets(item.bullets),
    }))
    .filter((item) => item.role || item.company || item.duration || item.bullets.length > 0);
  const visibleProjects = document.projects
    .map((item) => ({
      title: isMeaningfulValue(item.title) ? item.title : "",
      bullets: filterStrongBullets(item.bullets),
    }))
    .filter((item) => item.title || item.bullets.length > 0);
  const visibleEducation = document.education.filter(isMeaningfulValue);

  if (isMeaningfulValue(document.name)) {
    lines.push({ text: document.name, header: true });
  }
  if (contactLine) {
    lines.push({ text: contactLine });
  }
  if (visibleSummary.length) {
    lines.push({ text: "" });
    lines.push({ text: "SUMMARY", header: true });
    visibleSummary.forEach((item) => lines.push({ text: `• ${item}` }));
  }
  if (visibleSkills.length) {
    lines.push({ text: "" });
    lines.push({ text: "SKILLS", header: true });
    lines.push({ text: visibleSkills.join(", ") });
  }
  if (visibleExperience.length) {
    lines.push({ text: "" });
    lines.push({ text: "EXPERIENCE", header: true });
    visibleExperience.forEach((item) => {
      const header = [item.role, item.company].filter(Boolean).join(" | ");
      if (header) {
        lines.push({ text: header, header: true });
      }
      if (item.duration) {
        lines.push({ text: item.duration });
      }
      item.bullets.forEach((bullet) => lines.push({ text: `• ${bullet}` }));
    });
  }
  if (visibleProjects.length) {
    lines.push({ text: "" });
    lines.push({ text: "PROJECTS", header: true });
    visibleProjects.forEach((item) => {
      if (item.title) {
        lines.push({ text: item.title, header: true });
      }
      item.bullets.forEach((bullet) => lines.push({ text: `• ${bullet}` }));
    });
  }
  if (visibleEducation.length) {
    lines.push({ text: "" });
    lines.push({ text: "EDUCATION", header: true });
    visibleEducation.forEach((item) => lines.push({ text: `• ${item}` }));
  }
  return lines;
}

export function downloadPdfResume(document: StructuredResumeModel) {
  const wrappedLines: Array<{ text: string; header?: boolean }> = [];
  const wrapLine = (line: { text: string; header?: boolean }, limit = 88) => {
    if (line.text.length <= limit) {
      wrappedLines.push(line);
      return;
    }
    const words = line.text.split(/\s+/);
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > limit) {
        wrappedLines.push({ text: current, header: line.header });
        current = word;
      } else {
        current = next;
      }
    }
    if (current) wrappedLines.push({ text: current, header: line.header });
  };

  buildPdfLines(document).forEach((line) => wrapLine(line));

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 56;
  const lineHeight = 16;
  const contentLines: string[] = ["BT", "/F1 10 Tf"];
  let y = pageHeight - margin;

  for (const line of wrappedLines) {
    if (y < margin) break;
    if (line.header) {
      contentLines.push("/F2 11 Tf");
      contentLines.push(`1 0 0 1 ${margin} ${y} Tm (${escapePdfText(line.text)}) Tj`);
      y -= lineHeight;
      contentLines.push("/F1 10 Tf");
      continue;
    }
    contentLines.push(`1 0 0 1 ${margin} ${y} Tm (${escapePdfText(line.text)}) Tj`);
    y -= lineHeight;
  }
  contentLines.push("ET");

  const stream = contentLines.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count 1 /Kids [3 0 R] >>`,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = documentRef.createElement("a");
  anchor.href = url;
  anchor.download = "optimized-resume.pdf";
  anchor.click();
  URL.revokeObjectURL(url);
}

const documentRef = typeof document !== "undefined" ? document : {
  createElement: () => ({ click() {}, set href(_: string) {}, set download(_: string) {} }),
};
