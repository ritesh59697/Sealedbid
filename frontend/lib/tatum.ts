import { SuiClient, SuiHTTPTransport } from "@mysten/sui/client";

if (!process.env.NEXT_PUBLIC_TATUM_API_KEY) {
  console.warn("⚠️  NEXT_PUBLIC_TATUM_API_KEY is not set. RPC calls will fail.");
}

// Tatum RPC endpoint (defaults to testnet if not set)
const TATUM_RPC_URL = process.env.NEXT_PUBLIC_TATUM_RPC_URL || 
  (process.env.NEXT_PUBLIC_NETWORK === "mainnet" 
    ? "https://sui-mainnet.gateway.tatum.io" 
    : "https://sui-testnet.gateway.tatum.io");

/**
 * SuiClient wired to Tatum's RPC endpoint.
 * All chain reads and transaction submissions go through Tatum.
 */
export const suiClient = new SuiClient({
  transport: new SuiHTTPTransport({
    url: TATUM_RPC_URL,
    // Inject Tatum API key on every fetch and clean CORS-blocking headers
    fetch: (url: RequestInfo | URL, init?: RequestInit) => {
      const cleanedHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        "x-api-key": process.env.NEXT_PUBLIC_TATUM_API_KEY ?? "",
      };

      if (init?.headers) {
        if (init.headers instanceof Headers) {
          init.headers.forEach((value, key) => {
            if (!key.toLowerCase().startsWith("client-")) {
              cleanedHeaders[key] = value;
            }
          });
        } else if (Array.isArray(init.headers)) {
          for (const [key, value] of init.headers) {
            if (!key.toLowerCase().startsWith("client-")) {
              cleanedHeaders[key] = value;
            }
          }
        } else {
          for (const key of Object.keys(init.headers)) {
            if (!key.toLowerCase().startsWith("client-")) {
              cleanedHeaders[key] = (init.headers as any)[key];
            }
          }
        }
      }

      return fetch(url, {
        ...init,
        headers: cleanedHeaders,
      });
    },
  }),
});

// ----------------------------------------------------------------
// Helpers built on top of suiClient
// ----------------------------------------------------------------

export const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID ?? "";
export const MODULE = "auction";

/**
 * Fetch all Auction shared objects created by the package.
 * Uses Tatum RPC queryEvents to find AuctionCreated events.
 */
export async function fetchAllAuctions() {
  const events = await suiClient.queryEvents({
    query: {
      MoveEventType: `${PACKAGE_ID}::${MODULE}::AuctionCreated`,
    },
    limit: 50,
    order: "descending",
  });

  const auctionIds = events.data.map((e) => {
    const rawId = (e.parsedJson as { auction_id: any }).auction_id;
    return typeof rawId === "string" ? rawId : rawId?.id || rawId;
  });

  if (auctionIds.length === 0) return [];

  const objects = await suiClient.multiGetObjects({
    ids: auctionIds,
    options: { showContent: true, showType: true },
  });

  return objects
    .map((obj) => {
      if (obj.error || !obj.data?.content) return null;
      const content = obj.data.content as { fields: Record<string, any> };
      
      // Extract string from ID objects if necessary
      const winner = content.fields.winner;
      const winnerAddr = typeof winner === "string" ? winner : winner?.fields?.vec?.[0] || null;

      return {
        ...content.fields,
        id: obj.data.objectId,
        winner: winnerAddr,
      };
    })
    .filter(Boolean);
}

/**
 * Fetch a single Auction object by ID.
 */
export async function fetchAuction(auctionId: string) {
  const obj = await suiClient.getObject({
    id: auctionId,
    options: { showContent: true, showType: true },
  });

  if (obj.error || !obj.data?.content) {
    throw new Error(`Auction ${auctionId} not found`);
  }

  const content = obj.data.content as { fields: Record<string, any> };
  const winner = content.fields.winner;
  const winnerAddr = typeof winner === "string" ? winner : winner?.fields?.vec?.[0] || null;

  return { 
    ...content.fields,
    id: obj.data.objectId, 
    winner: winnerAddr 
  };
}

/**
 * Fetch all Commitment objects owned by a wallet address for an auction.
 */
export async function fetchCommitments(ownerAddress: string) {
  const objects = await suiClient.getOwnedObjects({
    owner: ownerAddress,
    filter: {
      StructType: `${PACKAGE_ID}::${MODULE}::Commitment`,
    },
    options: { showContent: true },
  });

  return objects.data
    .map((obj) => {
      if (!obj.data?.content) return null;
      const content = obj.data.content as { fields: Record<string, any> };
      const auctionId = typeof content.fields.auction_id === "string" 
        ? content.fields.auction_id 
        : content.fields.auction_id?.id || content.fields.auction_id;

      return { 
        ...content.fields,
        id: obj.data.objectId, 
        auction_id: auctionId
      };
    })
    .filter(Boolean);
}
