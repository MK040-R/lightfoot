/**
 * Sample gym for local work and demos: Iron Republic Fitness (Baner, Pune), as in the prototype.
 * Idempotent: safe to run again. `npm run db:seed`.
 *
 * With SUPABASE_SECRET_KEY set, it also creates logins (password = SEED_PASSWORD):
 *   owner    SEED_OWNER_EMAIL
 *   trainers SEED_OWNER_EMAIL with +rohit, +sneha, +imran, +aditi before the @
 *   member   Priya Deshmukh, phone 98220 41187
 * Without it, people are created without logins (fine for tests and local browsing of data).
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type MemberStatus } from "../src/generated/prisma/client.ts";
import { memberLoginEmail, normalizeIndianPhone } from "../src/lib/auth/phone.ts";
import library from "../src/data/exercise-library.json" with { type: "json" };

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL! }) });
const password = process.env.SEED_PASSWORD;
const ownerEmail = process.env.SEED_OWNER_EMAIL ?? "owner@example.com";
const admin =
  process.env.SUPABASE_SECRET_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL && password
    ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } }).auth.admin
    : null;

const plus = (email: string, tag: string) => email.replace("@", `+${tag}@`);

/** Find or create the auth user for an email; returns its id. */
async function authUser(email: string, meta: Record<string, string>): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing.id;
  if (!admin) return randomUUID();
  const { data, error } = await admin.createUser({ email, password: password!, email_confirm: true, user_metadata: meta });
  if (error) {
    // Already in Supabase Auth but not in our users table (e.g. after a DB reset): look it up.
    const { data: list } = await admin.listUsers({ perPage: 1000 });
    const found = list?.users.find((u) => u.email === email);
    if (!found) throw error;
    return found.id;
  }
  return data.user.id;
}

const TRAINERS = [
  { tag: "rohit", key: "rk", name: "Rohit Kale", phone: "98220 11834" },
  { tag: "sneha", key: "sp", name: "Sneha Patil", phone: "97653 44012" },
  { tag: "imran", key: "is", name: "Imran Shaikh", phone: "99231 50277" },
  { tag: "aditi", key: "aj", name: "Aditi Joshi", phone: "90110 82245" },
];

// name, phone, trainer key, type (Member | PT | Trial)
const MEMBERS: [string, string, string, "Member" | "PT" | "Trial"][] = [
  ["Priya Deshmukh", "98220 41187", "rk", "Member"], ["Aniket Kulkarni", "97653 20918", "is", "PT"],
  ["Farah Sayed", "99231 77410", "sp", "Member"], ["Rahul Bhosale", "90110 58326", "is", "Trial"],
  ["Meera Iyer", "98500 12764", "aj", "Member"], ["Siddharth Pawar", "88050 93417", "rk", "Member"],
  ["Neha Gokhale", "97300 66851", "sp", "PT"], ["Karan Mehta", "98903 44120", "is", "Member"],
  ["Tanvi Joshi", "99601 21938", "aj", "Member"], ["Omkar Shinde", "90284 71563", "rk", "PT"],
  ["Ritika Nair", "98811 30274", "sp", "Member"], ["Yash Agarwal", "97661 85902", "aj", "Member"],
  ["Pooja Kadam", "93720 14487", "is", "Member"], ["Harsh Vora", "98226 50371", "rk", "PT"],
  ["Sanya Kapoor", "99700 28815", "sp", "Member"], ["Vivek Rane", "88888 16502", "aj", "Trial"],
  ["Ishita Banerjee", "97640 39981", "rk", "Trial"], ["Aditya Salunkhe", "90490 62257", "is", "Member"],
  ["Kavya Reddy", "98230 84436", "sp", "PT"], ["Nikhil Deshpande", "99220 17758", "rk", "Member"],
];

