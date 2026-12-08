"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/context";
import { ImportError, checkImport, importMembers } from "@/lib/import/members";
import type { ImportRow } from "@/lib/import/parse";

export async function checkImportAction(rows: ImportRow[]) {
  const ctx = await requireStaff("owner");
  try {
    return { ok: true as const, check: await checkImport(ctx, rows) };
  } catch (e) {
    if (e instanceof ImportError) return { ok: false as const, error: e.message };
    throw e;
  }
}

export async function importMembersAction(rows: ImportRow[]) {
  const ctx = await requireStaff("owner");
  try {
    const result = await importMembers(ctx, rows);
    revalidatePath("/gym", "layout");
    return { ok: true as const, result };
  } catch (e) {
    if (e instanceof ImportError) return { ok: false as const, error: e.message };
    throw e;
  }
}
