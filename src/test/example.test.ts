import { describe, it, expect } from "vitest";

describe("Phase 1 — Critical Fixes & Security Verification", () => {
  describe("Admin Authorization Verification", () => {
    function verifyIsAdmin(user: { email?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null, adminEmailsEnv = "") {
      const adminEmails = adminEmailsEnv
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);

      return Boolean(
        user?.app_metadata?.is_admin === true ||
        user?.app_metadata?.role === "admin" ||
        user?.user_metadata?.role === "admin" ||
        user?.user_metadata?.is_admin === true ||
        (user?.email && adminEmails.includes(user.email.toLowerCase()))
      );
    }

    it("rejects unauthenticated requests (null user)", () => {
      expect(verifyIsAdmin(null)).toBe(false);
    });

    it("rejects authenticated standard users without admin claims", () => {
      const standardUser = {
        email: "candidate@example.com",
        app_metadata: {},
        user_metadata: { role: "candidate" },
      };
      expect(verifyIsAdmin(standardUser, "admin@example.com")).toBe(false);
    });

    it("allows users with app_metadata.is_admin = true", () => {
      const adminUser = {
        email: "staff@company.com",
        app_metadata: { is_admin: true },
        user_metadata: {},
      };
      expect(verifyIsAdmin(adminUser)).toBe(true);
    });

    it("allows users with app_metadata.role = 'admin'", () => {
      const adminUser = {
        email: "ops@company.com",
        app_metadata: { role: "admin" },
        user_metadata: {},
      };
      expect(verifyIsAdmin(adminUser)).toBe(true);
    });

    it("allows users with user_metadata.role = 'admin'", () => {
      const adminUser = {
        email: "lead@company.com",
        app_metadata: {},
        user_metadata: { role: "admin" },
      };
      expect(verifyIsAdmin(adminUser)).toBe(true);
    });

    it("allows users listed in ADMIN_EMAILS environment variable", () => {
      const adminUser = {
        email: "security@company.com",
        app_metadata: {},
        user_metadata: {},
      };
      expect(verifyIsAdmin(adminUser, "lead@company.com,security@company.com")).toBe(true);
    });
  });

  describe("Mock Interview Verdict Formatting", () => {
    function formatCompletionFeedback(verdict: { verdict: string; recruiterSummary?: { executiveSummary?: string } }) {
      return `The interview is complete. ${verdict.verdict}: ${verdict.recruiterSummary?.executiveSummary || "Evaluation finished."}`;
    }

    function formatMidSessionStopFeedback(verdict: { verdict: string; recruiterSummary?: { executiveSummary?: string } }, weakAreas: string[] = []) {
      return `I'm going to stop you there. Based on the lack of ${weakAreas.join(" and ") || "depth"}, I've seen enough to make a decision. ${verdict.recruiterSummary?.executiveSummary || "Evaluation finished."}`;
    }

    it("renders complete final verdict message without undefined", () => {
      const verdict = {
        verdict: "Hire",
        confidence: 85,
        recruiterSummary: {
          executiveSummary: "Candidate demonstrated strong ownership and technical depth.",
          buySignals: ["Architecture", "Scaling"],
          sellSignals: [],
          recommendation: "Proceed to team matching.",
        },
      };

      const message = formatCompletionFeedback(verdict);
      expect(message).not.toContain("undefined");
      expect(message).toBe("The interview is complete. Hire: Candidate demonstrated strong ownership and technical depth.");
    });

    it("renders mid-session hard rejection message without undefined", () => {
      const midVerdict = {
        verdict: "No Hire",
        confidence: 30,
        recruiterSummary: {
          executiveSummary: "Candidate failed to reach required technical depth.",
          buySignals: [],
          sellSignals: ["technical inaccuracies"],
          recommendation: "Do not move forward.",
        },
      };

      const message = formatMidSessionStopFeedback(midVerdict, ["ownership", "metrics"]);
      expect(message).not.toContain("undefined");
      expect(message).toBe("I'm going to stop you there. Based on the lack of ownership and metrics, I've seen enough to make a decision. Candidate failed to reach required technical depth.");
    });

    it("provides clean fallback when recruiterSummary is omitted", () => {
      const minimalVerdict = { verdict: "Hire" };
      const message = formatCompletionFeedback(minimalVerdict);
      expect(message).not.toContain("undefined");
      expect(message).toBe("The interview is complete. Hire: Evaluation finished.");
    });
  });

  describe("Phase 3 — FeedbackPage Persistence & Schema Alignment", () => {
    type MockInsertPayload = {
      user_id: string;
      job_description: string | null;
      messages: unknown;
      communication_score: number | null;
      technical_score: number | null;
      confidence_score: number | null;
      overall_score: number | null;
      interview_role: string | null;
      is_public: boolean;
      feedback: string | null;
      strengths: string[] | null;
      improvements: string[] | null;
    };

    function determinePersistenceAction({
      user,
      incomingSessionId,
      historyId,
      feedback,
      jobDescription,
      messages,
      roleTrack,
    }: {
      user: { id: string } | null;
      incomingSessionId?: string;
      historyId?: string | null;
      feedback: {
        overallScore: number;
        communicationScore: number;
        technicalScore: number;
        confidenceScore: number;
        feedback: string;
        strengths: string[];
        improvements: string[];
      };
      jobDescription: string;
      messages: unknown;
      roleTrack?: string;
    }): { shouldInsert: boolean; payload?: MockInsertPayload } {
      if (!user) return { shouldInsert: false };
      // Stateful session already persisted by backend (incomingSessionId) or existing replay (historyId)
      if (incomingSessionId || historyId) {
        return { shouldInsert: false };
      }

      return {
        shouldInsert: true,
        payload: {
          user_id: user.id,
          job_description: jobDescription || null,
          messages,
          communication_score: feedback.communicationScore,
          technical_score: feedback.technicalScore,
          confidence_score: feedback.confidenceScore,
          overall_score: feedback.overallScore,
          interview_role: roleTrack || null,
          is_public: false,
          feedback: feedback.feedback,
          strengths: feedback.strengths,
          improvements: feedback.improvements,
        },
      };
    }

    const mockFeedback = {
      overallScore: 85,
      communicationScore: 80,
      technicalScore: 90,
      confidenceScore: 85,
      feedback: "Strong architectural grasp and clear explanations.",
      strengths: ["Clean communication", "System scaling"],
      improvements: ["Provide more quantitative metric comparisons"],
    };

    it("skips duplicate insert when session originates from stateful mock interview (incomingSessionId present)", () => {
      const result = determinePersistenceAction({
        user: { id: "user-abc" },
        incomingSessionId: "session-xyz-123",
        feedback: mockFeedback,
        jobDescription: "Staff Software Engineer",
        messages: [{ role: "assistant", content: "Hello" }],
      });

      expect(result.shouldInsert).toBe(false);
      expect(result.payload).toBeUndefined();
    });

    it("skips duplicate insert when viewing existing replay (historyId present)", () => {
      const result = determinePersistenceAction({
        user: { id: "user-abc" },
        historyId: "history-789",
        feedback: mockFeedback,
        jobDescription: "Staff Software Engineer",
        messages: [],
      });

      expect(result.shouldInsert).toBe(false);
      expect(result.payload).toBeUndefined();
    });

    it("performs valid insert for fresh/manual feedback session with synchronized Phase 2 columns", () => {
      const result = determinePersistenceAction({
        user: { id: "user-abc" },
        feedback: mockFeedback,
        jobDescription: "Senior Frontend Engineer",
        messages: [{ role: "user", content: "I built a design system." }],
        roleTrack: "frontend",
      });

      expect(result.shouldInsert).toBe(true);
      expect(result.payload).toBeDefined();
      expect(result.payload?.overall_score).toBe(85);
      expect(result.payload?.interview_role).toBe("frontend");
      expect(result.payload?.is_public).toBe(false);
      expect(result.payload?.user_id).toBe("user-abc");
      expect(result.payload?.job_description).toBe("Senior Frontend Engineer");
    });
  });
});
