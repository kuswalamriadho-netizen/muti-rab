// Klien Supabase MUTI-RAB.
// Memakai publishable key (aman di browser, akses data dijaga RLS).
// Bila variabel lingkungan belum diisi, klien bernilai null dan
// pemanggil memakai data contoh sebagai cadangan.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  url && publishableKey ? createClient(url, publishableKey) : null;
