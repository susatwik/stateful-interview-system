import { useState } from "react";
import { FileText, Loader2, Upload, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { parseResume, RESUME_ACCEPT, validateResumeFile } from "@/lib/resume-parser";
import { extractResumeProfile } from "@/lib/resume-file";
import { analyzeResume } from "@/lib/ats-api";
import { uploadStore } from "@/lib/upload-store";
import { useNavigate } from "react-router-dom";

export default function ResumeUpload() {
  const [resumeFileName, setResumeFileName] = useState("");
  const [resumeText, setResumeText] = useState(uploadStore.getResumeText());
  const [jobDescription, setJobDescription] = useState(uploadStore.getJobDescription());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleFile = async (file: File) => {
    const validation = validateResumeFile(file);
    if (!validation.valid) {
      setError(validation.message);
      toast.error(validation.message);
      return;
    }

    setLoading(true);
    setError("");
    setResumeFileName(file.name);
    uploadStore.setAnalysisResult(null);
    uploadStore.setResumeText("");
    uploadStore.setParsedResume(null);

    try {
      const text = await parseResume(file);
      setResumeText(text);
      uploadStore.setParsedResume(extractResumeProfile(text));
      toast.success("Resume parsed successfully.");
    } catch (uploadError) {
      const message = uploadError instanceof Error
        ? uploadError.message
        : "Resume parsing failed. Paste resume text manually to continue.";
      setError(message);
      setResumeFileName("");
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async () => {
    const cleanResumeText = resumeText.trim();
    const cleanJobDescription = jobDescription.trim();

    if (!cleanResumeText) {
      const message = "Upload a resume or paste resume text first.";
      setError(message);
      toast.error(message);
      return;
    }

    if (!cleanJobDescription) {
      const message = "Paste a job description before analysis.";
      setError(message);
      toast.error(message);
      return;
    }

    setLoading(true);
    setError("");
    uploadStore.setAnalysisResult(null);
    uploadStore.setResumeText(cleanResumeText);
    uploadStore.setJobDescription(cleanJobDescription);

    try {
      const result = await analyzeResume(cleanResumeText, cleanJobDescription);
      uploadStore.setAnalysisResult(result);
      navigate("/dashboard/analysis");
    } catch (analysisError) {
      const message = analysisError instanceof Error ? analysisError.message : "ATS analysis failed.";
      console.error("ATS analysis failed", analysisError);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold font-display mb-2">Resume Processing</h1>
        <p className="text-muted-foreground">Upload a PDF or DOCX resume, or paste the text manually. The ATS analysis runs on extracted plain text.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 flex gap-3">
          <AlertCircle className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-foreground">Upload failed? Paste your resume instead.</p>
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        </div>
      )}

      <div className="gradient-card rounded-xl border border-border p-6 space-y-4">
        <label className="text-sm font-medium text-foreground block">Resume File</label>
        <label className="border-2 border-dashed border-border rounded-xl p-6 text-center block cursor-pointer hover:border-primary/40 transition-colors">
          <input
            type="file"
            accept={RESUME_ACCEPT}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleFile(file);
              event.currentTarget.value = "";
            }}
          />
          <Upload className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-foreground">{resumeFileName || "Click to upload PDF or DOCX"}</p>
          <p className="text-xs text-muted-foreground mt-1">No streams, no paid APIs, browser-only parsing.</p>
        </label>
        {loading && (
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <Loader2 className="w-3 h-3 animate-spin" />
            Processing resume…
          </div>
        )}
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground block">Resume Text</label>
        <textarea
          value={resumeText}
          onChange={(event) => {
            uploadStore.setAnalysisResult(null);
            uploadStore.setParsedResume(extractResumeProfile(event.target.value));
            setResumeText(event.target.value);
          }}
          rows={12}
          placeholder="If upload fails, paste your full resume text here."
          className="w-full rounded-xl border border-border bg-card p-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none text-sm"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium text-foreground block">Job Description</label>
        <textarea
          value={jobDescription}
          onChange={(event) => setJobDescription(event.target.value)}
          rows={8}
          placeholder="Paste the job description here."
          className="w-full rounded-xl border border-border bg-card p-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none text-sm"
        />
      </div>

      <div className="flex gap-3">
        <Button variant="hero" size="lg" className="flex-1 py-6" disabled={loading} onClick={handleAnalyze}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <FileText className="w-4 h-4 mr-2" />}
          Analyze Resume
        </Button>
      </div>
    </div>
  );
}
