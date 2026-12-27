export const TABLE = 'waitlist_signups';
export const MAX_BODY_BYTES = 2048;
export const MIN_SUBMIT_MS = 2500;
export const MAX_FORM_AGE_MS = 2 * 60 * 60 * 1000;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const RATE_LIMIT_MAX = 8;

const EMAIL_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeEmail(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

export function isValidEmail(email) {
  return Boolean(email) && email.length <= 254 && EMAIL_RE.test(email);
}

export function createRateLimiter({
  windowMs = RATE_LIMIT_WINDOW_MS,
  max = RATE_LIMIT_MAX,
  now = () => Date.now(),
} = {}) {
  const hits = new Map();

  return {
    check(key) {
      const t = now();
      const recent = (hits.get(key) || []).filter((ts) => t - ts < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      return true;
    },
    reset() {
      hits.clear();
    },
  };
}

export function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function isDuplicateError(error) {
  if (!error) return false;
  if (error.code === '23505') return true;
  return /duplicate key|unique constraint/i.test(String(error.message || ''));
}

export async function handleWaitlistRequest(
  request,
  { supabase, rateLimiter, now = () => Date.now() } = {},
) {
  if (request.method !== 'POST') {
    return json({ ok: false, error: 'Method not allowed.' }, 405);
  }

  if (rateLimiter && !rateLimiter.check(clientIp(request))) {
    return json({ ok: false, error: 'Please wait a moment and try again.' }, 429);
  }

  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return json({ ok: false, error: 'Request too large.' }, 413);
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return json({ ok: false, error: 'Request too large.' }, 413);
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  // Hidden field: bots that fill every input are acknowledged without a write.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return json({ ok: true });
  }

  const startedAt = Number(body.startedAt);
  const elapsed = now() - startedAt;
  if (!Number.isFinite(startedAt) || elapsed < MIN_SUBMIT_MS || elapsed > MAX_FORM_AGE_MS) {
    return json({ ok: false, error: 'Please try again.' }, 400);
  }

  if (body.consent !== true) {
    return json(
      { ok: false, error: 'Please confirm you agree to receive launch updates.' },
      400,
    );
  }

  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) {
    return json({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  if (!supabase || typeof supabase.from !== 'function') {
    console.error('waitlist storage is not configured');
    return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500);
  }

  const { error } = await supabase.from(TABLE).insert({
    email,
    consented_at: new Date(now()).toISOString(),
  });

  if (error) {
    if (isDuplicateError(error)) {
      return json({ ok: true });
    }
    console.error('waitlist insert failed', error.code || 'unknown');
    return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500);
  }

  return json({ ok: true });
}
