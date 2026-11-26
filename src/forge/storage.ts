import { kvs } from "@forge/kvs";
import { createSeededPortfolio } from "../engine/seedPortfolio";
import type { AuditEvent, ContractRecord, PortfolioState, RenewalQuote } from "../engine/types";
import {
  assemblePortfolioFromStorage,
  KVS_KEY_AUDITS,
  KVS_KEY_CONTRACTS,
  KVS_KEY_META,
  KVS_KEY_QUOTES,
  PortfolioMetaShard,
  splitPortfolioForStorage,
} from "./storageCodec";

/**
 * Loads the active SaaS contract portfolio from sharded Forge KVS, automatically
 * seeding the 16-vendor enterprise benchmark (seed=2026, CloudMetrics Pro trap)
 * on first boot so any Jira or Confluence site can be tested immediately.
 */
export async function loadOrSeedPortfolioState(): Promise<PortfolioState> {
  const [meta, contracts, quotes, audits] = await Promise.all([
    kvs.get<PortfolioMetaShard>(KVS_KEY_META),
    kvs.get<Record<string, ContractRecord>>(KVS_KEY_CONTRACTS),
    kvs.get<Record<string, RenewalQuote>>(KVS_KEY_QUOTES),
    kvs.get<AuditEvent[]>(KVS_KEY_AUDITS),
  ]);

  if (meta && contracts && Object.keys(contracts).length > 0 && quotes) {
    return assemblePortfolioFromStorage(meta, contracts, quotes, audits ?? []);
  }

  const seeded = createSeededPortfolio(2026);
  await savePortfolioState(seeded);
  return seeded;
}

export async function savePortfolioState(state: PortfolioState): Promise<void> {
  const sharded = splitPortfolioForStorage(state);
  await Promise.all([
    kvs.set(KVS_KEY_META, sharded.meta),
    kvs.set(KVS_KEY_CONTRACTS, sharded.contracts),
    kvs.set(KVS_KEY_QUOTES, sharded.quotes),
    kvs.set(KVS_KEY_AUDITS, sharded.audits),
  ]);
}
