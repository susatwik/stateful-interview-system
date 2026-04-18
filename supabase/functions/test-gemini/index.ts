import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { testGeminiEngine } from "../_shared/gemini-engine.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const result = await testGeminiEngine();
    return jsonResponse(result, result.success ? 200 : 500);
  } catch (error) {
    console.error("test-gemini error:", error);
    return jsonResponse({
      status: "error",
      success: false,
      latency: 0,
      preview: error instanceof Error ? error.message : "Unknown Gemini error",
    }, 500);
  }
});
