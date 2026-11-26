# Privacy Policy for ClauseLock

Effective Date: November 26, 2026

ClauseLock is an Atlassian Forge app operated by Prince Jain (`mail@prince.sh`) for deterministic SaaS contract renewal tracking, contractual uplift-cap verification, and cross-team software spend auditing inside Jira and Confluence.

## Data Processing and Storage
- **Runs on Atlassian**: ClauseLock declares zero external fetch egress permissions in `manifest.yml`. All computation executes inside Atlassian Forge compute and Forge Key-Value Store (`storage:app`).
- **Operational Data Only**: ClauseLock stores vendor contract metadata, renewal notice clauses, quoted pricing figures, approval statuses, and SHA-256 audit hashes strictly within your Atlassian Cloud site partition.
- **No External Personal Data Storage**: ClauseLock does not copy, transmit, or store personal data or Atlassian Account IDs outside Atlassian Cloud.

## Data Retention and Removal
- Stored contract portfolio records remain in your Atlassian Forge storage partition until overwritten or until ClauseLock is uninstalled from your site.

## Contact
- Support and privacy inquiries: `mail@prince.sh`
