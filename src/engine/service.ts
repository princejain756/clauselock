import { computeMaxAllowedRenewalCents, computeUpliftBps, formatUsd } from "./cents";
import { parseRawVendorQuote, wrapUntrustedQuoteText } from "./clauseParser";
import { analyzeContractDeadline } from "./deadlines";
import { buildNonRenewalNotice, NonRenewalNotice } from "./noticeGenerator";
import { detectShadowSpendOverlaps } from "./overlap";
import { appendAuditEvent, evaluatePoApproval } from "./policyGuard";
import { createSeededPortfolio } from "./seedPortfolio";
import {
  PolicyGuardDecision,
  PortfolioScanSummary,
  PortfolioState,
  QuoteAuditResult,
  ShadowOverlapGroup,
} from "./types";

export function auditSingleContract(
  state: PortfolioState,
  contractId: string,
  asOfIso = state.asOfIso,
): QuoteAuditResult {
  const contract = state.contracts[contractId];
  if (!contract) {
    throw new Error(`Contract not found: ${contractId}`);
  }
  const quote = Object.values(state.quotes).find((q) => q.contractId === contractId);
  const maxAllowedCents = computeMaxAllowedRenewalCents(
    contract.priorAnnualCents,
    contract.upliftCapBps,
  );
  const quotedAnnualCents = quote ? quote.quotedAnnualCents : maxAllowedCents;
  const overchargeCents = Math.max(0, quotedAnnualCents - maxAllowedCents);
  const actualUpliftBps = computeUpliftBps(contract.priorAnnualCents, quotedAnnualCents);
  const deadline = analyzeContractDeadline(
    contract.contractId,
    contract.renewalDateIso,
    contract.noticeDays,
    contract.noticeBasis,
    asOfIso,
  );

  return {
    contractId: contract.contractId,
    vendorName: contract.vendorName,
    category: contract.category,
    ownerTeam: contract.ownerTeam,
    priorAnnualCents: contract.priorAnnualCents,
    priorAnnualUsd: formatUsd(contract.priorAnnualCents, true),
    upliftCapBps: contract.upliftCapBps,
    maxAllowedCents,
    maxAllowedUsd: formatUsd(maxAllowedCents, true),
    quotedAnnualCents,
    quotedAnnualUsd: formatUsd(quotedAnnualCents, true),
    overchargeCents,
    overchargeUsd: formatUsd(overchargeCents, true),
    actualUpliftBps,
    exceedsCap: overchargeCents > 0,
    deadline,
    legalReviewStatus: contract.legalReviewStatus,
    workflowStage: contract.workflowStage,
    jiraIssueKey: contract.jiraIssueKey,
    confluencePageId: contract.confluencePageId,
    confluenceWebUrl: contract.confluenceWebUrl,
    untrustedNote: wrapUntrustedQuoteText(`quote:${contractId}:vendorNote`, quote?.vendorNote),
  };
}

