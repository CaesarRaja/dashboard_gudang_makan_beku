import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import {
  getSupabase,
  isSupabaseConfigured,
  TELEMETRY_TABLE,
} from "@/lib/supabase";
import {
  clampInt,
  fromRow,
  isRecordPayload,
  MAX_PAGE_SIZE,
  MAX_POST_BATCH,
  parseDate,
  toRow,
  type TelemetryRow,
} from "@/lib/telemetry-db";

function notConfigured() {
  return NextResponse.json(
    { error: "Penyimpanan Supabase belum dikonfigurasi di server." },
    { status: 503 },
  );
}

/** Tolak tulisan dari situs lain (CSRF ringan; Origin bisa dipalsukan tool). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** POST /api/telemetry — simpan batch record dari dashboard. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return notConfigured();
  if (!sameOrigin(request)) {
    return NextResponse.json(
      { error: "Origin tidak diizinkan." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return NextResponse.json(
      { error: "Body bukan JSON yang valid." },
      { status: 400 },
    );
  }

  const list = (body as { records?: unknown } | null)?.records;
  if (!Array.isArray(list) || list.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada record untuk disimpan." },
      { status: 400 },
    );
  }
  if (list.length > MAX_POST_BATCH) {
    return NextResponse.json(
      { error: `Maksimal ${MAX_POST_BATCH} record per permintaan.` },
      { status: 413 },
    );
  }

  const rows = list.filter(isRecordPayload).map(toRow);
  if (rows.length === 0) {
    return NextResponse.json(
      { error: "Semua record tidak valid." },
      { status: 400 },
    );
  }

  const { error } = await getSupabase()
    .from(TELEMETRY_TABLE)
    .upsert(rows, {
      onConflict: "device_id,received_at",
      ignoreDuplicates: true,
    });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ received: list.length, stored: rows.length });
}

/**
 * GET /api/telemetry?page&pageSize&from&to — riwayat terbaru lebih dulu.
 * GET /api/telemetry?since=ISO — baris yang lebih baru dari `since`, urut naik.
 * Dipakai dashboard sebagai fallback saat broker MQTT tidak merespons.
 */
export async function GET(request: Request) {
  if (!isSupabaseConfigured()) return notConfigured();

  const { searchParams } = new URL(request.url);
  const since = parseDate(searchParams.get("since"));

  if (since) {
    const limit = clampInt(searchParams.get("pageSize"), 200, 1, MAX_PAGE_SIZE);

    const { data, error } = await getSupabase()
      .from(TELEMETRY_TABLE)
      .select("*")
      .gt("received_at", since)
      .order("received_at", { ascending: true })
      .limit(limit);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      records: ((data ?? []) as TelemetryRow[]).map(fromRow),
      since,
    });
  }

  const page = clampInt(searchParams.get("page"), 1, 1, 1_000_000);
  const pageSize = clampInt(searchParams.get("pageSize"), 500, 1, MAX_PAGE_SIZE);
  const from = parseDate(searchParams.get("from"));
  const to = parseDate(searchParams.get("to"));
  const offset = (page - 1) * pageSize;

  let query = getSupabase()
    .from(TELEMETRY_TABLE)
    .select("*", { count: "exact" })
    .order("received_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (from) query = query.gte("received_at", from);
  if (to) query = query.lte("received_at", to);

  const { data, count, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    records: ((data ?? []) as TelemetryRow[]).map(fromRow),
    total: count ?? 0,
    page,
    pageSize,
  });
}

/** DELETE /api/telemetry?before=ISO&token=... — hanya bila ADMIN_TOKEN aktif. */
export async function DELETE(request: Request) {
  if (!isSupabaseConfigured()) return notConfigured();

  const adminToken = process.env.ADMIN_TOKEN?.trim() ?? "";
  const adminEnabled =
    adminToken.length >= 16 && !/^(ganti_|isi_)/.test(adminToken);

  if (!adminEnabled) {
    return NextResponse.json(
      {
        error:
          "Endpoint admin nonaktif. Isi ADMIN_TOKEN (minimal 16 karakter) di .env.local.",
      },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const provided =
    (request.headers.get("authorization") ?? "")
      .replace(/^Bearer\s+/i, "")
      .trim() ||
    searchParams.get("token")?.trim() ||
    "";

  if (!safeEqual(provided, adminToken)) {
    return NextResponse.json({ error: "Token admin salah." }, { status: 401 });
  }

  const before = parseDate(searchParams.get("before"));

  let query = getSupabase().from(TELEMETRY_TABLE).delete({ count: "exact" });
  query = before ? query.lt("received_at", before) : query.gt("id", 0);

  const { error, count } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: count ?? 0, before });
}
