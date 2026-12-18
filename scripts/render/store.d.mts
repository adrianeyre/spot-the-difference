// Types for the parts of store.mjs that TypeScript imports (the e2e fixture render store).

export interface AssetCredit {
  id: string;
  name: string;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
}

/** The store's credits.json: every asset its levels use, from the asset manifest. */
export function storeCredits(
  storeDir: string,
  manifest: { assets: object[] },
): { schema: 1; assets: AssetCredit[] };
