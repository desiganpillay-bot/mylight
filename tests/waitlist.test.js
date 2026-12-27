import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_SUBMIT_MS,
  createRateLimiter,
  handleWaitlistRequest,
} from '../lib/waitlist.js';

function createMockSupabase({ insertImpl } = {}) {
  const inserts = [];
  return {
    inserts,
    from(table) {
      assert.equal(table, 'waitlist_signups');
      return {
        async insert(row) {
          inserts.push(row);
          if (insertImpl) return insertImpl(row, inserts);
          return { error: null };
        },
      };
    },
  };
}

function makeRequest(body, { ip = '203.0.113.10', method = 'POST' } = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('https://mylight.life/api/waitlist', {
    method,
    headers: {
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(payload)),
      'x-forwarded-for': ip,
    },
    body: method === 'GET' ? undefined : payload,
  });
}

function validBody(overrides = {}) {
  return {
    email: 'Lantern@Example.COM',
    consent: true,
    website: '',
    startedAt: Date.now() - MIN_SUBMIT_MS - 500,
    ...overrides,
  };
}

describe('waitlist handler', () => {
  let supabase;
  let rateLimiter;

  beforeEach(() => {
    supabase = createMockSupabase();
    rateLimiter = createRateLimiter({ max: 20 });
  });

  it('stores a valid signup with a trimmed lowercase email and consent timestamp', async () => {
    const now = Date.now();
    const response = await handleWaitlistRequest(makeRequest(validBody()), {
      supabase,
      rateLimiter,
      now: () => now,
    });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(data, { ok: true });
    assert.equal(supabase.inserts.length, 1);
    assert.equal(supabase.inserts[0].email, 'lantern@example.com');
    assert.equal(supabase.inserts[0].consented_at, new Date(now).toISOString());
  });

  it('rejects an invalid email without writing a row', async () => {
    const response = await handleWaitlistRequest(
      makeRequest(validBody({ email: 'not-an-email' })),
      { supabase, rateLimiter },
    );
    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.ok, false);
    assert.equal(supabase.inserts.length, 0);
  });

  it('quietly succeeds on a honeypot fill without writing a row', async () => {
    const response = await handleWaitlistRequest(
      makeRequest(validBody({ website: 'https://spam.example.com' })),
      { supabase, rateLimiter },
    );
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(data, { ok: true });
    assert.equal(supabase.inserts.length, 0);
  });

  it('rejects a too-fast submit without writing a row', async () => {
    const now = Date.now();
    const response = await handleWaitlistRequest(
      makeRequest(validBody({ startedAt: now - 200 })),
      { supabase, rateLimiter, now: () => now },
    );
    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.ok, false);
    assert.equal(supabase.inserts.length, 0);
  });

  it('treats a duplicate email as a quiet success and does not add another row', async () => {
    supabase = createMockSupabase({
      insertImpl: async () => ({
        error: { code: '23505', message: 'duplicate key value violates unique constraint' },
      }),
    });

    const response = await handleWaitlistRequest(makeRequest(validBody()), {
      supabase,
      rateLimiter,
    });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(data, { ok: true });
    assert.equal(supabase.inserts.length, 1);
    assert.equal(JSON.stringify(data).includes('already'), false);
  });

  it('returns a generic error when storage fails', async () => {
    supabase = createMockSupabase({
      insertImpl: async () => ({
        error: { code: '57014', message: 'canceling statement due to statement timeout' },
      }),
    });

    const response = await handleWaitlistRequest(makeRequest(validBody()), {
      supabase,
      rateLimiter,
    });
    const data = await response.json();

    assert.equal(response.status, 500);
    assert.equal(data.ok, false);
    assert.equal(data.error, 'Something went wrong. Please try again.');
    assert.equal(supabase.inserts.length, 1);
  });
});
