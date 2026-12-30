/* Logic Lab — Cloudflare Worker API + Static Assets Handler
 *
 * Routes:
 *   GET  /api/config        -> { authEnabled, turnstileSiteKey }
 *   GET  /api/auth/me       -> current authenticated user + synced progress
 *   POST /api/auth/signup   -> create username/password account + optional initial guest progress
 *   POST /api/auth/signin   -> verify credentials + create HttpOnly session cookie
 *   POST /api/auth/signout  -> revoke session + clear cookie
 *   GET  /api/progress      -> fetch saved cloud progress for signed-in user
 *   PUT  /api/progress      -> save validated cloud progress JSON (<= 128 KB)
 *   *    (non-/api/*)       -> static assets from env.ASSETS
 *
 * Security controls:
 *   - PBKDF2-SHA256 (100,000 iterations, 16-byte random salt) password hashing
 *   - Timing-safe digest comparison + dummy hash verification for missing users
 *   - Opaque 32-byte random session tokens (SHA-256 hashed in D1, HttpOnly/SameSite=Lax cookie)
 *   - Cloudflare Turnstile server-side siteverify (action + hostname allowlist, fail closed)
 *   - D1 rate limits (IP hash, per-username lockout, global daily signup cap, progress write cap)
 *   - CSRF protection (Origin + Sec-Fetch-Site checks on state-changing routes)
 *   - Strict streaming byte limits before JSON parsing
 */

const SESSION_COOKIE = "ll_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days
const PBKDF2_ITERATIONS = 100_000;
const MAX_AUTH_BODY_BYTES = 4096;
const MAX_PROGRESS_BODY_BYTES = 131_072; // 128 KB
const MAX_DAILY_SIGNUPS = 500;
const MAX_DONE_IDS = 500;
const MAX_SOLVED_LOG = 200;

const USERNAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,23}$/;
const DUMMY_SALT_BYTES = new Uint8Array([
  0x4c, 0x6f, 0x67, 0x69, 0x63, 0x4c, 0x61, 0x62,
  0x44, 0x75, 0x6d, 0x6d, 0x79, 0x53, 0x61, 0x6c,
]);

const API_SECURITY_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
};

function logEvent(level, event, fields = {}) {
  const entry = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  });
  if (level === "error") console.error(entry);
  else if (level === "warn") console.warn(entry);
  else console.log(entry);
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...API_SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function timingSafeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256Hex(input) {
  const encoded = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return bytesToHex(new Uint8Array(digest));
}

async function pbkdf2Hash(password, saltBytes) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return new Uint8Array(derived);
}

function randomBase64Url(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToBase64Url(buf);
}

function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "0.0.0.0"
  );
}

