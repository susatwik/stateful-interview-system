import crypto from "node:crypto";
import { evaluateAnswer } from "./evaluator.mjs";
import { checkTechnicalFact, detectAntiGaming, detectConfidenceLevel, getVerbosityLimit } from "./RuleEngine.mjs";
import { createSessionId, getActiveSessionForUser, getSession, saveSession } from "./session-store.mjs";
import { getSupabaseAdmin } from "./supabase-admin.mjs";

const KNOWN_PROJECTS = [
  "Diabetes Prediction System",
  "Pawdentify",
  "Dog Breed Classification",
  "Zero Waste Recipe Generator",
  "Resume Scorer",
  "Personal Portfolio",
];

const KNOWN_SKILLS = [
  "React",
  "Node.js",
  "Express.js",
  "MongoDB",
  "Python",
  "JavaScript",
  "TypeScript",
  "REST APIs",
  "Flask",
  "Docker",
  "Tailwind CSS",
  "Next.js",
];

const TOPICS = [
  "Architecture",
  "Implementation",
  "Decisions & Tradeoffs",
  "Failure Modes & Resilience",
  "Scaling & Limits",
];

const PATHS = {
  STRONG: ["Architecture", "Implementation", "Decisions & Tradeoffs", "Failure Modes & Resilience", "Scaling & Limits", "Bar Raiser"],
  BORDERLINE: ["Architecture", "Implementation", "Clarification", "Recovery", "Architecture"],
  WEAK: ["Architecture", "Implementation", "Correction", "Fundamentals", "Exit"]
};

const INTENTS = ["depth", "tradeoff", "failure", "ownership", "scale"];

const DRILL_DOWN_STEPS = {
  SURFACE: "what",
  IMPLEMENTATION: "how",
  DECISION: "why",
  FAILURE: "failure",
  SCALING: "scaling",
  EDGE_CASES: "edge_cases",
  CONCURRENCY: "concurrency",
};

const CONTRADICTION_RULES = [
  { 
    pair: ["latency:low", "processing:batch"], 
    message: "Earlier you emphasized low latency. Why are you now using batch processing for this component?" 
  },
  { 
    pair: ["state:stateless", "local session storage:true"], 
    message: "You mentioned the service is stateless. Why are you storing session data in local memory?" 
  },
  { 
    pair: ["availability:high", "single instance:true"], 
    message: "You're aiming for high availability, but your architecture has a single point of failure. How do you reconcile that?" 
  }
];

const TOPIC_TEMPLATES = {
  "Architecture": {
    what: "Walk me through the high-level architecture of your project {project}.",
    how: "How do the different components interact synchronously? Walk me through a single request flow.",
    why: "Given your {role} background, why did you choose this specific architectural pattern? What were the alternatives?",
    failure: "What is the single point of failure in this design? What happens if that node goes down?",
    scaling: "How does this architecture behave when the request volume increases 10x? Where is the first bottleneck?",
    edge_cases: "What happens if a network partition occurs between your components? How do you ensure consistency?",
    concurrency: "How do you handle race conditions or distributed locks if two clients try to update the same resource simultaneously?",
  },
  "Implementation": {
    what: "Tell me about the core data structures you used in {project}.",
    how: "How did you implement the {component} exactly? Talk me through the algorithm or logic.",
    why: "Why did you choose that specific implementation? What was the tradeoff in terms of time vs space complexity?",
    failure: "What happens if the underlying storage for {component} becomes unavailable? How does the code handle that exception?",
    scaling: "If you have a million concurrent users, how does your implementation of {component} handle the memory pressure?",
    edge_cases: "What are the edge cases for your {component} logic? What happens with empty inputs or extreme values?",
    concurrency: "Is your implementation of {component} thread-safe? How do you manage concurrent access to shared state?",
  }
};

function normalizeWhitespace(value = "") {
  return String(value).replace(/\r/g, "\n").replace(/[^\S\n]+/g, " ").trim();
}

