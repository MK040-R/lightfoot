import { beforeAll, describe, expect, it } from "vitest";
import { forGym } from "@/lib/db/scoped";
import type { Actor } from "@/lib/access";
import { hasDb, makeGym, testPrisma } from "../support/db";
import {
  MemberActionError, addFollowUp, assignTrainer, bookTrial, closeLead, completeFollowUp, createLead, reopenLead, updateDetails,
} from "@/lib/members/service";
import { sell } from "@/lib/memberships/service";
import { leadFunnel, listDueFollowUps, listLeads, listMembersFiltered, memberCounts, memberProfile } from "@/lib/members/queries";

describe.skipIf(!hasDb)("leads and members", () => {
  const prisma = hasDb ? testPrisma() : (undefined as never);
  let A: Awaited<ReturnType<typeof makeGym>>;
  let B: Awaited<ReturnType<typeof makeGym>>;
  const staff = (s: { id: string; userId: string; gymId: string; role: "owner" | "trainer"; name: string }) => ({
    actor: { kind: "staff", role: s.role, userId: s.userId, gymId: s.gymId, staffId: s.id, name: s.name } as Extract<Actor, { kind: "staff" }>,
    db: forGym(prisma, s.gymId),
  });
  let n = 0;
  const phone = () => `9${String(800000000 + Math.floor(Math.random() * 99999999) + n++).padStart(9, "0")}`;

  beforeAll(async () => {
    A = await makeGym(prisma, "lead-a");
    B = await makeGym(prisma, "lead-b");
  });

  it("a lead gets follow-ups on day 1, 3 and 7 and a lead_created event", async () => {
    const owner = staff(A.owner);
    const lead = await createLead(owner, { name: "  Asha   Rao ", phone: phone(), source: "Instagram" }, new Date("2026-12-08T06:00:00Z"));
    expect(lead).toMatchObject({ name: "Asha Rao", status: "enquiry", trainerId: null, source: "Instagram" });
    const fus = await prisma.followUp.findMany({ where: { memberId: lead.id }, orderBy: { dueAt: "asc" } });
    expect(fus.map((f) => f.kind)).toEqual(["lead_day_1", "lead_day_3", "lead_day_7"]);
    expect(fus.every((f) => f.gymId === A.gym.id)).toBe(true);
    expect(await prisma.event.count({ where: { subjectId: lead.id, type: "member.lead_created" } })).toBe(1);
  });

  it("a trainer's lead is assigned to that trainer, whatever trainer the form sends", async () => {
    const lead = await createLead(staff(A.t1), { name: "Ravi K", phone: phone(), trainerId: A.t2.id });
    expect(lead.trainerId).toBe(A.t1.id);
  });

  it("rejects bad phones, duplicates in the gym, and a trainer from another gym; the same phone may join another gym", async () => {
    const owner = staff(A.owner);
    const p = phone();
    await expect(createLead(owner, { name: "X Y", phone: "12345" })).rejects.toThrow(MemberActionError);
    await createLead(owner, { name: "First Person", phone: p });
    await expect(createLead(owner, { name: "Second", phone: "+91 " + p })).rejects.toThrow(/First Person already has this number/);
    await expect(createLead(staff(A.t1), { name: "Second", phone: p })).rejects.toThrow(/Ask the owner/);
    await expect(createLead(owner, { name: "Z Z", phone: phone(), trainerId: B.t1.id })).rejects.toThrow(/active trainer/);
    await expect(createLead(staff(B.owner), { name: "Elsewhere", phone: p })).resolves.toMatchObject({ gymId: B.gym.id });
  });

  it("booking a trial replaces lead follow-ups with trial reminders; closing clears them; reopening adds one", async () => {
    const owner = staff(A.owner);
    const lead = await createLead(owner, { name: "Trial Person", phone: phone(), source: "Walk-in" });
    await bookTrial(owner, lead.id, "2026-12-10");
    let m = await prisma.member.findUniqueOrThrow({ where: { id: lead.id } });
    expect(m.status).toBe("trial");
    expect(m.trialEndsOn?.toISOString().slice(0, 10)).toBe("2026-12-16");
    let open = await prisma.followUp.findMany({ where: { memberId: lead.id, doneAt: null } });
    expect(open.map((f) => f.kind).sort()).toEqual(["trial_day", "trial_end"]);

    await bookTrial(owner, lead.id, "2026-12-12", "2026-12-13"); // move
    open = await prisma.followUp.findMany({ where: { memberId: lead.id, doneAt: null } });
    expect(open).toHaveLength(2);
    await expect(bookTrial(owner, lead.id, "2026-12-12", "2026-12-11")).rejects.toThrow(/end before/);

    await closeLead(owner, lead.id, "Too far");
    m = await prisma.member.findUniqueOrThrow({ where: { id: lead.id } });
    expect(m).toMatchObject({ status: "closed", closedReason: "Too far" });
    expect(await prisma.followUp.count({ where: { memberId: lead.id, doneAt: null } })).toBe(0);
    await expect(bookTrial(owner, lead.id, "2026-12-20")).rejects.toThrow(MemberActionError);

    await reopenLead(owner, lead.id);
    m = await prisma.member.findUniqueOrThrow({ where: { id: lead.id } });
    expect(m).toMatchObject({ status: "enquiry", closedReason: null });
    expect(await prisma.followUp.count({ where: { memberId: lead.id, doneAt: null } })).toBe(1);

    const plan = await prisma.membershipPlan.create({ data: { gymId: A.gym.id, name: "1 month", durationDays: 30, pricePaise: 150000 } });
    await sell(owner, lead.id, { planId: plan.id });
    expect((await prisma.member.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("active");
    expect(await prisma.followUp.count({ where: { memberId: lead.id, doneAt: null } })).toBe(0);
    const types = (await prisma.event.findMany({ where: { subjectId: lead.id }, orderBy: { at: "asc" } })).map((e) => e.type);
    expect(types).toEqual(["member.lead_created", "member.trial_booked", "member.trial_moved", "member.lead_closed", "member.lead_reopened", "membership.sold", "member.joined"]);
  });

  it("a trainer can't act on another trainer's member", async () => {
    const t1 = staff(A.t1);
    await expect(closeLead(t1, A.m2.id, "No reply")).rejects.toThrow(/not assigned to you/);
    await expect(addFollowUp(t1, A.m2.id, "2099-01-01")).rejects.toThrow(/not assigned to you/);
    await expect(updateDetails(t1, A.m2.id, { name: "Hacked", phone: A.m2.phone })).rejects.toThrow(/not assigned to you/);
    const f = await addFollowUp(staff(A.t2), A.m2.id, "2099-01-01", "call");
    await expect(completeFollowUp(t1, f.id)).rejects.toThrow(/not found/);
    await expect(completeFollowUp(staff(B.owner), f.id)).rejects.toThrow(/not found/);
    const done = await completeFollowUp(staff(A.t2), f.id);
    expect(done.doneAt).not.toBeNull();
    expect((await completeFollowUp(staff(A.t2), f.id)).doneAt).toEqual(done.doneAt); // twice: no change
  });

  it("only the owner assigns trainers; bulk reassign writes one event per changed member", async () => {
    await expect(assignTrainer(staff(A.t1), [A.m1.id], A.t2.id)).rejects.toThrow(/Only the owner/);
    const owner = staff(A.owner);
    await expect(assignTrainer(owner, [A.m1.id, B.m1.id], A.t2.id)).rejects.toThrow(/not found/);
    await expect(assignTrainer(owner, [A.m1.id], B.t1.id)).rejects.toThrow(/active trainer/);
    const changed = await assignTrainer(owner, [A.m1.id, A.m2.id], A.t2.id);
    expect(changed).toBe(1); // m2 was already with t2
    expect((await prisma.member.findUniqueOrThrow({ where: { id: A.m1.id } })).trainerId).toBe(A.t2.id);
    expect(await prisma.event.count({ where: { subjectId: A.m1.id, type: "member.trainer_changed" } })).toBe(1);
    // trainer one no longer sees them
    expect((await listMembersFiltered(staff(A.t1), {})).some((m) => m.id === A.m1.id)).toBe(false);
    await assignTrainer(owner, [A.m1.id], A.t1.id);
    await assignTrainer(owner, [A.m1.id], null);
    expect((await prisma.member.findUniqueOrThrow({ where: { id: A.m1.id } })).trainerId).toBeNull();
    await assignTrainer(owner, [A.m1.id], A.t1.id);
  });

  it("details: phone is normalised and duplicates refused", async () => {
    const owner = staff(A.owner);
    const lead = await createLead(owner, { name: "Edit Me", phone: phone() });
    const p = phone();
    const m = await updateDetails(owner, lead.id, { name: "Edited", phone: p, source: "Referral" });
    expect(m).toMatchObject({ name: "Edited", phone: "+91" + p, source: "Referral" });
    await expect(updateDetails(owner, lead.id, { name: "Edited", phone: A.m1.phone })).rejects.toThrow(/already has this number/);
  });

  it("lists: owner members exclude enquiries and closed leads; trainers see only their own; search by name or phone", async () => {
    const owner = staff(A.owner);
    const all = await listMembersFiltered(owner, {});
    expect(all.every((m) => !["enquiry", "closed"].includes(m.status))).toBe(true);
    expect((await listMembersFiltered(owner, { q: "member of t2" })).map((m) => m.id)).toEqual([A.m2.id]);
    expect((await listMembersFiltered(owner, { q: A.m2.phone.slice(-6) })).map((m) => m.id)).toEqual([A.m2.id]);
    expect((await listMembersFiltered(owner, { trainer: "none" })).every((m) => m.trainer === null)).toBe(true);
    const t1 = await listMembersFiltered(staff(A.t1), {});
    expect(t1.every((m) => m.trainer?.id === A.t1.id)).toBe(true);
    expect(t1.some((m) => m.status === "enquiry")).toBe(true); // Ravi, their own lead
    const counts = await memberCounts(owner, {});
    expect(counts.all).toBe(all.length);
    expect((await listLeads(owner, "open")).every((m) => ["enquiry", "trial"].includes(m.status))).toBe(true);
  });

  it("due follow-ups: today and overdue only, scoped to the trainer", async () => {
    const lead = await createLead(staff(A.t1), { name: "Due Soon", phone: phone() }, new Date("2026-12-01T06:00:00Z"));
    const now = new Date("2026-12-04T06:00:00Z"); // day 1 and day 3 are due, day 7 is not
    const t1Due = await listDueFollowUps(staff(A.t1), now);
    expect(t1Due.filter((f) => f.member.id === lead.id).map((f) => f.kind)).toEqual(["lead_day_1", "lead_day_3"]);
    expect((await listDueFollowUps(staff(A.t2), now)).some((f) => f.member.id === lead.id)).toBe(false);
    expect((await listDueFollowUps(staff(B.owner), now)).some((f) => f.member.id === lead.id)).toBe(false);
  });

  it("funnel counts only real leads, by source; profile is hidden from other trainers and gyms", async () => {
    const funnel = await leadFunnel(staff(A.owner), 3650);
    const insta = funnel.find((l) => l.source === "Instagram");
    expect(insta?.leads).toBeGreaterThanOrEqual(1);
    expect(funnel.reduce((s, l) => s + l.leads, 0)).toBe(await prisma.event.count({ where: { gymId: A.gym.id, type: "member.lead_created" } }));
    expect(await memberProfile(staff(A.t2), A.m1.id)).toBeNull();
    expect(await memberProfile(staff(B.owner), A.m1.id)).toBeNull();
    const p = await memberProfile(staff(A.t1), A.m1.id);
    expect(p?.events.some((e) => e.type === "member.trainer_changed")).toBe(true);
  });
});