async function getIpHash(request, env) {
  const ip = getClientIp(request);
  const pepper = env.RATE_LIMIT_PEPPER || "logic-lab-default-pepper";
  return (await sha256Hex(`${ip}:${pepper}`)).slice(0, 32);
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  const parts = cookieHeader.split(";");
  for (let i = 0; i < parts.length; i++) {
    const idx = parts[i].indexOf("=");
    if (idx <= 0) continue;
    const k = parts[i].slice(0, idx).trim();
    const v = parts[i].slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function buildSessionCookie(token, maxAgeSec, isHttps) {
  const attrs = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function verifySameOrigin(request) {
  const secFetch = request.headers.get("Sec-Fetch-Site");
  if (secFetch === "cross-site") return false;
  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      const reqOrigin = new URL(request.url).origin;
      if (origin !== reqOrigin) return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function readJsonBody(request, maxBytes) {
  const contentLength = request.headers.get("Content-Length");
  if (contentLength) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return { ok: false, status: 413, error: "Request body is too large." };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: "Missing request body." };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {}
        return { ok: false, status: 413, error: "Request body is too large." };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Failed to read request body." };
  }

  if (total === 0) {
    return { ok: false, status: 400, error: "Empty request body." };
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    merged.set(chunks[i], offset);
    offset += chunks[i].byteLength;
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(merged);
    const data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, status: 400, error: "JSON object expected." };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload." };
  }
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function utcDayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function isRateLimitBlocked(db, bucketKey) {
  const now = nowSec();
  const row = await db
    .prepare("SELECT blocked_until FROM rate_limits WHERE bucket_key = ?")
    .bind(bucketKey)
    .first();
  if (!row) return { blocked: false, retryAfter: 0 };
  const until = Number(row.blocked_until) || 0;
  if (until > now) {
    return { blocked: true, retryAfter: until - now };
  }
  return { blocked: false, retryAfter: 0 };
}

async function checkAndBumpRateLimit(db, bucketKey, maxCount, windowSec, blockSec = 0) {
  const now = nowSec();
  const row = await db
    .prepare("SELECT count, window_start, blocked_until FROM rate_limits WHERE bucket_key = ?")
    .bind(bucketKey)
    .first();

  if (row) {
    const blockedUntil = Number(row.blocked_until) || 0;
    if (blockedUntil > now) {
      return { allowed: false, retryAfter: blockedUntil - now };
    }
    const windowStart = Number(row.window_start) || 0;
    if (now - windowStart < windowSec) {
      const nextCount = (Number(row.count) || 0) + 1;
      if (nextCount > maxCount) {
        const until = blockSec > 0 ? now + blockSec : windowStart + windowSec;
        await db
          .prepare("UPDATE rate_limits SET count = ?, blocked_until = ? WHERE bucket_key = ?")
          .bind(nextCount, until, bucketKey)
          .run();
        return { allowed: false, retryAfter: Math.max(1, until - now) };
      }
      await db
        .prepare("UPDATE rate_limits SET count = ? WHERE bucket_key = ?")
        .bind(nextCount, bucketKey)
        .run();
      return { allowed: true, retryAfter: 0 };
    }
  }

  await db
    .prepare(
      "INSERT INTO rate_limits (bucket_key, count, window_start, blocked_until) VALUES (?, 1, ?, 0) " +
        "ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_start = excluded.window_start, blocked_until = 0",
    )
    .bind(bucketKey, now)
    .run();
  return { allowed: true, retryAfter: 0 };
}

async function clearRateLimit(db, bucketKey) {
  await db.prepare("DELETE FROM rate_limits WHERE bucket_key = ?").bind(bucketKey).run();
}

async function checkDailySignupCap(db) {
  const key = `signup:${utcDayKey()}`;
  const row = await db.prepare("SELECT count FROM daily_counters WHERE day_key = ?").bind(key).first();
  const current = row ? Number(row.count) || 0 : 0;
  return { allowed: current < MAX_DAILY_SIGNUPS, key, current };
}

async function bumpDailySignupCap(db, key) {
  await db
    .prepare(
      "INSERT INTO daily_counters (day_key, count) VALUES (?, 1) " +
        "ON CONFLICT(day_key) DO UPDATE SET count = count + 1",
    )
    .bind(key)
    .run();
}

async function verifyTurnstile(env, token, clientIp, expectedAction, requestUrl) {
  if (!env.TURNSTILE_SECRET) {
    if (env.TURNSTILE_BYPASS_DEV === "1") {
      return { ok: true, bypassed: true };
    }
    logEvent("error", "turnstile_secret_missing", { action: expectedAction });
    return { ok: false, status: 503, error: "Bot protection is not configured yet." };
  }

  if (typeof token !== "string" || token.length === 0 || token.length > 2048) {
    return { ok: false, status: 403, error: "Please complete the verification check." };
  }

  const configuredHosts = String(env.TURNSTILE_HOSTNAMES || "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const expectedHostnames = new Set(
    configuredHosts.length > 0 ? configuredHosts : [new URL(requestUrl).hostname.toLowerCase()],
  );

  let result;
  try {
    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET,
        response: token,
        remoteip: clientIp,
      }),
    });
    if (!resp.ok) {
      logEvent("warn", "turnstile_http_error", { status: resp.status, action: expectedAction });
      return { ok: false, status: 403, error: "Verification failed. Please try again." };
    }
    result = await resp.json();
  } catch (err) {
    logEvent("warn", "turnstile_fetch_error", { action: expectedAction, message: String(err) });
    return { ok: false, status: 403, error: "Verification unavailable. Please try again." };
  }

  const hostOk = typeof result.hostname === "string" && expectedHostnames.has(result.hostname.toLowerCase());
  const actionOk = result.action === expectedAction;
  if (!result.success || !actionOk || !hostOk) {
    logEvent("warn", "turnstile_rejected", {
      action: expectedAction,
      success: !!result.success,
      actionOk,
      hostOk,
      codes: Array.isArray(result["error-codes"]) ? result["error-codes"] : [],
    });
    return { ok: false, status: 403, error: "Verification check failed. Please retry." };
  }
  return { ok: true };
}

