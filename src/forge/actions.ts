import {
  approvePoGateService,
  auditQuoteService,
  detectShadowOverlapService,
  generateNoticeService,
  scanPortfolioService,
} from "../engine/service";
import { loadOrSeedPortfolioState, savePortfolioState } from "./storage";

function unwrapArgs(event: any): Record<string, any> {
  if (!event || typeof event !== "object") return {};
  if (event.payload && typeof event.payload === "object") return event.payload;
  return event;
}

export async function scanPortfolioAction(event: any) {
  const args = unwrapArgs(event);
  const state = await loadOrSeedPortfolioState();
  return scanPortfolioService(state, {
    asOfIso: args.asOfIso ? String(args.asOfIso) : undefined,
  });
}

export async function auditQuoteAction(event: any) {
  const args = unwrapArgs(event);
  const state = await loadOrSeedPortfolioState();
  const contractId = String(args.contractId ?? Object.keys(state.contracts)[0] ?? "").trim();
  return auditQuoteService(state, { contractId });
}

export async function detectShadowOverlapAction(event: any) {
  const args = unwrapArgs(event);
  const state = await loadOrSeedPortfolioState();
  return detectShadowOverlapService(state, {
    minAnnualSpendDollars: args.minAnnualSpendDollars ? Number(args.minAnnualSpendDollars) : undefined,
  });
}

export async function approvePoGateAction(event: any) {
  const args = unwrapArgs(event);
  const state = await loadOrSeedPortfolioState();
  const contractId = String(args.contractId ?? Object.keys(state.contracts)[0] ?? "").trim();
  const res = approvePoGateService(state, {
    contractId,
    waiverApprovedBy: args.waiverApprovedBy ? String(args.waiverApprovedBy) : undefined,
    waiverReason: args.waiverReason ? String(args.waiverReason) : undefined,
    clientRequestId: args.clientRequestId ? String(args.clientRequestId) : undefined,
    actor: "rovo-mcp-client",
  });
  if (!res.deduplicated) {
    await savePortfolioState(state);
  }
  return res;
}

export async function generateNoticeAction(event: any) {
  const args = unwrapArgs(event);
  const state = await loadOrSeedPortfolioState();
  const contractId = String(args.contractId ?? Object.keys(state.contracts)[0] ?? "").trim();
  return generateNoticeService(state, { contractId });
}
