import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("pdfjs-dist/build/pdf.worker")) {
              return "vendor-pdf-worker";
            }
            if (id.includes("pdfjs-dist/build/pdf.sandbox") || id.includes("pdfjs-dist/cmaps")) {
              return "vendor-pdf-support";
            }
            if (id.includes("pdfjs-dist")) {
              return "vendor-pdf";
            }
            if (id.includes("lucide-react")) {
              return "vendor-icons";
            }
            if (id.includes("@radix-ui")) {
              return "vendor-radix";
            }
            if (id.includes("framer-motion")) {
              return "vendor-motion";
            }
            if (id.includes("@supabase")) {
              return "vendor-supabase";
            }
            if (id.includes("@tanstack/react-query")) {
              return "vendor-query";
            }
            if (id.includes("date-fns")) {
              return "vendor-date";
            }
            if (id.includes("recharts") || id.includes("d3-")) {
              return "vendor-charts";
            }
            if (id.includes("natural")) {
              return "vendor-natural";
            }
            if (id.includes("mammoth/node_modules") || id.includes("jszip") || id.includes("sax") || id.includes("xmlbuilder")) {
              return "vendor-doc-support";
            }
            if (id.includes("mammoth")) {
              return "vendor-mammoth";
            }
            if (id.includes("react-hook-form") || id.includes("zod")) {
              return "vendor-forms";
            }
            if (
              id.includes("react-dom") ||
              id.includes("react-router") ||
              id.includes("react-router-dom") ||
              id.includes("scheduler") ||
              id.includes("/react/") ||
              id.includes("\\react\\") ||
              id.endsWith("/react") ||
              id.endsWith("\\react")
            ) {
              return "vendor-react";
            }
          }
        },
      },
    },
  },
}));
