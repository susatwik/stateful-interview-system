import { checkTechnicalFact, detectAntiGaming, detectConfidenceLevel } from "./RuleEngine.mjs";

const GEMINI_EVALUATOR_MODEL = process.env.GEMINI_EVALUATOR_MODEL || "gemini-2.5-flash";
const GEMINI_EVALUATOR_FALLBACK_MODEL = process.env.GEMINI_EVALUATOR_FALLBACK_MODEL || "gemini-1.5-pro";
const EVALUATOR_TIMEOUT_MS = Number(process.env.GEMINI_EVALUATOR_TIMEOUT_MS || 7000);

function normalizeWhitespace(value = "") {
  return String(value).replace(/\r/g, "\n").replace(/[^\S\n]+/g, " ").trim();
}

function buildEvaluationPrompt({ question, answer, role, category, ruleViolations = [] }) {
  const ruleContext = ruleViolations.length > 0 
    ? `The following potential issues were detected by the rule engine: ${ruleViolations.join(". ")}. Incorporate these into your technicalCorrectness and score.`
    : "";

  return `
You are a senior hiring manager at a Top-Tier Tech Company (Google, Meta, Amazon).

Evaluate the candidate's response with EXTREME RIGOR. We are looking for "Signals", not just a summary.

Question:
${question}

Answer:
${answer}

Role:
${role}

Category:
${category}

${ruleContext}

Return STRICT JSON ONLY:

{
  "score": number (0-10),
  "decision": "pass" | "borderline" | "fail",
  "technicalCorrectness": {
    "score": number (0-10),
    "reason": "string explaining technical inaccuracy if any"
  },
  "confidenceLevel": number (0-100),
  "signals": {
    "ownership": "low" | "medium" | "high",
    "depth": "low" | "medium" | "high",
    "metrics": "present" | "missing",
    "clarity": "low" | "medium" | "high",
    "ideaQuality": number (0-10),
    "implementationDepth": number (0-10),
    "clarityScore": number (0-10),
    "intentMet": boolean
  },
  "claims": [
    { "type": "latency" | "processing" | "state" | "availability", "value": "string" }
  ],
  "decisions": [
    { "component": "string", "tradeoff": "string", "alternative": "string" }
  ],
  "failureModeDiscussed": boolean,
  "strengths": ["string"],
  "weaknesses": ["string"],
  "improvement": "string",
  "followUpQuestion": "string"
}

Signal Definitions:
- TECHNICAL CORRECTNESS: 
  - 10: Perfect. 
  - <6: Incorrect claims (e.g. wrong protocol behavior, ACID property misuse).
- INTENT MET: Did the candidate answer the *actual* question or did they dodge/deflect?
- IDEA QUALITY: Novelty and soundness of the architectural approach.

IMPORTANT: Return ONLY JSON.
`.trim();
}

function safeFallbackEvaluation() {
  return {
    score: 5,
    decision: "borderline",
    signals: {
      ownership: "medium",
      depth: "low",
      metrics: "missing",
      clarity: "medium"
    },
    claims: [],
    decisions: [],
    failureModeDiscussed: false,
    strengths: ["Answer is structured"],
    weaknesses: ["Missing metrics"],
    improvement: "Add measurable impact and personal ownership",
    followUpQuestion: "Can you walk me through your specific contribution?",
  };
}

function estimateTokens(text = "") {
  return Math.max(1, Math.ceil(String(text).length / 4));
}

function estimateCostUsd({ inputTokens = 0, outputTokens = 0, model = GEMINI_EVALUATOR_MODEL }) {
  const pricing =
    model === "gemini-1.5-pro"
      ? { inputPerMillion: 3.5, outputPerMillion: 10.5 }
      : { inputPerMillion: 0.35, outputPerMillion: 1.05 };

  return Number(
    (
      (inputTokens / 1_000_000) * pricing.inputPerMillion +
      (outputTokens / 1_000_000) * pricing.outputPerMillion
    ).toFixed(6),
  );
}

function safeParse(text) {
  try {
    console.log("Raw Gemini response:", text);
    const raw = normalizeWhitespace(text);
    const startIndex = raw.indexOf("{");
    const endIndex = raw.lastIndexOf("}");
    if (startIndex === -1 || endIndex === -1) throw new Error("No JSON found");

    const jsonPart = raw.slice(startIndex, endIndex + 1);
    const parsed = JSON.parse(jsonPart);
    
    const normalized = {
      score: Number.isFinite(Number(parsed.score)) ? Math.max(0, Math.min(10, Number(parsed.score))) : 0,
      decision: ["pass", "borderline", "fail"].includes(parsed.decision) ? parsed.decision : "fail",
      technicalCorrectness: {
        score: Number.isFinite(Number(parsed.technicalCorrectness?.score)) ? Math.max(0, Math.min(10, Number(parsed.technicalCorrectness.score))) : 10,
        reason: normalizeWhitespace(parsed.technicalCorrectness?.reason || ""),
      },
      confidenceLevel: Number.isFinite(Number(parsed.confidenceLevel)) ? Math.max(0, Math.min(100, Number(parsed.confidenceLevel))) : 80,
      signals: {
        ownership: ["low", "medium", "high"].includes(parsed.signals?.ownership) ? parsed.signals.ownership : "low",
        depth: ["low", "medium", "high"].includes(parsed.signals?.depth) ? parsed.signals.depth : "low",
        metrics: ["present", "missing"].includes(parsed.signals?.metrics) ? parsed.signals.metrics : "missing",
        clarity: ["low", "medium", "high"].includes(parsed.signals?.clarity) ? parsed.signals.clarity : "low",
        ideaQuality: Number(parsed.signals?.ideaQuality) || 5,
        implementationDepth: Number(parsed.signals?.implementationDepth) || 5,
        clarityScore: Number(parsed.signals?.clarityScore) || 5,
        intentMet: !!parsed.signals?.intentMet,
      },
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      failureModeDiscussed: !!parsed.failureModeDiscussed,
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 3) : [],
      weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses.slice(0, 3) : [],
      improvement: normalizeWhitespace(parsed.improvement || ""),
      followUpQuestion: normalizeWhitespace(parsed.followUpQuestion || ""),
    };
    console.log("Parsed signal-based result:", normalized);
    return normalized;
  } catch (err) {
    console.error("Parse error:", err.message, "Text:", text);
    return safeFallbackEvaluation();
  }
}

