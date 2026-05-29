/**
 * Transaction builders for sealed_bid::auction Move module.
 *
 * Each function returns a Transaction (PTB) ready to be signed
 * and executed via the Sui wallet.
 */

import { Transaction } from "@mysten/sui/transactions";
import { PACKAGE_ID } from "./tatum";

// Clock object ID is always this on Sui
const CLOCK_ID = "0x6";

// ---------------------------------------------------------------
// Create Auction
// ---------------------------------------------------------------

export interface CreateAuctionArgs {
  title: string;
  description: string;
  /** Prize amount in MIST */
  prizeAmountMist: bigint;
  /** Commit phase duration in milliseconds */
  commitDurationMs: number;
  /** Reveal phase duration in milliseconds */
  revealDurationMs: number;
}

export function buildCreateAuctionTx(args: CreateAuctionArgs): Transaction {
  const tx = new Transaction();

  // Split the prize from gas coin
  const [prizeCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(args.prizeAmountMist.toString())]);

  tx.moveCall({
    target: `${PACKAGE_ID}::auction::create_auction`,
    arguments: [
      tx.pure.vector("u8", new TextEncoder().encode(args.title)),
      tx.pure.vector("u8", new TextEncoder().encode(args.description)),
      prizeCoin,
      tx.pure.u64(args.commitDurationMs),
      tx.pure.u64(args.revealDurationMs),
      tx.object(CLOCK_ID),
    ],
  });

  return tx;
}

// ---------------------------------------------------------------
// Commit Bid
// ---------------------------------------------------------------

export interface CommitBidArgs {
  auctionId: string;
  /** keccak256(le_bytes_u64(bidAmount) || salt) */
  commitmentHash: Uint8Array;
  /** Walrus blob ID as UTF-8 bytes */
  blobId: string;
}

export function buildCommitBidTx(args: CommitBidArgs): Transaction {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::auction::commit_bid`,
    arguments: [
      tx.object(args.auctionId),
      tx.pure.vector("u8", Array.from(args.commitmentHash)),
      tx.pure.vector("u8", new TextEncoder().encode(args.blobId)),
      tx.object(CLOCK_ID),
    ],
  });

  return tx;
}

// ---------------------------------------------------------------
// Reveal Bid
// ---------------------------------------------------------------

export interface RevealBidArgs {
  auctionId: string;
  /** Object ID of the Commitment owned by the sender */
  commitmentId: string;
  /** Plaintext bid amount in MIST */
  bidAmountMist: bigint;
  /** Original 32-byte salt used during commit */
  salt: Uint8Array;
}

export function buildRevealBidTx(args: RevealBidArgs): Transaction {
  const tx = new Transaction();

  // Split SUI from gas to lock in the escrow contract
  const [paymentCoin] = tx.splitCoins(tx.gas, [tx.pure.u64(args.bidAmountMist.toString())]);

  tx.moveCall({
    target: `${PACKAGE_ID}::auction::reveal_bid`,
    arguments: [
      tx.object(args.auctionId),
      tx.object(args.commitmentId),
      tx.pure.u64(args.bidAmountMist.toString()),
      tx.pure.vector("u8", Array.from(args.salt)),
      paymentCoin,
      tx.object(CLOCK_ID),
    ],
  });

  return tx;
}

// ---------------------------------------------------------------
// Settle Auction
// ---------------------------------------------------------------

export function buildSettleTx(auctionId: string): Transaction {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::auction::settle`,
    arguments: [
      tx.object(auctionId),
      tx.object(CLOCK_ID),
    ],
  });

  return tx;
}

// ---------------------------------------------------------------
// Reclaim Prize (creator only)
// ---------------------------------------------------------------

export function buildReclaimTx(auctionId: string, adminCapId: string): Transaction {
  const tx = new Transaction();

  tx.moveCall({
    target: `${PACKAGE_ID}::auction::reclaim_prize`,
    arguments: [
      tx.object(auctionId),
      tx.object(adminCapId),
      tx.object(CLOCK_ID),
    ],
  });

  return tx;
}
