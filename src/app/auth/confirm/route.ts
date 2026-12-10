import { type EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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
        error.message || 'This reset link is invalid or has expired.'
      )}`
    );
  }

  return NextResponse.redirect(
    `${redirectBase}/account/reset-password?error=${encodeURIComponent(
      'Invalid or incomplete reset link. Please request a new one.'
    )}`
  );
}
