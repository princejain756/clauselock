/**
 * Converts a numeric USD dollar amount into exact integer cents.
 */
export function dollarsToCents(dollars: number): number {
  if (!Number.isFinite(dollars) || dollars < 0) {
    throw new Error(`Invalid dollar amount: ${dollars}`);
  }
  return Math.round(dollars * 100);
}

/**
 * Computes maximum contractually allowed renewal fee in exact integer cents
 * given prior annual fee (cents) and uplift cap in basis points (e.g. 700 = 7.00%).
 */
export function computeMaxAllowedRenewalCents(
  priorAnnualCents: number,
  upliftCapBps: number,
): number {
  if (!Number.isInteger(priorAnnualCents) || priorAnnualCents < 0) {
    throw new Error(`priorAnnualCents must be a non-negative integer: ${priorAnnualCents}`);
  }
  if (!Number.isInteger(upliftCapBps) || upliftCapBps < 0) {
    throw new Error(`upliftCapBps must be a non-negative integer: ${upliftCapBps}`);
  }
  const allowedIncrease = Math.round((priorAnnualCents * upliftCapBps) / 10000);
  return priorAnnualCents + allowedIncrease;
}

/**
 * Computes actual quoted uplift in integer basis points (700 = 7.00%).
 */
export function computeUpliftBps(priorAnnualCents: number, quotedAnnualCents: number): number {
  if (priorAnnualCents <= 0) return 0;
  return Math.round(((quotedAnnualCents - priorAnnualCents) * 10000) / priorAnnualCents);
}

/**
 * Formats integer cents cleanly as US currency (e.g., "$15,520.00" or "$15,520").
 */
export function formatUsd(cents: number, includeDecimals = false): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedWhole = whole.toLocaleString("en-US");
  const suffix = includeDecimals || rem !== 0 ? `.${String(rem).padStart(2, "0")}` : "";
  return `${negative ? "-" : ""}$${formattedWhole}${suffix}`;
}
