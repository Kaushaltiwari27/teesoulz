import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const OAUTH_COOKIE_NAME = 'teesoulz_google_oauth';

interface OAuthStatePayload {
  state: string;
  rawNonce: string;
  next: string;
}

function getRedirectBase(request: Request, origin: string) {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocalEnv = process.env.NODE_ENV === 'development';
  if (!isLocalEnv && forwardedHost) {
    return `https://${forwardedHost}`;
  }
  return origin;
}

function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const redirectBase = getRedirectBase(request, origin);

  const errorRedirect = (message: string) =>
    NextResponse.redirect(
      `${redirectBase}/account/login?error=${encodeURIComponent(message)}`
    );

  const googleError = searchParams.get('error_description') || searchParams.get('error');
  if (googleError) {
    return errorRedirect(googleError);
  }

  const code = searchParams.get('code');
  const state = searchParams.get('state');
  if (!code || !state) {
    return errorRedirect('Google authentication failed. Missing code or state.');
  }

  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(OAUTH_COOKIE_NAME)?.value;
  cookieStore.delete(OAUTH_COOKIE_NAME);

  if (!rawCookie) {
    return errorRedirect('Your Google login session expired. Please try again.');
  }

  let stored: OAuthStatePayload;
  try {
    stored = JSON.parse(rawCookie) as OAuthStatePayload;
  } catch {
    return errorRedirect('Invalid Google login session. Please try again.');
  }

  if (!stored.state || !safeEqual(state, stored.state)) {
    return errorRedirect('Security verification failed (state mismatch). Please try again.');
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return errorRedirect('Google Sign-In server configuration is incomplete.');
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${redirectBase}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = (await tokenRes.json()) as {
      id_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenData.id_token) {
      return errorRedirect(
        tokenData.error_description || tokenData.error || 'Failed to verify Google login.'
      );
    }

    const supabase = await createClient();
    const { error: authError } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: tokenData.id_token,
      nonce: stored.rawNonce,
    });

    if (authError) {
      return errorRedirect(authError.message);
    }

    const safeNext =
      stored.next && stored.next.startsWith('/') && !stored.next.startsWith('//')
        ? stored.next
        : '/account';

    return NextResponse.redirect(`${redirectBase}${safeNext}`);
  } catch {
    return errorRedirect('Unable to complete Google sign-in. Please try again.');
  }
}
