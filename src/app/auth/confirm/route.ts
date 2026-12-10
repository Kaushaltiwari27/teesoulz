import { createClient as createStatelessClient, type EmailOtpType } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { RESET_COOKIE_NAME, signResetSession } from '@/lib/auth/resetSession';

function getRedirectBase(request: Request, origin: string) {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const isLocalEnv = process.env.NODE_ENV === 'development';
  if (!isLocalEnv && forwardedHost) {
    return `https://${forwardedHost}`;
  }
  return origin;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const nextParam = searchParams.get('next');

  const next =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/account/reset-password';

  const redirectBase = getRedirectBase(request, origin);

  if (token_hash && type === 'recovery') {
    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://rcxvyfgeduyokdahkrow.supabase.co';
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      'sb_publishable_V5k0p-NiVUOmWMvW5TptAw_WddPESHK';

    // Stateless client: verifies OTP without creating a logged-in browser session
    const statelessSupabase = createStatelessClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await statelessSupabase.auth.verifyOtp({
      type: 'recovery',
      token_hash,
    });

    if (!error && data.user?.id && data.user?.email) {
      const signedToken = signResetSession(data.user.id, data.user.email, 900);
      const cookieStore = await cookies();
      cookieStore.set(RESET_COOKIE_NAME, signedToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 900,
      });

      return NextResponse.redirect(`${redirectBase}${next}`);
    }

    return NextResponse.redirect(
      `${redirectBase}/account/reset-password?error=${encodeURIComponent(
        error?.message || 'This reset link is invalid or has expired.'
      )}`
    );
  }

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });

    if (!error) {
      return NextResponse.redirect(`${redirectBase}${next}`);
    }

    return NextResponse.redirect(
      `${redirectBase}/account/reset-password?error=${encodeURIComponent(
        error.message || 'This verification link is invalid or has expired.'
      )}`
    );
  }

  return NextResponse.redirect(
    `${redirectBase}/account/reset-password?error=${encodeURIComponent(
      'Invalid or incomplete reset link. Please request a new one.'
    )}`
  );
}
