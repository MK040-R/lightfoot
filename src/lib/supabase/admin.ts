import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Service-role client. Server only: creates member logins and resets passwords. */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  return createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
}
