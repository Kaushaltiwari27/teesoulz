import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getTrustedSiteUrl } from '@/lib/security/trustedOrigin';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next');
  const oauthError = searchParams.get('error_description') || searchParams.get('error');

  // Prevent open redirects by allowing only relative paths starting with a single '/'
  const next =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/account';

  const redirectBase = getTrustedSiteUrl(request);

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
