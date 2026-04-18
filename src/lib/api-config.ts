const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");

const devApiBase = "http://localhost:8787";

export const API_BASE = (() => {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (configured) {
    return trimTrailingSlash(configured);
  }

  if (import.meta.env.DEV) {
    return devApiBase;
  }

  return "";
})();

export const ATS_API_URL = (() => {
  const configured = import.meta.env.VITE_ATS_API_URL?.trim();
  if (configured) {
    return trimTrailingSlash(configured);
  }

  if (API_BASE) {
    return `${API_BASE}/analyze`;
  }

  return "/api/analyze";
})();
