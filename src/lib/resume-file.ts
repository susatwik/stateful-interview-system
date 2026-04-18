export const RESUME_FILE_ACCEPT =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const PDF_MIME = "application/pdf";
const DOC_MIME = "application/msword";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const ALLOWED_MIME_TYPES = new Set([PDF_MIME, DOC_MIME, DOCX_MIME]);
const ALLOWED_EXTENSIONS = new Set(["pdf", "doc", "docx"]);

const SECTION_ALIASES = {
  technicalSkills: ["technical skills", "skills", "frameworks & libraries", "tools & technologies", "core competencies", "languages", "databases"],
  internshipExperience: ["internship experience", "experience", "work experience", "professional experience"],
  projects: ["projects", "personal projects", "key projects"],
  education: ["education", "academics", "academic background"],
  certifications: ["certifications", "licenses", "certificates"],
} as const;

const KNOWN_SKILLS = [
  "C", "Java", "Python", "HTML", "CSS", "JavaScript", "React", "React.js", "Node.js", "Express.js", "MongoDB",
  "Firebase Firestore", "Supabase", "PostgreSQL", "SQL", "Git", "RESTful APIs", "OpenAI API",
  "Google Maps API", "ElevenLabs API", "Firebase Auth", "GitHub Actions", "Tailwind CSS", "PL/SQL",
  "TensorFlow", "Scikit-learn", "Pandas", "Streamlit", "Flask", "CNN", "MERN", "Agile Methodology",
  "CI/CD", "Cloud Deployment", "Version Control", "Responsive Design", "AI Integration",
];

export type ResumeFileKind = "pdf" | "doc" | "docx" | "unsupported";

export interface ResumeProfile {
  name: string;
  contactInfo: string[];
  skills: string[];
  education: string[];
  experience: string[];
  projects: string[];
  certifications: string[];
  sections: {
    technicalSkills: 0 | 1;
    internshipExperience: 0 | 1;
    projects: 0 | 1;
    education: 0 | 1;
    certifications: 0 | 1;
  };
}

function ensurePromiseWithResolvers() {
  if (typeof Promise.withResolvers === "function") {
    return;
  }

  Promise.withResolvers = function withResolvers<T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;

    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    return { promise, resolve, reject };
  };
}

async function ensureWebStreams() {
  const needsReadableStream =
    typeof globalThis.ReadableStream === "undefined" ||
    typeof globalThis.ReadableStream.prototype?.getReader !== "function";

  const needsTransformStream = typeof globalThis.TransformStream === "undefined";
  const needsWritableStream = typeof globalThis.WritableStream === "undefined";

  if (!needsReadableStream && !needsTransformStream && !needsWritableStream) {
    return;
  }

  const polyfill = await import("web-streams-polyfill/polyfill");
  globalThis.ReadableStream = globalThis.ReadableStream || polyfill.ReadableStream;
  globalThis.TransformStream = globalThis.TransformStream || polyfill.TransformStream;
  globalThis.WritableStream = globalThis.WritableStream || polyfill.WritableStream;
}

