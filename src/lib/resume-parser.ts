export const RESUME_ACCEPT =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const PDF_MIME = "application/pdf";
const DOC_MIME = "application/msword";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function getExtension(name: string) {
  return name.split(".").pop()?.toLowerCase() || "";
}

function ensurePromiseWithResolvers() {
  if (typeof Promise.withResolvers === "function") return;

  Promise.withResolvers = function withResolvers<T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

async function ensureWebStreams() {
  const needsReadableStream =
    typeof globalThis.ReadableStream === "undefined" ||
    typeof globalThis.ReadableStream.prototype?.getReader !== "function";

  if (!needsReadableStream && typeof globalThis.TransformStream !== "undefined" && typeof globalThis.WritableStream !== "undefined") {
    return;
  }

  const polyfill = await import("web-streams-polyfill/polyfill");
  globalThis.ReadableStream = globalThis.ReadableStream || polyfill.ReadableStream;
  globalThis.TransformStream = globalThis.TransformStream || polyfill.TransformStream;
  globalThis.WritableStream = globalThis.WritableStream || polyfill.WritableStream;
}

function normalizeWhitespace(value: string) {
  return value.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export function validateResumeFile(file: File) {
  const extension = getExtension(file.name);
  const mime = file.type;

  const isPdf = mime === PDF_MIME || extension === "pdf";
  const isDocx = mime === DOCX_MIME || extension === "docx";
  const isDoc = mime === DOC_MIME || extension === "doc";

  if (isDoc) {
    return {
      valid: false,
      message: "Legacy .doc files are not supported. Save the file as .docx or PDF and retry.",
    };
  }

  if (!isPdf && !isDocx) {
    return {
      valid: false,
      message: "Upload a PDF or DOCX file, or paste resume text manually.",
    };
  }

  return { valid: true, message: "" };
}

async function parsePdf(file: File) {
  ensurePromiseWithResolvers();
  await ensureWebStreams();

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdfWorker = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;
  const data = new Uint8Array(await file.arrayBuffer());
  const document = await pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;

  const parts: string[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
    if (text.trim()) parts.push(text);
  }

  return normalizeWhitespace(parts.join("\n\n"));
}

async function parseDocx(file: File) {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const plainText = result.value.replace(/<[^>]+>/g, " ");
  return normalizeWhitespace(plainText);
}

export async function parseResume(file: File) {
  const validation = validateResumeFile(file);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  if (file.type === PDF_MIME || getExtension(file.name) === "pdf") {
    const text = await parsePdf(file);
    if (!text) {
      throw new Error("No readable text was found in the PDF. Paste the resume text manually to continue.");
    }
    return text;
  }

  if (file.type === DOCX_MIME || getExtension(file.name) === "docx") {
    const text = await parseDocx(file);
    if (!text) {
      throw new Error("No readable text was found in the DOCX file. Paste the resume text manually to continue.");
    }
    return text;
  }

  throw new Error("Unsupported resume format.");
}