export function scanPortfolioService(
  state: PortfolioState,
  input?: { asOfIso?: string },
): PortfolioScanSummary {
  const t0 = performance.now();
  const asOfIso = input?.asOfIso?.trim() || state.asOfIso;
  const audits = Object.keys(state.contracts)
    .map((id) => auditSingleContract(state, id, asOfIso))
    .sort((a, b) => a.deadline.daysUntilCutoff - b.deadline.daysUntilCutoff);

  const shadowOverlaps = detectShadowSpendOverlaps(state);
  const totalPortfolioCents = audits.reduce((s, a) => s + a.priorAnnualCents, 0);
  const totalOverchargeCents = audits.reduce((s, a) => s + a.overchargeCents, 0);
  const totalShadowSavingsCents = shadowOverlaps.reduce((s, g) => s + g.estimatedSavingsCents, 0);
  const totalRecoverableCents = totalOverchargeCents + totalShadowSavingsCents;

  const criticalTrapCount = audits.filter((a) => a.deadline.trapLevel === "CRITICAL_TRAP").length;
  const warningTrapCount = audits.filter((a) => a.deadline.trapLevel === "WARNING").length;
  const lockedInCount = audits.filter((a) => a.deadline.trapLevel === "LOCKED_IN").length;

  const hero = audits[0];
  const headlineTrap = hero
    ? `${hero.vendorName}: ${hero.deadline.daysUntilCutoff} days to opt-out cutoff (${hero.deadline.optOutDeadlineIso}) | ${hero.overchargeUsd} overcharge above ${(hero.upliftCapBps / 100).toFixed(0)}% cap`
    : "No active contracts tracked";

  const elapsedMs = Math.max(0.05, Number((performance.now() - t0).toFixed(2)));
  return {
    asOfIso,
    elapsedMs,
    totalPortfolioCents,
    totalPortfolioUsd: formatUsd(totalPortfolioCents),
    totalOverchargeCents,
    totalOverchargeUsd: formatUsd(totalOverchargeCents),
    totalShadowSavingsCents,
    totalShadowSavingsUsd: formatUsd(totalShadowSavingsCents),
    totalRecoverableCents,
    totalRecoverableUsd: formatUsd(totalRecoverableCents),
    criticalTrapCount,
    warningTrapCount,
    lockedInCount,
    headlineTrap,
    audits,
    shadowOverlaps,
  };
}

export function auditQuoteService(
  state: PortfolioState,
  input: { contractId: string; asOfIso?: string },
): QuoteAuditResult {
  return auditSingleContract(state, input.contractId, input.asOfIso ?? state.asOfIso);
}

export function detectShadowOverlapService(
  state: PortfolioState,
  input?: { minAnnualSpendDollars?: number },
): ShadowOverlapGroup[] {
  const minCents = input?.minAnnualSpendDollars ? Math.round(input.minAnnualSpendDollars * 100) : 0;
  return detectShadowSpendOverlaps(state, minCents);
}

export function approvePoGateService(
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
  return evaluatePoApproval(state, input);
}

export function parseAndAuditCustomQuoteService(
  state: PortfolioState,
  input: { rawQuoteText: string; contractId?: string },
): QuoteAuditResult {
  const parsed = parseRawVendorQuote(input.rawQuoteText, state.asOfIso);
  const contractId = input.contractId?.trim() || "CTR-CUSTOM-01";
  state.contracts[contractId] = {
    contractId,
    vendorName: parsed.vendorName,
    category: "Custom Audited Vendor",
    ownerTeam: "Procurement",
    ownerContact: "Finance Lead",
    priorAnnualCents: parsed.priorAnnualCents,
    upliftCapBps: parsed.upliftCapBps,
    renewalDateIso: parsed.renewalDateIso,
    noticeDays: parsed.noticeDays,
    noticeBasis: parsed.noticeBasis,
    legalReviewStatus: "OPEN",
    workflowStage: "CAP_AUDITED",
  };
  state.quotes[`QT-${contractId}`] = {
    quoteId: `QT-${contractId}`,
    contractId,
    quotedAnnualCents: parsed.quotedAnnualCents,
    vendorNote: parsed.untrustedNote?.rawText,
    receivedAtIso: state.asOfIso,
  };
  appendAuditEvent(state, "QUOTE_AUDITED", "quote-parser", {
    contractId,
    vendorName: parsed.vendorName,
    injectionFlags: parsed.untrustedNote?.injectionFlags ?? [],
  });
  return auditSingleContract(state, contractId, state.asOfIso);
}

export function generateNoticeService(
  state: PortfolioState,
  input: { contractId: string },
): NonRenewalNotice {
  const audit = auditSingleContract(state, input.contractId, state.asOfIso);
  const headHash =
    state.auditEvents.length > 0
      ? state.auditEvents[state.auditEvents.length - 1].eventHash
      : "GENESIS";
  return buildNonRenewalNotice(audit, headHash, state.orgName);
}

export function seedPortfolioService(seed = 2026): PortfolioState {
  return createSeededPortfolio(seed);
}
