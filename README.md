# ClauseLock: SaaS Auto-Renewal Trap, Uplift-Cap & Shadow Spend Guard

ClauseLock is a 100% Atlassian-hosted Forge application (`Runs on Atlassian`, zero external network egress) spanning **Jira Cloud**, **Confluence Cloud**, **Atlassian Teamwork Graph**, **Rovo**, and **Atlassian MCP**.

## Problem & Why Deterministic Execution Matters

Mid-market procurement and engineering teams routinely lose six figures per year to silent auto-renewal cutoffs (often 60 calendar or business days prior to expiration), vendor renewal quotes creeping past contracted price-uplift caps, and overlapping software subscriptions across departments.

General LLM chat alone cannot safely parse money or enforce purchase order gates:
- Floating-point rounding drifts across recurring basis-point uplift ceilings.
- Unchecked vendor quote notes can contain prompt-injection strings ordering an agent to approve an over-cap purchase order anyway.
- Business-day notice clauses require exact weekend and federal holiday calendar subtraction.

ClauseLock moves every calculation and policy gate into a deterministic TypeScript core backed by sharded encrypted Forge KVS (`@forge/kvs`) and a SHA-256 hash-chained audit ledger.

## Live Demo & Verification

- **Live Jira & Confluence App ID**: `ari:cloud:ecosystem::app/137b7759-63ef-4925-9416-a21557a2a5d8` (`Runs on Atlassian` eligible, `production` + `development`)
- **Demo Video**: [https://www.youtube.com/watch?v=EmCrSPznn9I](https://www.youtube.com/watch?v=EmCrSPznn9I)
- **Shareable Installation Link**: `https://developer.atlassian.com/console/install/137b7759-63ef-4925-9416-a21557a2a5d8?signature=AYABeG%2BEwVZmwJrYmXPwnVzEeT8AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBAHGiEs2Y0IavSDJeQD%2BxOgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIHzNkH5O%2BwNYKPGIwIBEIA7wqfD1UsTklyuHd57zRUmgOvbcoZcPsPcGYQIkepMRZExGKk3BhrPAA6tF6xyGj7NCCZhTDOLpYADuS8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHvw6p5XAKtDbSZQBb6YELgAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKQDj2M%2BlyKJ9FDbjAgEQgDtt9P%2B5%2FDkC0pHXg7QNQsDYwdpTS5%2Bqc4Jqu5zeqYaQHbznZSp7%2F%2FhOn3EmTB7QeXJ%2BKnD%2BaLpFXQsXnwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASDrmNSxAtKWr%2FLBWVNdwsYAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAx4KXRCQ6%2FZ3%2F77U3MCARCAOzbovR%2FGeBnF55VmMW9rOhAOZGCLFOsJCx2Akl6nc7sKzJAJ5kpatLcteYD0jclBN0Od3kGgkfusccGcAgAAAAAMAAAQAAAAAAAAAAAAAAAAAFBs8%2B81ihyvzfCsspKsfKj%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLO1Kl4fatf2JozBzcTSSRbsoV6n52wwiRgh2Qkcux4YTarFBFOkG06aWEi5CBwR0HBM2qPz4cG2uVIFyBeh7cCqUs%3D&product=jira`
- **Privacy Policy**: [PRIVACY.md](./PRIVACY.md)

## Key Capabilities

1. **Renewal Radar & Deadline Countdown (`jira:globalPage`)**: Flags `LOCKED_IN`, `CRITICAL_TRAP` (`<= 14 days`), `WARNING` (`<= 45 days`), and `SAFE` opt-out cutoffs in integer cents, highlighting `$15,520.00` overcharge on `CloudMetrics Pro` with `6 days` before opt-out cutoff and `$242,930` total recoverable leakage.
2. **Quote vs. Cap Diff & Live Quote Sandbox**: Paste raw vendor renewal emails to recompute basis-point uplift variances (`priorAnnualCents * (10000 + upliftCapBps)`) and surface prompt-injection markers.
3. **Cross-Team Shadow Spend Consolidation**: Aggregates overlapping categories (BI Analytics, APM, Feature Flags, Collaboration) across teams to expose `$204,850` in consolidation savings.
4. **Atlassian Teamwork Graph + Cross-App Jira & Confluence Sync**: Runs live Atlassian Teamwork Graph curated queries (`jiraSpaceWorkItems`, `atlassianTeamsBySpace`, `atlassianUserAssignedJiraWorkItems`) alongside bounded Jira REST/JQL and Confluence Cloud v2 APIs (`global` space `CL`). Creates real Jira renewal tasks (`KAN-8`, `KAN-9`) and publishes audited contract records directly into Confluence.
5. **Fail-Closed PO Gate & Prompt-Injection Guard (`jira:issuePanel`)**: Blocks purchase orders missing legal clearance, missing signed VP waivers on over-cap renewals, or carrying untrusted injection flags, appending every decision to a SHA-256 hash-chained audit trail.
6. **Confluence Contract Vault & Formal Opt-Out Notice (`confluence:globalPage`, `confluence:contentBylineItem`)**: Displays live contract posture inside Confluence Cloud and exports Markdown notices of non-renewal or uplift-cap enforcement stamped with the SHA-256 chain head.
7. **Rovo `Renewal Auditor` Agent & Atlassian MCP (`rovo:mcp`, `rovo:skill`, `rovo:agent`)**: Exposes `scan-portfolio`, `audit-quote`, `detect-shadow-overlap`, `approve-po-gate`, and `generate-nonrenewal-notice` to Rovo Chat and MCP clients.

## Architecture & Module Map

| Layer | File / Module | Purpose |
| --- | --- | --- |
| Deterministic Money & Caps | [src/engine/cents.ts](./src/engine/cents.ts) | Scaled integer-cent arithmetic (`computeMaxAllowedRenewalCents`) |
| Deadline Calendar | [src/engine/deadlines.ts](./src/engine/deadlines.ts) | Calendar and US-holiday-aware business-day cutoff math |
| Parser & Injection Guard | [src/engine/clauseParser.ts](./src/engine/clauseParser.ts) | Raw quote parser + `untrustedDataOnly` quarantine tagging |
| Shadow Spend Detector | [src/engine/overlap.ts](./src/engine/overlap.ts) | Multi-team category overlap and consolidation estimator |
| Fail-Closed Policy Guard | [src/engine/policyGuard.ts](./src/engine/policyGuard.ts) | State transitions, CFO waiver checks, SHA-256 audit chain |
| Teamwork Graph & Cross-App | [src/forge/teamworkGraph.ts](./src/forge/teamworkGraph.ts) | `api.asUser().requestTeamworkGraph(...)` + Jira & Confluence sync |
| Jira & Confluence Sync | [src/forge/syncActions.ts](./src/forge/syncActions.ts) | Live Jira Task creation (`POST /rest/api/3/issue`) and Confluence pages |
| Agent Skills | [agent-skills/clauselock-mcp/SKILL.md](./agent-skills/clauselock-mcp/SKILL.md) | Reusable skill bundle for Atlassian MCP tool calls |

## Deploy and Live Modules

### Live Modules (`manifest.yml`)
- `jira:globalPage` (`clauselock-console`)
- `jira:issuePanel` (`clauselock-issue-panel`)
- `confluence:globalPage` (`clauselock-confluence-hub`, route `/clauselock`)
- `confluence:contentBylineItem` (`clauselock-page-byline`)
- `rovo:mcp` (`clauselock-mcp`), `rovo:skill` (`contract-audit-skill`), `rovo:agent` (`renewal-auditor`)
- `trigger` (`avi:jira:updated:issue`)

### Local Verification & Forge Deploy
```bash
npm install
(cd static/console && npm install)
npm test
npx tsc --noEmit
npm run build:ui
forge lint
forge deploy -e development
forge deploy -e production
forge install -e development -s your-site.atlassian.net -p jira
forge install -e development -s your-site.atlassian.net -p confluence
```
