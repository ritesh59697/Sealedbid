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

// Blacklist to block/hide spam or inappropriate test auctions from the UI
export const BLOCKED_AUCTIONS = [
  "0x280eec4aecc7532af17e5b6aaad63457c597807aae08d07ae32143f91a977bb1", // Narendra modih pic
  "0xbfaf78deaa05ecb14ef853ce0795d8e6eefb627d35b973fa2b7dfe87f3acb7ef"  // fund raiser
];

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

  const prizeLookup: Record<string, string> = {};
  const auctionIds = events.data
    .map((e) => {
      const rawId = (e.parsedJson as { auction_id: any }).auction_id;
      const id = typeof rawId === "string" ? rawId : rawId?.id || rawId;
      const prizeAmount = (e.parsedJson as { prize_amount: any })?.prize_amount;
      if (id && prizeAmount) {
        prizeLookup[id] = prizeAmount.toString();
      }
      return id;
    })
    .filter((id) => !BLOCKED_AUCTIONS.includes(id));

  if (auctionIds.length === 0) return [];

  const objects = await suiClient.multiGetObjects({
    ids: auctionIds,
    options: { showContent: true, showType: true },
  });

  return objects
    .map((obj) => {
      if (obj.error || !obj.data?.content) return null;
      const content = obj.data.content as { fields: Record<string, any> };
      
      const id = obj.data.objectId;
      const winner = content.fields.winner;
      const winnerAddr = typeof winner === "string" ? winner : winner?.fields?.vec?.[0] || null;

      return {
        ...content.fields,
        id,
        winner: winnerAddr,
        prize: prizeLookup[id] || content.fields.prize,
      };
    })
    .filter(Boolean);
}

/**
 * Fetch a single Auction object by ID.
 */
export async function fetchAuction(auctionId: string) {
  if (BLOCKED_AUCTIONS.includes(auctionId)) {
    throw new Error("This auction has been flagged as spam/inappropriate and is unavailable.");
  }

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

  let prize = content.fields.prize;

  // When an auction is settled, the live balance of the prize goes to 0 on-chain.
  // We fetch the original prize amount from the creation event in that case.
  if (content.fields.settled) {
    try {
      const events = await suiClient.queryEvents({
        query: {
          MoveEventType: `${PACKAGE_ID}::${MODULE}::AuctionCreated`,
        },
        limit: 50,
      });
      const event = events.data.find((e) => {
        const rawId = (e.parsedJson as { auction_id: any })?.auction_id;
        const id = typeof rawId === "string" ? rawId : rawId?.id || rawId;
        return id === auctionId;
      });
      if (event) {
        const prizeAmount = (event.parsedJson as { prize_amount: any })?.prize_amount;
        if (prizeAmount) {
          prize = prizeAmount.toString();
        }
      }
    } catch (err) {
      console.warn("Failed to retrieve original prize from events:", err);
    }
  }

  return { 
    ...content.fields,
    id: obj.data.objectId, 
    winner: winnerAddr,
    prize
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
