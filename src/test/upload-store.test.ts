import { beforeEach, describe, expect, it } from "vitest";
import { uploadStore } from "@/lib/upload-store";

describe("uploadStore analysis result normalization", () => {
  beforeEach(() => {
    uploadStore.clear();
    window.sessionStorage.clear();
  });

  it("normalizes partial analysis objects from stale storage", () => {
    window.sessionStorage.setItem("career-compass.analysisResult", JSON.stringify({
      score: 71,
      matchedKeywords: ["react", "typescript"],
    }));

    const result = uploadStore.getAnalysisResult();

    expect(result).not.toBeNull();
    expect(result?.score).toBe(71);
    expect(result?.matchedKeywords).toEqual(["react", "typescript"]);
    expect(result?.missingKeywords).toEqual([]);
    expect(result?.matchedPhrases).toEqual([]);
    expect(result?.sectionScores.skills).toBe(0);
    expect(result?.suggestions).toEqual([]);
  });

  it("stores normalized analysis results for later reads", () => {
    uploadStore.setAnalysisResult({
      score: 88,
      keywordScore: 80,
      phraseScore: 20,
      semanticScore: 74,
      sectionScore: 80,
      matchedKeywords: ["react"],
      missingKeywords: ["docker"],
      matchedPhrases: [],
      missingPhrases: ["rest api"],
      sections: {
        skills: 100,
        experience: 100,
        projects: 0,
        education: 100,
        contact: 100,
      },
      keywordCoverage: 80,
      phraseCoverage: 20,
      sectionScores: {
        skills: 100,
        experience: 100,
        projects: 0,
        education: 100,
        contact: 100,
      },
      suggestions: ["Add a Projects section."],
      totalKeywords: 5,
      matchedKeywordCount: 4,
    });

    const result = uploadStore.getAnalysisResult();

    expect(result?.score).toBe(88);
    expect(result?.keywordScore).toBe(80);
    expect(result?.semanticScore).toBe(74);
    expect(result?.sectionScores.projects).toBe(0);
    expect(result?.sections.projects).toBe(0);
    expect(result?.missingPhrases).toEqual(["rest api"]);
  });
});
