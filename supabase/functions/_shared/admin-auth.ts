// Shared admin authentication helper — verifies JWT and checks admin_staff
// All admin edge functions should use verifyAdminAuth() instead of trusting admin_email from request body.
//
// Usage:
//   import { verifyAdminAuth } from "../_shared/admin-auth.ts";
//   const auth = await verifyAdminAuth(req, sb);
//   if (!auth.verified) return json({ error: auth.error }, auth.status);
//   // use auth.email (verified) and auth.role for downstream logic

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface AdminAuthResult {
  verified: boolean;
  email: string;
  role: string;
  error?: string;
  status?: number;
}

/**
 * Verify that the request is from an authenticated, active admin.
 *
 * Primary path:  Extract Bearer token from Authorization header,
 *                call supabase.auth.getUser(token) to verify the JWT,
 *                then check the verified email against admin_staff (activo = true).
 *
 * Fallback path: If no Authorization header is present, accept admin_email
 *                from the request body ONLY when a valid apikey header is also
 *                present (backward compatibility during client migration).
 *                The fallback still checks admin_staff.
 *
 * @param req           The incoming Request object
 * @param supabase      A Supabase client (service role) for DB queries
 * @param bodyEmail     Optional admin_email extracted from the already-parsed body
 */
export async function verifyAdminAuth(
  req: Request,
  supabase: SupabaseClient,
  bodyEmail?: string,
): Promise<AdminAuthResult> {
  const fail = (error: string, status = 403): AdminAuthResult => ({
    verified: false,
    email: '',
    role: '',
    error,
    status,
  });

  // ── JWT verification (REQUIRED — no body-email fallback as of Build 28) ──
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return fail('Authentication required (Bearer token missing)', 401);
  }
  const token = authHeader.slice(7);

  // Reject if the Bearer is just the anon key (used to be allowed via fallback).
  // A real user JWT will have user.email; the anon key won't.
  let user: any = null;
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return fail('Invalid or expired authentication token', 401);
    }
    user = data.user;
  } catch (e) {
    console.error('[admin-auth] JWT verification error:', e);
    return fail('Authentication verification failed', 401);
  }

  if (!user.email) {
    return fail('User email missing from JWT', 401);
  }

  const verifiedEmail = user.email.toLowerCase().trim();

  // Sanity check: bodyEmail (if provided) must match the JWT email — prevents
  // a logged-in user from acting on behalf of someone else by sending an admin
  // email in the body. Also catches client bugs where the wrong email is sent.
  if (bodyEmail && bodyEmail.toLowerCase().trim() !== verifiedEmail) {
    console.warn(`[admin-auth] body admin_email=${bodyEmail} does not match JWT email=${verifiedEmail}`);
    return fail('Admin email mismatch with authenticated user', 403);
  }

  // Check admin_staff (primary admin table)
  const { data: staff } = await supabase
    .from('admin_staff')
    .select('id, rol')
    .eq('activo', true)
    .ilike('email', verifiedEmail)
    .limit(1);

  if (staff && staff.length > 0) {
    return {
      verified: true,
      email: verifiedEmail,
      role: staff[0].rol || 'master',
    };
  }

  // Legacy admin_students — explicitly NOT granted access; force migration
  const { data: legacy } = await supabase
    .from('admin_students')
    // 🔴 ARREGLADO 2026-08-16 — `admin_students` no tiene `id` (solo email, role, created_at).
    // El select daba 400, `legacy` quedaba null y este aviso ("migra a admin_staff") NUNCA salía:
    // el admin legacy recibía un error genérico sin saber por qué. No era hueco de seguridad
    // —esta rama solo NIEGA— pero sí escondía el motivo real del rechazo.
    .select('email')
    .eq('email', verifiedEmail)
    .limit(1);
  if (legacy && legacy.length > 0) {
    return fail('Admin account in legacy table only. Migrate to admin_staff to regain access.', 403);
  }

  return fail('Not an active admin', 403);
}
