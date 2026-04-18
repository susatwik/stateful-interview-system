import { useMemo, useState } from "react";
import { ArrowRightLeft, Download, FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { uploadStore } from "@/lib/upload-store";
import { toast } from "sonner";
import { buildResumeHtml, downloadDocxResume, downloadPdfResume, parseStructuredResume, validateStructuredResume } from "@/lib/resume-export";

function buildTrustChecks(text: string) {
  const normalized = text.toLowerCase();
  const checks: string[] = [];
  if (/\b\d{3,}x\b/.test(normalized) || /\b1000%\b/.test(normalized)) {
    checks.push("Suspicious metrics detected. Recheck numbers before export.");
  }
  if (/\bworked on\b|\bhelped\b/.test(normalized)) {
    checks.push("Some bullets still use vague language like 'worked on' or 'helped'.");
  }
  const repeatedReact = (normalized.match(/\breact\b/g) || []).length;
  if (repeatedReact > 6) {
    checks.push("Possible keyword stuffing detected around repeated technology mentions.");
  }
  return checks;
}

const ResumePreviewPage = () => {
  const draft = uploadStore.getOptimizationDraft();
  const originalText = uploadStore.getResumeText();
  const finalText = draft?.finalText || originalText;
  const parsedResume = uploadStore.getParsedResume();
  const [showBefore, setShowBefore] = useState(false);

  const structured = useMemo(
    () => (!showBefore && draft?.structuredDocument
      ? draft.structuredDocument
      : parseStructuredResume(showBefore ? originalText : finalText, parsedResume)),
    [showBefore, originalText, finalText, parsedResume, draft],
  );
  const htmlPreview = useMemo(() => buildResumeHtml(structured), [structured]);
  const trustChecks = useMemo(() => buildTrustChecks(finalText), [finalText]);
  const validation = useMemo(() => validateStructuredResume(structured), [structured]);
  const exportLocked = Boolean(draft?.needsFixBeforeExport) && !draft?.exportOverride && (draft?.signalDensity || 0) < 0.5;

  const exportPdf = () => {
    if (exportLocked) {
      toast.error("Needs Fix Before Export. Raise signal density or override from optimization.");
      return;
    }
    if (!validation.valid) {
      toast.error(validation.message);
      return;
    }
    downloadPdfResume(structured);
  };

  const exportDocx = () => {
    if (exportLocked) {
      toast.error("Needs Fix Before Export. Raise signal density or override from optimization.");
      return;
    }
    if (!validation.valid) {
      toast.error(validation.message);
      return;
    }
    downloadDocxResume(structured);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 min-h-screen h-auto overflow-y-visible">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Resume Preview</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Review the final ATS-friendly version before exporting. Switch between the original and optimized versions at any time.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setShowBefore((current) => !current)}>
            <ArrowRightLeft className="mr-2 h-4 w-4" />
            {showBefore ? "Show Optimized" : "Show Original"}
          </Button>
          <Button variant="outline" onClick={exportPdf}>
            <Printer className="mr-2 h-4 w-4" />
            Export PDF
          </Button>
          <Button variant="hero" onClick={exportDocx} disabled={exportLocked}>
            <Download className="mr-2 h-4 w-4" />
            Export DOCX
          </Button>
        </div>
      </div>

      {exportLocked && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground">
          This resume will likely be rejected because it lacks measurable impact and ownership signals.
        </div>
      )}

      {!validation.valid && (
        <div className="rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground/90">
          {validation.message}
        </div>
      )}

      {draft && (
        <div className="grid gap-4 md:grid-cols-4 xl:grid-cols-8">
          {[
            ["ATS", draft.afterScore],
            ["Delta", draft.afterScore - draft.beforeScore],
            ["Skill", draft.atsScoreBreakdown.skillMatch],
            ["Concept", draft.atsScoreBreakdown.conceptMatch],
            ["Impact", draft.atsScoreBreakdown.impact],
            ["Structure", draft.atsScoreBreakdown.structure],
            ["Ownership", draft.atsScoreBreakdown.ownership],
            ["Confidence", draft.confidence],
          ].map(([label, value]) => (
            <div key={label} className="panel-surface premium-card p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
            </div>
          ))}
        </div>
      )}

      {draft && (
        <div className="grid gap-4 md:grid-cols-4">
          <div className="panel-surface premium-card p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Signal Density</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{draft.densityLabel} ({Math.round((draft.signalDensity || 0) * 100)}%)</p>
          </div>
          <div className="panel-surface premium-card p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Score State</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{draft.scoreStatus || "valid"}</p>
          </div>
          <div className="panel-surface premium-card p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Fix Progress</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{draft.fixedWeakBullets || 0}/{draft.totalWeakBullets || 0}</p>
          </div>
          <div className="panel-surface premium-card p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Export</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{exportLocked ? "Locked" : "Ready"}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr] items-start">
        <div className="panel-surface premium-card overflow-visible border-2 border-red-500">
          <div className="border-b border-border/70 px-5 py-4">
            <p className="text-sm font-medium text-foreground">{showBefore ? "Original Resume" : "Optimized Resume"}</p>
          </div>
          <div className="bg-white overflow-visible max-h-none">
            <div
              className="min-h-screen h-auto w-full overflow-visible"
              dangerouslySetInnerHTML={{ __html: htmlPreview }}
            />
          </div>
        </div>

        <div className="space-y-6">
          <div className="panel-surface premium-card p-5">
            <p className="text-sm font-medium text-foreground">Trust checks</p>
            <div className="mt-4 grid gap-3">
              {trustChecks.length > 0 ? trustChecks.map((item) => (
                <div key={item} className="rounded-2xl border border-warning/20 bg-warning/10 p-4 text-sm text-foreground/88">
                  {item}
                </div>
              )) : (
                <div className="rounded-2xl border border-success/20 bg-success/10 p-4 text-sm text-foreground/88">
                  No obvious fake metrics, stuffing, or vague bullet issues detected.
                </div>
              )}
            </div>
          </div>

          {draft && (
            <div className="panel-surface premium-card p-5">
              <p className="text-sm font-medium text-foreground">Recruiter simulation</p>
              <p className="mt-2 text-lg font-semibold text-foreground">{draft.recruiterVerdict}</p>
              <p className="mt-1 text-sm text-muted-foreground">{draft.confidenceLabel} this resume passes recruiter screening.</p>
              <div className="mt-4 grid gap-3">
                <div className="rounded-2xl border border-success/20 bg-success/10 p-4">
                  <p className="text-sm font-medium text-foreground">Top 3 strengths</p>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {draft.topStrengths.map((item) => <li key={item}>• {item}</li>)}
                  </ul>
                </div>
                <div className="rounded-2xl border border-warning/20 bg-warning/10 p-4">
                  <p className="text-sm font-medium text-foreground">Top 3 risks</p>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {draft.topRisks.map((item) => <li key={item}>• {item}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <div className="panel-surface premium-card p-5">
            <div className="mb-3 flex items-center gap-2 text-foreground">
              <FileText className="h-4 w-4 text-primary" />
              <p className="text-sm font-medium">Structured export text</p>
            </div>
            <Textarea value={showBefore ? originalText : finalText} readOnly className="min-h-[420px] text-sm" />
          </div>

          <div className="panel-surface premium-card p-5">
            <p className="text-sm font-medium text-foreground">Section-level improvements</p>
            <div className="mt-4 grid gap-3">
              {Object.entries(structured).map(([key, values]) => (
                <div key={key} className="rounded-2xl border border-border/70 bg-background/45 p-4">
                  <div className="flex items-center justify-between">
                    <span className="capitalize text-foreground">{key}</span>
                    <span className="text-sm text-muted-foreground">{values.length} line{values.length === 1 ? "" : "s"}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResumePreviewPage;
