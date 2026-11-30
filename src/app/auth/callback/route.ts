import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next');
  const oauthError = searchParams.get('error_description') || searchParams.get('error');

  // Prevent open redirects by allowing only relative paths starting with a single '/'
  const next =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/account';

  const getRedirectBase = () => {
    const forwardedHost = request.headers.get('x-forwarded-host');
    const isLocalEnv = process.env.NODE_ENV === 'development';
    if (!isLocalEnv && forwardedHost) {
      return `https://${forwardedHost}`;
    }
    return origin;
  };

  const redirectBase = getRedirectBase();

  if (oauthError) {
    return NextResponse.redirect(
      `${redirectBase}/account/login?error=${encodeURIComponent(oauthError)}`
    );
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${redirectBase}${next}`);
    }

    return NextResponse.redirect(
      `${redirectBase}/account/login?error=${encodeURIComponent(error.message)}`
    );
  }

  return NextResponse.redirect(
    `${redirectBase}/account/login?error=${encodeURIComponent('Authentication failed. Missing authorization code.')}`
  );
}
