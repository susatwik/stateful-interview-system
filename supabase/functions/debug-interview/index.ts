import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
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
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "");
    if (!token) {
      return jsonResponse({ error: true, message: "Authorization token is required" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({
        error: true,
        message: "Supabase admin configuration is missing",
        env: {
          supabaseUrlPresent: Boolean(supabaseUrl),
          serviceRolePresent: Boolean(serviceRoleKey),
          geminiKeyPresent: Boolean(Deno.env.get("GEMINI_API_KEY")),
        },
      }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);

    return jsonResponse({
      status: user && !userError ? "success" : "warning",
      receivedPayload: body,
      parsedUser: user
        ? { id: user.id, email: user.email ?? null }
        : null,
      authError: userError?.message ?? null,
      env: {
        supabaseUrlPresent: Boolean(supabaseUrl),
        serviceRolePresent: Boolean(serviceRoleKey),
        geminiKeyPresent: Boolean(Deno.env.get("GEMINI_API_KEY")),
      },
    }, user && !userError ? 200 : 401);
  } catch (error) {
    console.error("Debug Interview Error:", error);
    return jsonResponse({
      error: true,
      message: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    }, 500);
  }
});