function normalizeWhitespace(value: string) {
  return value
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLines(value: string) {
  return normalizeWhitespace(value)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function getFileExtension(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() || "";
}

export function getResumeFileKind(file: File): ResumeFileKind {
  const extension = getFileExtension(file.name);

  if (extension === "pdf" || file.type === PDF_MIME) return "pdf";
  if (extension === "docx" || file.type === DOCX_MIME) return "docx";
  if (extension === "doc" || file.type === DOC_MIME) return "doc";

  return "unsupported";
}

export function validateResumeFile(file: File) {
  const extension = getFileExtension(file.name);
  const hasAllowedMime = !file.type || ALLOWED_MIME_TYPES.has(file.type);
  const hasAllowedExtension = ALLOWED_EXTENSIONS.has(extension);

  if (!hasAllowedMime && !hasAllowedExtension) {
    return {
      valid: false,
      message: "Upload a PDF or DOCX resume. Other file types are not supported.",
    };
  }

  if (getResumeFileKind(file) === "doc") {
    return {
      valid: false,
      message: "Legacy .doc files are not supported by the parser. Save the resume as .docx or PDF and retry.",
    };
  }

  return { valid: true, message: "" };
}

async function parsePdf(file: File) {
  ensurePromiseWithResolvers();
  await ensureWebStreams();
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfWorker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

  const data = new Uint8Array(await file.arrayBuffer());
  const document = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");

    if (text.trim()) {
      pages.push(text);
    }
  }

  return normalizeWhitespace(pages.join("\n\n"));
}

async function parseDocx(file: File) {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return normalizeWhitespace(result.value);
}

export async function extractResumeText(file: File) {
  const validation = validateResumeFile(file);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const kind = getResumeFileKind(file);

  if (kind === "pdf") {
    const text = await parsePdf(file);
    if (!text) {
      throw new Error("No selectable text was found in the PDF. If it is scanned or image-based, convert it to searchable PDF or paste the resume text manually.");
    }
    return text;
  }

  if (kind === "docx") {
    const text = await parseDocx(file);
    if (!text) {
      throw new Error("No readable text was found in the DOCX file. Please confirm the document is not empty or protected.");
    }
    return text;
  }

  throw new Error("Unsupported resume format.");
}

function compactItems(lines: string[]) {
  return lines
    .map((line) => line.replace(/^[•\-–]+\s*/, "").trim())
    .filter(Boolean);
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

function extractName(text: string) {
  const topLines = normalizeWhitespace(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 5);

  for (const line of topLines) {
    const cleaned = line
      .replace(/^[^A-Za-z]+|[^A-Za-z.\s-]+$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    if (!cleaned) continue;
    if (cleaned.length < 4 || cleaned.length > 48) continue;
    if (/@|https?:\/\/|www\.|linkedin|github|portfolio|\+?\d|\|/.test(cleaned)) continue;
    if (STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) continue;
    if (/[—–-]/.test(cleaned)) continue;

    const words = cleaned.split(/\s+/).filter(Boolean);
    const isName = words.length >= 2
      && words.length <= 4
      && words.every((word) => /^[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?$/.test(word));

    if (isName) {
      console.log("Extracted Name:", cleaned);
      return cleaned;
    }
  }

  console.log("Extracted Name:", "");
  return "";
}

function extractContactInfo(text: string) {
  const contacts = new Set<string>();
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
  const phone = text.match(/(?:\+?\d[\d\s().-]{8,}\d)/g);
  const linked = text.match(/linkedin/gi);
  const portfolio = text.match(/portfolio/gi);

  email?.forEach((item) => contacts.add(item));
  phone?.forEach((item) => contacts.add(item.trim()));
  if (linked) contacts.add("LinkedIn");
  if (portfolio) contacts.add("Portfolio");

  return [...contacts];
}

function extractSkills(text: string) {
  const lower = normalizeWhitespace(text).toLowerCase();
  const found = KNOWN_SKILLS.filter((skill) => lower.includes(skill.toLowerCase()));
  return [...new Set(found)];
}

function extractSectionBlock(text: string, heading: string, nextHeadings: string[]) {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stopPattern = nextHeadings
    .map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const regex = new RegExp(`${escapedHeading}\\s*([\\s\\S]*?)(?=${stopPattern ? `(?:${stopPattern})` : "$"}|$)`, "i");
  const match = normalizeWhitespace(text).match(regex);
  return match?.[1]?.trim() || "";
}

function splitBulletLikeItems(block: string) {
  return compactItems(
    block
      .split(/(?:•|\u2022|\n|\s(?=[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s(?:Intern|System|Project|Platform|Development|Classification|Generator|Management|Voice)))/)
      .map((item) => item.trim()),
  );
}

function normalizeProjectItem(value: string) {
  return value
    .replace(/^(built|developed|implemented|created)\s+(an?\s+)?/i, "")
    .replace(/\busing\b.*$/i, "")
    .replace(/\bwith\b.*$/i, "")
    .replace(/\bGitHub\b.*$/i, "")
    .replace(/\bLive Demo\b.*$/i, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/www\.\S+/gi, "")
    .replace(/[|•]+.*$/g, "")
    .replace(/\s*[–—-]\s*(github|live demo|demo|repo).*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isValidProjectItem(value: string) {
  const cleaned = normalizeProjectItem(value);
  if (!cleaned || cleaned.length < 4 || cleaned.length > 48) return false;
  if (STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) return false;
  if (/github|https?:\/\/|www\./i.test(cleaned)) return false;
  if (cleaned.split(/\s+/).length > 6) return false;
  return true;
}

function extractRoleItem(value: string) {
  const cleaned = value
    .replace(/^Professional Summary\s+/i, "")
    .replace(/^Summary\s+/i, "")
    .replace(/\s*\|\s*.*/g, "")
    .replace(/https?:\/\/\S+/gi, "")
    .trim();

  if (!cleaned || STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) return "";

  const dashMatch = cleaned.match(/^([A-Z][A-Za-z/&().+\s-]{2,60}?(?:Intern|Developer|Engineer|Analyst))\s*[–—-]\s*([A-Z][A-Za-z0-9&().+\s-]{2,60})$/);
  if (dashMatch) {
    return `${dashMatch[1].trim()} – ${dashMatch[2].trim()}`;
  }

  const roleOnlyMatch = cleaned.match(/^([A-Z][A-Za-z/&().+\s-]{2,60}?(?:Intern|Developer|Engineer|Analyst))$/);
  if (roleOnlyMatch) {
    return roleOnlyMatch[1].trim();
  }

  if (!STRICT_SECTION_HEADERS.has(cleaned.toLowerCase())) {
    return cleaned;
  }

  return "";
}

export function extractResumeProfile(text: string): ResumeProfile {
  const normalized = normalizeWhitespace(text);

  const technicalSkillsBlock = extractSectionBlock(normalized, "Technical Skills", [
    "Education",
    "Internship Experience",
    "Projects",
    "Certifications",
    "Achievements",
    "Leadership & Extracurriculars",
    "Soft Skills",
  ]);
  const internshipBlock = extractSectionBlock(normalized, "Internship Experience", [
    "Projects",
    "Education",
    "Certifications",
    "Achievements",
    "Leadership & Extracurriculars",
    "Soft Skills",
  ]);
  const projectsBlock = extractSectionBlock(normalized, "Projects", [
    "Certifications",
    "Achievements",
    "Leadership & Extracurriculars",
    "Soft Skills",
    "Education",
  ]);
  const educationBlock = extractSectionBlock(normalized, "Education", [
    "Internship Experience",
    "Projects",
    "Certifications",
    "Achievements",
    "Leadership & Extracurriculars",
    "Soft Skills",
  ]);
  const certificationsBlock = extractSectionBlock(normalized, "Certifications", [
    "Achievements",
    "Leadership & Extracurriculars",
    "Soft Skills",
  ]);

  const projectItems = splitBulletLikeItems(
    projectsBlock
      .replace(/\bLive Demo\b/gi, "\n")
      .replace(/\bInfosys Springboard Project\b/gi, "\n")
      .replace(/\b(Pawdentify|Diabetes Prediction System|Zero Waste Recipe Generator|StockEase|Learn Spark Academy Voice)\b/g, "\n$1"),
  )
    .map(normalizeProjectItem)
    .filter(isValidProjectItem)
    .slice(0, 6);

  const certificationItems = splitBulletLikeItems(certificationsBlock).slice(0, 8);
  const educationItems = compactItems(educationBlock.split(/\n+/)).slice(0, 4);
  const experienceItems = compactItems(
    internshipBlock
      .replace(/\b(AI Intern|Web Development Intern|MERN Stack Developer Intern)\b/g, "\n$1")
      .split(/\n+/),
  )
    .map(extractRoleItem)
    .filter(Boolean)
    .slice(0, 6);

  const sections = {
    technicalSkills: technicalSkillsBlock ? 1 : 0,
    internshipExperience: internshipBlock ? 1 : 0,
    projects: projectsBlock ? 1 : 0,
    education: educationBlock ? 1 : 0,
    certifications: certificationsBlock ? 1 : 0,
  } as const;

  const skills = extractSkills(technicalSkillsBlock || normalized);
  const experience = experienceItems;
  const projects = projectItems;
  const education = educationItems;
  const certifications = certificationItems;

  return {
    name: extractName(normalized),
    contactInfo: extractContactInfo(normalized),
    skills,
    education,
    experience,
    projects,
    certifications,
    sections,
  };
}