function validateUsername(raw) {
  const username = String(raw || "").trim();
  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error: "Username must be 3–24 characters using letters, numbers, _, ., or -.",
    };
  }
  return { ok: true, username, usernameLower: username.toLowerCase() };
}

function validatePassword(raw) {
  const password = typeof raw === "string" ? raw : "";
  if (password.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password is too long (max 128 characters)." };
  }
  return { ok: true, password };
}

function validateProgressPayload(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Progress must be a JSON object." };
  }

  const doneIds = Array.isArray(raw.doneIds) ? raw.doneIds : [];
  if (doneIds.length > MAX_DONE_IDS || !doneIds.every((id) => typeof id === "string" && id.length <= 64)) {
    return { ok: false, error: "Invalid doneIds list." };
  }

  const solvedLog = Array.isArray(raw.solvedLog) ? raw.solvedLog : [];
  if (solvedLog.length > MAX_SOLVED_LOG) {
    return { ok: false, error: "solvedLog exceeds max limit (200)." };
  }
  for (let i = 0; i < solvedLog.length; i++) {
    const item = solvedLog[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Invalid solvedLog entry." };
    }
  }

  const rewards = raw.rewards && typeof raw.rewards === "object" && !Array.isArray(raw.rewards)
    ? raw.rewards
    : {};
  const prefs = raw.prefs && typeof raw.prefs === "object" && !Array.isArray(raw.prefs)
    ? {
        theme: raw.prefs.theme === "light" ? "light" : "dark",
        sound: raw.prefs.sound !== false,
      }
    : { theme: "dark", sound: true };

  const clean = {
    v: 1,
    doneIds: Array.from(new Set(doneIds)),
    solvedLog: solvedLog.slice(0, MAX_SOLVED_LOG),
    rewards,
    prefs,
  };
  const serialized = JSON.stringify(clean);
  if (new TextEncoder().encode(serialized).byteLength > MAX_PROGRESS_BODY_BYTES) {
    return { ok: false, status: 413, error: "Progress payload exceeds 128 KB limit." };
  }
  return { ok: true, clean, serialized };
}

async function createSession(db, userId) {
  const token = randomBase64Url(32);
  const tokenHash = await sha256Hex(token);
  const now = nowSec();
  const expiresAt = now + SESSION_TTL_SEC;
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, now, expiresAt)
    .run();
  return { token, expiresAt };
}

async function getSessionUser(request, db) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE];
  if (!token || token.length < 16 || token.length > 128) return null;

  const tokenHash = await sha256Hex(token);
  const now = nowSec();
  const row = await db
    .prepare(
      "SELECT u.id AS id, u.username AS username, s.token_hash AS token_hash, s.expires_at AS expires_at " +
        "FROM sessions s JOIN users u ON u.id = s.user_id " +
        "WHERE s.token_hash = ? AND s.expires_at > ?",
    )
    .bind(tokenHash, now)
    .first();
  if (!row) return null;
  return { id: row.id, username: row.username, tokenHash: row.token_hash };
}

