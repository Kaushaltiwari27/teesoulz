import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { notifyCustomersOnProductChange, ProductEmailInfo } from '@/lib/email/resend';

interface SupabaseWebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  schema?: string;
  record: ProductEmailInfo | null;
  old_record: ProductEmailInfo | null;
}

function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.PRODUCT_WEBHOOK_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { success: false, error: 'PRODUCT_WEBHOOK_SECRET is not configured' },
      { status: 503 }
    );
  }

  const providedSecret = req.headers.get('x-webhook-secret') || '';
  if (!providedSecret || !safeEqual(providedSecret, expectedSecret)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = (await req.json()) as SupabaseWebhookPayload;
    if (payload.table !== 'products' || !payload.record) {
      return NextResponse.json({ success: true, skipped: true });
    }

    if (payload.type === 'INSERT') {
      const result = await notifyCustomersOnProductChange({
        eventType: 'NEW_PRODUCT',
        product: payload.record,
      });
      return NextResponse.json({ success: true, event: 'NEW_PRODUCT', ...result });
    }

    if (
      payload.type === 'UPDATE' &&
      payload.old_record &&
      payload.record.price_in_paise !== payload.old_record.price_in_paise
    ) {
      const result = await notifyCustomersOnProductChange({
        eventType: 'PRICE_UPDATE',
        product: payload.record,
        oldPricePaise: payload.old_record.price_in_paise,
      });
      return NextResponse.json({ success: true, event: 'PRICE_UPDATE', ...result });
    }

    return NextResponse.json({ success: true, skipped: true });
  } catch (err) {
    console.error('[Product Notify Webhook] Error:', err);
    return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 });
  }
}