async function main() {
  // Shared exercise library
  for (const e of library.exercises) {
    const { id: key, name, pattern, equipment, contraindications, ...rest } = e as Record<string, unknown> & { id: string; name: string; pattern: string; equipment: string[]; contraindications: object };
    await prisma.exercise.upsert({
      where: { key },
      create: { key, name, pattern, equipment, contraindications, data: rest as object },
      update: { name, pattern, equipment, contraindications, data: rest as object },
    });
  }

  const gym = await prisma.gym.upsert({
    where: { slug: "iron-republic" },
    create: { name: "Iron Republic Fitness", slug: "iron-republic", address: "Baner, Pune", latitude: 18.559, longitude: 73.7868 },
    update: {},
  });

  // Brand: Iron Republic's own colour, short name and logo (prisma/seed-assets). Only filled in if the
  // owner hasn't set their own, so re-seeding never overwrites a real choice.
  if (!gym.brandColor && !gym.logoTone) {
    const png = readFileSync(new URL("./seed-assets/iron-republic-logo.png", import.meta.url));
    const logo = { data: new Uint8Array(png), contentType: "image/png", width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
    await prisma.gymLogo.upsert({ where: { gymId: gym.id }, create: { gymId: gym.id, ...logo }, update: logo });
    await prisma.gym.update({ where: { id: gym.id }, data: { displayName: "Iron Republic", brandColor: "#c2410c", logoTone: "dark", logoVersion: { increment: 1 } } });
  }

  // Owner
  const ownerId = await authUser(ownerEmail, { kind: "staff" });
  await prisma.user.upsert({ where: { id: ownerId }, create: { id: ownerId, email: ownerEmail, name: "Vikram Jadhav" }, update: {} });
  await prisma.staff.upsert({
    where: { gymId_userId: { gymId: gym.id, userId: ownerId } },
    create: { gymId: gym.id, userId: ownerId, role: "owner", name: "Vikram Jadhav" },
    update: {},
  });

  // Trainers
  const trainerIds: Record<string, string> = {};
  for (const t of TRAINERS) {
    const email = plus(ownerEmail, t.tag);
    const userId = await authUser(email, { kind: "staff" });
    await prisma.user.upsert({ where: { id: userId }, create: { id: userId, email, name: t.name }, update: {} });
    const s = await prisma.staff.upsert({
      where: { gymId_userId: { gymId: gym.id, userId } },
      create: { gymId: gym.id, userId, role: "trainer", name: t.name, specialities: [] },
      update: {},
    });
    trainerIds[t.key] = s.id;
  }

  // Members
  for (const [name, rawPhone, tr, type] of MEMBERS) {
    const phone = normalizeIndianPhone(rawPhone)!;
    const status: MemberStatus = type === "Trial" ? "trial" : "active";
    await prisma.member.upsert({
      where: { gymId_phone: { gymId: gym.id, phone } },
      create: { gymId: gym.id, name, phone, status, track: type === "PT" ? "pt" : type === "Member" ? "plan" : null, trainerId: trainerIds[tr], source: "Walk-in" },
      update: {},
    });
  }

  // One member login for trying the member side
  const priyaPhone = normalizeIndianPhone("98220 41187")!;
  const priya = await prisma.member.findUniqueOrThrow({ where: { gymId_phone: { gymId: gym.id, phone: priyaPhone } } });
  if (!priya.userId && admin) {
    const userId = await authUser(memberLoginEmail(priyaPhone), { kind: "member", phone: priyaPhone });
    await prisma.user.upsert({ where: { id: userId }, create: { id: userId, phone: priyaPhone, name: priya.name }, update: {} });
    await prisma.member.update({ where: { id: priya.id }, data: { userId } });
  }

  if ((await prisma.membershipPlan.count({ where: { gymId: gym.id } })) === 0) await prisma.membershipPlan.createMany({
    data: [
      { gymId: gym.id, name: "3 months", durationDays: 90, pricePaise: 6_000_00 },
      { gymId: gym.id, name: "12 months", durationDays: 365, pricePaise: 18_000_00 },
    ],
  });

  console.log(`Seeded ${gym.name}: 1 owner, ${TRAINERS.length} trainers, ${MEMBERS.length} members, ${library.exercises.length} exercises.${admin ? " Logins created." : " No logins (SUPABASE_SECRET_KEY not set)."}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