async function readUserProgress(db, userId) {
  const row = await db
    .prepare("SELECT payload, updated_at, version FROM progress WHERE user_id = ?")
    .bind(userId)
    .first();
  if (!row) return { progress: null, updatedAt: null, version: 0 };
  let parsed = null;
  try {
    parsed = JSON.parse(row.payload);
  } catch {
    parsed = null;
  }
  return {
    progress: parsed,
    updatedAt: Number(row.updated_at) || null,
    version: Number(row.version) || 1,
  };
}

function scheduleHousekeeping(ctx, db) {
  if (!ctx || typeof ctx.waitUntil !== "function") return;
  const now = nowSec();
  ctx.waitUntil(
    Promise.all([
      db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run(),
      db.prepare("DELETE FROM rate_limits WHERE window_start < ? AND blocked_until < ?").bind(now - 86400, now).run(),
    ]).catch((err) => logEvent("warn", "housekeeping_error", { message: String(err) })),
  );
}

async function handleSignup(request, env, ctx) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "Cross-site requests are not allowed." }, 403);
  }

  const parsed = await readJsonBody(request, MAX_PROGRESS_BODY_BYTES);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const body = parsed.data;
  const uCheck = validateUsername(body.username);
  if (!uCheck.ok) return jsonResponse({ error: uCheck.error }, 400);

  const pCheck = validatePassword(body.password);
  if (!pCheck.ok) return jsonResponse({ error: pCheck.error }, 400);

  // Rate limits BEFORE Turnstile / PBKDF2 to protect CPU and D1 quotas
  const ipHash = await getIpHash(request, env);
  const ipLimit = await checkAndBumpRateLimit(env.DB, `signup:ip:${ipHash}`, 5, 3600, 3600);
  if (!ipLimit.allowed) {
    logEvent("warn", "signup_rate_limited", { ipHash });
    return jsonResponse(
      { error: "Too many sign-ups from this device. Please try again later." },
      429,
      { "Retry-After": String(ipLimit.retryAfter) },
    );
  }

  const daily = await checkDailySignupCap(env.DB);
  if (!daily.allowed) {
    logEvent("warn", "signup_daily_cap_reached", { dayKey: daily.key });
    return jsonResponse({ error: "Sign-ups are paused for today. Please try again tomorrow." }, 429);
  }

  const turnstileToken = body["cf-turnstile-response"] || body.turnstileToken || "";
  const tsCheck = await verifyTurnstile(env, turnstileToken, getClientIp(request), "signup", request.url);
  if (!tsCheck.ok) {
    return jsonResponse({ error: tsCheck.error }, tsCheck.status);
  }

  const existing = await env.DB
    .prepare("SELECT id FROM users WHERE username_lower = ?")
    .bind(uCheck.usernameLower)
    .first();
  if (existing) {
    return jsonResponse({ error: "That username is already taken." }, 409);
  }

  let initialProgress = null;
  let initialSerialized = null;
  if (body.progress) {
    const vp = validateProgressPayload(body.progress);
    if (vp.ok) {
      initialProgress = vp.clean;
      initialSerialized = vp.serialized;
    }
  }

  const userId = crypto.randomUUID();
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const hashBytes = await pbkdf2Hash(pCheck.password, saltBytes);
  const now = nowSec();

  try {
    await env.DB
      .prepare(
        "INSERT INTO users (id, username, username_lower, password_hash, password_salt, created_at) " +
          "VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(
        userId,
        uCheck.username,
        uCheck.usernameLower,
        bytesToBase64(hashBytes),
        bytesToBase64(saltBytes),
        now,
      )
      .run();
  } catch (err) {
    const msg = String(err || "");
    if (msg.toLowerCase().includes("unique")) {
      return jsonResponse({ error: "That username is already taken." }, 409);
    }
    logEvent("error", "signup_db_error", { message: msg });
    return jsonResponse({ error: "Could not create account right now." }, 500);
  }

  if (initialSerialized) {
    await env.DB
      .prepare(
        "INSERT INTO progress (user_id, payload, updated_at, version) VALUES (?, ?, ?, 1) " +
          "ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at, version = progress.version + 1",
      )
      .bind(userId, initialSerialized, now)
      .run();
  }

  await bumpDailySignupCap(env.DB, daily.key);
  const session = await createSession(env.DB, userId);
  scheduleHousekeeping(ctx, env.DB);

  const isHttps = new URL(request.url).protocol === "https:";
  logEvent("info", "user_signed_up", { userId, hasInitialProgress: !!initialSerialized });

  return jsonResponse(
    {
      authenticated: true,
      user: { id: userId, username: uCheck.username },
      progress: initialProgress,
      updatedAt: initialSerialized ? now : null,
    },
    201,
    { "Set-Cookie": buildSessionCookie(session.token, SESSION_TTL_SEC, isHttps) },
  );
}

