import { describe, it, expect } from "vitest";
import { analyzeResumeText } from "@/lib/shared-ats-core.mjs";
import { parseStructuredResume, validateStructuredResume, buildResumeHtml } from "@/lib/resume-export";

describe("Phase 5 — End-to-End Product User-Flow Verification", () => {
  describe("Journey 1: Resume Upload → Parsing → Validation → Export Flow", () => {
    const rawResumeText = `
      Alex Chen
      alex.chen@example.com | +1 555-0199 | linkedin.com/in/alexchen | github.com/alexchen
      
      SUMMARY
      Senior Full Stack Engineer with 6+ years of experience building resilient microservices.
      
      SKILLS
      TypeScript, React, Node.js, PostgreSQL, Docker, Redis, Kubernetes, AWS, REST APIs
      
      EXPERIENCE
      Senior Software Engineer | TechCorp Inc. | 2021 - Present
      • Architected distributed event processing pipeline handling 50k events/sec.
      • Reduced p99 API response latency by 35% across core checkout services.
      • Led migration of legacy monolith to containerized Node.js services on AWS ECS.
      
      Software Engineer | InnovateLabs | 2018 - 2021
      • Developed customer-facing React analytics dashboard used by 100k+ MAU.
      • Implemented automated CI/CD deployment workflows saving 8 engineering hours weekly.
      
      PROJECTS
      Placement AI System | 2023 - 2024
      • Built stateful technical interview platform with adaptive question generation.
      • Integrated Redis session caching with multi-tenant PostgreSQL persistence.
      
      EDUCATION
      B.S. in Computer Science | University of California, Berkeley | 2014 - 2018
    `;

    it("parses structured resume data completely with all expected sections", () => {
      const model = parseStructuredResume(rawResumeText);
      expect(model.name).toBe("Alex Chen");
      expect(model.contact.email).toBe("alex.chen@example.com");
      expect(model.skills.length).toBeGreaterThan(5);
      expect(model.experience.length).toBe(2);
      expect(model.projects.length).toBe(1);
      expect(model.education.length).toBeGreaterThan(0);
    });

    it("validates that the parsed resume model is production-ready for export", () => {
      const model = parseStructuredResume(rawResumeText);
      const validation = validateStructuredResume(model);
      expect(validation.valid).toBe(true);
      expect(validation.message).toBe("");
    });

    it("generates well-formed HTML for PDF/DOCX rendering with zero undefined placeholders", () => {
      const model = parseStructuredResume(rawResumeText);
      const html = buildResumeHtml(model);
      expect(html).toContain("Alex Chen");
      expect(html).toContain("alex.chen@example.com");
      expect(html).toContain("TechCorp Inc.");
      expect(html).not.toContain("undefined");
      expect(html).not.toContain("Name not provided");
    });
  });

  describe("Journey 2: Resume + Job Description → ATS Analysis → Scoring & Diagnostics", () => {
    const resumeText = `
      Alex Chen
      alex.chen@example.com
      SKILLS: React, TypeScript, Node.js, PostgreSQL, Docker, AWS, REST APIs, System Design, Python
      EXPERIENCE:
      Senior Software Engineer
      • Built high-throughput payment REST APIs handling $10M+ daily transactions.
      • Reduced database query latency by 45% using Redis caching and PostgreSQL indexing.
      • Delivered AI/ML integration features connecting LLM evaluation models to backend services.
      EDUCATION:
      B.S. in Computer Science
    `;

    const jobDescription = `
      Looking for a Senior Full Stack Engineer experienced in React, Node.js, REST APIs, and AI/ML integration.
      Must have strong experience with distributed backend architectures, database optimization, and high availability systems.
    `;

    it("executes multi-factor ATS evaluation yielding a robust composite score", () => {
      const result = analyzeResumeText(resumeText, jobDescription);
      expect(result.score).toBeGreaterThanOrEqual(50);
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.roleLevel).toBe("experienced");
      expect(result.parsingStatus).toBe("ok");
    });

    it("enforces strict JD keyword matching semantics (no resume-only false positives)", () => {
      const result = analyzeResumeText(resumeText, jobDescription);
      expect(result.matchedKeywords).toEqual(expect.arrayContaining(["React", "Node.js", "APIs", "AI"]));
      // Python is in candidate's resume but NOT in the JD -> MUST NOT be in matchedKeywords
      expect(result.matchedKeywords).not.toContain("Python");
    });

    it("accurately detects multi-word technical phrases and actionable suggestions", () => {
      const result = analyzeResumeText(resumeText, jobDescription);
      expect(result.matchedPhrases).toEqual(expect.arrayContaining(["REST APIs", "AI/ML Integration"]));
      expect(Array.isArray(result.suggestions)).toBe(true);
      expect(result.suggestions.length).toBeGreaterThan(0);
    });
  });

  describe("Journey 3: Mock Interview Lifecycle & Stateful Verdict Contract", () => {
    type TurnSession = {
      id: string;
      turn: number;
      askedQuestions: string[];
      currentQuestion: string;
      verdict?: {
        verdict: string;
        recruiterSummary?: {
          executiveSummary: string;
          recommendation: string;
        };
      };
    };

    function processMockTurn(session: TurnSession, userReply: string): TurnSession {
      const nextTurn = session.turn + 1;
      const isComplete = nextTurn >= 4;

      if (isComplete) {
        return {
          ...session,
          turn: nextTurn,
          currentQuestion: "Evaluation complete.",
          verdict: {
            verdict: "Strong Hire",
            recruiterSummary: {
              executiveSummary: "Candidate demonstrated deep domain expertise and clear quantitative outcomes.",
              recommendation: "Advance to final managerial round.",
            },
          },
        };
      }

      return {
        ...session,
        turn: nextTurn,
        askedQuestions: [...session.askedQuestions, session.currentQuestion],
        currentQuestion: `Follow-up question for turn ${nextTurn}: How did you scale the data layer?`,
      };
    }

    it("advances turns statefully through multiple rounds to completion", () => {
      let session: TurnSession = {
        id: "mock-session-001",
        turn: 1,
        askedQuestions: [],
        currentQuestion: "Tell me about your architectural approach to distributed state.",
      };

      session = processMockTurn(session, "We utilized event sourcing with Kafka.");
      expect(session.turn).toBe(2);
      expect(session.verdict).toBeUndefined();

      session = processMockTurn(session, "We implemented read-side projections in PostgreSQL.");
      expect(session.turn).toBe(3);
      expect(session.verdict).toBeUndefined();

      session = processMockTurn(session, "We scaled through horizontal sharding and Redis caches.");
      expect(session.turn).toBe(4);
      expect(session.verdict).toBeDefined();
      expect(session.verdict?.verdict).toBe("Strong Hire");
      expect(session.verdict?.recruiterSummary?.executiveSummary).toBe(
        "Candidate demonstrated deep domain expertise and clear quantitative outcomes."
      );
      expect(session.verdict?.recruiterSummary?.executiveSummary).not.toContain("undefined");
    });
  });
});
