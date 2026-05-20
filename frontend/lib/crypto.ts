/**
 * Client-side cryptography for SealedBid.
 *
 * Two responsibilities:
 *  1. Encrypt / decrypt bid payloads stored on Walrus (AES-GCM, Web Crypto API).
 *  2. Compute commitment hashes that the Move contract verifies (keccak256).
 *
 * Everything runs in the browser — no server ever sees plaintext bids.
 */

import { keccak_256 } from "@noble/hashes/sha3";

// ---------------------------------------------------------------
// Types
// ---------------------------------------------------------------

export interface EncryptedBid {
  /** Combined IV (12 bytes) + ciphertext — ready to upload to Walrus */
  payload: Uint8Array;
  /** Exportable raw AES-GCM key bytes (store locally, needed for reveal) */
  keyBytes: Uint8Array;
}

export interface BidPayload {
  bidAmount: number; // in MIST (1 SUI = 1_000_000_000 MIST)
  salt: number[];    // random 32-byte salt as number array
}

// ---------------------------------------------------------------
// Salt generation
// ---------------------------------------------------------------

/** Generate a cryptographically random 32-byte salt */
export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

// ---------------------------------------------------------------
// Commitment hash (must match Move contract)
// ---------------------------------------------------------------

/**
 * Compute keccak256(le_bytes_u64(bidAmount) || salt).
 *
 * This MUST match the Move contract's verification:
 *   let bid_bytes = bcs::to_bytes(&bid_amount); // little-endian u64
 *   vector::append(&mut bid_bytes, salt);
 *   let computed_hash = hash::keccak256(&bid_bytes);
 */
export function computeCommitmentHash(bidAmount: number, salt: Uint8Array): Uint8Array {
  // BCS encoding of u64 = 8 bytes, little-endian
  const bidBytes = new Uint8Array(8);
  new DataView(bidBytes.buffer).setBigUint64(0, BigInt(bidAmount), true /* little-endian */);

  // Concatenate bid_bytes || salt
  const preimage = new Uint8Array(bidBytes.length + salt.length);
  preimage.set(bidBytes, 0);
  preimage.set(salt, bidBytes.length);

  return keccak_256(preimage);
}

// ---------------------------------------------------------------
// AES-GCM Encryption
// ---------------------------------------------------------------

/**
 * Encrypt a bid payload with AES-GCM.
 *
 * Returns the encrypted payload (IV prepended) and the raw key bytes.
 * The key bytes must be saved by the user (localStorage or download)
 * because they are needed for the reveal step.
 */
export async function encryptBid(bidAmount: number, salt: Uint8Array): Promise<EncryptedBid> {
  // Generate a fresh AES-256-GCM key
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true, // extractable
    ["encrypt", "decrypt"]
  );

  // Serialize the bid payload
  const payload: BidPayload = {
    bidAmount,
    salt: Array.from(salt),
  };
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));

  // Random 12-byte IV
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // Encrypt
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );

  // Prepend IV so we can decrypt later: [IV (12) | ciphertext]
  const ivPlusCiphertext = new Uint8Array(12 + ciphertext.byteLength);
  ivPlusCiphertext.set(iv, 0);
  ivPlusCiphertext.set(new Uint8Array(ciphertext), 12);

  // Export raw key bytes for storage
  const rawKey = await crypto.subtle.exportKey("raw", key);
  const keyBytes = new Uint8Array(rawKey);

  return { payload: ivPlusCiphertext, keyBytes };
}

/**
 * Decrypt a bid payload fetched from Walrus.
 *
 * `keyBytes` — the raw AES-GCM key bytes saved during the commit step.
 * `data`     — the raw blob bytes from Walrus (IV + ciphertext).
 */
export async function decryptBid(data: Uint8Array, keyBytes: Uint8Array): Promise<BidPayload> {
  // Re-import the key
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as any,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  // Split IV and ciphertext
  const iv = data.slice(0, 12);
  const ciphertext = data.slice(12);

  // Decrypt
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext
  );

  return JSON.parse(new TextDecoder().decode(plaintext)) as BidPayload;
}

// ---------------------------------------------------------------
// Key storage helpers (localStorage)
// ---------------------------------------------------------------

const KEY_STORAGE_PREFIX = "sealedbid:key:";

/** Save key bytes and salt for a commitment object ID */
export function saveKeyLocally(
  commitmentId: string,
  keyBytes: Uint8Array,
  salt: Uint8Array
): void {
  const data = {
    keyBytes: Array.from(keyBytes),
    salt: Array.from(salt),
  };
  localStorage.setItem(KEY_STORAGE_PREFIX + commitmentId, JSON.stringify(data));
}

/** Load key bytes and salt for a commitment object ID */
export function loadKeyLocally(commitmentId: string): {
  keyBytes: Uint8Array;
  salt: Uint8Array;
} | null {
  const raw = localStorage.getItem(KEY_STORAGE_PREFIX + commitmentId);
  if (!raw) return null;
  const data = JSON.parse(raw);
  return {
    keyBytes: new Uint8Array(data.keyBytes),
    salt: new Uint8Array(data.salt),
  };
}

// ---------------------------------------------------------------
// Utility: MIST <-> SUI conversion
// ---------------------------------------------------------------

export const MIST_PER_SUI = BigInt(1_000_000_000);

/**
 * Convert SUI (as a decimal string or number) to MIST using BigInt
 * to avoid floating-point precision errors.
 * e.g. suiToMistBig("0.1") => 100000000n
 */
export function suiToMist(sui: number): number {
  // Multiply by 1e9 using string parsing to avoid float precision loss
  // e.g. 0.1 -> "0.1" -> split on "." -> integer * 1e9 + fractional * 1e(9-decimals)
  const str = sui.toFixed(9); // always 9 decimal places
  const [whole, frac] = str.split(".");
  const mistBig = BigInt(whole) * MIST_PER_SUI + BigInt(frac);
  return Number(mistBig);
}

export function suiToMistBigInt(sui: number): bigint {
  const str = sui.toFixed(9);
  const [whole, frac] = str.split(".");
  return BigInt(whole) * MIST_PER_SUI + BigInt(frac);
}

export function mistToSui(mist: number): string {
  return (mist / Number(MIST_PER_SUI)).toFixed(4);
}
