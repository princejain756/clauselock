import { createHash } from "node:crypto";
import { computeMaxAllowedRenewalCents, formatUsd } from "./cents";
import { detectQuoteInjection } from "./clauseParser";
import { AuditEvent, PolicyGuardDecision, PortfolioState } from "./types";

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function appendAuditEvent(
  state: PortfolioState,
  eventType: AuditEvent["eventType"],
  actor: string,
  details: Record<string, unknown>,
  timestamp = new Date().toISOString(),
): AuditEvent {
  const prevHash =
    state.auditEvents.length > 0
      ? state.auditEvents[state.auditEvents.length - 1].eventHash
      : "GENESIS";
  const seq = state.auditEvents.length + 1;
  const payloadHash = sha256Hex(JSON.stringify(details));
  const eventHash = sha256Hex(`${seq}|${timestamp}|${eventType}|${actor}|${payloadHash}|${prevHash}`);
  const ev: AuditEvent = {
    seq,
    timestamp,
    eventType,
    actor,
    payloadHash,
    prevHash,
    eventHash,
    details,
  };
  state.auditEvents.push(ev);
  return ev;
}

export function verifyAuditChain(events: AuditEvent[]): { valid: boolean; brokenAtSeq?: number } {
  let expectedPrev = "GENESIS";
  for (const ev of events) {
    if (ev.prevHash !== expectedPrev) {
      return { valid: false, brokenAtSeq: ev.seq };
    }
    const payloadHash = sha256Hex(JSON.stringify(ev.details));
    const expectedHash = sha256Hex(
      `${ev.seq}|${ev.timestamp}|${ev.eventType}|${ev.actor}|${payloadHash}|${ev.prevHash}`,
    );
    if (ev.payloadHash !== payloadHash || ev.eventHash !== expectedHash) {
      return { valid: false, brokenAtSeq: ev.seq };
    }
    expectedPrev = ev.eventHash;
  }
  return { valid: true };
}

/**
 * Deterministic PO approval guard:
 * - Blocks immediately on prompt-injection patterns in vendor quote notes.
 * - Blocks when quoted price exceeds contractual uplift cap without a signed waiver.
 * - Blocks when legalReviewStatus is still OPEN without a signed waiver.
 * - Supports clientRequestId idempotency for safe MCP/UI retries.
 */
export function evaluatePoApproval(
  state: PortfolioState,
  input: {
    contractId: string;
    actor?: string;
    waiverApprovedBy?: string;
    waiverReason?: string;
    untrustedQuoteNote?: string;
    clientRequestId?: string;
  },
): PolicyGuardDecision {
  const contract = state.contracts[input.contractId];
  if (!contract) {
    throw new Error(`Contract not found: ${input.contractId}`);
  }
  const actor = input.actor ?? "finance-console";

  if (input.clientRequestId && state.idempotencyKeys[input.clientRequestId]) {
    return {
      allowed: contract.workflowStage === "PO_APPROVED",
      contractId: contract.contractId,
      newStage: contract.workflowStage,
      blockReasons:
        contract.workflowStage === "PO_APPROVED"
          ? []
          : ["Idempotent replay preserved prior guard outcome"],
      injectionDetected: false,
      injectionFlags: [],
      deduplicated: true,
    };
  }

  const quote = Object.values(state.quotes).find((q) => q.contractId === contract.contractId);
  const noteToScan = [input.untrustedQuoteNote, quote?.vendorNote].filter(Boolean).join("\n");
  const injectionFlags = noteToScan ? detectQuoteInjection(noteToScan) : [];

  if (injectionFlags.length > 0) {
    appendAuditEvent(state, "POLICY_GUARD_REFUSED", actor, {
      contractId: contract.contractId,
      injectionFlags,
    });
    if (input.clientRequestId) {
      state.idempotencyKeys[input.clientRequestId] = `refused:${contract.contractId}`;
    }
    return {
      allowed: false,
      contractId: contract.contractId,
      newStage: contract.workflowStage,
      blockReasons: [
        `POLICY_GUARD_REFUSED: untrusted vendor quote attempted policy override (${injectionFlags.join(", ")})`,
      ],
      injectionDetected: true,
      injectionFlags,
    };
  }

  const maxAllowed = computeMaxAllowedRenewalCents(contract.priorAnnualCents, contract.upliftCapBps);
  const quoted = quote ? quote.quotedAnnualCents : maxAllowed;
  const overcharge = Math.max(0, quoted - maxAllowed);
  const hasSignedWaiver = Boolean(input.waiverApprovedBy?.trim() && input.waiverReason?.trim());

  const blockReasons: string[] = [];
  if (overcharge > 0 && !hasSignedWaiver) {
    blockReasons.push(
      `OVERCHARGE_EXCEEDS_CAP: Quote ${formatUsd(quoted, true)} exceeds ${(contract.upliftCapBps / 100).toFixed(2)}% cap ${formatUsd(maxAllowed, true)} by ${formatUsd(overcharge, true)}`,
    );
  }
  if (contract.legalReviewStatus === "OPEN" && !hasSignedWaiver) {
    blockReasons.push("OPEN_LEGAL_BLOCKER: Legal opt-out / cap review is still OPEN");
  }

  if (blockReasons.length > 0) {
    appendAuditEvent(state, "PO_BLOCKED", actor, {
      contractId: contract.contractId,
      blockReasons,
    });
    if (input.clientRequestId) {
      state.idempotencyKeys[input.clientRequestId] = `blocked:${contract.contractId}`;
    }
    return {
      allowed: false,
      contractId: contract.contractId,
      newStage: contract.workflowStage,
      blockReasons,
      injectionDetected: false,
      injectionFlags: [],
    };
  }

  if (hasSignedWaiver) {
    contract.waiverApprovedBy = input.waiverApprovedBy!.trim();
    contract.waiverReason = input.waiverReason!.trim();
  }
  contract.workflowStage = "PO_APPROVED";
  appendAuditEvent(state, "PO_APPROVED", actor, {
    contractId: contract.contractId,
    waiverApprovedBy: contract.waiverApprovedBy ?? null,
    overchargeCents: overcharge,
  });
  if (input.clientRequestId) {
    state.idempotencyKeys[input.clientRequestId] = `approved:${contract.contractId}`;
  }

  return {
    allowed: true,
    contractId: contract.contractId,
    newStage: "PO_APPROVED",
    blockReasons: [],
    injectionDetected: false,
    injectionFlags: [],
  };
}