async function handleSignin(request, env, ctx) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "Cross-site requests are not allowed." }, 403);
  }

  const parsed = await readJsonBody(request, MAX_AUTH_BODY_BYTES);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const username = String(parsed.data.username || "").trim();
  const password = typeof parsed.data.password === "string" ? parsed.data.password : "";
  if (!username || !password || username.length > 64 || password.length > 128) {
    return jsonResponse({ error: "Invalid username or password." }, 401);
  }
  const usernameLower = username.toLowerCase();

  // Check IP limit and per-username failure lockout BEFORE Turnstile / PBKDF2
  const ipHash = await getIpHash(request, env);
  const ipLimit = await checkAndBumpRateLimit(env.DB, `signin:ip:${ipHash}`, 20, 900, 900);
  if (!ipLimit.allowed) {
    return jsonResponse(
      { error: "Too many sign-in attempts. Please wait a bit and try again." },
      429,
      { "Retry-After": String(ipLimit.retryAfter) },
    );
  }

  const userFailKey = `signin:fail:${usernameLower}`;
  const failStatus = await isRateLimitBlocked(env.DB, userFailKey);
  if (failStatus.blocked) {
    return jsonResponse(
      { error: "Too many wrong attempts for this account. Please try again later." },
      429,
      { "Retry-After": String(failStatus.retryAfter) },
    );
  }

  const turnstileToken = parsed.data["cf-turnstile-response"] || parsed.data.turnstileToken || "";
  const tsCheck = await verifyTurnstile(env, turnstileToken, getClientIp(request), "signin", request.url);
  if (!tsCheck.ok) {
    return jsonResponse({ error: tsCheck.error }, tsCheck.status);
  }

  const userRow = await env.DB
    .prepare("SELECT id, username, password_hash, password_salt FROM users WHERE username_lower = ?")
    .bind(usernameLower)
    .first();

  if (!userRow) {
    // Dummy PBKDF2 to equalize response timing
    await pbkdf2Hash(password, DUMMY_SALT_BYTES);
    await checkAndBumpRateLimit(env.DB, userFailKey, 8, 900, 900);
    return jsonResponse({ error: "Invalid username or password." }, 401);
  }

  let match = false;
  try {
    const saltBytes = base64ToBytes(userRow.password_salt);
    const expectedHash = base64ToBytes(userRow.password_hash);
    const actualHash = await pbkdf2Hash(password, saltBytes);
    match = timingSafeEqual(actualHash, expectedHash);
  } catch {
    match = false;
  }

  if (!match) {
    await checkAndBumpRateLimit(env.DB, userFailKey, 8, 900, 900);
    logEvent("warn", "signin_failed", { userId: userRow.id });
    return jsonResponse({ error: "Invalid username or password." }, 401);
  }

  await clearRateLimit(env.DB, userFailKey);
  const session = await createSession(env.DB, userRow.id);
  const saved = await readUserProgress(env.DB, userRow.id);
  scheduleHousekeeping(ctx, env.DB);

  const isHttps = new URL(request.url).protocol === "https:";
  logEvent("info", "user_signed_in", { userId: userRow.id });

  return jsonResponse(
    {
      authenticated: true,
      user: { id: userRow.id, username: userRow.username },
      progress: saved.progress,
      updatedAt: saved.updatedAt,
    },
    200,
    { "Set-Cookie": buildSessionCookie(session.token, SESSION_TTL_SEC, isHttps) },
  );
}

