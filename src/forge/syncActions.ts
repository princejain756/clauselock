import api, { route } from "@forge/api";
import { appendAuditEvent } from "../engine/policyGuard";
import { auditSingleContract } from "../engine/service";
import type { PortfolioState } from "../engine/types";
import { loadOrSeedPortfolioState, savePortfolioState } from "./storage";

/**
 * Creates a real Jira Task assigned to the caller (`accountId` when present) so
 * Teamwork Graph's `atlassianUserAssignedJiraWorkItems` & `jiraSpaceWorkItems` surface live traps.
 */
export async function createRenewalJiraTask(
  state: PortfolioState,
  contractId: string,
  accountId?: string,
  requestedProjectKey?: string,
): Promise<{ issueKey?: string; projectKey: string; alreadyLinked?: boolean }> {
  const contract = state.contracts[contractId];
  if (!contract) throw new Error(`Contract not found: ${contractId}`);
  if (contract.jiraIssueKey) {
    return {
      issueKey: contract.jiraIssueKey,
      projectKey: requestedProjectKey ?? "",
      alreadyLinked: true,
    };
  }

  let projectKey = requestedProjectKey?.trim() || "";
  if (!projectKey) {
    const projResp = await api.asApp().requestJira(route`/rest/api/3/project/search?maxResults=1`);
    if (projResp.ok) {
      const pJson = (await projResp.json()) as any;
      projectKey = String(pJson?.values?.[0]?.key ?? "");
    }
  }
  if (!projectKey) {
    return { projectKey: "" };
  }

  const audit = auditSingleContract(state, contractId, state.asOfIso);
  const fields: Record<string, any> = {
    project: { key: projectKey },
    summary: `[ClauseLock ${contract.contractId}] Block ${audit.overchargeUsd} Overcharge on ${contract.vendorName} (Cutoff ${audit.deadline.optOutDeadlineIso})`,
    issuetype: { name: "Task" },
    description: {
      type: "doc",
      version: 1,
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: `Prior Annual: ${audit.priorAnnualUsd} | Cap: ${(audit.upliftCapBps / 100).toFixed(2)}% (Max ${audit.maxAllowedUsd}) | Vendor Quote: ${audit.quotedAnnualUsd} | Overcharge: ${audit.overchargeUsd}. Opt-out cutoff is ${audit.deadline.optOutDeadlineIso} (${audit.deadline.daysUntilCutoff} days remaining). Moving this Jira Task to Done clears Legal Review in ClauseLock.`,
            },
          ],
        },
      ],
    },
  };
  if (accountId) {
    fields.assignee = { accountId };
  }

  const resp = await api.asApp().requestJira(route`/rest/api/3/issue`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Jira issue creation failed (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const created = (await resp.json()) as any;
  const issueKey = String(created.key);
  contract.jiraIssueKey = issueKey;
  appendAuditEvent(state, "JIRA_TASK_CREATED", "clauselock-jira-sync", {
    contractId,
    issueKey,
    assigneeAccountId: accountId ?? null,
  });
  await savePortfolioState(state);
  return { issueKey, projectKey };
}

/**
 * Publishes an inspection-ready Contract Renewal Audit page into Confluence Cloud (`POST /wiki/api/v2/pages`)
 * so Confluence and Teamwork Graph link directly to the audited contractual record.
 */
export async function publishContractToConfluence(
  state: PortfolioState,
  contractId: string,
): Promise<{ pageId?: string; webUrl?: string; spaceKey?: string; alreadyPublished?: boolean }> {
  const contract = state.contracts[contractId];
  if (!contract) throw new Error(`Contract not found: ${contractId}`);
  if (contract.confluencePageId) {
    return {
      pageId: contract.confluencePageId,
      webUrl: contract.confluenceWebUrl,
      alreadyPublished: true,
    };
  }

  const spacesResp = await api.asApp().requestConfluence(route`/wiki/api/v2/spaces?limit=15`);
  if (!spacesResp.ok) {
    throw new Error(`Confluence spaces lookup failed (${spacesResp.status})`);
  }
  const sJson = (await spacesResp.json()) as any;
  const allSpaces: any[] = sJson?.results ?? [];
  const space =
    allSpaces.find((s) => s.type === "global") ??
    allSpaces.find((s) => s.type !== "personal") ??
    allSpaces[0];
  if (!space?.id) {
    throw new Error("No Confluence space available on this site");
  }

  const audit = auditSingleContract(state, contractId, state.asOfIso);
  const headHash =
    state.auditEvents.length > 0
      ? state.auditEvents[state.auditEvents.length - 1].eventHash
      : "GENESIS";
  const storageHtml = [
    `<p><strong>Contract Reference:</strong> ${audit.contractId} (${audit.vendorName} &middot; ${audit.category})</p>`,
    `<p><strong>Opt-Out Cutoff:</strong> ${audit.deadline.optOutDeadlineIso} (${audit.deadline.daysUntilCutoff} days remaining) | <strong>Renewal Date:</strong> ${audit.deadline.renewalDateIso}</p>`,
    `<table><tbody>`,
    `<tr><th>Prior Annual Fee</th><td>${audit.priorAnnualUsd}</td></tr>`,
    `<tr><th>Contractual Uplift Cap</th><td>${(audit.upliftCapBps / 100).toFixed(2)}% (Max ${audit.maxAllowedUsd})</td></tr>`,
    `<tr><th>Vendor Renewal Quote</th><td>${audit.quotedAnnualUsd}</td></tr>`,
    `<tr><th>Blocked Overcharge</th><td><strong>${audit.overchargeUsd}</strong></td></tr>`,
    `</tbody></table>`,
    `<p><strong>SHA-256 Audit Chain Head:</strong> <code>${headHash}</code></p>`,
  ].join("");

  const createResp = await api.asApp().requestConfluence(route`/wiki/api/v2/pages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spaceId: String(space.id),
      status: "current",
      title: `[ClauseLock] ${audit.vendorName} (${audit.contractId}) Renewal Cap Audit`,
      body: {
        representation: "storage",
        value: storageHtml,
      },
    }),
  });
  if (!createResp.ok) {
    const errText = await createResp.text();
    throw new Error(`Confluence page publish failed (${createResp.status}): ${errText.slice(0, 200)}`);
  }

  const created = (await createResp.json()) as any;
  const pageId = String(created.id);
  const webUrl = created._links?.webui ? String(created._links.webui) : undefined;
  contract.confluencePageId = pageId;
  contract.confluenceWebUrl = webUrl;
  appendAuditEvent(state, "CONFLUENCE_PAGE_PUBLISHED", "clauselock-confluence-sync", {
    contractId,
    pageId,
    spaceKey: space.key,
  });
  await savePortfolioState(state);
  return {
    pageId,
    webUrl,
    spaceKey: space.key ? String(space.key) : undefined,
  };
}

/**
 * Trigger handler for `avi:jira:updated:issue`: automatically clears Legal Review
 * in ClauseLock when a linked Jira renewal Task transitions to a Done category.
 */
export async function issueUpdatedTrigger(event: any) {
  const issueKey = String(event?.issue?.key ?? "");
  const statusCategory = String(event?.issue?.fields?.status?.statusCategory?.key ?? "").toLowerCase();
  if (!issueKey || statusCategory !== "done") return;

  const state = await loadOrSeedPortfolioState();
  let updated = false;
  for (const contract of Object.values(state.contracts)) {
    if (contract.jiraIssueKey === issueKey && contract.legalReviewStatus === "OPEN") {
      contract.legalReviewStatus = "CLEARED";
      if (contract.workflowStage === "CAP_AUDITED" || contract.workflowStage === "QUOTE_RECEIVED") {
        contract.workflowStage = "LEGAL_CLEARED";
      }
      appendAuditEvent(state, "LEGAL_CLEARED", `jira-issue:${issueKey}`, {
        contractId: contract.contractId,
        issueKey,
      });
      updated = true;
    }
  }
  if (updated) {
    await savePortfolioState(state);
  }
}
