import { NextRequest, NextResponse } from "next/server";
import {
  fetchMemos,
  createMemo,
  updateMemo,
  deleteMemo,
  MEMO_TARGETS,
  type MemoTarget,
  type MemoInput,
} from "@/lib/db/app";

function isMemoTarget(v: unknown): v is MemoTarget {
  return typeof v === "string" && (MEMO_TARGETS as string[]).includes(v);
}

function parseInput(body: Record<string, unknown>): { input: MemoInput } | { error: string } {
  const date = typeof body.date === "string" ? body.date.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "date must be YYYY-MM-DD" };
  const target = body.target;
  if (!isMemoTarget(target)) {
    return { error: `target must be one of ${MEMO_TARGETS.join(", ")}` };
  }
  const amountNum = Number(body.amount);
  if (!Number.isFinite(amountNum)) return { error: "amount must be a finite number" };
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!description) return { error: "description is required" };
  const reference = typeof body.reference === "string" && body.reference.trim()
    ? body.reference.trim()
    : null;
  return {
    input: {
      date,
      target,
      amount: amountNum,
      description,
      reference,
    },
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const from = searchParams.get("from") ?? undefined;
    const to = searchParams.get("to") ?? undefined;
    const targetParam = searchParams.get("target");
    const target = isMemoTarget(targetParam) ? targetParam : undefined;
    const search = searchParams.get("search") ?? undefined;

    const data = await fetchMemos({ from, to, target, search });
    return NextResponse.json({ data });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to fetch memos" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const id = typeof body.id === "string" && body.id ? body.id : null;
    const parsed = parseInput(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    if (id) {
      const updated = await updateMemo(id, parsed.input);
      if (!updated) return NextResponse.json({ error: "memo not found" }, { status: 404 });
      return NextResponse.json({ data: updated });
    }
    const created = await createMemo(parsed.input);
    return NextResponse.json({ data: created });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to save memo" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const ok = await deleteMemo(id);
    if (!ok) return NextResponse.json({ error: "memo not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to delete memo" },
      { status: 500 },
    );
  }
}
