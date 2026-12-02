/**
 * Client Supabase khusus server.
 *
 * JANGAN diimpor dari komponen/hook client: `SUPABASE_SERVICE_ROLE_KEY`
 * hanya tersedia di server dan tidak boleh ikut ke bundle browser.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const TELEMETRY_TABLE = "telemetry";

let cached: SupabaseClient | null = null;

function readEnv(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) return null;

  // Tolak placeholder dari .env.local agar tidak dianggap "terkonfigurasi".
  if (url.includes("xxxxxxxx") || /^(isi_|ganti_)/.test(key)) return null;

  // Terima Project URL maupun URL REST (…/rest/v1/).
  const normalized = url.replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");

  return { url: normalized, key };
}

export function isSupabaseConfigured(): boolean {
  return readEnv() !== null;
}

export function getSupabase(): SupabaseClient {
  const env = readEnv();

  if (!env) {
    throw new Error(
      "Supabase belum dikonfigurasi. Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env.local.",
    );
  }

  if (!cached) {
    cached = createClient(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return cached;
}

export { TELEMETRY_TABLE };