function tokenizeWords(value = "") {
  return normalizeWhitespace(value).split(/\s+/).filter(Boolean);
}

function hashId(value) {
  return crypto.createHash("sha1").update(value).digest("hex").slice(0, 12);
}

function extractRole(jobDescription) {
  const normalized = jobDescription.toLowerCase();
  if (normalized.includes("full stack developer")) return "full stack developer";
  if (normalized.includes("frontend developer")) return "frontend developer";
  if (normalized.includes("backend developer")) return "backend developer";
  if (normalized.includes("software engineer")) return "software engineer";
  if (normalized.includes("data scientist")) return "data scientist";
  if (normalized.includes("developer")) return "developer";
  if (normalized.includes("engineer")) return "engineer";
  return "target role";
}

function extractResumeFacts(resumeText, jobDescription) {
  const normalizedResume = resumeText.toLowerCase();
  const projects = KNOWN_PROJECTS.filter((project) => normalizedResume.includes(project.toLowerCase()));
  const skills = KNOWN_SKILLS.filter((skill) => normalizedResume.includes(skill.toLowerCase()));
  const role = extractRole(jobDescription);
  return { projects, skills, role };
}

function analyzeSignals(answer, session, evaluation = null) {
  const wordCount = tokenizeWords(answer).length;
  const evalSignals = evaluation?.signals || {
    ownership: "low",
    depth: "low",
    metrics: "missing",
    clarity: "low"
  };

  // depthScore calculation
  const depthScore = 
    (evalSignals.ownership === "high" ? 1 : 0) +
    (evalSignals.depth === "high" ? 1 : 0) +
    (evalSignals.metrics === "present" ? 1 : 0) +
    (evalSignals.clarity === "high" ? 1 : 0);

  return {
    wordCount,
    ...evalSignals,
    depthScore,
    technicalCorrectness: evaluation?.technicalCorrectness || { score: 10, reason: "" },
    confidenceLevel: evaluation?.confidenceLevel || 80,
    claims: evaluation?.claims || [],
    decisions: evaluation?.decisions || [],
    failureModeDiscussed: !!evaluation?.failureModeDiscussed,
    intentMet: !!evaluation?.signals?.intentMet,
    ruleEngineState: evaluation?.ruleEngineState || {}
  };
}

