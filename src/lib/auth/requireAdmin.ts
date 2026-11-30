import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export type AdminAuthResult =
  | {
      authorized: true;
      userId: string;
      email: string;
      role: string;
    }
  | {
      authorized: false;
      response: NextResponse;
    };

/**
 * Verifies that the incoming request has a valid Supabase Auth session
 * belonging to a user with ADMIN or STAFF role in public.profiles.
 */
export async function requireAdmin(): Promise<AdminAuthResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        authorized: false,
        response: NextResponse.json(
          { success: false, error: 'Unauthorized: Authentication required.' },
          { status: 401 }
        ),
      };
    }

    const adminClient = createAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('role, email')
      .eq('id', user.id)
      .single();

    if (profileError || !profile || !['ADMIN', 'STAFF'].includes(profile.role)) {
      return {
        authorized: false,
        response: NextResponse.json(
          { success: false, error: 'Forbidden: Admin privileges required.' },
          { status: 403 }
        ),
      };
    }

    return {
      authorized: true,
      userId: user.id,
      email: user.email || profile.email || '',
      role: profile.role,
    };
  } catch {
    return {
      authorized: false,
      response: NextResponse.json(
        { success: false, error: 'Authentication verification failed.' },
        { status: 401 }
      ),
    };
  }
}
