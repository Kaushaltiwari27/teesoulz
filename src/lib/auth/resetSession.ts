import crypto from 'crypto';

export const RESET_COOKIE_NAME = 'teesoulz_reset_session';

export interface ResetTokenPayload {
  userId: string;
  email: string;
  updatedAt?: string;
  exp: number;
}

function getSigningSecret(): string {
  const secret =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.RESEND_API_KEY;
  if (!secret) {
    throw new Error('Missing server signing secret for password reset.');
  }
  return secret;
}

export function signResetSession(
  userId: string,
  email: string,
  ttlSeconds = 1800,
  updatedAt?: string
): string {
  const payload: ResetTokenPayload = {
    userId,
    email,
    updatedAt,
    exp: Date.now() + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyResetSession(token: string | undefined): ResetTokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, providedSig] = token.split('.');
  if (!encoded || !providedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSigningSecret())
      .update(encoded)
      .digest('base64url');

    const bufA = Buffer.from(providedSig);
    const bufB = Buffer.from(expectedSig);
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as ResetTokenPayload;

    if (!payload.userId || !payload.email || Date.now() > payload.exp) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}
