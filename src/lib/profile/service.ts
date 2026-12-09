import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { can, memberScope, type Actor } from "@/lib/access";
import type { GymDb } from "@/lib/db/scoped";
import { recordEvent } from "@/lib/events";
import { dateOnly, dayOf, indiaDay } from "@/lib/members/dates";
import { identitySchema, readEmergency } from "./identity";

/** Member profile writes: identity (staff or the member themselves) and staff notes. */
export class ProfileError extends Error {}

type Ctx = { actor: Actor; db: GymDb };
type StaffCtx = { actor: Extract<Actor, { kind: "staff" }>; db: GymDb };

const NOT_FOUND = "Member not found, or not assigned to you.";

export type FieldErrors = Record<string, string[] | undefined>;

/**
 * Save date of birth, gender and emergency contact. Owner: anyone; trainer: assigned members;
 * member: themselves (memberScope decides). Returns field errors instead of throwing for bad input.
 */
export async function saveIdentity(ctx: Ctx, memberId: string, input: unknown, now = new Date()) {
  const m = await ctx.db.member.findFirst({
    where: { AND: [{ id: memberId }, memberScope(ctx.actor)] },
    select: { id: true, dateOfBirth: true, gender: true, emergency: true },
  });
  if (!m) throw new ProfileError(NOT_FOUND);
  const parsed = identitySchema(indiaDay(now)).safeParse(input);
  if (!parsed.success) return { ok: false as const, errors: z.flattenError(parsed.error).fieldErrors as FieldErrors };
  const d = parsed.data;

  const before = { dob: m.dateOfBirth ? dayOf(m.dateOfBirth) : null, gender: m.gender, emergency: JSON.stringify(readEmergency(m.emergency)) };
  const changed = [
    before.dob !== d.dateOfBirth && "date of birth",
    before.gender !== d.gender && "gender",
    before.emergency !== JSON.stringify(d.emergency) && "emergency contact",
  ].filter(Boolean) as string[];
  if (!changed.length) return { ok: true as const, changed };

  await ctx.db.member.update({
    where: { id: m.id },
    data: {
      dateOfBirth: d.dateOfBirth ? dateOnly(d.dateOfBirth) : null,
      gender: d.gender,
      emergency: d.emergency ?? Prisma.DbNull,
    },
  });
  await recordEvent(ctx.db, ctx.actor.gymId, {
    type: "member.profile_changed", subjectType: "member", subjectId: m.id, actorId: ctx.actor.userId,
    data: { fields: changed.join(","), by: ctx.actor.kind },
  });
  return { ok: true as const, changed };
}

/** Add a staff note. Members never see notes. */
export async function addNote(ctx: StaffCtx, memberId: string, body: string) {
  if (!can(ctx.actor, "member.notes")) throw new ProfileError("Not allowed");
  const text = body.trim();
  if (!text) throw new ProfileError("Write the note first.");
  if (text.length > 1000) throw new ProfileError("Keep a note under 1,000 characters.");
  const m = await ctx.db.member.findFirst({ where: { AND: [{ id: memberId }, memberScope(ctx.actor)] }, select: { id: true } });
  if (!m) throw new ProfileError(NOT_FOUND);
  const note = await ctx.db.memberNote.create({ data: { gymId: ctx.actor.gymId, memberId: m.id, authorId: ctx.actor.userId, body: text } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "member.note_added", subjectType: "member", subjectId: m.id, actorId: ctx.actor.userId, data: { noteId: note.id } });
  return note;
}

/** Delete a note: its author, or the owner. */
export async function deleteNote(ctx: StaffCtx, noteId: string) {
  const n = await ctx.db.memberNote.findFirst({ where: { id: noteId, member: memberScope(ctx.actor) } });
  if (!n) throw new ProfileError("Note not found.");
  if (ctx.actor.role !== "owner" && n.authorId !== ctx.actor.userId) throw new ProfileError("Only the person who wrote a note, or the owner, can delete it.");
  await ctx.db.memberNote.delete({ where: { id: n.id } });
  await recordEvent(ctx.db, ctx.actor.gymId, { type: "member.note_deleted", subjectType: "member", subjectId: n.memberId, actorId: ctx.actor.userId });
}

/** Notes on a member, newest first, with the author's name. */
export async function listNotes(ctx: StaffCtx, memberId: string) {
  if (!can(ctx.actor, "member.notes")) return [];
  const notes = await ctx.db.memberNote.findMany({
    where: { memberId, member: memberScope(ctx.actor) },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const authors = await ctx.db.staff.findMany({
    where: { userId: { in: [...new Set(notes.map((n) => n.authorId).filter((x): x is string => !!x))] } },
    select: { userId: true, name: true },
  });
  const name = new Map(authors.map((a) => [a.userId, a.name]));
  return notes.map((n) => ({ ...n, authorName: n.authorId ? name.get(n.authorId) ?? null : null }));
}
