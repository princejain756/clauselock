import { formatUsd } from "./cents";
import { QuoteAuditResult } from "./types";

export interface NonRenewalNotice {
  contractId: string;
  vendorName: string;
  noticeType: "NON_RENEWAL_NOTICE" | "UPLIFT_CAP_ENFORCEMENT";
  optOutDeadlineIso: string;
  auditChainHeadHash: string;
  markdownNotice: string;
}

export function buildNonRenewalNotice(
  audit: QuoteAuditResult,
  auditChainHeadHash: string,
  orgName = "Northstar Enterprise",
): NonRenewalNotice {
  const noticeType = audit.exceedsCap ? "UPLIFT_CAP_ENFORCEMENT" : "NON_RENEWAL_NOTICE";
  const capPct = (audit.upliftCapBps / 100).toFixed(2);
  const actualPct = (audit.actualUpliftBps / 100).toFixed(2);

  const lines = [
    `# Formal Written Notice: ${noticeType === "UPLIFT_CAP_ENFORCEMENT" ? "Notice of Non-Renewal & Contractual Uplift-Cap Enforcement" : "Notice of Non-Renewal"}`,
    "",
    `- **Contract Reference**: \`${audit.contractId}\``,
    `- **Vendor**: ${audit.vendorName} (${audit.category})`,
    `- **Customer Entity**: ${orgName} (${audit.ownerTeam})`,
    `- **Renewal Date**: ${audit.deadline.renewalDateIso}`,
    `- **Contractual Opt-Out Cutoff**: ${audit.deadline.optOutDeadlineIso} (${audit.deadline.daysUntilCutoff} days remaining as of audit)`,
    "",
    "## Contractual Price Audit (Integer-Cent Verified)",
    `- **Prior Annual Subscription**: ${formatUsd(audit.priorAnnualCents, true)}`,
    `- **Contractual Uplift Cap**: ${capPct}% -> **Maximum Permissible Renewal**: ${formatUsd(audit.maxAllowedCents, true)}`,
    `- **Vendor Renewal Quote**: ${formatUsd(audit.quotedAnnualCents, true)} (${actualPct}% increase)`,
    `- **Disallowed Overcharge**: **${formatUsd(audit.overchargeCents, true)}**`,
    "",
    "## Formal Election",
    audit.exceedsCap
      ? `Pursuant to the notice clause in ${audit.contractId} prior to ${audit.deadline.optOutDeadlineIso}, ${orgName} hereby rejects the proposed renewal fee of ${formatUsd(audit.quotedAnnualCents, true)} and elects NON-RENEWAL unless a revised order form strictly capped at or below ${formatUsd(audit.maxAllowedCents, true)} is executed before the opt-out cutoff.`
      : `Pursuant to the notice clause in ${audit.contractId} prior to ${audit.deadline.optOutDeadlineIso}, ${orgName} hereby delivers formal written notice of non-renewal effective ${audit.deadline.renewalDateIso}.`,
    "",
    "## Tamper-Evident Audit Receipt",
    `- **SHA-256 Chain Head**: \`${auditChainHeadHash}\``,
  ];

  return {
    contractId: audit.contractId,
    vendorName: audit.vendorName,
    noticeType,
    optOutDeadlineIso: audit.deadline.optOutDeadlineIso,
    auditChainHeadHash,
    markdownNotice: lines.join("\n"),
  };
}
