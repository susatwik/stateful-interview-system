export const TECHNICAL_FACTS = [
  {
    topic: "REST",
    pattern: /\bGET\b.*\b(body|payload)\b/i,
    message: "A GET request should not typically include a request body. Why did you choose that for this endpoint?",
    correctiveAction: "Re-evaluate the method choice (e.g., POST) for complex queries or data transfer."
  },
  {
    topic: "REST",
    pattern: /\bPUT\b.*\b(create|new)\b/i,
    message: "While some use PUT for creation, POST is the standard for resource creation. Why did you opt for PUT here?",
    correctiveAction: "Clarify idempotent vs non-idempotent behavior."
  },
  {
    topic: "ACID",
    pattern: /\b(atomicity|isolation)\b.*\b(doesn't matter|skip|disable)\b/i,
    message: "Disabling ACID properties can lead to data inconsistency. How do you handle race conditions without isolation?",
    correctiveAction: "Discuss the tradeoff between consistency and availability."
  },
  {
    topic: "CAP",
    pattern: /\bCAP\b.*\b(three|all three|consistency and availability and partition tolerance)\b/i,
    message: "The CAP theorem states you can only choose two out of three in the presence of a network partition. Which one are you sacrificing?",
    correctiveAction: "Pick CP or AP and justify the choice for this specific use case."
  },
  {
    topic: "Big O",
    pattern: /\b(hashmap|hash table)\b.*\bO\(\log n\)\b/i,
    message: "Hashmap lookups are typically O(1). Why are you expecting logarithmic time here?",
    correctiveAction: "Distinguish between hash maps and trees (e.g. TreeMap)."
  }
];

export function detectAntiGaming(answer) {
  const words = answer.toLowerCase().split(/\s+/);
  
  // Buzzword Density
  const buzzwords = ["synergy", "paradigm", "impact", "leverage", "robust", "scalable", "efficient", "seamless"];
  const buzzwordCount = buzzwords.filter(bw => words.includes(bw)).length;
  const density = buzzwordCount / words.length;

  // Fake Metrics (exactly round numbers or unrealistically high)
  const metricPattern = /\b(100%|50%|0%|99%|10x|exactly)\b/i;
  const hasSuspiciousMetric = metricPattern.test(answer);

  if (density > 0.15) {
    return { 
      flag: "buzzword_stuffing", 
      message: "You're using a lot of high-level terms. Can you strip the jargon and walk me through the raw logic?" 
    };
  }

  if (hasSuspiciousMetric && words.length < 50) {
    return {
      flag: "unrealistic_claims",
      message: "Those metrics seem very specific for a high-level explanation. Walk me through exactly how you measured that '10x' improvement."
    };
  }

  return null;
}

export function detectConfidenceLevel(answer) {
  const hedging = ["i think", "maybe", "probably", "might", "guess", "likely", "sort of", "kind of"];
  const bold = ["definitely", "certainly", "absolutely", "always", "guaranteed"];
  
  const words = answer.toLowerCase();
  const hedgeCount = hedging.filter(h => words.includes(h)).length;
  const boldCount = bold.filter(b => words.includes(b)).length;

  if (hedgeCount > 2) return "uncertain";
  if (boldCount > 2) return "overconfident";
  return "neutral";
}

export function getVerbosityLimit(turn) {
  if (turn < 3) return null; // No limit early on
  if (turn < 6) return 200; // Limit to 200 words
  if (turn < 10) return 100; // Limit to 100 words
  return 50; // Late stage: tight limits
}

export function checkTechnicalFact(answer) {
  for (const rule of TECHNICAL_FACTS) {
    if (rule.pattern.test(answer)) {
      return { 
        topic: rule.topic, 
        message: rule.message,
        correctiveAction: rule.correctiveAction
      };
    }
  }
  return null;
}