async function handleSignout(request, env) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "Cross-site requests are not allowed." }, 403);
  }
  const cookies = parseCookies(request.headers.get("Cookie"));
  const token = cookies[SESSION_COOKIE];
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  const isHttps = new URL(request.url).protocol === "https:";
  return jsonResponse(
    { ok: true },
    200,
    { "Set-Cookie": buildSessionCookie("", 0, isHttps) },
  );
}

async function handleMe(request, env) {
  const user = await getSessionUser(request, env.DB);
  if (!user) {
    return jsonResponse({ authenticated: false }, 200);
  }
  const saved = await readUserProgress(env.DB, user.id);
  return jsonResponse({
    authenticated: true,
    user: { id: user.id, username: user.username },
    progress: saved.progress,
    updatedAt: saved.updatedAt,
  });
}

async function handleGetProgress(request, env) {
  const user = await getSessionUser(request, env.DB);
  if (!user) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }
  const saved = await readUserProgress(env.DB, user.id);
  return jsonResponse(saved, 200);
}

async function handlePutProgress(request, env) {
  if (!verifySameOrigin(request)) {
    return jsonResponse({ error: "Cross-site requests are not allowed." }, 403);
  }
  const user = await getSessionUser(request, env.DB);
  if (!user) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }

  const writeLimit = await checkAndBumpRateLimit(env.DB, `prog:${user.id}`, 120, 3600, 600);
  if (!writeLimit.allowed) {
    return jsonResponse(
      { error: "Sync rate limit reached. Your progress stays saved locally." },
      429,
      { "Retry-After": String(writeLimit.retryAfter) },
    );
  }

  const parsed = await readJsonBody(request, MAX_PROGRESS_BODY_BYTES);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status);
  }

  const vp = validateProgressPayload(parsed.data.progress || parsed.data);
  if (!vp.ok) {
    return jsonResponse({ error: vp.error }, vp.status || 400);
  }

  const now = nowSec();
  await env.DB
    .prepare(
      "INSERT INTO progress (user_id, payload, updated_at, version) VALUES (?, ?, ?, 1) " +
        "ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at, version = progress.version + 1",
    )
    .bind(user.id, vp.serialized, now)
    .run();

  return jsonResponse({ ok: true, updatedAt: now }, 200);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (!path.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      if (path === "/api/config" && method === "GET") {
        return jsonResponse({
          authEnabled: true,
          turnstileSiteKey: env.TURNSTILE_SITE_KEY || "",
        });
      }
      if (path === "/api/auth/me" && method === "GET") {
        return await handleMe(request, env);
      }
      if (path === "/api/auth/signup" && method === "POST") {
        return await handleSignup(request, env, ctx);
      }
      if (path === "/api/auth/signin" && method === "POST") {
        return await handleSignin(request, env, ctx);
      }
      if (path === "/api/auth/signout" && method === "POST") {
        return await handleSignout(request, env);
      }
      if (path === "/api/progress" && method === "GET") {
        return await handleGetProgress(request, env);
      }
      if (path === "/api/progress" && method === "PUT") {
        return await handlePutProgress(request, env);
      }
      return jsonResponse({ error: "Not found." }, 404);
    } catch (err) {
      logEvent("error", "unhandled_api_error", { path, method, message: String(err) });
      return jsonResponse({ error: "Internal server error." }, 500);
    }
  },
};
