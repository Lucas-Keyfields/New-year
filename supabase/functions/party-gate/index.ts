import { createClient } from "npm:@supabase/supabase-js@2";

const COUPLE_EMAIL = "couple-room@new-year-together.invalid";
const allowedOrigins = new Set([
  "https://lucas-keyfields.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const attempts = new Map<string, { count: number; windowStart: number; blockedUntil: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 6;
const LOCK_MS = 15 * 60 * 1000;

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://lucas-keyfields.github.io",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function constantTimeEqual(left: string, right: string) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

function getClientKey(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return req.headers.get("cf-connecting-ip") || forwarded || "unknown-client";
}

function checkAttemptLimit(key: string) {
  const now = Date.now();
  const current = attempts.get(key);
  if (current?.blockedUntil && current.blockedUntil > now) {
    return { allowed: false, retryAfter: Math.ceil((current.blockedUntil - now) / 1000) };
  }
  if (!current || now - current.windowStart > WINDOW_MS) {
    attempts.set(key, { count: 0, windowStart: now, blockedUntil: 0 });
  }
  return { allowed: true, retryAfter: 0 };
}

function recordFailedAttempt(key: string) {
  const now = Date.now();
  const current = attempts.get(key) ?? { count: 0, windowStart: now, blockedUntil: 0 };
  if (now - current.windowStart > WINDOW_MS) {
    current.count = 0;
    current.windowStart = now;
  }
  current.count += 1;
  if (current.count >= MAX_ATTEMPTS) current.blockedUntil = now + LOCK_MS;
  attempts.set(key, current);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, origin);
  }
  if (!allowedOrigins.has(origin)) {
    return jsonResponse({ error: "This invitation can only be used from the celebration website." }, 403, origin);
  }

  const clientKey = getClientKey(req);
  const attemptState = checkAttemptLimit(clientKey);
  if (!attemptState.allowed) {
    return jsonResponse({ error: "Too many attempts. Please wait 15 minutes and try again." }, 429, origin);
  }

  let password = "";
  try {
    const body = await req.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return jsonResponse({ error: "Enter the invitation password." }, 400, origin);
  }

  const expectedPassword = Deno.env.get("PARTY_INVITE_PASSWORD");
  if (!expectedPassword) {
    return jsonResponse({ error: "The private invitation has not been configured yet." }, 503, origin);
  }
  if (!password || !constantTimeEqual(password, expectedPassword)) {
    recordFailedAttempt(clientKey);
    return jsonResponse({ error: "That invitation password is not correct." }, 401, origin);
  }
  attempts.delete(clientKey);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY");
  if (!supabaseUrl || !serviceKey) {
    console.error("Required Supabase server environment is unavailable.");
    return jsonResponse({ error: "The private room is temporarily unavailable." }, 503, origin);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: users, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) throw listError;

    let coupleUser = users.users.find((user) => user.email?.toLowerCase() === COUPLE_EMAIL);
    if (!coupleUser) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: COUPLE_EMAIL,
        password: `${crypto.randomUUID()}-R7m!q`,
        email_confirm: true,
        user_metadata: { room: "New Year Together 2027" },
      });
      if (createError) throw createError;
      coupleUser = created.user;
    }

    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: COUPLE_EMAIL,
    });
    if (linkError) throw linkError;

    const tokenHash = link.properties?.hashed_token;
    const verificationType = link.properties?.verification_type || "magiclink";
    if (!tokenHash) throw new Error("Supabase did not return a one-time authentication token.");

    return jsonResponse({ token_hash: tokenHash, type: verificationType }, 200, origin);
  } catch (error) {
    console.error("Private room sign-in failed:", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "We couldn't open the private room. Please try again." }, 500, origin);
  }
});
