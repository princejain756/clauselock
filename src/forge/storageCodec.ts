import type {
  AuditEvent,
  ContractRecord,
  PortfolioState,
  RenewalQuote,
} from "../engine/types";

export const KVS_KEY_META = "clauselock:v1:meta";
export const KVS_KEY_CONTRACTS = "clauselock:v1:contracts";
export const KVS_KEY_QUOTES = "clauselock:v1:quotes";
export const KVS_KEY_AUDITS = "clauselock:v1:audits";

export interface PortfolioMetaShard {
  seed: number;
  asOfIso: string;
  orgName: string;
  idempotencyKeys: Record<string, string>;
}

export interface ShardedPortfolioPayload {
  meta: PortfolioMetaShard;
  contracts: Record<string, ContractRecord>;
  quotes: Record<string, RenewalQuote>;
  audits: AuditEvent[];
}

export function splitPortfolioForStorage(state: PortfolioState): ShardedPortfolioPayload {
  return {
    meta: {
      seed: state.seed,
      asOfIso: state.asOfIso,
      orgName: state.orgName,
      idempotencyKeys: state.idempotencyKeys,
    },
    contracts: state.contracts,
    quotes: state.quotes,
    audits: state.auditEvents.slice(-200),
  };
}

export function assemblePortfolioFromStorage(
  meta: PortfolioMetaShard,
  contracts: Record<string, ContractRecord>,
  quotes: Record<string, RenewalQuote>,
  audits: AuditEvent[],
): PortfolioState {
  return {
    seed: meta.seed,
    asOfIso: meta.asOfIso,
    orgName: meta.orgName,
    contracts: contracts ?? {},
    quotes: quotes ?? {},
    idempotencyKeys: meta.idempotencyKeys ?? {},
    auditEvents: Array.isArray(audits) ? audits : [],
  };
}
