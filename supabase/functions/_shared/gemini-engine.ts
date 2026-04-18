import type { InterviewPrepResult } from "./career-tools.ts";

export type InterviewCategory = "technical" | "behavioral" | "hr";
export type FocusMode = "system-design" | "challenges" | "optimization" | "delivery";

export interface GeminiQuestion {
  question: string;
  answer: string;
  keyPoints: string[];
  difficulty: "easy" | "medium" | "hard";
  source?: "resume" | "job" | "mixed";
}

export interface GeminiEngineSuccess {
  success: true;
  data: {
    questions: GeminiQuestion[];
  };
  prompt: string;
  rawText: string;
  latency: number;
  model: string;
  tokensUsed: number;
}

export interface GeminiEngineFailure {
  success: false;
  error: string;
  stage: "config" | "network" | "gemini" | "parse";
  details?: string;
  prompt?: string;
  raw?: string;
  latency?: number;
  model: string;
}

export type GeminiEngineResult = GeminiEngineSuccess | GeminiEngineFailure;

const GEMINI_MODEL = "gemini-1.5-flash";

function normalizeWhitespace(value: string) {
  return value.replace(/\r/g, "").replace(/\t/g, " ").replace(/[ ]{2,}/g, " ").trim();
}

export function buildInterviewPrompt(
  resumeText: string,
  jobDescription: string,
  category: InterviewCategory,
  focusMode: FocusMode,
) {
  return `
You are an expert technical interviewer.

Your task is to generate HIGH-QUALITY interview questions and answers strictly based on the candidate's resume and job description.

---

CRITICAL RULES (MUST FOLLOW):

1. OUTPUT MUST BE STRICT JSON ONLY
2. DO NOT include markdown
3. DO NOT include explanations
4. DO NOT include any text outside JSON
5. DO NOT hallucinate technologies not present in the resume
6. DO NOT repeat generic phrases like "I am passionate" or "I have experience"
7. Answers must follow STAR method:
   - Situation
   - Task
   - Action
   - Result
8. Each answer must be MINIMUM 100 words
9. Each question must be role-relevant and non-generic
10. Use real project names and skills from the resume

---

OUTPUT FORMAT (STRICT):

{
  "questions": [
    {
      "question": "string",
      "answer": "string (minimum 100 words, STAR structured)",
      "keyPoints": ["point1", "point2", "point3"],
      "difficulty": "easy|medium|hard",
      "source": "resume|job|mixed"
    }
  ]
}

---

VALIDATION BEFORE OUTPUT:

- Ensure JSON is valid
- Ensure all fields are present
- Ensure no trailing commas
- Ensure no comments
- Ensure no extra text before or after JSON

---

INPUT DATA:

Resume:
${resumeText}

---

Job Description:
${jobDescription}

---

Category:
${category}

Focus Mode:
${focusMode}

---

Now generate 5 high-quality interview questions and answers.
`.trim();
}

function extractTextFromGemini(data: Record<string, unknown>) {
  const candidates = Array.isArray(data.candidates) ? data.candidates : [];
  const firstCandidate = candidates[0] as Record<string, unknown> | undefined;
  const content = firstCandidate?.content as Record<string, unknown> | undefined;
  const parts = Array.isArray(content?.parts) ? content?.parts : [];
  const firstPart = parts[0] as Record<string, unknown> | undefined;
  return typeof firstPart?.text === "string" ? firstPart.text : "";
}

function extractTokenUsage(data: Record<string, unknown>) {
  const usage = data.usageMetadata as Record<string, unknown> | undefined;
  const total = usage?.totalTokenCount;
  return typeof total === "number" ? total : 0;
}

function parseGeminiJson(raw: string): GeminiEngineSuccess["data"] | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;

  const parsed = JSON.parse(match[0]) as InterviewPrepResult;
  if (!parsed || !Array.isArray(parsed.questions)) return null;

  return {
    questions: parsed.questions.map((question) => ({
      question: normalizeWhitespace(question.question),
      answer: normalizeWhitespace(question.answer),
      keyPoints: Array.isArray(question.keyPoints)
        ? question.keyPoints.map((point) => normalizeWhitespace(String(point))).filter(Boolean).slice(0, 5)
        : [],
      difficulty:
        question.difficulty === "hard" || question.difficulty === "medium" || question.difficulty === "easy"
          ? question.difficulty
          : "medium",
      source:
        question.source === "resume" || question.source === "job" || question.source === "mixed"
          ? question.source
          : "mixed",
    })),
  };
}

