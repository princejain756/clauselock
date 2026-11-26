import { DeadlineAnalysis, NoticeDayBasis, TrapLevel } from "./types";

const FIXED_HOLIDAYS_MM_DD = new Set([
  "01-01", // New Year's Day
  "07-04", // US Independence Day
  "11-11", // Veterans Day
  "12-25", // Christmas Day
]);

function parseUtcDate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) throw new Error(`Invalid ISO date YYYY-MM-DD: ${iso}`);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isWeekendOrFixedHoliday(d: Date): boolean {
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) return true;
  const mmdd = `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  return FIXED_HOLIDAYS_MM_DD.has(mmdd);
}

/**
 * Computes exact opt-out cutoff date subtracting either calendar days or
 * banking/business days backwards from `renewalDateIso`.
 */
export function computeOptOutDeadlineIso(
  renewalDateIso: string,
  noticeDays: number,
  basis: NoticeDayBasis,
): string {
  const cur = parseUtcDate(renewalDateIso);
  if (noticeDays <= 0) return toIsoDate(cur);

  if (basis === "CALENDAR") {
    cur.setUTCDate(cur.getUTCDate() - noticeDays);
    return toIsoDate(cur);
  }

  let remaining = noticeDays;
  while (remaining > 0) {
    cur.setUTCDate(cur.getUTCDate() - 1);
    if (!isWeekendOrFixedHoliday(cur)) {
      remaining -= 1;
    }
  }
  return toIsoDate(cur);
}

/**
 * Signed day delta (deadline - asOf) in exact UTC days.
 */
export function diffCalendarDays(asOfIso: string, targetIso: string): number {
  const a = parseUtcDate(asOfIso).getTime();
  const b = parseUtcDate(targetIso).getTime();
  return Math.round((b - a) / 86_400_000);
}

export function classifyTrapLevel(daysUntilCutoff: number): TrapLevel {
  if (daysUntilCutoff < 0) return "LOCKED_IN";
  if (daysUntilCutoff <= 14) return "CRITICAL_TRAP";
  if (daysUntilCutoff <= 45) return "WARNING";
  return "SAFE";
}

export function analyzeContractDeadline(
  contractId: string,
  renewalDateIso: string,
  noticeDays: number,
  noticeBasis: NoticeDayBasis,
  asOfIso: string,
): DeadlineAnalysis {
  const optOutDeadlineIso = computeOptOutDeadlineIso(renewalDateIso, noticeDays, noticeBasis);
  const daysUntilCutoff = diffCalendarDays(asOfIso, optOutDeadlineIso);
  return {
    contractId,
    renewalDateIso,
    optOutDeadlineIso,
    daysUntilCutoff,
    trapLevel: classifyTrapLevel(daysUntilCutoff),
  };
}
