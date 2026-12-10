import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { getTrustedSiteUrl } from '@/lib/security/trustedOrigin';
import { signResetSession } from '@/lib/auth/resetSession';

const emailCooldownStore = new Map<string, { count: number; resetAt: number }>();

function isEmailRateLimited(email: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60_000;
  const entry = emailCooldownStore.get(email);
  if (!entry || entry.resetAt <= now) {
    emailCooldownStore.set(email, { count: 1, resetAt: now + windowMs });
    return false;
  }
  if (entry.count >= 3) {
    return true;
  }
  entry.count += 1;
  return false;
}

export async function POST(req: NextRequest) {
  const rateLimited = checkRateLimit(req, 'auth-forgot-password', 10, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const body = await req.json();
    const cleanEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    if (isEmailRateLimited(cleanEmail)) {
      // Return generic success to avoid email enumeration while preventing inbox bombing
      return NextResponse.json({ success: true });
    }

    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: cleanEmail,
    });

    if (error || !data?.user?.id) {
      // Do not reveal whether the email exists in the database
      return NextResponse.json({ success: true });
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      return NextResponse.json(
        { success: false, error: 'Email service is not configured on the server.' },
        { status: 500 }
      );
    }

    const siteUrl = getTrustedSiteUrl(req);
    const resetToken = signResetSession(
      data.user.id,
      data.user.email || cleanEmail,
      1800,
      data.user.updated_at
    );
    const resetLink = `${siteUrl}/account/reset-password?token=${encodeURIComponent(resetToken)}`;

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
              Reset Your Password
            </h1>
            <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#444444;">
              We received a request to reset the password for your TEESOULZ account (${cleanEmail}). Click the button below to choose a new password:
            </p>
            <div style="text-align:center;margin:26px 0;">
              <a href="${resetLink}" style="display:inline-block;background:#080808;color:#ffffff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;padding:14px 28px;">
                Reset Password
              </a>
            </div>
            <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#777777;">
              If you did not request a password reset, you can safely ignore this email. This link will expire automatically.
            </p>
          </div>
        </body>
      </html>
    `;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [cleanEmail],
        subject: 'Reset your TEESOULZ password',
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      console.error('[Forgot Password Resend Error]', resendRes.status, errText);
      return NextResponse.json(
        { success: false, error: 'Unable to send reset email right now. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Forgot Password API] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to process password reset request.' },
      { status: 500 }
    );
  }
}
