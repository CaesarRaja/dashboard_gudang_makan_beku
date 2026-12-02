import { NextResponse } from "next/server";

import { buildCsv } from "@/lib/csv";
import {
  getSupabase,
  isSupabaseConfigured,
  TELEMETRY_TABLE,
} from "@/lib/supabase";
import {
  fromRow,
  MAX_EXPORT_ROWS,
  parseDate,
  type TelemetryRow,
} from "@/lib/telemetry-db";
import type { TelemetryRecord } from "@/lib/types";

const BATCH_SIZE = 1_000;

/**
 * GET /api/telemetry/export?from&to
 * CSV seluruh riwayat tersimpan (bukan hanya 5.000 baris di memori).
 */
export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Penyimpanan Supabase belum dikonfigurasi di server." },
      { status: 503 },
    );
  }

  const { searchParams } = new URL(request.url);
  const from = parseDate(searchParams.get("from"));
  const to = parseDate(searchParams.get("to"));

  const records: TelemetryRecord[] = [];

  try {
    // Ambil dari yang terbaru: bila batas baris tercapai, data terbaru yang
    // dipertahankan. Urutan dibalik lagi sebelum ditulis agar CSV kronologis.
    let offset = 0;

    while (records.length < MAX_EXPORT_ROWS) {
      let query = getSupabase()
        .from(TELEMETRY_TABLE)
        .select("*")
        .order("received_at", { ascending: false })
        .range(offset, offset + BATCH_SIZE - 1);

      if (from) query = query.gte("received_at", from);
      if (to) query = query.lte("received_at", to);

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      const page = (data ?? []) as TelemetryRow[];
      if (page.length === 0) break;

      records.push(...page.map(fromRow));
      offset += page.length;
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal membaca database.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const ordered = records.slice(0, MAX_EXPORT_ROWS).reverse();

  return new Response(buildCsv(ordered), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="gudang_beku.csv"',
      "Cache-Control": "no-store",
    },
  });
}
