export type NoticeDayBasis = "CALENDAR" | "BUSINESS";

export type TrapLevel = "LOCKED_IN" | "CRITICAL_TRAP" | "WARNING" | "SAFE";

export type WorkflowStage =
  | "QUOTE_RECEIVED"
  | "CAP_AUDITED"
  | "LEGAL_CLEARED"
  | "PO_APPROVED"
  | "NON_RENEWAL_ISSUED";

export interface UntrustedQuoteText {
  source: string;
  rawText: string;
  untrustedDataOnly: true;
  injectionFlags: string[];
}

export interface ContractRecord {
  contractId: string;
  vendorName: string;
  category: string;
  ownerTeam: string;
  ownerContact: string;
  priorAnnualCents: number;
  upliftCapBps: number; // 700 = 7.00%
  renewalDateIso: string; // YYYY-MM-DD
  noticeDays: number;
  noticeBasis: NoticeDayBasis;
  legalReviewStatus: "OPEN" | "CLEARED";
  workflowStage: WorkflowStage;
  jiraIssueKey?: string;
  confluencePageId?: string;
  confluenceWebUrl?: string;
  waiverApprovedBy?: string;
  waiverReason?: string;
}

export interface RenewalQuote {
  quoteId: string;
  contractId: string;
  quotedAnnualCents: number;
  vendorNote?: string;
  receivedAtIso: string;
}

export interface DeadlineAnalysis {
  contractId: string;
  renewalDateIso: string;
  optOutDeadlineIso: string;
  daysUntilCutoff: number;
  trapLevel: TrapLevel;
}

export interface QuoteAuditResult {
  contractId: string;
  vendorName: string;
  category: string;
  ownerTeam: string;
  priorAnnualCents: number;
  priorAnnualUsd: string;
  upliftCapBps: number;
  maxAllowedCents: number;
  maxAllowedUsd: string;
  quotedAnnualCents: number;
  quotedAnnualUsd: string;
  overchargeCents: number;
  overchargeUsd: string;
  actualUpliftBps: number;
  exceedsCap: boolean;
  deadline: DeadlineAnalysis;
  legalReviewStatus: "OPEN" | "CLEARED";
  workflowStage: WorkflowStage;
  jiraIssueKey?: string;
  confluencePageId?: string;
  confluenceWebUrl?: string;
  untrustedNote?: UntrustedQuoteText;
}

export interface ShadowOverlapGroup {
  category: string;
  teams: string[];
  vendors: Array<{
    contractId: string;
    vendorName: string;
    ownerTeam: string;
    annualCents: number;
    annualUsd: string;
  }>;
  totalCategoryCents: number;
  totalCategoryUsd: string;
  estimatedSavingsCents: number;
  estimatedSavingsUsd: string;
}

export interface AuditEvent {
  seq: number;
  timestamp: string;
  eventType:
    | "PORTFOLIO_SEEDED"
    | "QUOTE_AUDITED"
    | "POLICY_GUARD_REFUSED"
    | "PO_BLOCKED"
    | "PO_APPROVED"
    | "JIRA_TASK_CREATED"
    | "CONFLUENCE_PAGE_PUBLISHED"
    | "LEGAL_CLEARED";
  actor: string;
  payloadHash: string;
  prevHash: string;
  eventHash: string;
  details: Record<string, unknown>;
}

export interface PolicyGuardDecision {
  allowed: boolean;
  contractId: string;
  newStage: WorkflowStage;
  blockReasons: string[];
  injectionDetected: boolean;
  injectionFlags: string[];
  deduplicated?: boolean;
}

export interface PortfolioScanSummary {
  asOfIso: string;
  elapsedMs: number;
  totalPortfolioCents: number;
  totalPortfolioUsd: string;
  totalOverchargeCents: number;
  totalOverchargeUsd: string;
  totalShadowSavingsCents: number;
  totalShadowSavingsUsd: string;
  totalRecoverableCents: number;
  totalRecoverableUsd: string;
  criticalTrapCount: number;
  warningTrapCount: number;
  lockedInCount: number;
  headlineTrap: string;
  audits: QuoteAuditResult[];
  shadowOverlaps: ShadowOverlapGroup[];
}

export interface PortfolioState {
  seed: number;
  asOfIso: string;
  orgName: string;
  contracts: Record<string, ContractRecord>;
  quotes: Record<string, RenewalQuote>;
  idempotencyKeys: Record<string, string>;
  auditEvents: AuditEvent[];
}
