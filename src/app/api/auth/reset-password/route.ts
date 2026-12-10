import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { RESET_COOKIE_NAME, verifyResetSession } from '@/lib/auth/resetSession';
import { checkRateLimit } from '@/lib/security/rateLimit';

function getSiteUrl(req: NextRequest): string {
  const forwardedHost = req.headers.get('x-forwarded-host');
  if (process.env.NODE_ENV !== 'development' && forwardedHost) {
    return `https://${forwardedHost}`;
  }
  const origin = req.headers.get('origin');
  if (origin) return origin.replace(/\/+$/, '');
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://teesoulz.vercel.app').replace(/\/+$/, '');
}

async function validateTokenAgainstUser(token: string | undefined) {
  const session = verifyResetSession(token);
  if (!session) return null;

  if (session.updatedAt) {
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(session.userId);
    if (error || !data?.user || data.user.updated_at !== session.updatedAt) {
      return null;
    }
  }

  return session;
}

export async function GET(req: NextRequest) {
  const queryToken = req.nextUrl.searchParams.get('token') || undefined;
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(RESET_COOKIE_NAME)?.value;

  const session = await validateTokenAgainstUser(queryToken || cookieToken);
  if (!session) {
    return NextResponse.json({ valid: false }, { status: 401 });
  }

  return NextResponse.json({ valid: true, email: session.email });
}

export async function POST(req: NextRequest) {
  const rateLimited = checkRateLimit(req, 'auth-reset-password', 10, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const bodyToken = typeof body?.token === 'string' ? body.token : undefined;
    const cookieStore = await cookies();
    const cookieToken = cookieStore.get(RESET_COOKIE_NAME)?.value;

    const session = await validateTokenAgainstUser(bodyToken || cookieToken);

    if (!session) {
      return NextResponse.json(
        {
          success: false,
          error: 'Your password reset link is invalid, already used, or has expired. Please request a new reset link.',
        },
        { status: 401 }
      );
    }

    const password = typeof body?.password === 'string' ? body.password : '';
    if (password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      session.userId,
      { password }
    );

    if (updateError) {
      return NextResponse.json(
        { success: false, error: updateError.message || 'Unable to update password.' },
        { status: 500 }
      );
    }

    cookieStore.delete(RESET_COOKIE_NAME);

    // Send password reset confirmation email via Resend
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      const siteUrl = getSiteUrl(req);
      const loginUrl = `${siteUrl}/account/login`;
      const fromEmail =
        process.env.RESEND_FROM_EMAIL || 'Teesoulz <noreply@mail.teesoulz.com>';

      const html = `
        <!DOCTYPE html>
        <html>
          <body style="margin:0;padding:0;background:#fafafa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
            <div style="max-width:520px;margin:32px auto;background:#ffffff;border:1px solid #e5e5e5;padding:32px;">
              <div style="text-align:center;border-bottom:1px solid #eeeeee;padding-bottom:16px;margin-bottom:24px;">
                <div style="font-size:20px;font-weight:900;letter-spacing:0.2em;color:#080808;">TEESOULZ</div>
              </div>
              <h1 style="margin:0 0 10px;font-size:20px;font-weight:800;color:#080808;">
                Password Reset Successful
              </h1>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#444444;">
                Your TEESOULZ account (${session.email}) password has been successfully updated. You can now sign in from the login page using your new password.
              </p>
              <div style="text-align:center;margin:26px 0;">
                <a href="${loginUrl}" style="display:inline-block;background:#080808;color:#ffffff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;padding:14px 28px;">
                  Sign In to TEESOULZ
                </a>
              </div>
              <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#777777;">
                If you did not make this change, please contact support immediately.
              </p>
            </div>
          </body>
        </html>
      `;

      try {
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [session.email],
            subject: 'Your TEESOULZ password has been reset',
            html,
          }),
        });
      } catch (emailErr) {
        console.error('[Reset Password Confirmation Email] Failed:', emailErr);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Reset Password API] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Unable to update password. Please try again.' },
      { status: 500 }
    );
  }
}
