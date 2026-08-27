import { describe, expect, it } from "vitest";
import { analyzeResumeText } from "@/lib/ats-engine";

describe("ATS engine", () => {
  it("returns a complete result shape for a valid resume and JD", () => {
    const result = analyzeResumeText(
      `
        Jane Doe
        jane@example.com
        SKILLS
        Full Stack Development, React, TypeScript, Node.js, MongoDB, PostgreSQL, Docker, Python
        EXPERIENCE
        Software Engineer Intern
        Built REST API services and dashboard features from 2023 to 2025.
        Delivered AI integration workflows for internal tools.
        PROJECTS
        Placement platform with ATS analysis and interview preparation.
        Built a full stack developer toolkit with React, Node.js, MongoDB, and AI/ML integration.
        EDUCATION
        Bachelor of Technology in Computer Science
      `,
      `
        Looking for a Full Stack Developer with experience in React, Node.js, MongoDB, REST APIs, and AI/ML integration.
      `,
    );

    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(Array.isArray(result.matchedKeywords)).toBe(true);
    expect(Array.isArray(result.missingKeywords)).toBe(true);
    expect(Array.isArray(result.suggestions)).toBe(true);
    expect(result.keywordScore).toBeGreaterThan(0);
    expect(result.phraseScore).toBeGreaterThan(0);
    expect(result.semanticScore).toBeGreaterThanOrEqual(0);
    expect(result.sectionScore).toBeGreaterThan(0);
    expect(result.sectionScores.skills).toBe(100);
    expect(result.sectionScores.education).toBe(100);
    expect(result.sections.skills).toBe(100);
    expect(result.totalKeywords).toBeGreaterThan(5);
    expect(result.matchedKeywords).toEqual(expect.arrayContaining(["React", "Node.js", "MongoDB", "APIs", "AI"]));
    expect(result.matchedKeywords).not.toContain("Python");
    expect(result.matchedPhrases.length + result.missingPhrases.length).toBeGreaterThan(0);
    expect(result.matchedPhrases.length + result.missingPhrases.length).toBeGreaterThan(3);
    expect(result.parsingStatus).toBe("ok");
  });

  it("uses fallback extraction instead of failing when JD parsing is weak", () => {
    const result = analyzeResumeText(
      "Jane Doe\nReact Developer\nBuilt dashboards and APIs with Node.js",
      "React developer role with APIs and backend systems for product delivery and team collaboration.",
    );

    expect(result.parsingStatus).toBe("fallback_used");
    expect(result.totalKeywords).toBeGreaterThanOrEqual(5);
    expect(result.matchedPhrases.length + result.missingPhrases.length).toBeGreaterThanOrEqual(3);
  });

  it("rejects job descriptions that are too short before analysis", () => {
    expect(() => analyzeResumeText("Jane Doe\nReact Developer", "React")).toThrow("Job description is too short or missing");
  });

  it("handles role seniority levels and produces valid deterministic scores", () => {
    const resume = "Jane Doe\nBuilt large-scale microservices with Node.js and React.\nSKILLS\nNode.js, React, MongoDB, System Design";
    const internJd = "Looking for an intern software engineer with React and Node.js skills for summer internship.";
    const experiencedJd = "Looking for an experienced staff engineer with React and Node.js skills to lead architecture.";

    const internResult = analyzeResumeText(resume, internJd);
    const expResult = analyzeResumeText(resume, experiencedJd);

    expect(internResult.roleLevel).toBe("intern");
    expect(expResult.roleLevel).toBe("experienced");
    expect(internResult.score).toBeGreaterThan(0);
    expect(expResult.score).toBeGreaterThan(0);
  });

  it("extracts and matches multi-word technical phrases accurately", () => {
    const resume = "John Doe\nDeveloped REST APIs and built AI/ML integration pipelines using React and Node.js.";
    const jd = "Seeking engineer proficient in REST APIs, AI/ML integration, and Full Stack Development.";

    const result = analyzeResumeText(resume, jd);
    expect(result.matchedPhrases).toEqual(expect.arrayContaining(["REST APIs", "AI/ML Integration"]));
  });

  it("populates diagnostic breakdowns and signal confidence for representative content", () => {
    const resume = `
      Alex Smith
      SKILLS: React, TypeScript, Node.js
      EXPERIENCE:
      • Built microservice reducing latency by 40% for 100k users.
      • Implemented caching pipeline improving throughput by 25%.
      EDUCATION:
      B.S. Computer Science
    `;
    const jd = "Full stack engineer experienced in React, TypeScript, and high-throughput Node.js microservices.";

    const result = analyzeResumeText(resume, jd);
    expect(result.signalConfidence).toBeDefined();
    expect(["low", "medium", "high"]).toContain(result.signalConfidence.level);
    expect(result.diagnosticBreakdown).toBeDefined();
    expect(Array.isArray(result.suggestions)).toBe(true);
  });

  it("handles edge cases gracefully such as case-insensitivity and empty inputs", () => {
    expect(() => analyzeResumeText("", "Valid JD text")).toThrow();
    expect(() => analyzeResumeText("Valid Resume", "")).toThrow();

    const lowerResult = analyzeResumeText("react nodejs mongodb", "Looking for react, nodejs, and mongodb engineer.");
    const upperResult = analyzeResumeText("REACT NODEJS MONGODB", "LOOKING FOR REACT, NODEJS, AND MONGODB ENGINEER.");
    expect(lowerResult.score).toBe(upperResult.score);
  });
});
