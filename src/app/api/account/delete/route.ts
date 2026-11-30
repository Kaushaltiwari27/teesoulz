import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';

export async function DELETE(req: NextRequest) {
  const rateLimited = checkRateLimit(req, 'account-delete', 5, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Please sign in first.' },
        { status: 401 }
      );
    }

    const adminClient = createAdminClient();

    // Delete user from Supabase Auth (cascades or detaches profile via DB schema)
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);
    if (deleteError) {
      throw deleteError;
    }

    await supabase.auth.signOut();

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('[Account Delete] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to delete account. Please contact support.' },
      { status: 500 }
    );
  }
}
