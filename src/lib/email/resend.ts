import { createAdminClient } from '@/lib/supabase/admin';

export interface ProductEmailInfo {
  id: string;
  name: string;
  slug: string;
  subtitle?: string | null;
  price_in_paise: number;
  mrp_in_paise?: number | null;
  images?: string[] | null;
  is_published?: boolean | null;
}

export interface ProductNotifyOptions {
  eventType: 'NEW_PRODUCT' | 'PRICE_UPDATE';
  product: ProductEmailInfo;
  oldPricePaise?: number | null;
}

function formatInr(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPromotionalHtml(
  eventType: 'NEW_PRODUCT' | 'PRICE_UPDATE',
  product: ProductEmailInfo,
  productUrl: string,
  oldPricePaise?: number | null
): { subject: string; html: string } {
  const safeName = escapeHtml(product.name);
  const safeSubtitle = product.subtitle ? escapeHtml(product.subtitle) : '';
  const newPriceStr = formatInr(product.price_in_paise);
  const oldPriceStr =
    typeof oldPricePaise === 'number' && oldPricePaise > 0 ? formatInr(oldPricePaise) : null;
  const mrpStr =
    typeof product.mrp_in_paise === 'number' && product.mrp_in_paise > product.price_in_paise
      ? formatInr(product.mrp_in_paise)
      : null;

  const isPriceDrop =
    eventType === 'PRICE_UPDATE' &&
    typeof oldPricePaise === 'number' &&
    oldPricePaise > product.price_in_paise;

  const subject =
    eventType === 'NEW_PRODUCT'
      ? `New Drop: ${product.name} is now live on TEESOULZ`
      : isPriceDrop
        ? `Price Drop Alert: ${product.name} is now ${newPriceStr} (was ${oldPriceStr})`
        : `Price Update: ${product.name} — Now ${newPriceStr} on TEESOULZ`;

  const badgeText =
    eventType === 'NEW_PRODUCT'
      ? 'NEW ARRIVAL DROP'
      : isPriceDrop
        ? 'PRICE DROP ALERT'
        : 'PRICE UPDATE';

  const headline =
    eventType === 'NEW_PRODUCT'
      ? `${safeName} Just Dropped`
      : isPriceDrop
        ? `${safeName} Just Got More Affordable`
        : `Updated Pricing for ${safeName}`;

  const introText =
    eventType === 'NEW_PRODUCT'
      ? 'A fresh piece has landed in the TEESOULZ collection. Limited quantities available — grab yours before it sells out.'
      : isPriceDrop
        ? `Good news! We just dropped the price on ${safeName} from ${oldPriceStr} to ${newPriceStr}.`
        : `We wanted to let you know that the price of ${safeName} has been updated to ${newPriceStr}.`;

  const heroImage =
    Array.isArray(product.images) && product.images.length > 0 && product.images[0]?.startsWith('http')
      ? `<div style="margin:20px 0;text-align:center;">
           <a href="${productUrl}" style="text-decoration:none;">
             <img src="${escapeHtml(product.images[0])}" alt="${safeName}" style="max-width:100%;max-height:360px;object-fit:cover;border:1px solid #e5e5e5;" />
           </a>
         </div>`
      : '';

  const priceBlock = `
    <div style="margin:18px 0;padding:14px 16px;background:#f7f7f7;border:1px solid #e5e5e5;">
      <span style="font-size:20px;font-weight:800;color:#080808;">${newPriceStr}</span>
      ${
        oldPriceStr && oldPriceStr !== newPriceStr
          ? `<span style="margin-left:10px;font-size:14px;color:#888888;text-decoration:line-through;">${oldPriceStr}</span>`
          : mrpStr
            ? `<span style="margin-left:10px;font-size:14px;color:#888888;text-decoration:line-through;">${mrpStr}</span>`
            : ''
      }
    </div>
  `;

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;background:#fafafa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
        <div style="max-width:560px;margin:32px auto;background:#ffffff;border:1px solid #e5e5e5;padding:32px;">
          <div style="text-align:center;border-bottom:1px solid #eeeeee;padding-bottom:16px;margin-bottom:24px;">
            <div style="font-size:20px;font-weight:900;letter-spacing:0.2em;color:#080808;">TEESOULZ</div>
            <div style="margin-top:8px;display:inline-block;background:#080808;color:#ffffff;font-size:10px;font-weight:700;letter-spacing:0.18em;padding:4px 10px;">
              ${badgeText}
            </div>
          </div>

          <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;line-height:1.25;color:#080808;">
            ${headline}
          </h1>
          ${safeSubtitle ? `<p style="margin:0 0 12px;font-size:13px;color:#666666;">${safeSubtitle}</p>` : ''}
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#444444;">
            ${introText}
          </p>

          ${heroImage}
          ${priceBlock}

          <div style="margin-top:24px;text-align:center;">
            <a href="${productUrl}" style="display:inline-block;background:#080808;color:#ffffff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;padding:14px 28px;">
              View Product &amp; Shop Now
            </a>
          </div>

          <p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #eeeeee;font-size:11px;color:#888888;text-align:center;">
            You received this update because you have an account with TEESOULZ.<br/>
            Direct link: <a href="${productUrl}" style="color:#080808;">${productUrl}</a>
          </p>
        </div>
      </body>
    </html>
  `;

  return { subject, html };
}

/**
 * Sends promotional update emails to all existing customers in `public.profiles`
 * using the Resend Batch API. Safe to call in server routes; never throws.
 */
export async function notifyCustomersOnProductChange({
  eventType,
  product,
  oldPricePaise,
}: ProductNotifyOptions): Promise<{ sent: number; skippedReason?: string }> {
  if (product.is_published === false) {
    return { sent: 0, skippedReason: 'Product is not published' };
  }

  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.warn('[Product Promo Email] RESEND_API_KEY is not configured; skipping email blast.');
    return { sent: 0, skippedReason: 'Missing RESEND_API_KEY' };
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'Teesoulz <onboarding@resend.dev>';
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || 'https://teesoulz.vercel.app'
  ).replace(/\/+$/, '');
  const productUrl = `${siteUrl}/product/${product.slug}`;

  try {
    const supabase = createAdminClient();
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('email')
      .not('email', 'is', null);

    if (error || !profiles || profiles.length === 0) {
      return { sent: 0, skippedReason: error?.message || 'No customer emails found' };
    }

    const uniqueEmails = Array.from(
      new Set(
        profiles
          .map((p) => (p.email || '').trim().toLowerCase())
          .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      )
    );

    if (uniqueEmails.length === 0) {
      return { sent: 0, skippedReason: 'No valid customer emails found' };
    }

    const { subject, html } = buildPromotionalHtml(
      eventType,
      product,
      productUrl,
      oldPricePaise
    );

    let totalSent = 0;
    const BATCH_SIZE = 100;

    for (let i = 0; i < uniqueEmails.length; i += BATCH_SIZE) {
      const batch = uniqueEmails.slice(i, i + BATCH_SIZE).map((to) => ({
        from: fromEmail,
        to: [to],
        subject,
        html,
      }));

      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(batch),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error('[Product Promo Email] Resend batch error:', res.status, errText);
      } else {
        totalSent += batch.length;
      }
    }

    return { sent: totalSent };
  } catch (err) {
    console.error('[Product Promo Email] Unexpected error:', err);
    return { sent: 0, skippedReason: 'Unexpected error while sending emails' };
  }
}
