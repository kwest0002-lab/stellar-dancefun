import { getHorizonUrl } from "@/services/stellar/networkConfig";

interface HorizonBalance {
  asset_type: string;
  balance: string;
}

interface HorizonAccountResponse {
  balances?: HorizonBalance[];
}

export async function getXlmBalance(address: string): Promise<string> {
  if (!address) {
    throw new Error("A Stellar public key is required to fetch XLM balance.");
  }

  const response = await fetch(
    `${getHorizonUrl()}/accounts/${encodeURIComponent(address)}`,
    {
      headers: { Accept: "application/json" },
    },
  );

  if (response.status === 404) {
    return "0.0000000";
  }

  if (!response.ok) {
    throw new Error(`Horizon balance request failed (${response.status}).`);
  }

  const account = (await response.json()) as HorizonAccountResponse;
  const nativeBalance = account.balances?.find(
    (entry) => entry.asset_type === "native",
  );
  return nativeBalance?.balance ?? "0.0000000";
}
