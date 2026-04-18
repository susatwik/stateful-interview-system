import { describe, expect, it } from "vitest";
import {
  analyzeResume,
  generateInterviewFeedback,
  generateInterviewPrep,
  generateMockInterviewReply,
  optimizeResume,
} from "../../supabase/functions/_shared/career-tools";

const resumeText = `
SUMMARY
Frontend engineer with 3 years of experience building React and TypeScript applications.

SKILLS
React, TypeScript, Node.js, PostgreSQL, Testing Library

EXPERIENCE
- Built a hiring dashboard in React that reduced manual review time by 30%.
- Worked with PostgreSQL APIs and improved page performance by 25%.

PROJECTS
- Resume scorer using TypeScript and keyword analysis.

EDUCATION
B.Tech in Computer Science
`;

const jobDescription = `
Senior Frontend Engineer
Looking for strong React, TypeScript, PostgreSQL, performance optimization, analytics, and stakeholder communication.
`;

describe("career tools", () => {
  it("analyzes resume coverage against the job description", () => {
    const result = analyzeResume(resumeText, jobDescription);

    expect(result.score).toBeGreaterThan(40);
    expect(result.matchedKeywords.length).toBeGreaterThan(0);
    expect(result.sections).toHaveLength(5);
  });

  it("builds optimized resume sections without external services", () => {
    const result = optimizeResume(resumeText, jobDescription);

    expect(result.sections).toHaveLength(5);
    expect(result.overallSummary.length).toBeGreaterThan(20);
    expect(result.optimizedText.length).toBeGreaterThan(40);
    expect(result.atsScoreBreakdown.overall).toBeGreaterThan(30);
    expect(result.keywordTiers.tier1.length).toBeGreaterThan(0);
    expect(result.signalMappings.length).toBeGreaterThan(0);
    expect(result.missingSignals.every((item) => !/looking|candidate|preferred/i.test(item))).toBe(true);
    const experienceSection = result.sections.find((section) => section.name === "Experience");
    expect(experienceSection?.optimized).toMatch(/using .*delivering|improving/i);
  });

  it("rewrites bullets with semantic JD alignment instead of stuffing", () => {
    const result = optimizeResume(
      `
      EXPERIENCE
      - Built an AI-powered prediction platform using Python and Flask that reduced manual review time by 40%.
      PROJECTS
      - Resume Scorer built with React and Node.js.
      SKILLS
      React, Node.js, Python, Flask
      `,
      `
      Backend Engineer
      Build scalable automation workflows with Python, APIs, and production ownership.
      `,
    );

    expect(result.sections.find((section) => section.name === "Experience")?.optimized).toMatch(/automation|production|scalable/i);
    expect(result.sections.find((section) => section.name === "Experience")?.optimized).not.toMatch(/preferred candidate|strong communication/i);
  });

  it("generates structured interview prep", () => {
    const result = generateInterviewPrep(resumeText, jobDescription, "technical");

    expect(result.questions.length).toBeGreaterThanOrEqual(5);
    expect(result.questions[0].question).toBe("Tell me about yourself.");
    expect(result.questions.some((item) => /Explain your .*Resume scorer/i.test(item.question))).toBe(true);
    expect(result.questions.some((item) => /How have you used/i.test(item.question))).toBe(true);
    expect(result.questions[0].keyPoints.length).toBeGreaterThan(0);
    expect(result.questions[0].answer.split(/\s+/).length).toBeGreaterThanOrEqual(90);
    expect(result.questions[0].answer.split(/\s+/).length).toBeLessThanOrEqual(120);
    expect(result.questions[0].star).toBeUndefined();
    expect(result.questions[0].keyPoints).toEqual(expect.arrayContaining([
      "Start with your name and role focus.",
      "Mention technologies naturally.",
      "Bring in one or two concrete projects.",
      "Reference actual internship work.",
      "Close with your career direction.",
    ]));
    expect(result.questions[0].answer).not.toMatch(/\busually\b/i);
    expect(result.questions[0].answer).toMatch(/\bI work with\b/i);
    expect(result.questions[0].answer).toMatch(/\bI built\b|\bI developed\b|\bI deployed\b/i);
    expect(result.questions[0].answer).not.toMatch(/core implementation/i);
  });

  it("generates minimum behavioral and hr question sets", () => {
    const behavioral = generateInterviewPrep(resumeText, jobDescription, "behavioral");
    const hr = generateInterviewPrep(resumeText, jobDescription, "hr");

    expect(behavioral.questions.length).toBeGreaterThanOrEqual(3);
    expect(hr.questions.length).toBeGreaterThanOrEqual(3);
    expect(behavioral.questions[0].question).toBe("Tell me about yourself.");
    expect(hr.questions[0].question).toBe("Tell me about yourself.");
  });

  it("uses the parsed resume name instead of a hardcoded name", () => {
    const result = generateInterviewPrep(
      `
      Priya Sharma
      priya@example.com
      SKILLS
      React, Node.js, Python
      PROJECTS
      Resume scorer using TypeScript and keyword analysis.
      EXPERIENCE
      Software Engineer Intern
      `,
      jobDescription,
      "technical",
    );

    expect(result.questions[0].answer).toContain("I’m Priya Sharma");
    expect(result.questions[0].answer).not.toContain("Susatwik Manuri");
  });

  it("falls back to a generic introduction when no name is found", () => {
    const result = generateInterviewPrep(
      `
      linkedin.com/in/example
      github.com/example
      SKILLS
      React, Node.js, Python
      PROJECTS
      Resume scorer using TypeScript and keyword analysis.
      `,
      jobDescription,
      "technical",
    );

    expect(result.questions[0].answer).toContain("I’m a full-stack developer");
    expect(result.questions[0].answer).not.toContain("Susatwik Manuri");
  });

  it("does not use section headers or malformed entities in interview output", () => {
    const technical = generateInterviewPrep(
      `
      Professional Summary
      AI Engineer
      Internship Experience
      Frontend Development Intern – CodeAlpha
      Projects
      Weather App GitHub https://github.com/example/weather
      Gmail Verifier | Live Demo
      Technical Skills
      React, Node.js, Python
      `,
      jobDescription,
      "technical",
    );

    const behavioral = generateInterviewPrep(
      `
      Professional Summary
      AI Engineer
      Internship Experience
      Frontend Development Intern – CodeAlpha
      Projects
      Weather App GitHub https://github.com/example/weather
      Gmail Verifier | Live Demo
      Technical Skills
      React, Node.js, Python
      `,
      jobDescription,
      "behavioral",
    );

    expect(technical.questions[0].answer).not.toContain("Professional Summary");
    expect(technical.questions.some((item) => /Weather App/i.test(item.question))).toBe(true);
    expect(technical.questions.some((item) => /GitHub|https?:\/\//i.test(item.question))).toBe(false);
    expect(behavioral.questions.some((item) => /CodeAlpha|Frontend Development Intern/i.test(item.question))).toBe(true);
  });

  it("changes the question set when variant changes", () => {
    const first = generateInterviewPrep(resumeText, jobDescription, "technical", 0);
    const second = generateInterviewPrep(resumeText, jobDescription, "technical", 1);

    expect(first.questions.map((item) => item.question)).not.toEqual(second.questions.map((item) => item.question));
  });

  it("creates a mock interview reply and feedback summary", () => {
    const opening = generateMockInterviewReply([], resumeText, jobDescription);
    const feedback = generateInterviewFeedback(
      [
        { role: "assistant", content: opening },
        { role: "user", content: "I built a React dashboard, improved load time by 25%, and used PostgreSQL analytics to guide the redesign." },
      ],
      jobDescription,
    );

    expect(opening).toContain("First question");
    expect(feedback.overallScore).toBeGreaterThan(40);
    expect(feedback.strengths).toHaveLength(3);
  });
});