function updateSessionMemory(session, signals, evaluation) {
  const weakAreas = [...(session.extracted.weakAreas || [])];
  const unresolvedMistakes = [...(session.unresolvedMistakes || [])];
  let consecutiveWeaknesses = session.consecutiveWeaknesses || 0;

  const isSignificantWeakness = evaluation.score < 5 || (signals.technicalCorrectness?.score < 5);
  
  if (signals.technicalCorrectness?.score < 6) {
    unresolvedMistakes.push({
      turn: session.turn,
      topic: session.currentTopic,
      error: signals.technicalCorrectness.reason
    });
  }

  if (isSignificantWeakness) {
    consecutiveWeaknesses += 1;
  } else {
    consecutiveWeaknesses = 0;
  }

  if (signals.metrics === "missing" && !weakAreas.includes("metrics")) weakAreas.push("metrics");
  if (signals.ownership === "low" && !weakAreas.includes("ownership")) weakAreas.push("ownership");

  const claims = [...(session.claims || []), ...signals.claims];
  const decisions = [...(session.decisions || []), ...signals.decisions];
  
  // Adaptive Pathing Logic
  let path = session.path || "BORDERLINE";
  const avgScore = (session.history.reduce((sum, h) => sum + (h.score || 0), 0) + (evaluation.score || 0)) / (session.turn + 1);
  
  if (avgScore >= 7.5 && session.turn >= 3) path = "STRONG";
  else if (avgScore < 5 && session.turn >= 3) path = "WEAK";
  else if (session.turn >= 3) path = "BORDERLINE";

  // Topic Tracking
  let currentTopic = session.currentTopic || PATHS[path][0];
  let topicDepthScore = (session.topicDepthScore || 0) + signals.depthScore;
  
  const pathTopics = PATHS[path];
  const currentTopicIndex = pathTopics.indexOf(currentTopic);
  
  if (topicDepthScore >= 4 && currentTopicIndex < pathTopics.length - 1) {
    currentTopic = pathTopics[currentTopicIndex + 1];
    topicDepthScore = 0; 
  }

  // Live Signals Tracking
  const liveSignals = session.liveSignals || { strengths: [], risks: [], confidence: 50 };
  
  if (evaluation.score >= 8 && !liveSignals.strengths.includes(currentTopic)) {
    liveSignals.strengths.push(currentTopic);
  }
  
  if (signals.ruleEngineState?.techFactCheck && !liveSignals.risks.includes("technical inaccuracies")) {
    liveSignals.risks.push("technical inaccuracies");
  }
  
  if (signals.ruleEngineState?.antiGamingCheck && !liveSignals.risks.includes("vague metrics")) {
    liveSignals.risks.push("vague metrics");
  }

  // Smoothing confidence vs correctness mapping
  const confidenceLevel = signals.confidenceLevel;
  const correctness = signals.technicalCorrectness.score;
  let confidenceStatus = "neutral";
  if (confidenceLevel > 80 && correctness < 5) confidenceStatus = "overconfident";
  else if (confidenceLevel < 40 && correctness > 8) confidenceStatus = "uncertain but correct";

  liveSignals.status = confidenceStatus;
  liveSignals.confidence = Math.round((liveSignals.confidence * 0.7) + (signals.confidenceLevel * 0.3));

  return {
    ...session,
    consecutiveWeaknesses,
    currentTopic,
    topicDepthScore,
    claims,
    decisions,
    liveSignals,
    path,
    unresolvedMistakes,
    extracted: {
      ...session.extracted,
      weakAreas,
    },
    lastAnswerScore: evaluation?.score ?? null,
  };
}

function checkContradictions(newClaims, sessionClaims) {
  const allClaims = [...sessionClaims, ...newClaims];
  for (const rule of CONTRADICTION_RULES) {
    const matchingClaims = allClaims.filter(c => 
      rule.pair.some(p => {
        const [type, val] = p.split(":");
        return c.type === type && c.value.toLowerCase().includes(val);
      })
    );

    // If both parts of the rule's pair are present in the claims, check if they are in the same component/context
    // For simplicity, we flag if any two claims in the history hit the rule
    const typesFound = new Set(matchingClaims.map(c => c.type));
    const ruleTypes = new Set(rule.pair.map(p => p.split(":")[0]));
    
    if (Array.from(ruleTypes).every(t => typesFound.has(t))) {
      return rule.message;
    }
  }
  return null;
}

function deriveTone(session, signals, score) {
  if (session.consecutiveWeaknesses >= 2) return "pressure";
  if (score >= 8) return "positive";
  return "neutral";
}

function getDynamicQuestion(session) {
  const topic = session.currentTopic;
  const project = session.extracted.projects?.[0] || "your system";
  const role = session.extracted.role || "this role";
  const decisions = session.decisions || [];
  const latestDecision = decisions[decisions.length - 1];
  
  // Silent Judgment Revisit Phase
  if (session.turn >= 6 && session.unresolvedMistakes?.length > 0) {
    const mistake = session.unresolvedMistakes.shift();
    return `Earlier we touched on ${mistake.topic}. You mentioned ${mistake.error.split(".")[0]}. Looking back, would you still approach it that way, or is there a specific edge case we missed?`;
  }

  // Assumption Attack
  if (session.turn === 4 || session.turn === 8) {
    return "You're assuming the network is reliable and the underlying storage provides strong consistency here. What if that's not true?";
  }

  // Failure Cascade
  const history = session.history || [];
  const lastSignals = history[history.length - 1]?.signals;
  if (lastSignals?.failureModeDiscussed) {
    return "And if *that* failover mechanism itself fails during a peak load, what is the next layer of defense?";
  }

  // Determine drill-down level based on history for this topic
  const topicHistory = session.history.filter(h => h.topic === topic);
  const levelIndex = Math.min(topicHistory.length, Object.values(DRILL_DOWN_STEPS).length - 1);
  const level = Object.values(DRILL_DOWN_STEPS)[levelIndex];

  const template = TOPIC_TEMPLATES[topic]?.[level] || TOPIC_TEMPLATES["Architecture"][level];
  
  return template
    .replace("{project}", project)
    .replace("{role}", role)
    .replace("{component}", latestDecision?.component || "the main component");
}

