import { createRateLimiter, handleWaitlistRequest } from '../lib/waitlist.js';
import { createServiceClient } from '../lib/supabase.js';

const rateLimiter = createRateLimiter();

export async function POST(request) {
  const supabase = createServiceClient();
  if (!supabase) {
    console.error('waitlist missing SUPABASE_URL or server key');
    return Response.json(
      { ok: false, error: 'Something went wrong. Please try again.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return handleWaitlistRequest(request, { supabase, rateLimiter });
}

export async function GET() {
  return Response.json(
    { ok: false, error: 'Method not allowed.' },
    { status: 405, headers: { 'Cache-Control': 'no-store' } },
  );
}
