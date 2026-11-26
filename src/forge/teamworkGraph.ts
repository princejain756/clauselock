import api, { route } from "@forge/api";

export interface GraphEntityItem {
  id: string;
  key?: string;
  title: string;
  status: string;
  kind: "JIRA_WORK_ITEM" | "CONFLUENCE_PAGE";
  url?: string;
}

export interface CrossAppTeamworkContext {
  source: "TEAMWORK_GRAPH" | "TEAMWORK_GRAPH_PLUS_REST" | "CROSS_APP_REST_FALLBACK";
  summary: string;
  spaceAri?: string;
  userAri?: string;
  resolvedProjectKey?: string;
  resolvedConfluenceSpaceKey?: string;
  teams: string[];
  jiraItems: GraphEntityItem[];
  confluencePages: GraphEntityItem[];
  twgRawCount: number;
}

const TWG_SPACE_ONLY_QUERY = `
  query clauselock_spaceContext($spaceAri: ID!) {
    jiraSpaceWorkItems(spaceAri: $spaceAri, first: 20) {
      edges {
        node {
          ... on JiraWorkItem {
            id
            key
            summary
            status {
              name
            }
          }
        }
      }
    }
    atlassianTeamsBySpace(spaceAri: $spaceAri, first: 10) {
      edges {
        node {
          ... on AtlassianTeam {
            id
            displayName
          }
        }
      }
    }
  }
`;

const TWG_USER_ASSIGNED_QUERY = `
  query clauselock_userAssigned($userId: ID!) {
    atlassianUserAssignedJiraWorkItems(userId: $userId, first: 20) {
      edges {
        node {
          ... on JiraWorkItem {
            id
            key
            summary
            status {
              name
            }
          }
        }
      }
    }
  }
`;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function resolveJiraMeta(projectId?: string): Promise<{ projectId?: string; projectKey?: string }> {
  if (projectId) return { projectId };
  for (const client of [api.asApp(), api.asUser()]) {
    try {
      const resp = await client.requestJira(route`/rest/api/3/project/search?maxResults=5`);
      if (resp.ok) {
        const json = (await resp.json()) as any;
        const first = json?.values?.[0];
        if (first?.id) {
          return {
            projectId: String(first.id),
            projectKey: first.key ? String(first.key) : undefined,
          };
        }
      } else {
        console.warn("resolveJiraMeta status:", resp.status);
      }
    } catch (err) {
      console.warn("resolveJiraMeta error:", String(err));
    }
  }
  return {};
}

async function fetchLiveConfluencePages(): Promise<{
  spaceKey?: string;
  pages: GraphEntityItem[];
}> {
  for (const client of [api.asApp(), api.asUser()]) {
    try {
      const spacesResp = await client.requestConfluence(route`/wiki/api/v2/spaces?limit=15`);
      if (!spacesResp.ok) {
        console.warn("Confluence spaces status:", spacesResp.status);
        continue;
      }
      const sJson = (await spacesResp.json()) as any;
      const allSpaces: any[] = sJson?.results ?? [];
      const chosen =
        allSpaces.find((s) => s.type === "global") ??
        allSpaces.find((s) => s.type !== "personal") ??
        allSpaces[0];
      const spaceKey = chosen?.key ? String(chosen.key) : undefined;
      const pagesRoute = chosen?.id
        ? route`/wiki/api/v2/spaces/${String(chosen.id)}/pages?limit=15&sort=-modified-date`
        : route`/wiki/api/v2/pages?limit=15&sort=-modified-date`;
      const pagesResp = await client.requestConfluence(pagesRoute);
      const pages: GraphEntityItem[] = [];
      if (pagesResp.ok) {
        const pJson = (await pagesResp.json()) as any;
        for (const p of pJson?.results ?? []) {
          pages.push({
            id: String(p.id),
            title: String(p.title ?? "Confluence page"),
            status: String(p.status ?? "current"),
            kind: "CONFLUENCE_PAGE",
            url: p._links?.webui ? String(p._links.webui) : undefined,
          });
        }
      }
      return { spaceKey, pages };
    } catch (err) {
      console.warn("fetchLiveConfluencePages error:", String(err));
    }
  }
  return { pages: [] };
}

async function fetchJiraRestItems(projectKey?: string): Promise<GraphEntityItem[]> {
  const jql = projectKey
    ? `project = "${projectKey.replace(/"/g, "")}" ORDER BY updated DESC`
    : "created >= -365d ORDER BY updated DESC";
  const body = JSON.stringify({
    jql,
    maxResults: 12,
    fields: ["summary", "status"],
  });
  for (const client of [api.asApp(), api.asUser()]) {
    try {
      const resp = await client.requestJira(route`/rest/api/3/search/jql`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body,
      });
      if (!resp.ok) {
        console.warn("Jira JQL status:", resp.status, (await resp.text()).slice(0, 160));
        continue;
      }
      const data = (await resp.json()) as any;
      return (data?.issues ?? []).map((issue: any) => ({
        id: String(issue.id),
        key: String(issue.key),
        title: String(issue.fields?.summary ?? "Jira issue"),
        status: String(issue.fields?.status?.name ?? "Open"),
        kind: "JIRA_WORK_ITEM" as const,
      }));
    } catch (err) {
      console.warn("fetchJiraRestItems error:", String(err));
    }
  }
  return [];
}

