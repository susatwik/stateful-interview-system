import crypto from "node:crypto";

const GEMINI_PRIMARY_MODEL = "gemini-flash-latest";
const REQUEST_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_COOLDOWN_MS = 30 * 1000;
const GEMINI_COOLDOWN_MS = 10 * 1000;
const interviewCache = new Map();
const userRequests = new Map();
let lastGeminiCallAt = 0;

const STOPWORDS = new Set([
  "a", "about", "after", "all", "also", "am", "an", "and", "any", "are", "as", "at", "be", "because",
  "been", "before", "being", "between", "both", "but", "by", "can", "did", "do", "does", "doing", "done",
  "during", "each", "for", "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers",
  "herself", "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just",
  "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once", "only", "or",
  "other", "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should", "so", "some", "such",
  "than", "that", "the", "their", "theirs", "them", "themselves", "then", "there", "these", "they", "this",
  "those", "through", "to", "too", "under", "until", "up", "very", "was", "we", "were", "what", "when", "where",
  "which", "while", "who", "whom", "why", "will", "with", "you", "your", "yours", "yourself", "yourselves",
]);

const KNOWN_TECH = [
  "React", "Node.js", "Express.js", "MongoDB", "PostgreSQL", "Python", "Flask", "REST APIs",
  "JavaScript", "TypeScript", "HTML", "CSS", "Tailwind CSS", "TensorFlow", "Pandas", "Docker",
];

const SECTION_HEADERS = new Set([
  "professional summary", "summary", "technical skills", "skills", "education",
  "internship experience", "experience", "projects", "certifications",
]);

function normalizeWhitespace(value) {
  return value.replace(/\r/g, "\n").replace(/[^\S\n]+/g, " ").trim();
}