export async function callGeminiInterviewEngine(args: {
  resumeText: string;
  jobDescription: string;
  category: InterviewCategory;
  focusMode: FocusMode;
  retries?: number;
}): Promise<GeminiEngineResult> {
  const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
  if (!GEMINI_API_KEY) {
    return {
      success: false,
      error: "Missing GEMINI_API_KEY",
      stage: "config",
      model: GEMINI_MODEL,
    };
  }

  const prompt = buildInterviewPrompt(
    args.resumeText,
    args.jobDescription,
    args.category,
    args.focusMode,
  );

  let attempt = 0;
  const maxAttempts = Math.max(1, args.retries ?? 2);

  while (attempt < maxAttempts) {
    attempt += 1;
    const startedAt = Date.now();

    try {
      const response = await Promise.race([
        fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [{ text: prompt }],
                },
              ],
            }),
          },
        ),
        new Promise<Response>((_, reject) => {
          setTimeout(() => reject(new Error("Gemini request timed out")), 5000);
        }),
      ]);

      const latency = Date.now() - startedAt;
      const data = await response.json().catch(() => ({} as Record<string, unknown>));

      if (!response.ok) {
        const message = typeof (data as Record<string, unknown>)?.error === "object"
          ? String(((data as Record<string, unknown>).error as Record<string, unknown>)?.message || `HTTP ${response.status}`)
          : `HTTP ${response.status}`;

        if (attempt < maxAttempts) continue;

        return {
          success: false,
          error: "Gemini API request failed",
          details: message,
          stage: "gemini",
          prompt,
          raw: JSON.stringify(data),
          latency,
          model: GEMINI_MODEL,
        };
      }

      const rawText = extractTextFromGemini(data as Record<string, unknown>);
      if (!rawText) {
        if (attempt < maxAttempts) continue;
        return {
          success: false,
          error: "Empty Gemini response",
          stage: "gemini",
          prompt,
          raw: JSON.stringify(data),
          latency,
          model: GEMINI_MODEL,
        };
      }

      try {
        const parsed = parseGeminiJson(rawText);
        if (!parsed) {
          if (attempt < maxAttempts) continue;
          return {
            success: false,
            error: "No JSON found",
            stage: "parse",
            prompt,
            raw: rawText,
            latency,
            model: GEMINI_MODEL,
          };
        }

        return {
          success: true,
          data: parsed,
          prompt,
          rawText,
          latency,
          model: GEMINI_MODEL,
          tokensUsed: extractTokenUsage(data as Record<string, unknown>),
        };
      } catch (error) {
        if (attempt < maxAttempts) continue;
        return {
          success: false,
          error: "Invalid JSON",
          details: error instanceof Error ? error.message : "Unknown parse error",
          stage: "parse",
          prompt,
          raw: rawText,
          latency,
          model: GEMINI_MODEL,
        };
      }
    } catch (error) {
      if (attempt < maxAttempts) continue;
      return {
        success: false,
        error: "Gemini network failure",
        details: error instanceof Error ? error.message : "Unknown network error",
        stage: "network",
        prompt,
        latency: Date.now() - startedAt,
        model: GEMINI_MODEL,
      };
    }
  }

  return {
    success: false,
    error: "Gemini request failed",
    stage: "gemini",
    prompt,
    model: GEMINI_MODEL,
  };
}

export async function testGeminiEngine() {
  const result = await callGeminiInterviewEngine({
    resumeText: "React developer with Node.js, MongoDB, REST APIs, and project delivery experience.",
    jobDescription: "Looking for a full stack developer who can build APIs and user-facing features.",
    category: "technical",
    focusMode: "delivery",
    retries: 1,
  });

  if (!result.success) {
    return {
      status: "error",
      success: false,
      latency: result.latency ?? 0,
      model: result.model,
      preview: result.error,
    };
  }

  return {
    status: "success",
    success: true,
    latency: result.latency,
    model: result.model,
    preview: result.rawText.slice(0, 100),
  };
}
