export async function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || "";
  const token = String(authHeader).replace(/^Bearer\s+/i, "").trim();

  if (!token) {
    return { user: null, error: null };
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
  const apiKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    "";

  if (!supabaseUrl || !apiKey) {
    return { user: null, error: "Supabase auth environment is not configured on the backend." };
  }

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: apiKey,
      },
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return { user: null, error: `Unable to verify user session: ${text || response.status}` };
    }

    const user = await response.json();
    if (!user?.id) {
      return { user: null, error: "Authenticated user payload was empty." };
    }

    return { user, error: null };
  } catch (error) {
    return {
      user: null,
      error: error instanceof Error ? error.message : "Auth verification failed",
    };
  }
}