/**
 * Traverses live Atlassian Teamwork Graph Curated Queries (`jiraSpaceWorkItems`,
 * `atlassianTeamsBySpace`, and `atlassianUserAssignedJiraWorkItems`) across Jira and
 * merges live Confluence contract pages, falling back cleanly to bounded Jira/Confluence REST.
 */
export async function fetchCrossAppTeamworkContext(input: {
  vendorNames: string[];
  projectId?: string;
  cloudId?: string;
  accountId?: string;
}): Promise<CrossAppTeamworkContext> {
  const { projectId, projectKey } = await withTimeout(
    resolveJiraMeta(input.projectId),
    3500,
    "resolveJiraMeta",
  ).catch(() => ({} as { projectId?: string; projectKey?: string }));

  const spaceAri =
    input.cloudId && projectId
      ? `ari:cloud:jira:${input.cloudId}:project/${projectId}`
      : undefined;
  const userAri = input.accountId ? `ari:cloud:identity::user/${input.accountId}` : undefined;

  const jiraById = new Map<string, GraphEntityItem>();
  const teamsSet = new Set<string>();
  let twgSucceeded = false;

  const twgSpaceTask = async () => {
    if (!spaceAri) return;
    const res = await api.asUser().requestTeamworkGraph(TWG_SPACE_ONLY_QUERY, { spaceAri });
    if (!res.ok) {
      console.warn("TWG space query status:", res.status);
      return;
    }
    const json = (await res.json()) as any;
    if (json?.errors?.length) {
      console.warn("TWG space GraphQL errors:", JSON.stringify(json.errors).slice(0, 200));
    }
    for (const e of json?.data?.jiraSpaceWorkItems?.edges ?? []) {
      const n = e?.node;
      if (!n?.id) continue;
      jiraById.set(String(n.id), {
        id: String(n.id),
        key: n.key ? String(n.key) : undefined,
        title: String(n.summary ?? n.title ?? "Jira work item"),
        status: String(n.status?.name ?? "Open"),
        kind: "JIRA_WORK_ITEM",
      });
    }
    for (const t of json?.data?.atlassianTeamsBySpace?.edges ?? []) {
      if (t?.node?.displayName) teamsSet.add(String(t.node.displayName));
    }
    if (jiraById.size > 0 || teamsSet.size > 0) twgSucceeded = true;
  };

  const twgUserTask = async () => {
    if (!userAri) return;
    const res = await api.asUser().requestTeamworkGraph(TWG_USER_ASSIGNED_QUERY, { userId: userAri });
    if (!res.ok) {
      console.warn("TWG user query status:", res.status);
      return;
    }
    const json = (await res.json()) as any;
    if (json?.errors?.length) {
      console.warn("TWG user GraphQL errors:", JSON.stringify(json.errors).slice(0, 200));
    }
    for (const e of json?.data?.atlassianUserAssignedJiraWorkItems?.edges ?? []) {
      const n = e?.node;
      if (!n?.id) continue;
      jiraById.set(String(n.id), {
        id: String(n.id),
        key: n.key ? String(n.key) : undefined,
        title: String(n.summary ?? n.title ?? "Jira work item"),
        status: String(n.status?.name ?? "Open"),
        kind: "JIRA_WORK_ITEM",
      });
      twgSucceeded = true;
    }
  };

  const [, , jiraRestSettled, confSettled] = await Promise.allSettled([
    withTimeout(twgSpaceTask(), 4500, "twgSpaceTask"),
    withTimeout(twgUserTask(), 4500, "twgUserTask"),
    withTimeout(fetchJiraRestItems(projectKey), 4500, "fetchJiraRestItems"),
    withTimeout(fetchLiveConfluencePages(), 4500, "fetchLiveConfluencePages"),
  ]);

  if (jiraById.size === 0 && jiraRestSettled.status === "fulfilled") {
    for (const item of jiraRestSettled.value) {
      jiraById.set(item.id, item);
    }
  }

  const conf =
    confSettled.status === "fulfilled"
      ? confSettled.value
      : { spaceKey: undefined, pages: [] as GraphEntityItem[] };

  const jiraItems = [...jiraById.values()];
  const source: CrossAppTeamworkContext["source"] = twgSucceeded
    ? conf.pages.length > 0
      ? "TEAMWORK_GRAPH_PLUS_REST"
      : "TEAMWORK_GRAPH"
    : "CROSS_APP_REST_FALLBACK";

  return {
    source,
    summary: twgSucceeded
      ? `Teamwork Graph live traversal found ${jiraItems.length} Jira items and ${teamsSet.size} teams alongside ${conf.pages.length} Confluence pages.`
      : `Cross-app context resolved ${jiraItems.length} Jira issues and ${conf.pages.length} Confluence pages across active project spaces.`,
    spaceAri,
    userAri,
    resolvedProjectKey: projectKey,
    resolvedConfluenceSpaceKey: conf.spaceKey,
    teams: [...teamsSet],
    jiraItems,
    confluencePages: conf.pages,
    twgRawCount: twgSucceeded ? jiraItems.length + teamsSet.size : jiraItems.length + conf.pages.length,
  };
}