function getFinalVerdict(session) {
  const history = session.history || [];
  const weakAreas = session.extracted.weakAreas || [];
  const avgScore = history.reduce((sum, h) => sum + (h.score || 0), 0) / (history.length || 1);
  const confidence = session.liveSignals?.confidence || 50;

  // Recruiter Output Mode Logic
  const strengths = session.liveSignals?.strengths || [];
  const risks = session.liveSignals?.risks || [];
  
  const fatalFlaws = [];
  if (weakAreas.includes("ownership")) fatalFlaws.push("Consistently low ownership Signal (uses 'we' instead of 'I')");
  if (history.some(h => h.signals?.depth === "low" && h.turn > 3)) fatalFlaws.push("Persistent lack of technical depth in advanced stages");
  if (avgScore < 5) fatalFlaws.push("Overall technical bar not met");

  const hire = fatalFlaws.length === 0 && avgScore >= 6.5;

  return {
    verdict: hire ? "Hire" : "No Hire",
    confidence: Math.round(avgScore * 10),
    recruiterSummary: {
      executiveSummary: hire 
        ? "Candidate demonstrated strong ownership and technical depth. Minimal coaching required for core tasks."
        : "Candidate failed to reach required technical depth. Major concerns identified in ownership and consistency.",
      buySignals: strengths,
      sellSignals: risks,
      recommendation: hire 
        ? "Proceed to team matching. Strongest alignment with Architecture and Scaling." 
        : "Do not move forward. Re-evaluate in 6 months after more hands-on implementation experience."
    }
  };
}

function buildInitialSession(resumeText, jobDescription) {
  const facts = extractResumeFacts(resumeText, jobDescription);
  return {
    id: createSessionId(),
    history: [],
    consecutiveWeaknesses: 0,
    currentTopic: PATHS.BORDERLINE[0],
    topicDepthScore: 0,
    claims: [],
    decisions: [],
    unresolvedMistakes: [],
    path: "BORDERLINE",
    extracted: {
      projects: facts.projects,
      skills: facts.skills,
      weakAreas: [],
      role: facts.role,
    },
    currentQuestion: "Tell me about yourself.",
    lastAnswerScore: null,
    askedQuestions: ["Tell me about yourself."],
    turn: 0,
    usage: {
      requestsCount: 0,
      aiTokensInput: 0,
      aiTokensOutput: 0,
      estimatedAiCostUsd: 0,
      aiModel: null,
    },
  };
}

