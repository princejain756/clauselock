import Resolver from "@forge/resolver";
import { appendAuditEvent } from "../engine/policyGuard";
import {
  approvePoGateService,
  generateNoticeService,
  parseAndAuditCustomQuoteService,
  scanPortfolioService,
  seedPortfolioService,
} from "../engine/service";
import type { PortfolioState } from "../engine/types";
import { loadOrSeedPortfolioState, savePortfolioState } from "./storage";
import { createRenewalJiraTask, publishContractToConfluence } from "./syncActions";
import { fetchCrossAppTeamworkContext } from "./teamworkGraph";

const resolver = new Resolver();

async function buildBootstrapPayload(
  state: PortfolioState,
  meta: {
    moduleKey?: string;
    issueKey?: string;
    pageId?: string;
    projectId?: string;
    cloudId?: string;
    accountId?: string;
  },
) {
  const scan = scanPortfolioService(state);
  const twgContext = await fetchCrossAppTeamworkContext({
    vendorNames: scan.audits.slice(0, 6).map((a) => a.vendorName),
    projectId: meta.projectId,
    cloudId: meta.cloudId,
    accountId: meta.accountId,
  });
  const headHash =
    state.auditEvents.length > 0
      ? state.auditEvents[state.auditEvents.length - 1].eventHash
      : "GENESIS";

  return {
    moduleKey: meta.moduleKey ?? "clauselock-console",
    issueKey: meta.issueKey,
    pageId: meta.pageId,
    seed: state.seed,
    orgName: state.orgName,
    scan,
    twgContext,
    auditCount: state.auditEvents.length,
    auditHeadHash: headHash,
  };
}

resolver.define("bootstrap", async ({ payload, context }: any) => {
  const state = await loadOrSeedPortfolioState();
  return buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey,
    issueKey: payload?.issueKey,
    pageId: payload?.pageId,
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
});

resolver.define("switchSeed", async ({ payload, context }: any) => {
  const seed = Number(payload?.seed ?? 2026);
  const state = seedPortfolioService(Number.isFinite(seed) ? seed : 2026);
  await savePortfolioState(state);
  const bootstrap = await buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey ?? "clauselock-console",
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
  return { bootstrap };
});

resolver.define("auditCustomQuote", async ({ payload, context }: any) => {
  const state = await loadOrSeedPortfolioState();
  const audit = parseAndAuditCustomQuoteService(state, {
    rawQuoteText: String(payload?.rawQuoteText ?? ""),
    contractId: payload?.contractId ? String(payload.contractId) : undefined,
  });
  await savePortfolioState(state);
  const bootstrap = await buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey ?? "clauselock-console",
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
  return { audit, bootstrap };
});

resolver.define("evaluatePo", async ({ payload, context }: any) => {
  const state = await loadOrSeedPortfolioState();
  const contractId = String(payload?.contractId ?? Object.keys(state.contracts)[0] ?? "");
  const guardResult = approvePoGateService(state, {
    contractId,
    waiverApprovedBy: payload?.waiverApprovedBy,
    waiverReason: payload?.waiverReason,
    untrustedQuoteNote: payload?.untrustedQuoteNote,
    actor: "jira-confluence-console",
  });
  await savePortfolioState(state);
  const bootstrap = await buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey ?? "clauselock-console",
    issueKey: payload?.issueKey,
    pageId: payload?.pageId,
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
  return { guardResult, bootstrap };
});

resolver.define("clearLegalGate", async ({ payload, context }: any) => {
  const state = await loadOrSeedPortfolioState();
  const contractId = String(payload?.contractId ?? Object.keys(state.contracts)[0] ?? "");
  const contract = state.contracts[contractId];
  if (!contract) throw new Error(`Contract not found: ${contractId}`);
  contract.legalReviewStatus = "CLEARED";
  if (contract.workflowStage === "QUOTE_RECEIVED" || contract.workflowStage === "CAP_AUDITED") {
    contract.workflowStage = "LEGAL_CLEARED";
  }
  appendAuditEvent(state, "LEGAL_CLEARED", "finance-console", { contractId });
  await savePortfolioState(state);
  const bootstrap = await buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey ?? "clauselock-console",
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
  return { bootstrap };
});

resolver.define("syncJiraTask", async ({ payload, context }: any) => {
  const state = await loadOrSeedPortfolioState();
  const contractId = String(payload?.contractId ?? Object.keys(state.contracts)[0] ?? "");
  const res = await createRenewalJiraTask(
    state,
    contractId,
    context?.accountId,
    context?.extension?.project?.key,
  );
  const bootstrap = await buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey ?? "clauselock-console",
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
  return { ...res, bootstrap };
});

resolver.define("syncConfluencePage", async ({ payload, context }: any) => {
  const state = await loadOrSeedPortfolioState();
  const contractId = String(payload?.contractId ?? Object.keys(state.contracts)[0] ?? "");
  const res = await publishContractToConfluence(state, contractId);
  const bootstrap = await buildBootstrapPayload(state, {
    moduleKey: payload?.moduleKey ?? "clauselock-console",
    projectId: context?.extension?.project?.id,
    cloudId: context?.cloudId,
    accountId: context?.accountId,
  });
  return { ...res, bootstrap };
});

resolver.define("generateNotice", async ({ payload }: any) => {
  const state = await loadOrSeedPortfolioState();
  const contractId = String(payload?.contractId ?? Object.keys(state.contracts)[0] ?? "");
  return generateNoticeService(state, { contractId });
});

export const resolverHandler = resolver.getDefinitions();
