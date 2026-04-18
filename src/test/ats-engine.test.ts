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
    expect(result.matchedKeywords).toEqual(expect.arrayContaining(["React", "Node.js", "MongoDB", "APIs", "AI", "Python"]));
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
});