async function persistInterviewSnapshot({ session, metadata = {}, verdict = null }) {
  const userId = metadata.userId;
  if (!userId || !session?.id) return;
  try {
    const supabase = getSupabaseAdmin();
    const historyMessages = (session.history || []).flatMap((item) => {
      const entries = [
        { role: "assistant", content: item.question || "" },
        { role: "user", content: item.answer || "" },
      ];

      if (item.followUpQuestion) {
        entries.push({ role: "assistant", content: item.followUpQuestion });
      }

      return entries.filter((entry) => entry.content);
    });

    const communication = session.liveSignals?.confidence || null;
    const technical = session.lastAnswerScore ? Math.round(session.lastAnswerScore * 10) : null;
    const confidence = session.liveSignals?.confidence || null;
    const overallScore = [communication, technical, confidence].filter((value) => typeof value === "number");

    const payload = {
      session_id: session.id,
      user_id: userId,
      job_description: metadata.jobDescription || null,
      messages: historyMessages,
      communication_score: communication,
      technical_score: technical,
      confidence_score: confidence,
      overall_score: overallScore.length ? Math.round(overallScore.reduce((sum, value) => sum + value, 0) / overallScore.length) : null,
      interview_role: session.extracted?.role || null,
      feedback: session.history?.[session.history.length - 1]?.feedback || null,
      strengths: session.liveSignals?.strengths || [],
      improvements: session.extracted?.weakAreas || [],
      verdict: verdict?.verdict || null,
      signals: {
        currentTopic: session.currentTopic,
        liveSignals: session.liveSignals,
        claims: session.claims || [],
        decisions: session.decisions || [],
        history: session.history || [],
        extracted: session.extracted || {},
        recruiterSummary: verdict?.recruiterSummary || null,
      },
      total_turns: session.turn || 0,
      requests_count: session.usage?.requestsCount || 0,
      ai_model: session.usage?.aiModel || null,
      ai_tokens_input: session.usage?.aiTokensInput || 0,
      ai_tokens_output: session.usage?.aiTokensOutput || 0,
      estimated_ai_cost_usd: session.usage?.estimatedAiCostUsd || 0,
      completed_at: verdict ? new Date().toISOString() : null,
    };

    const { error } = await supabase
      .from("interview_history")
      .upsert(payload, { onConflict: "session_id" });

    if (error) {
      console.error("[MOCK INTERVIEW] failed to persist interview snapshot:", error);
    }
  } catch (error) {
    console.error("[MOCK INTERVIEW] persistence unavailable:", error);
  }
}

function normalizeSession(session, jobDescription) {
  const safeSession = session && typeof session === "object" ? session : buildInitialSession("", jobDescription);

  return {
    ...safeSession,
    history: Array.isArray(safeSession.history) ? safeSession.history : [],
    consecutiveWeaknesses: safeSession.consecutiveWeaknesses || 0,
    currentTopic: safeSession.currentTopic || PATHS.BORDERLINE[0],
    topicDepthScore: safeSession.topicDepthScore || 0,
    claims: Array.isArray(safeSession.claims) ? safeSession.claims : [],
    decisions: Array.isArray(safeSession.decisions) ? safeSession.decisions : [],
    unresolvedMistakes: Array.isArray(safeSession.unresolvedMistakes) ? safeSession.unresolvedMistakes : [],
    path: safeSession.path || "BORDERLINE",
    extracted: {
      projects: Array.isArray(safeSession.extracted?.projects) ? safeSession.extracted.projects : [],
      skills: Array.isArray(safeSession.extracted?.skills) ? safeSession.extracted.skills : [],
      weakAreas: Array.isArray(safeSession.extracted?.weakAreas) ? safeSession.extracted.weakAreas : [],
      role: safeSession.extracted?.role || extractRole(jobDescription),
    },
    currentQuestion: safeSession.currentQuestion || "Tell me about yourself.",
    askedQuestions: Array.isArray(safeSession.askedQuestions) ? safeSession.askedQuestions : [],
    turn: Number.isFinite(Number(safeSession.turn)) ? Number(safeSession.turn) : 0,
    lastAnswerScore: safeSession.lastAnswerScore ?? null,
    usage: {
      requestsCount: Number.isFinite(Number(safeSession.usage?.requestsCount)) ? Number(safeSession.usage.requestsCount) : 0,
      aiTokensInput: Number.isFinite(Number(safeSession.usage?.aiTokensInput)) ? Number(safeSession.usage.aiTokensInput) : 0,
      aiTokensOutput: Number.isFinite(Number(safeSession.usage?.aiTokensOutput)) ? Number(safeSession.usage.aiTokensOutput) : 0,
      estimatedAiCostUsd: Number.isFinite(Number(safeSession.usage?.estimatedAiCostUsd)) ? Number(safeSession.usage.estimatedAiCostUsd) : 0,
      aiModel: safeSession.usage?.aiModel || null,
    },
  };
}

