import { Prisma, type PrismaClient } from "@/generated/prisma/client";

/**
 * Every model that belongs to one gym (has a `gymId` column).
 * tests/db/tenancy-coverage.test.ts fails if a model with gymId is missing here, so adding
 * a gym model to the schema without fencing it breaks CI.
 */
export const GYM_SCOPED_MODELS = [
  "Staff", "Member", "FollowUp", "Intake", "Consent", "TestSession", "TestResult", "Report",
  "RetestRequest", "MembershipPlan", "PtPackage", "Subscription", "Payment", "Offer", "GymEquipment",
  "WorkoutPlan", "PlanVersion", "SessionLog", "PainReport", "TrainerSlot", "Booking", "Visit", "MemberNote",
  "PointsEntry", "Reward", "Redemption", "RiskFlag", "Alert", "Message", "MessageTemplate", "CreditEntry", "Event",
  "PaymentAccount", "GymLogo", "PlanTemplate",
] as const satisfies readonly Prisma.ModelName[];

/** Models shared by all gyms. Reachable through the scoped client only for reads. */
export const SHARED_MODELS = ["User", "Exercise"] as const satisfies readonly Prisma.ModelName[];

const scoped = new Set<string>(GYM_SCOPED_MODELS);
const shared = new Set<string>(SHARED_MODELS);

const WHERE_OPS = new Set([
  "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate",
  "groupBy", "update", "updateMany", "updateManyAndReturn", "delete", "deleteMany",
]);
const READ_OPS = new Set([
  "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy",
]);

export class TenancyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenancyError";
  }
}

type Data = Record<string, unknown>;

function stampCreate(model: string, data: Data, gymId: string): Data {
  if (data.gym !== undefined) throw new TenancyError(`${model}: set the gym through the scoped client, not a 'gym' relation`);
  if (data.gymId !== undefined && data.gymId !== gymId) throw new TenancyError(`${model}: cannot create a row for another gym`);
  return { ...data, gymId };
}

function guardUpdate(model: string, data: Data | undefined, gymId: string) {
  if (!data) return;
  if (data.gym !== undefined) throw new TenancyError(`${model}: cannot move a row to another gym`);
  if (data.gymId !== undefined && data.gymId !== gymId) throw new TenancyError(`${model}: cannot move a row to another gym`);
}

/**
 * A Prisma client fenced to one gym. Every read, update and delete on a gym model gets
 * `gymId` added to its filter, and every create gets `gymId` stamped. The Gym model itself
 * is limited to this gym's row, read and update only. Shared models are read-only here.
 *
 * Not covered (rules for code review): $queryRaw / $executeRaw, and `include`/`select`
 * of relations reached from a fenced row (those follow foreign keys, which stay in the gym
 * as long as ids written come from fenced reads).
 */
export function forGym(base: PrismaClient, gymId: string) {
  if (!gymId) throw new TenancyError("forGym needs a gymId");
  return base.$extends({
    name: "gym-fence",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const a = (args ?? {}) as Data;

          if (model === "Gym") {
            if (!WHERE_OPS.has(operation) || operation.startsWith("delete")) {
              throw new TenancyError(`Gym.${operation} is not allowed through a gym-scoped client`);
            }
            if ((a.data as Data | undefined)?.id !== undefined) throw new TenancyError("Gym id cannot change");
            // id pins the row; the caller's own filter still applies, so asking for another gym matches nothing.
            const where = a.where ? { id: gymId, AND: [a.where] } : { id: gymId };
            return query({ ...a, where } as typeof args);
          }

          if (shared.has(model)) {
            if (!READ_OPS.has(operation)) throw new TenancyError(`${model} is shared; write it outside a gym-scoped client`);
            return query(args);
          }

          if (!scoped.has(model)) throw new TenancyError(`${model} is not registered as gym-scoped or shared`);

          if (WHERE_OPS.has(operation)) {
            if (operation.startsWith("update")) guardUpdate(model, a.data as Data, gymId);
            return query({ ...a, where: { ...(a.where as Data), gymId } } as typeof args);
          }
          switch (operation) {
            case "create":
              return query({ ...a, data: stampCreate(model, a.data as Data, gymId) } as typeof args);
            case "createMany":
            case "createManyAndReturn": {
              const rows = Array.isArray(a.data) ? a.data : [a.data];
              return query({ ...a, data: rows.map((d) => stampCreate(model, d as Data, gymId)) } as typeof args);
            }
            case "upsert":
              guardUpdate(model, a.update as Data, gymId);
              return query({
                ...a,
                where: { ...(a.where as Data), gymId },
                create: stampCreate(model, a.create as Data, gymId),
              } as typeof args);
            default:
              throw new TenancyError(`${model}.${operation} is not supported through a gym-scoped client`);
          }
        },
      },
    },
  });
}

export type GymDb = ReturnType<typeof forGym>;
