import "server-only";
import { appConfig, getUserConfig } from "@/config/app.config";
import { normalizeName } from "@/lib/names";
import { prisma } from "@/lib/prisma";
import { bumpRevision } from "@/modules/data-state/revision";

// The members (spec 3.1) as the screens show them: always the current display name
// (spec 3.5), never an email.

export type MemberView = { key: string; displayName: string };

/** The name to show: the one saved in settings, or the default from app.config.ts. */
export function resolveDisplayName(key: string, saved: string | null): string {
  return saved ?? getUserConfig(key)?.displayName ?? key;
}

/** Every member, in app.config.ts order. */
export async function listMembers(): Promise<MemberView[]> {
  const rows = await prisma.member.findMany({ select: { key: true, displayName: true } });
  const saved = new Map(rows.map((row) => [row.key, row.displayName]));
  return appConfig.users
    .filter((user) => saved.has(user.key))
    .map((user) => ({
      key: user.key,
      displayName: resolveDisplayName(user.key, saved.get(user.key) ?? null),
    }));
}

/** The other member: in V1 there are exactly two (spec 3.1). */
export async function getPartner(userKey: string): Promise<MemberView> {
  const partner = (await listMembers()).find((member) => member.key !== userKey);
  if (!partner) throw new Error("No other member in the database: run npm run db:seed");
  return partner;
}

/** The signed-in member's settings. */
export async function getMemberSettings(key: string) {
  const member = await prisma.member.findUniqueOrThrow({
    where: { key },
    select: { displayName: true, notificationsEnabled: true, welcomedAt: true },
  });
  return {
    displayName: resolveDisplayName(key, member.displayName),
    notificationsEnabled: member.notificationsEnabled,
    welcomed: member.welcomedAt !== null,
  };
}

/**
 * Saves a display name (already cleaned and checked). It must differ from every other
 * member's current name (spec 3.5). Both rows are locked in key order, so two people
 * renaming at once can't end up with the same name. NO KEY UPDATE: the key doesn't change,
 * so a change being saved meanwhile (whose rows point at the member) isn't held up. The
 * default name is saved as null, so the member keeps following app.config.ts.
 */
export async function updateDisplayName(
  key: string,
  name: string,
): Promise<{ ok: true } | { ok: false; reason: "nameTaken" }> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ key: string; displayName: string | null }[]>`
      SELECT key, "displayName" FROM member ORDER BY key FOR NO KEY UPDATE`;
    const taken = rows.some(
      (row) =>
        row.key !== key &&
        normalizeName(resolveDisplayName(row.key, row.displayName)) === normalizeName(name),
    );
    if (taken) return { ok: false as const, reason: "nameTaken" as const };

    const saved = name === getUserConfig(key)?.displayName ? null : name;
    await tx.member.update({ where: { key }, data: { displayName: saved } });
    // Names show on the other screens too (spec 15.1).
    await bumpRevision(tx);
    return { ok: true as const };
  });
}

/**
 * Turns this member's notifications on or off (spec 14.5). Only this member sees the
 * setting, so no other screen needs to reload.
 */
export async function setNotificationsEnabled(key: string, enabled: boolean): Promise<void> {
  await prisma.member.update({ where: { key }, data: { notificationsEnabled: enabled } });
}

/**
 * Whether the first-login screen for payment methods is due (spec 7.1): the member has
 * neither been past it nor has any payment method.
 */
export async function needsWelcome(key: string): Promise<boolean> {
  const member = await prisma.member.findUnique({
    where: { key },
    select: { welcomedAt: true, _count: { select: { paymentMethods: true } } },
  });
  return !!member && member.welcomedAt === null && member._count.paymentMethods === 0;
}

/** The first-login screen for payment methods was handled: added some, or skipped. */
export async function markWelcomed(key: string): Promise<void> {
  await prisma.member.updateMany({
    where: { key, welcomedAt: null },
    data: { welcomedAt: new Date() },
  });
}