export async function runMockInterviewTurn({ sessionId, answer, resumeText, jobDescription, isStart, userId }) {
  const existingEntry = await getSession(sessionId);

  if (isStart === true) {
    const existingUserSession = userId ? await getActiveSessionForUser(userId) : existingEntry;
    if (existingUserSession?.session) {
      return {
        success: true,
        session: existingUserSession.session,
        sessionId: existingUserSession.session.id,
        interrupt: false,
        feedback: "Welcome back. Let's continue from where we left off.",
        followUpQuestion: existingUserSession.session.currentQuestion || "Tell me about yourself.",
        score: null,
        tone: "neutral",
      };
    }

    const newSession = buildInitialSession(resumeText, jobDescription);
    await saveSession(newSession, { resumeText, jobDescription, userId });
    await persistInterviewSnapshot({
      session: newSession,
      metadata: { resumeText, jobDescription, userId },
    });

    return {
      success: true,
      session: newSession,
      sessionId: newSession.id,
      interrupt: false,
      feedback: "Let's begin. I've reviewed your background. First, tell me about yourself.",
      followUpQuestion: "Tell me about yourself.",
      score: null,
      tone: "neutral",
    };
  }

  if (!existingEntry?.session) {
    return {
      success: false,
      error: "Mock interview session expired or was not found. Start a new interview.",
      stage: "session",
    };
  }

  if (existingEntry.userId && userId && existingEntry.userId !== userId) {
    return {
      success: false,
      error: "This interview session belongs to a different user.",
      stage: "auth",
    };
  }

  const activeSession = normalizeSession(existingEntry.session, jobDescription || existingEntry.metadata?.jobDescription || "");
  const effectiveJobDescription = jobDescription || existingEntry.metadata?.jobDescription || "";


  // Final stage check (after topic exhausted or 10 turns max)
  if (activeSession.turn >= 10 || (activeSession.currentTopic === TOPICS[TOPICS.length - 1] && activeSession.topicDepthScore >= 3)) {
    const verdict = getFinalVerdict(activeSession);
    const persisted = activeSession;
    await saveSession(persisted, existingEntry.metadata);
    await persistInterviewSnapshot({
      session: persisted,
      metadata: existingEntry.metadata,
      verdict,
    });
    return {
      success: true,
      session: persisted,
      sessionId: persisted.id,
      interrupt: false,
      feedback: `The interview is complete. ${verdict.verdict}: ${verdict.recruiterSummary?.executiveSummary || "Evaluation finished."}`,
      followUpQuestion: "End of Session",
      verdict,
      score: null,
      tone: "neutral",
    };
  }

  if (!answer || String(answer).trim() === "") {
    const persisted = activeSession;
    await saveSession(persisted, existingEntry.metadata);
    await persistInterviewSnapshot({
      session: persisted,
      metadata: existingEntry.metadata,
    });
    return {
      success: true,
      session: persisted,
      sessionId: persisted.id,
      interrupt: false,
      followUpQuestion: persisted.currentQuestion,
      feedback: "I'm waiting for your answer.",
      score: null,
      tone: "neutral",
    };
  }

  const normalizedAnswer = normalizeWhitespace(answer);
  
  const evaluationResponse = await evaluateAnswer({
    question: activeSession.currentQuestion,
    answer: normalizedAnswer,
    role: activeSession.extracted.role || extractRole(effectiveJobDescription),
    category: "mock-interview",
  });

  const evaluation = evaluationResponse.success ? evaluationResponse.evaluation : safeFallbackEvaluation();
  const usage = evaluationResponse.usage || {
    model: "fallback",
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
  };

  const signals = analyzeSignals(normalizedAnswer, activeSession, evaluation);
  const updatedSession = updateSessionMemory(activeSession, signals, evaluation);
  updatedSession.turn += 1;
  updatedSession.usage = {
    requestsCount: (activeSession.usage?.requestsCount || 0) + 1,
    aiTokensInput: (activeSession.usage?.aiTokensInput || 0) + (usage.inputTokens || 0),
    aiTokensOutput: (activeSession.usage?.aiTokensOutput || 0) + (usage.outputTokens || 0),
    estimatedAiCostUsd: Number(((activeSession.usage?.estimatedAiCostUsd || 0) + (usage.estimatedCostUsd || 0)).toFixed(6)),
    aiModel: usage.model || activeSession.usage?.aiModel || null,
  };
  updatedSession.history.push({
    question: activeSession.currentQuestion,
    answer: normalizedAnswer,
    score: evaluation.score,
    feedback: evaluation.improvement || "",
    signals: signals,
    topic: activeSession.currentTopic,
    followUpQuestion: "",
  });

  // Mid-Session Hard Rejection Check
  const midVerdict = getFinalVerdict(updatedSession);
  if (midVerdict.verdict === "No Hire" && updatedSession.turn >= 4) {
    const persisted = updatedSession;
    await saveSession(persisted, existingEntry.metadata);
    await persistInterviewSnapshot({
      session: persisted,
      metadata: existingEntry.metadata,
      verdict: midVerdict,
    });
    return {
      success: true,
      session: persisted,
      sessionId: persisted.id,
      interrupt: true,
      feedback: `I'm going to stop you there. Based on the lack of ${persisted.extracted.weakAreas.join(" and ") || "depth"}, I've seen enough to make a decision. ${midVerdict.recruiterSummary?.executiveSummary || "Evaluation finished."}`,
      followUpQuestion: "End of Session",
      verdict: midVerdict,
      score: evaluation.score,
      tone: "pressure",
    };
  }

  let interrupt = false;
  let responseText = "";
  
  // Contradiction Check
  const contradiction = checkContradictions(signals.claims, activeSession.claims);
  
  // Technical Correctness Check
  const isIncorrect = signals.technicalCorrectness.score < 6;

  if (isIncorrect) {
    interrupt = true;
    responseText = `I'm going to stop you there. ${signals.technicalCorrectness.reason} Can you re-evaluate that part of your explanation?`;
  } else if (contradiction) {
    interrupt = true;
    responseText = contradiction;
  } else if (signals.depthScore < 2 && activeSession.turn > 1) {
    interrupt = true;
    responseText = evaluation.improvement || "That's too vague. Be specific about the implementation details.";
  }

  const nextQuestion = interrupt ? activeSession.currentQuestion : getDynamicQuestion(updatedSession);
  
  if (!interrupt) {
    responseText = evaluation.score >= 8 ? (updatedSession.currentTopic !== activeSession.currentTopic ? "Strong explanation. Let's move on." : "I see the depth there.") : "Understood.";
  }

  const finalInterviewerResponse = `${responseText} ${nextQuestion}`.trim();
  const tone = deriveTone(updatedSession, signals, evaluation.score);

  updatedSession.currentQuestion = nextQuestion;
  updatedSession.askedQuestions.push(nextQuestion);
  updatedSession.history[updatedSession.history.length - 1].followUpQuestion = nextQuestion;
  const persisted = updatedSession;
  await saveSession(persisted, existingEntry.metadata);
  await persistInterviewSnapshot({
    session: persisted,
    metadata: existingEntry.metadata,
  });

  // Time Box Escalation Check
  const verbosityLimit = getVerbosityLimit(persisted.turn);
  const isSilentJudgment = persisted.turn >= 3 && persisted.turn <= 7;

  return {
    success: true,
    session: persisted,
    sessionId: persisted.id,
    interrupt,
    feedback: isSilentJudgment ? "Interviewer is assessing..." : responseText,
    interviewerResponse: finalInterviewerResponse,
    followUpQuestion: nextQuestion,
    score: isSilentJudgment ? null : evaluation.score,
    decision: evaluation.decision,
    strengths: evaluation.strengths,
    weaknesses: evaluation.weaknesses,
    improvement: evaluation.improvement,
    tone,
    currentTopic: persisted.currentTopic,
    liveSignals: persisted.liveSignals,
    verbosityLimit,
    isSilentJudgment
  };
}
