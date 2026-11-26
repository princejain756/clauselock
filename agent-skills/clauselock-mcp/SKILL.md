---
name: clauselock-mcp
description: Connect external coding or finance automation agents to ClauseLock via Atlassian Forge MCP (`rovo:mcp`) to audit SaaS renewals, uplift caps, and cross-team shadow spend inside Jira and Confluence.
---

# ClauseLock MCP Client Guide

Expose deterministic contract auditing and PO policy enforcement to external agents through Atlassian's Forge MCP server (`clauselock-mcp`).

## Available MCP Tools
- `scan-portfolio`: Scan all tracked vendor contracts for upcoming calendar/business-day opt-out deadlines and cap overcharges.
- `audit-quote`: Compare a vendor's renewal quote against its Confluence MSA uplift cap in exact integer cents and scan for prompt injections.
- `detect-shadow-overlap`: Group overlapping vendors across departments and calculate exact consolidation savings.
- `approve-po-gate`: Idempotently enforce PO approval gates (`clientRequestId`) blocking uplift-cap overcharges and untrusted vendor overrides.
- `generate-nonrenewal-notice`: Build a structured Markdown notice of non-renewal or uplift-cap enforcement with SHA-256 chain head.
