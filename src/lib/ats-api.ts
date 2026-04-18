import { analyzeResumeText } from "@/lib/ats-engine";
import { ATS_API_URL } from "@/lib/api-config";
import type { AtsAnalysisResult } from "@/lib/upload-store";

export async function analyzeResume(resumeText: string, jobDescription: string): Promise<AtsAnalysisResult> {
  if (!resumeText.trim() || !jobDescription.trim()) {
    throw new Error("Resume text and job description are required for analysis.");
  }

  try {
    const response = await fetch(ATS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resumeText, jobDescription }),
    });

    if (!response.ok) {
      throw new Error(`ATS API returned ${response.status}`);
    }

    const data = await response.json();
    if (!data || typeof data !== "object") {
      throw new Error("ATS API returned an empty response.");
    }

    return data as AtsAnalysisResult;
  } catch (error) {
    console.warn("ATS API unavailable, using local fallback:", error);
    return analyzeResumeText(resumeText, jobDescription);
  }
}
