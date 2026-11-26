import { formatUsd } from "./cents";
import { PortfolioState, ShadowOverlapGroup } from "./types";

/**
 * Groups active vendor contracts by capability category and detects duplicate spend
 * across departments, estimating consolidation savings conservatively as 85% of the
 * smaller redundant contract spend inside each multi-vendor cluster.
 */
export function detectShadowSpendOverlaps(
  state: PortfolioState,
  minCategoryAnnualCents = 0,
): ShadowOverlapGroup[] {
  const byCategory = new Map<string, ShadowOverlapGroup["vendors"]>();
  for (const contract of Object.values(state.contracts)) {
    const bucket = byCategory.get(contract.category) ?? [];
    bucket.push({
      contractId: contract.contractId,
      vendorName: contract.vendorName,
      ownerTeam: contract.ownerTeam,
      annualCents: contract.priorAnnualCents,
      annualUsd: formatUsd(contract.priorAnnualCents),
    });
    byCategory.set(contract.category, bucket);
  }

  const groups: ShadowOverlapGroup[] = [];
  for (const [category, vendors] of byCategory.entries()) {
    if (vendors.length < 2) continue;
    const distinctTeams = [...new Set(vendors.map((v) => v.ownerTeam))].sort();
    const sortedVendors = [...vendors].sort((a, b) => b.annualCents - a.annualCents);
    const totalCategoryCents = sortedVendors.reduce((acc, v) => acc + v.annualCents, 0);
    if (totalCategoryCents < minCategoryAnnualCents) continue;

    // Conservative consolidation yield: retain top anchor vendor, recover 85% of redundant tools
    const redundantCents = sortedVendors.slice(1).reduce((acc, v) => acc + v.annualCents, 0);
    const estimatedSavingsCents = Math.round((redundantCents * 85) / 100);

    groups.push({
      category,
      teams: distinctTeams,
      vendors: sortedVendors,
      totalCategoryCents,
      totalCategoryUsd: formatUsd(totalCategoryCents),
      estimatedSavingsCents,
      estimatedSavingsUsd: formatUsd(estimatedSavingsCents),
    });
  }

  return groups.sort((a, b) => b.estimatedSavingsCents - a.estimatedSavingsCents);
}
