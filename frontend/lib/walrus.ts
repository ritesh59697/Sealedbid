/**
 * Walrus decentralized blob storage integration.
 *
 * Uses public Walrus publisher/aggregator endpoints.
 * Switch to mainnet URLs when deploying to production.
 */

// ---- Endpoints ----
const PUBLISHER  = process.env.NEXT_PUBLIC_WALRUS_PUBLISHER || "https://publisher.walrus-testnet.walrus.space";
const AGGREGATOR = process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR || "https://aggregator.walrus-testnet.walrus.space";

// How many Walrus epochs to store the blob (each epoch ~1 day on testnet)
const STORAGE_EPOCHS = 30; // ~1 month — enough for any hackathon auction

// ---------------------------------------------------------------
// Types
// ---------------------------------------------------------------

export interface WalrusUploadResult {
  blobId: string;
  /** Sui object ID of the registered blob */
  objectId?: string;
  /** Whether this blob was newly created or already existed */
  alreadyCertified: boolean;
}

// ---------------------------------------------------------------
// Upload
// ---------------------------------------------------------------

/**
 * Upload raw bytes to Walrus and return the blob ID.
 * The blob ID is what gets stored on-chain in the Commitment object.
 */
export async function uploadBlob(data: Uint8Array): Promise<WalrusUploadResult> {
  const url = `${PUBLISHER}/v1/blobs?epochs=${STORAGE_EPOCHS}`;

  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: data as any,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Walrus upload failed (${response.status}): ${text}`);
  }

  const result = await response.json();

  // Walrus returns either newlyCreated or alreadyCertified
  if (result.newlyCreated) {
    return {
      blobId: result.newlyCreated.blobObject.blobId,
      objectId: result.newlyCreated.blobObject.id,
      alreadyCertified: false,
    };
  }

  if (result.alreadyCertified) {
    return {
      blobId: result.alreadyCertified.blobId,
      alreadyCertified: true,
    };
  }

  throw new Error("Unexpected Walrus upload response: " + JSON.stringify(result));
}

// ---------------------------------------------------------------
// Fetch
// ---------------------------------------------------------------

/**
 * Fetch a blob from Walrus by its blob ID.
 * Returns raw bytes — caller is responsible for decryption.
 */
export async function fetchBlob(blobId: string): Promise<Uint8Array> {
  const url = `${AGGREGATOR}/v1/blobs/${encodeURIComponent(blobId)}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Walrus fetch failed (${response.status}) for blob: ${blobId}`);
  }

  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

// ---------------------------------------------------------------
// Convenience: upload JSON as blob
// ---------------------------------------------------------------

export async function uploadJSON(obj: unknown): Promise<WalrusUploadResult> {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return uploadBlob(bytes);
}

export async function fetchJSON<T = unknown>(blobId: string): Promise<T> {
  const bytes = await fetchBlob(blobId);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}
