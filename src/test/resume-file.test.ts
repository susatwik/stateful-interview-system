import { describe, expect, it } from "vitest";
import { extractResumeProfile, getResumeFileKind, validateResumeFile } from "@/lib/resume-file";

function makeFile(name: string, type: string) {
  return new File(["sample"], name, { type });
}

describe("resume file validation", () => {
  it("accepts PDF files by MIME type", () => {
    const file = makeFile("resume.pdf", "application/pdf");

    expect(getResumeFileKind(file)).toBe("pdf");
    expect(validateResumeFile(file)).toEqual({ valid: true, message: "" });
  });

  it("accepts DOCX files when MIME type is unreliable but extension is correct", () => {
    const file = makeFile("resume.docx", "");

    expect(getResumeFileKind(file)).toBe("docx");
    expect(validateResumeFile(file)).toEqual({ valid: true, message: "" });
  });

  it("rejects legacy DOC files with a clear error", () => {
    const file = makeFile("resume.doc", "application/msword");

    expect(getResumeFileKind(file)).toBe("doc");
    expect(validateResumeFile(file).valid).toBe(false);
    expect(validateResumeFile(file).message).toContain(".doc");
  });

  it("rejects invalid file types with a clear error", () => {
    const file = makeFile("resume.png", "image/png");

    expect(getResumeFileKind(file)).toBe("unsupported");
    expect(validateResumeFile(file).valid).toBe(false);
    expect(validateResumeFile(file).message).toContain("PDF or DOCX");
  });

  it("extracts structured resume fields from plain text", () => {
    const profile = extractResumeProfile(`
      Jane Doe
      jane@example.com
      LinkedIn | Portfolio | +1 1111111111
      Technical Skills
      React, TypeScript, Node.js, PostgreSQL
      Internship Experience
      Built internal tools for hiring operations
      Projects
      Built a placement platform using React and Node.js
      EDUCATION
      B.Tech in Computer Science
      Certifications
      AWS Cloud Practitioner
    `);

    expect(profile.name).toBe("Jane Doe");
    expect(profile.contactInfo.length).toBeGreaterThan(0);
    expect(profile.skills).toContain("React");
    expect(profile.education[0]).toContain("B.Tech");
    expect(profile.experience[0]).toContain("Built internal tools");
    expect(profile.projects[0]).toContain("placement platform");
    expect(profile.certifications[0]).toContain("AWS");
    expect(profile.sections.technicalSkills).toBe(1);
    expect(profile.sections.internshipExperience).toBe(1);
    expect(profile.sections.projects).toBe(1);
    expect(profile.sections.education).toBe(1);
    expect(profile.sections.certifications).toBe(1);
  });

  it("extracts different names for different resumes", () => {
    const john = extractResumeProfile(`
      John Doe
      john@example.com
      Technical Skills
      React, Node.js
    `);

    const priya = extractResumeProfile(`
      Priya Sharma
      priya@example.com
      Technical Skills
      React, Node.js
    `);

    expect(john.name).toBe("John Doe");
    expect(priya.name).toBe("Priya Sharma");
  });

  it("does not treat links or contact lines as names", () => {
    const profile = extractResumeProfile(`
      linkedin.com/in/example
      github.com/example
      jane@example.com
      Technical Skills
      React, Node.js
    `);

    expect(profile.name).toBe("");
  });

  it("ignores section headers when extracting the name", () => {
    const profile = extractResumeProfile(`
      Professional Summary
      AI Engineer
      Technical Skills
      React, Node.js
      Projects
      Weather App
    `);

    expect(profile.name).toBe("");
  });

  it("cleans project names and removes GitHub labels or links", () => {
    const profile = extractResumeProfile(`
      John Doe
      Projects
      Weather App GitHub https://github.com/example/weather
      Gmail Verifier | Live Demo
      Education
      B.Tech in Computer Science
    `);

    expect(profile.projects).toEqual(expect.arrayContaining(["Weather App", "Gmail Verifier"]));
    expect(profile.projects.some((project) => /github|http/i.test(project))).toBe(false);
  });

  it("extracts clean role lines without merging section headers", () => {
    const profile = extractResumeProfile(`
      John Doe
      Internship Experience
      Frontend Development Intern – CodeAlpha
      Professional Summary
      AI Engineer
      Projects
      Weather App
    `);

    expect(profile.experience).toContain("Frontend Development Intern – CodeAlpha");
    expect(profile.experience.some((role) => /Professional Summary/i.test(role))).toBe(false);
  });
});