function normalizeText(value) {
  return normalizeWhitespace(value.toLowerCase())
    .replace(/[^a-z0-9+#./&\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordCount(value) {
  return normalizeWhitespace(value).split(/\s+/).filter(Boolean).length;
}

function titleCase(value) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function rotate(items, variant) {
  if (items.length === 0) return items;
  const offset = ((variant % items.length) + items.length) % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

function tokenizeContent(value) {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function normalizeForCache(resumeText) {
  return tokenizeContent(resumeText).join(" ");
}

function buildRequestKey({ resumeText, jobDescription, category }) {
  return sha256(`${normalizeForCache(resumeText)}::${normalizeText(jobDescription)}::${category}`);
}

function extractName(resumeText) {
  const lines = normalizeWhitespace(resumeText)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 5);

  for (const line of lines) {
    if (SECTION_HEADERS.has(line.toLowerCase())) continue;
    if (/@|https?:\/\/|www\.|linkedin|github|portfolio|\+?\d|\|/.test(line)) continue;
    if (/[—–-]/.test(line)) continue;

    const words = line.split(/\s+/).filter(Boolean);
    if (words.length < 2 || words.length > 4) continue;
    if (words.every((word) => /^[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?$/.test(word))) {
      return line;
    }
  }

  return "";
}

function extractSections(resumeText) {
  const lines = normalizeWhitespace(resumeText).split("\n").map((line) => line.trim()).filter(Boolean);
  const sections = { general: [] };
  let current = "general";

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (SECTION_HEADERS.has(lower) && line.length < 60) {
      current = lower;
      if (!sections[current]) sections[current] = [];
      continue;
    }

    if (!sections[current]) sections[current] = [];
    sections[current].push(line);
  }

  return sections;
}

function cleanProjectName(value) {
  return normalizeWhitespace(value)
    .replace(/^projects?\s*/i, "")
    .replace(/\bGitHub\b.*$/i, "")
    .replace(/\bLive Demo\b.*$/i, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/www\.\S+/gi, "")
    .replace(/\s*[–—-]\s*(github|live demo|demo|repo).*$/i, "")
    .replace(/[|•]+.*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function extractProjects(resumeText, sections) {
  const fromSection = (sections.projects || [])
    .map(cleanProjectName)
    .map((line) => line.split(/[.:]/)[0].trim())
    .filter((line) => line && line.split(" ").length <= 5 && !/summary|skills|education|experience/i.test(line));

  const known = [
    "Diabetes Prediction System",
    "Pawdentify",
    "Dog Breed Classification",
    "Zero Waste Recipe Generator",
    "Resume Scorer",
  ];

  const fromKnown = known.filter((project) => new RegExp(`\\b${project.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(resumeText));
  return unique([...fromSection, ...fromKnown]).slice(0, 6);
}

function extractRoles(sections, resumeText) {
  const experienceLines = [
    ...(sections["internship experience"] || []),
    ...(sections.experience || []),
    ...normalizeWhitespace(resumeText).split("\n"),
  ];

  return unique(
    experienceLines
      .map((line) => normalizeWhitespace(line))
      .filter(Boolean)
      .map((line) => line.replace(/\s*\|\s*.*/g, "").replace(/https?:\/\/\S+/g, "").trim())
      .filter((line) => /(intern|developer|engineer|analyst)/i.test(line))
      .filter((line) => !SECTION_HEADERS.has(line.toLowerCase()))
      .map((line) => {
        const dashMatch = line.match(/^([A-Z][A-Za-z/&().+\s-]{2,60}?(?:Intern|Developer|Engineer|Analyst))\s*[–—-]\s*([A-Z][A-Za-z0-9&().+\s-]{2,60})$/);
        if (dashMatch) return `${dashMatch[1].trim()} – ${dashMatch[2].trim()}`;
        return line.split(/[.:]/)[0].trim();
      }),
  ).slice(0, 5);
}

function extractTechnologies(resumeText) {
  const normalized = normalizeText(resumeText);
  return KNOWN_TECH.filter((tech) => normalized.includes(normalizeText(tech))).slice(0, 10);
}

function extractAchievements(resumeText) {
  return unique(
    (normalizeWhitespace(resumeText).match(/\b(?:Led|Built|Developed|Improved|Reduced|Increased|Organized)[^.!\n]+/gi) || [])
      .map((line) => normalizeWhitespace(line))
      .filter(Boolean),
  ).slice(0, 5);
}

function extractStructuredResume(resumeText) {
  const sections = extractSections(resumeText);
  const technologies = extractTechnologies(resumeText);
  const skills = unique([
    ...technologies,
    ...tokenizeContent((sections["technical skills"] || []).join(" "))
      .map((token) => {
        const lower = token.toLowerCase();
        if (lower === "react") return "React";
        if (lower === "nodejs" || lower === "node.js") return "Node.js";
        if (lower === "mongodb") return "MongoDB";
        if (lower === "python") return "Python";
        if (lower === "javascript") return "JavaScript";
        if (lower === "typescript") return "TypeScript";
        if (lower === "express" || lower === "express.js") return "Express.js";
        if (lower === "apis" || lower === "api") return "REST APIs";
        return "";
      })
      .filter(Boolean),
  ]).slice(0, 10);

  return {
    name: extractName(resumeText),
    projects: extractProjects(resumeText, sections),
    roles: extractRoles(sections, resumeText),
    technologies,
    skills,
    achievements: extractAchievements(resumeText),
  };
}

function extractRoleFromResume(structuredResume, jobDescription) {
  const internshipRole = structuredResume.roles.find((role) => /(developer|engineer|intern|analyst)/i.test(role));
  if (internshipRole) {
    return internshipRole.split(/[–—-]/)[0].trim();
  }

  if (/full stack developer/i.test(jobDescription)) return "full-stack developer";
  if (/frontend developer/i.test(jobDescription)) return "frontend developer";
  if (/backend developer/i.test(jobDescription)) return "backend developer";
  if (/software engineer/i.test(jobDescription)) return "software engineer";
  if (/developer/i.test(jobDescription)) return "developer";

  return "full-stack developer";
}

function pickRole(jobDescription) {
  const normalized = normalizeWhitespace(jobDescription);
  const explicitTitle = normalized.match(/\b(full stack developer|frontend developer|backend developer|software engineer|data scientist|developer|engineer|analyst|scientist)\b/i);
  return explicitTitle ? titleCase(explicitTitle[1]) : "the target role";
}

function getFocusMode(variant) {
  const modes = ["delivery", "challenges", "optimization", "system-design"];
  const safe = Number.isFinite(variant) ? Math.abs(variant) : 0;
  return modes[safe % modes.length];
}

function buildPrompt({ resumeText, jobDescription, category, focusMode }) {
  return `
You are an expert technical interviewer.

Your task is to generate HIGH-QUALITY interview questions and answers strictly based on the candidate's resume and job description.

CRITICAL RULES:
1. OUTPUT MUST BE STRICT JSON ONLY
2. DO NOT include markdown
3. DO NOT include explanations
4. DO NOT include any text outside JSON
5. DO NOT hallucinate technologies not present in the resume
6. DO NOT repeat generic phrases
7. Answers must follow STAR method
8. Each answer must be MINIMUM 100 words
9. Each question must be role-relevant and non-generic
10. Use real project names and skills from the resume

OUTPUT FORMAT:
{
  "questions": [
    {
      "question": "string",
      "answer": "string",
      "keyPoints": ["point1", "point2", "point3"],
      "difficulty": "easy|medium|hard",
      "source": "resume|job|mixed",
      "star": {
        "situation": "string",
        "task": "string",
        "action": "string",
        "result": "string"
      }
    }
  ]
}

Resume:
${resumeText}

Job Description:
${jobDescription}

Category:
${category}

Focus Mode:
${focusMode}

Now generate 5 high-quality interview questions and answers.
`.trim();
}

function extractGeminiText(data) {
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

function normalizeQuestion(item) {
  return {
    question: normalizeWhitespace(String(item.question || "")),
    answer: normalizeWhitespace(String(item.answer || "")),
    keyPoints: Array.isArray(item.keyPoints) ? item.keyPoints.map((point) => normalizeWhitespace(String(point))).filter(Boolean).slice(0, 5) : [],
    difficulty: ["easy", "medium", "hard"].includes(item.difficulty) ? item.difficulty : "medium",
    type: item.type === "core" ? "core" : "generated",
    star: {
      situation: normalizeWhitespace(String(item.star?.situation || "")),
      task: normalizeWhitespace(String(item.star?.task || "")),
      action: normalizeWhitespace(String(item.star?.action || "")),
      result: normalizeWhitespace(String(item.star?.result || "")),
    },
  };
}

function parseGeminiResponse(rawText) {
  const match = rawText.match(/\{[\s\S]*\}/);
  if (!match) {
    return { success: false, error: "No JSON found", stage: "gemini" };
  }

  try {
    const parsed = JSON.parse(match[0]);
    const questions = Array.isArray(parsed?.questions) ? parsed.questions.map(normalizeQuestion) : [];
    if (questions.length === 0) {
      return { success: false, error: "Gemini returned no questions", stage: "validation" };
    }
    return { success: true, questions };
  } catch (error) {
    return {
      success: false,
      error: "Invalid JSON from Gemini",
      stage: "gemini",
      debug: error instanceof Error ? error.message : "Unknown parse error",
    };
  }
}

function validateGeneratedQuestions(questions, structuredResume) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { valid: false, error: "No questions returned" };
  }

  const resumeGrounding = unique([
    ...structuredResume.projects,
    ...structuredResume.skills,
    ...structuredResume.technologies,
    ...structuredResume.roles,
  ]).map((item) => item.toLowerCase());

  const deduped = [];
  const seen = new Set();

  for (const question of questions) {
    const questionKey = question.question.toLowerCase();
    if (seen.has(questionKey)) continue;
    seen.add(questionKey);

    if (/tell me about yourself/i.test(question.question)) continue;

    if (question.question.length < 10) continue;
    if (wordCount(question.answer) < 80) continue;
    if (!question.star?.situation || !question.star?.task || !question.star?.action || !question.star?.result) continue;

    const body = `${question.question} ${question.answer}`.toLowerCase();
    const grounded = resumeGrounding.some((term) => term && body.includes(term));
    if (!grounded) continue;

    deduped.push(question);
  }

  if (deduped.length < 3) {
    return { valid: false, error: "Gemini response was too generic or incomplete" };
  }

  return { valid: true, questions: deduped.slice(0, 6) };
}

function buildStarAnswer({ situation, task, action, result }, technologies) {
  const techLine = technologies.length > 0 ? `I used ${technologies.slice(0, 4).join(", ")} to implement the solution.` : "";
  return normalizeWhitespace(
    `Situation: ${situation}. Task: ${task}. Action: ${action}. ${techLine} Result: ${result}. ` +
    "That experience helped me turn requirements into a usable system, handle tradeoffs during development, and explain the impact clearly in an interview setting.",
  );
}

function formatList(values, limit = values.length) {
  const items = values.filter(Boolean).slice(0, limit);
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function generateIntroAnswer(resumeText, structuredResume, jobDescription) {
  const intro = structuredResume.name ? `I’m ${structuredResume.name}` : "I’m a developer";
  const roleFocus = extractRoleFromResume(structuredResume, jobDescription);
  const stack = formatList(
    structuredResume.technologies.length > 0 ? structuredResume.technologies : structuredResume.skills,
    4,
  ) || "React, Node.js, and Python";
  const primaryProject = structuredResume.projects[0] || "a recent project";
  const secondaryProject = structuredResume.projects[1] || "";
  const internshipRole = structuredResume.roles[0] || "internship";

  const projectParts = [];
  if (/diabetes prediction/i.test(primaryProject)) {
    projectParts.push(
      `One of my key projects is ${primaryProject}, where I built and deployed a machine learning workflow that takes user input and returns real-time predictions.`,
    );
  } else if (primaryProject) {
    projectParts.push(
      `One of my key projects is ${primaryProject}, where I built the backend flow, connected the core logic to the interface, and turned it into a usable application.`,
    );
  }

  if (/dog breed classification/i.test(secondaryProject)) {
    projectParts.push(
      `I also worked on ${secondaryProject}, where I developed the prediction flow, exposed it through an API, and made it usable from the frontend.`,
    );
  } else if (secondaryProject) {
    projectParts.push(
      `I’ve also worked on ${secondaryProject}, where I integrated APIs, application logic, and the UI so the feature worked end to end.`,
    );
  }

  const internshipLine = internshipRole && internshipRole !== "internship"
    ? `During my ${internshipRole}, I built REST APIs, worked on backend features, and improved system behavior so the application worked better for users.`
    : "During my internship, I built REST APIs, worked on backend features, and improved system behavior so the application worked better for users.";

  return normalizeWhitespace(
    `${intro}, and I’m focused on ${roleFocus} work. I work with ${stack} to build end-to-end applications. ` +
    `${projectParts.join(" ")} ${internshipLine} ` +
    "I’m looking for an opportunity where I can contribute to real products, take ownership of backend and product-facing work, and keep growing as an engineer.",
  );
}

function buildCoreQuestion(resumeText, structuredResume, jobDescription) {
  return {
    question: "Tell me about yourself.",
    answer: generateIntroAnswer(resumeText, structuredResume, jobDescription),
    keyPoints: unique([
      structuredResume.projects[0],
      structuredResume.projects[1],
      structuredResume.roles[0],
      ...structuredResume.technologies.slice(0, 2),
    ]).slice(0, 5),
    difficulty: "easy",
    type: "core",
  };
}

function withCoreQuestion({ questions, resumeText, structuredResume, jobDescription }) {
  const coreQuestion = buildCoreQuestion(resumeText, structuredResume, jobDescription);
  const generatedQuestions = questions
    .filter((question) => !/tell me about yourself/i.test(question.question))
    .map((question) => ({ ...question, type: "generated" }));

  return [coreQuestion, ...generatedQuestions];
}

function fallbackProject(project) {
  if (/diabetes prediction/i.test(project)) {
    return {
      question: "Explain your Diabetes Prediction System. What problem did it solve and how did you build it?",
      star: {
        situation: "I wanted to build a system that could help users get quick predictions from health-related input data",
        task: "My job was to create the prediction pipeline and make it usable through an application interface",
        action: "I prepared the data flow, built the machine learning logic, connected it to the backend, and exposed the predictions through a simple user-facing flow",
        result: "The final system could accept input, generate predictions in real time, and show how an AI model can be packaged into a usable product",
      },
    };
  }

  return {
    question: `Explain your ${project}. What problem did it solve and how did you build it?`,
    star: {
      situation: `${project} started from a practical need to solve a specific user problem`,
      task: "I needed to turn that idea into a working end-to-end application",
      action: "I designed the flow, implemented the backend and interface pieces, and refined the solution based on how the system behaved in practice",
      result: "The project became a usable application and gave me experience connecting technical implementation to a clear outcome",
    },
  };
}

function fallbackBehavioral(project, role) {
  return {
    question: `Tell me about a challenge you faced while working on ${project || "a recent project"}. How did you handle it?`,
    star: {
      situation: `While working on ${project || "a recent project"}, I ran into implementation issues that affected delivery speed and quality`,
      task: "I had to solve the problem without losing momentum on the rest of the work",
      action: `I broke the issue down, checked what was blocking progress, communicated clearly, and adjusted the implementation so I could keep moving`,
      result: `I delivered a cleaner solution and learned how to handle pressure more effectively, which also helped me in ${role || "internship work"}`,
    },
  };
}

function fallbackHr(role, technologies) {
  const stack = technologies.slice(0, 4).join(", ") || "React, Node.js, and Python";
  return {
    question: `Why are you interested in ${role || "this role"}?`,
    star: {
      situation: `My project and internship work has focused on building products with ${stack}`,
      task: "I wanted to move that experience into a role where I could contribute in a more structured engineering environment",
      action: "I looked for positions where backend work, APIs, product delivery, and practical problem-solving were central to the job",
      result: `That is why ${role || "this role"} stands out to me as a strong fit for the kind of work I have already been building toward`,
    },
  };
}

function generateFallbackQuestions({ resumeText, jobDescription, category, variant }) {
  const structured = extractStructuredResume(resumeText);
  const technologies = structured.technologies.length > 0 ? structured.technologies : structured.skills;
  const role = pickRole(jobDescription);
  const focusProjects = rotate(structured.projects, variant);
  const focusRoles = rotate(structured.roles, variant);

  const items = [];

  if (category === "technical") {
    const projects = focusProjects.length > 0 ? focusProjects.slice(0, 3) : ["recent project"];
    for (const project of projects) {
      const base = fallbackProject(project);
      items.push({
        question: base.question,
        answer: buildStarAnswer(base.star, technologies),
        star: base.star,
      });
    }

    const primaryProject = projects[0] || "a recent project";
    const primarySkill = structured.skills[0] || structured.technologies[0] || "a core backend skill";
    const secondarySkill = structured.skills[1] || structured.technologies[1] || "REST APIs";
    const roleLabel = focusRoles[0] || "my internship";

    items.push({
      question: `How have you used ${primarySkill} in real-world projects?`,
      answer: buildStarAnswer({
        situation: `${primarySkill} was important while I was building ${primaryProject}`,
        task: "I needed to use it in a way that solved the actual project requirement and fit the rest of the stack",
        action: `I used ${primarySkill} directly in the implementation, tested how it behaved with the backend and interface, and refined it until it supported the feature reliably`,
        result: `That gave me hands-on experience with ${primarySkill} and helped me ship a working feature instead of treating the skill as something only listed on a resume`,
      }, technologies),
      star: {
        situation: `${primarySkill} was important while I was building ${primaryProject}`,
        task: "I needed to use it in a way that solved the actual project requirement and fit the rest of the stack",
        action: `I used ${primarySkill} directly in the implementation, tested how it behaved with the backend and interface, and refined it until it supported the feature reliably`,
        result: `That gave me hands-on experience with ${primarySkill} and helped me ship a working feature instead of treating the skill as something only listed on a resume`,
      },
    });

    items.push({
      question: `What did you work on during ${roleLabel}?`,
      answer: buildStarAnswer({
        situation: `During ${roleLabel}, I worked on tasks that needed to improve actual application behavior`,
        task: "I had to understand the existing flow quickly and contribute useful backend and API work",
        action: `I implemented features, worked on ${secondarySkill}, and improved how the system behaved for users by fixing issues and tightening backend flows`,
        result: "That experience gave me practical delivery experience and helped me work with more structure, deadlines, and review-driven development",
      }, technologies),
      star: {
        situation: `During ${roleLabel}, I worked on tasks that needed to improve actual application behavior`,
        task: "I had to understand the existing flow quickly and contribute useful backend and API work",
        action: `I implemented features, worked on ${secondarySkill}, and improved how the system behaved for users by fixing issues and tightening backend flows`,
        result: "That experience gave me practical delivery experience and helped me work with more structure, deadlines, and review-driven development",
      },
    });

    items.push({
      question: `How would you improve the scalability of ${primaryProject}?`,
      answer: buildStarAnswer({
        situation: `${primaryProject} started as a working implementation, but production use would introduce more load and more requests`,
        task: "I needed to think about how I would make the system more resilient and easier to scale",
        action: "I would profile the slow paths, separate expensive work from user-facing requests, improve API efficiency, and add monitoring so the next bottleneck is visible early",
        result: "That would make the system easier to operate, reduce response-time issues, and prepare it for a higher volume of users and data",
      }, technologies),
      star: {
        situation: `${primaryProject} started as a working implementation, but production use would introduce more load and more requests`,
        task: "I needed to think about how I would make the system more resilient and easier to scale",
        action: "I would profile the slow paths, separate expensive work from user-facing requests, improve API efficiency, and add monitoring so the next bottleneck is visible early",
        result: "That would make the system easier to operate, reduce response-time issues, and prepare it for a higher volume of users and data",
      },
    });

    items.push({
      question: `How have you used ${secondarySkill} while building backend features?`,
      answer: buildStarAnswer({
        situation: `${secondarySkill} came up when I needed to connect user-facing features with backend behavior`,
        task: "I had to make sure the implementation was reliable and fit the project architecture",
        action: `I used ${secondarySkill} in the backend flow, tested how it handled real requests, and refined the logic so it supported the end-to-end feature cleanly`,
        result: `That helped me understand how ${secondarySkill} contributes to a working product and improved the quality of the final implementation`,
      }, technologies),
      star: {
        situation: `${secondarySkill} came up when I needed to connect user-facing features with backend behavior`,
        task: "I had to make sure the implementation was reliable and fit the project architecture",
        action: `I used ${secondarySkill} in the backend flow, tested how it handled real requests, and refined the logic so it supported the end-to-end feature cleanly`,
        result: `That helped me understand how ${secondarySkill} contributes to a working product and improved the quality of the final implementation`,
      },
    });
  } else if (category === "behavioral") {
    const primaryProject = focusProjects[0] || "a recent project";
    const roleLabel = focusRoles[0] || "my internship";
    for (let index = 0; index < 4; index += 1) {
      const base = fallbackBehavioral(primaryProject, roleLabel);
      items.push({
        question: index === 0 ? base.question : `During ${roleLabel}, how did you prioritize tasks when multiple things were urgent?`,
        answer: index === 0
          ? buildStarAnswer(base.star, technologies)
          : buildStarAnswer({
            situation: `During ${roleLabel}, I had multiple tasks competing for attention at the same time`,
            task: "I needed to decide what to handle first while keeping the overall delivery on track",
            action: "I prioritized by impact and dependency, aligned with the team, and focused first on tasks that unblocked the most progress",
            result: "That helped me deliver consistently without losing quality, and it improved the way I handled workload pressure",
          }, technologies),
        star: index === 0 ? base.star : {
          situation: `During ${roleLabel}, I had multiple tasks competing for attention at the same time`,
          task: "I needed to decide what to handle first while keeping the overall delivery on track",
          action: "I prioritized by impact and dependency, aligned with the team, and focused first on tasks that unblocked the most progress",
          result: "That helped me deliver consistently without losing quality, and it improved the way I handled workload pressure",
        },
      });
    }
  } else {
    for (let index = 0; index < 4; index += 1) {
      const base = fallbackHr(role, technologies);
      items.push({
        question: index === 0 ? base.question : index === 1
          ? "Tell me about yourself."
          : "What makes you a strong fit for this opportunity?",
        answer: index === 0
          ? buildStarAnswer(base.star, technologies)
          : index === 1
            ? normalizeWhitespace(
              `I’m ${structured.name || "a full-stack developer"} and I work with ${technologies.slice(0, 4).join(", ") || "React, Node.js, and Python"} to build end-to-end applications. ` +
              `Projects like ${structured.projects[0] || "my recent work"} helped me build APIs, connect backend logic to frontend flows, and turn technical ideas into usable systems. ` +
              `My internship experience gave me practical exposure to delivery, debugging, and improving how applications behave for users. ` +
              `I’m looking for a role where I can contribute to production work and keep growing through real engineering problems.`,
            )
            : buildStarAnswer({
              situation: "My resume combines project work, internship experience, and practical backend development",
              task: "I needed to build enough depth to contribute to a real engineering team",
              action: "I focused on building complete systems, working with APIs and backend logic, and improving how features behave for users",
              result: "That gives me a strong fit for this opportunity because I can contribute beyond theory and work on real product delivery",
            }, technologies),
        star: index === 0 ? base.star : index === 1 ? {
          situation: "",
          task: "",
          action: "",
          result: "",
        } : {
          situation: "My resume combines project work, internship experience, and practical backend development",
          task: "I needed to build enough depth to contribute to a real engineering team",
          action: "I focused on building complete systems, working with APIs and backend logic, and improving how features behave for users",
          result: "That gives me a strong fit for this opportunity because I can contribute beyond theory and work on real product delivery",
        },
      });
    }
  }

  return withCoreQuestion({
    questions: items.slice(0, category === "technical" ? 5 : 4),
    resumeText,
    structuredResume: structured,
    jobDescription,
  });
}

async function callGeminiWithModel({ prompt, apiKey, model }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    console.log("[INTERVIEW ENGINE] gemini start", { model });
    lastGeminiCallAt = Date.now();
    const url = `https://generativelanguage.googleapis.com/v1/models/${model}:generateContent?key=${apiKey}`;
    const response = await fetch(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
        signal: controller.signal,
      },
    );

    const data = await response.json().catch(() => ({}));
    console.log("Gemini raw response:", JSON.stringify(data));
    console.log("[INTERVIEW ENGINE] gemini response:", {
      ok: response.ok,
      status: response.status,
      hasCandidates: Array.isArray(data?.candidates) && data.candidates.length > 0,
      model,
    });

    if (!response.ok) {
      return {
        success: false,
        error: data?.error?.message || `Gemini HTTP ${response.status}`,
        stage: "gemini",
        model,
      };
    }

    const rawText = extractGeminiText(data);
    if (!rawText) {
      return { success: false, error: "Empty Gemini response", stage: "gemini" };
    }

    return { success: true, rawText, model };
  } catch (error) {
    console.error("[INTERVIEW ENGINE] error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gemini request failed",
      stage: "gemini",
      model,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function getCachedResponse(cacheKey, category, variant) {
  const entry = interviewCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
    interviewCache.delete(cacheKey);
    return null;
  }
  return entry.responses.get(`${category}:${variant}`) || null;
}

function setCachedResponse(cacheKey, category, variant, value) {
  const existing = interviewCache.get(cacheKey) || { createdAt: Date.now(), responses: new Map() };
  existing.createdAt = Date.now();
  existing.responses.set(`${category}:${variant}`, value);
  interviewCache.set(cacheKey, existing);
}

export async function generateInterviewQuestions({ resumeText, jobDescription, category, variant = 0 }) {
  console.log("[INTERVIEW ENGINE] request received");

  if (typeof resumeText !== "string" || !resumeText.trim()) {
    return { success: false, error: "resumeText is required", stage: "validation" };
  }
  if (typeof jobDescription !== "string" || !jobDescription.trim()) {
    return { success: false, error: "jobDescription is required", stage: "validation" };
  }

  const safeCategory = ["technical", "behavioral", "hr"].includes(category) ? category : "technical";
  const safeVariant = Number.isFinite(Number(variant)) ? Number(variant) : 0;
  const structured = extractStructuredResume(resumeText);
  const role = pickRole(jobDescription);
  const requestKey = buildRequestKey({ resumeText, jobDescription, category: safeCategory });
  const cacheKey = `${requestKey}:${role}`;
  const recentRequest = userRequests.get(requestKey);
  if (recentRequest && (Date.now() - recentRequest.timestamp) < REQUEST_COOLDOWN_MS) {
    const cachedRecent = getCachedResponse(cacheKey, safeCategory, safeVariant);
    if (cachedRecent) {
      return { ...cachedRecent, cached: true };
    }
  }

  const cached = getCachedResponse(cacheKey, safeCategory, safeVariant);
  if (cached) {
    userRequests.set(requestKey, { timestamp: Date.now() });
    return { ...cached, cached: true };
  }

  const API_KEY = process.env.GEMINI_API_KEY;
  console.log("Gemini key exists:", !!process.env.GEMINI_API_KEY);
  if (!API_KEY) {
    console.error("❌ GEMINI_API_KEY missing");
  }
  const focusMode = getFocusMode(safeVariant);
  const prompt = buildPrompt({ resumeText, jobDescription, category: safeCategory, focusMode });

  let result = null;
  const geminiCoolingDown = (Date.now() - lastGeminiCallAt) < GEMINI_COOLDOWN_MS;
  if (API_KEY) {
    if (geminiCoolingDown) {
      result = { success: false, error: "Gemini cooling down to avoid quota exhaustion", stage: "gemini" };
    } else {
      const geminiResponse = await callGeminiWithModel({
        prompt,
        apiKey: API_KEY,
        model: GEMINI_PRIMARY_MODEL,
      });
      if (!geminiResponse.success) {
        console.error("[INTERVIEW ENGINE] error stage:", geminiResponse.stage, geminiResponse.error);
        result = geminiResponse;
      } else {
        const parsed = parseGeminiResponse(geminiResponse.rawText);
        if (!parsed.success) {
          console.error("[INTERVIEW ENGINE] error stage:", parsed.stage, parsed.error);
          result = parsed;
        } else {
          const validated = validateGeneratedQuestions(parsed.questions, structured);
          if (!validated.valid) {
            console.error("[INTERVIEW ENGINE] error stage:", "validation", validated.error);
            result = { success: false, error: validated.error, stage: "validation" };
          } else {
            const successResponse = {
              success: true,
              questions: withCoreQuestion({
                questions: validated.questions,
                resumeText,
                structuredResume: structured,
                jobDescription,
              }),
              cached: false,
              source: "gemini",
            };
            setCachedResponse(cacheKey, safeCategory, safeVariant, successResponse);
            userRequests.set(requestKey, { timestamp: Date.now() });
            return successResponse;
          }
        }
      }
    }
  } else {
    result = { success: false, error: "Missing GEMINI_API_KEY", stage: "gemini" };
  }

  const fallbackQuestions = generateFallbackQuestions({
    resumeText,
    jobDescription,
    category: safeCategory,
    variant: safeVariant,
  });

  const fallbackResponse = {
    success: true,
    questions: fallbackQuestions,
    cached: false,
    source: "fallback",
    fallbackReason: result?.error || "Gemini unavailable",
  };

  setCachedResponse(cacheKey, safeCategory, safeVariant, fallbackResponse);
  userRequests.set(requestKey, { timestamp: Date.now() });
  return fallbackResponse;
}