export async function evaluateAnswer({ question, answer, role, category }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      success: false,
      error: "Missing GEMINI_API_KEY",
      stage: "server",
    };
  }

  // --- Hybrid Validation Phase 1: Rule Engine ---
  const ruleViolations = [];
  const techFactCheck = checkTechnicalFact(answer);
  if (techFactCheck) ruleViolations.push(techFactCheck.message);

  const antiGamingCheck = detectAntiGaming(answer);
  if (antiGamingCheck) ruleViolations.push(antiGamingCheck.message);

  const confidenceDetection = detectConfidenceLevel(answer);
  
  const prompt = buildEvaluationPrompt({ question, answer, role, category, ruleViolations });

  try {
    console.log(`[EVALUATOR ${new Date().toISOString()}] gemini request start`, { role, category });

    for (const model of [GEMINI_EVALUATOR_MODEL, GEMINI_EVALUATOR_FALLBACK_MODEL]) {
      console.log("Using model:", model);

      let data = {};
      let successResponse = false;

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), EVALUATOR_TIMEOUT_MS);

        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1/models/${model}:generateContent?key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
              }),
              signal: controller.signal,
            },
          );

          data = await res.json().catch(() => ({}));
          console.log("[EVALUATOR] gemini response", { ok: res.ok, status: res.status, model, attempt });

          if (!res.ok) {
            const errorMessage = data?.error?.message || "Evaluation failed";
            console.error("[EVALUATOR] model failed", { model, attempt, error: errorMessage });
            if (attempt === 1) {
              continue;
            }
            break;
          }

          successResponse = true;
          break;
        } catch (error) {
          console.error("[EVALUATOR] request error", {
            model,
            attempt,
            error: error instanceof Error ? error.message : "Unknown Gemini failure",
          });
          if (attempt === 2) break;
        } finally {
          clearTimeout(timeout);
        }
      }

      if (!successResponse) {
        continue;
      }

      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
      const evaluation = safeParse(text);

      // --- Rule-based Overrides & Augmentation ---
      if (techFactCheck) {
        evaluation.technicalCorrectness.score = Math.min(evaluation.technicalCorrectness.score, 4);
        if (!evaluation.technicalCorrectness.reason.includes(techFactCheck.message)) {
          evaluation.technicalCorrectness.reason = `${techFactCheck.message} ${evaluation.technicalCorrectness.reason}`.trim();
        }
      }

      if (antiGamingCheck) {
        evaluation.score = Math.min(evaluation.score, 5);
        evaluation.weaknesses.push(`Signal: ${antiGamingCheck.flag}`);
      }

      evaluation.confidenceLevel = confidenceDetection === "uncertain" ? Math.min(evaluation.confidenceLevel, 40) : 
                                   confidenceDetection === "overconfident" ? Math.max(evaluation.confidenceLevel, 90) : 
                                   evaluation.confidenceLevel;

      return {
        success: true,
        fallback: false,
        evaluation,
        usage: {
          model,
          inputTokens: estimateTokens(prompt),
          outputTokens: estimateTokens(text),
          estimatedCostUsd: estimateCostUsd({
            inputTokens: estimateTokens(prompt),
            outputTokens: estimateTokens(text),
            model,
          }),
        },
        ruleEngineState: {
          techFactCheck,
          antiGamingCheck,
          confidenceDetection
        }
      };
    }

    return {
      success: true,
      fallback: true,
      evaluation: safeFallbackEvaluation(),
      error: "Gemini evaluation unavailable. Using fallback scoring.",
      usage: {
        model: "fallback",
        inputTokens: estimateTokens(prompt),
        outputTokens: 0,
        estimatedCostUsd: 0,
      },
    };
  } catch (error) {
    return {
      success: true,
      fallback: true,
      evaluation: safeFallbackEvaluation(),
      error: error instanceof Error ? error.message : "Gemini evaluation failed",
      usage: {
        model: "fallback",
        inputTokens: estimateTokens(prompt),
        outputTokens: 0,
        estimatedCostUsd: 0,
      },
    };
  }
}
