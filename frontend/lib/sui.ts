/**
 * Reads and transaction submission through Sui's GraphQL RPC.
 *
 * Sui switched off JSON-RPC on its public nodes, so SuiClient calls no longer
 * work without a paid provider. GraphQL is the official replacement, it is
 * open to browsers and needs no key.
 */

const NETWORK = process.env.NEXT_PUBLIC_NETWORK === "mainnet" ? "mainnet" : "testnet";
const GRAPHQL_URL =
  process.env.NEXT_PUBLIC_SUI_GRAPHQL_URL || `https://graphql.${NETWORK}.sui.io/graphql`;

// The service allows at most 50 items per page
const PAGE_SIZE = 50;

async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(GRAPHQL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Sui did not answer (${res.status})`);
  const { data, errors } = await res.json();
  if (errors?.length) throw new Error(errors[0].message);
  return data as T;
}

// ----------------------------------------------------------------
// Contract
// ----------------------------------------------------------------

export const PACKAGE_ID = process.env.NEXT_PUBLIC_PACKAGE_ID ?? "";
export const MODULE = "auction";

// Blacklist to block/hide spam or inappropriate test auctions from the UI
export const BLOCKED_AUCTIONS = [
  "0x280eec4aecc7532af17e5b6aaad63457c597807aae08d07ae32143f91a977bb1", // Narendra modih pic
  "0xbfaf78deaa05ecb14ef853ce0795d8e6eefb627d35b973fa2b7dfe87f3acb7ef"  // fund raiser
];

type CreatedEvent = { auction_id: string; prize_amount: string };
type MoveJson = { json: Record<string, any> };

/** Every AuctionCreated event, newest first. */
async function fetchCreatedEvents(): Promise<CreatedEvent[]> {
  const { events } = await graphql<{ events: { nodes: { contents: { json: CreatedEvent } }[] } }>(
    `query ($type: String!, $size: Int!) {
      events(last: $size, filter: { type: $type }) { nodes { contents { json } } }
    }`,
    { type: `${PACKAGE_ID}::${MODULE}::AuctionCreated`, size: PAGE_SIZE }
  );
  // GraphQL returns the oldest of the page first
  return events.nodes.map((e) => e.contents.json).reverse();
}

/**
 * Fetch all Auction shared objects created by the package.
 * The prize comes from the creation event, because the live balance goes to 0 once settled.
 */
export async function fetchAllAuctions() {
  const created = (await fetchCreatedEvents()).filter((e) => !BLOCKED_AUCTIONS.includes(e.auction_id));
  if (created.length === 0) return [];

  const { multiGetObjects } = await graphql<{
    multiGetObjects: ({ asMoveObject: { contents: MoveJson } | null } | null)[];
  }>(
    `query ($keys: [ObjectKey!]!) {
      multiGetObjects(keys: $keys) { asMoveObject { contents { json } } }
    }`,
    { keys: created.map((e) => ({ address: e.auction_id })) }
  );

  return multiGetObjects
    .map((obj, i) => {
      const fields = obj?.asMoveObject?.contents.json;
      if (!fields) return null;
      return { ...fields, id: created[i].auction_id, prize: created[i].prize_amount };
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

  const { object } = await graphql<{ object: { asMoveObject: { contents: MoveJson } | null } | null }>(
    `query ($id: SuiAddress!) {
      object(address: $id) { asMoveObject { contents { json } } }
    }`,
    { id: auctionId }
  );

  const fields = object?.asMoveObject?.contents.json;
  if (!fields) throw new Error(`Auction ${auctionId} not found`);

  // When an auction is settled, the live balance of the prize goes to 0 on-chain.
  // We fetch the original prize amount from the creation event in that case.
  let prize = fields.prize;
  if (fields.settled) {
    try {
      const event = (await fetchCreatedEvents()).find((e) => e.auction_id === auctionId);
      if (event) prize = event.prize_amount;
    } catch (err) {
      console.warn("Failed to retrieve original prize from events:", err);
    }
  }

  return { ...fields, id: auctionId, prize };
}

/**
 * Fetch all Commitment objects owned by a wallet address.
 */
export async function fetchCommitments(ownerAddress: string) {
  type Page = {
    address: {
      objects: {
        nodes: { address: string; contents: MoveJson }[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      };
    } | null;
  };
  const found: Record<string, any>[] = [];
  let after: string | null = null;
  do {
    const page: Page = await graphql<Page>(
      `query ($owner: SuiAddress!, $type: String!, $size: Int!, $after: String) {
        address(address: $owner) {
          objects(first: $size, after: $after, filter: { type: $type }) {
            nodes { address contents { json } }
            pageInfo { hasNextPage endCursor }
          }
        }
      }`,
      { owner: ownerAddress, type: `${PACKAGE_ID}::${MODULE}::Commitment`, size: PAGE_SIZE, after }
    );
    const objects = page.address?.objects;
    if (!objects) break;
    for (const node of objects.nodes) {
      found.push({ ...node.contents.json, hash: bytesFromBase64(node.contents.json.hash), id: node.address });
    }
    after = objects.pageInfo.hasNextPage ? objects.pageInfo.endCursor : null;
  } while (after);
  return found;
}

/** GraphQL gives byte vectors as base64. The bid pages compare plain bytes. */
function bytesFromBase64(value: string): number[] {
  return Array.from(atob(value), (c) => c.charCodeAt(0));
}

/** Sends a transaction the wallet has signed. Passed to useSignAndExecuteTransaction. */
export async function executeSigned({ bytes, signature }: { bytes: string; signature: string }) {
  const { executeTransaction } = await graphql<{
    executeTransaction: {
      effects: {
        digest: string;
        status: string;
        effectsBcs: string;
        executionError: { message: string } | null;
      } | null;
    };
  }>(
    `mutation ($tx: Base64!, $signatures: [Base64!]!) {
      executeTransaction(transactionDataBcs: $tx, signatures: $signatures) {
        effects { digest status effectsBcs executionError { message } }
      }
    }`,
    { tx: bytes, signatures: [signature] }
  );
  const effects = executeTransaction.effects;
  if (!effects) throw new Error("Sui did not accept the transaction");
  if (effects.status !== "SUCCESS") {
    throw new Error(effects.executionError?.message ?? "The transaction failed on Sui");
  }
  return { digest: effects.digest, effects: { bcs: effects.effectsBcs } };
}
