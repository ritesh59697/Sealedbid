# SealedBid - Trustless Blind Auctions on Sui

<div align="center">

[![Sui Mainnet](https://img.shields.io/badge/Sui-Mainnet-4DA2FF?logo=sui&style=for-the-badge)](https://suiscan.xyz/mainnet/object/0x7c529ea0a4d0c4fab1441b283aa9f61212da172b653f931a8ab273a241f56937)
[![Walrus Storage](https://img.shields.io/badge/Walrus-Decentralized_Storage-3DFFA0?style=for-the-badge)](https://walrus.xyz)
[![Tatum RPC](https://img.shields.io/badge/Tatum-RPC_Gateway-F5C842?style=for-the-badge)](https://tatum.io)
[![Live on Vercel](https://img.shields.io/badge/Live-sealedbid--tatum.vercel.app-white?logo=vercel&style=for-the-badge)](https://sealedbid-tatum.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-gray.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

<br/>

### Submitted to the [Tatum x Walrus Hackathon](https://tatum.io/tatum-x-walrus-hackathon) — May 23 – June 6, 2026

<br/>

**[Live Demo](https://sealedbid-tatum.vercel.app) · [Contract on Sui Explorer](https://suiscan.xyz/mainnet/object/0x7c529ea0a4d0c4fab1441b283aa9f61212da172b653f931a8ab273a241f56937) · [Demo Video](https://youtu.be/_8OZyUK0Txc)**

</div>

---

## The Problem

Traditional auctions are fundamentally broken:

- **Bid sniping** — competitors wait until the last second and win by $1
- **Front-running** — on-chain bids are visible in the mempool before finalization
- **Auctioneer manipulation** — centralized platforms can see and act on hidden bids
- **No audit trail** — you can never verify the auction was run fairly

**SealedBid eliminates all of this** using cryptographic commit-reveal mechanics, client-side encryption, and Walrus decentralized blob storage — with zero trusted third parties.

---

## What is SealedBid?

SealedBid is a **trustless blind auction protocol** on Sui. Bidders encrypt their bids locally, store the ciphertext on Walrus, and post only a cryptographic hash on-chain. After a commit deadline, bids are revealed and verified by the Move smart contract. The highest valid bid wins and the prize transfers automatically — no auctioneer, no manipulation, just math.

```
"Without Walrus, this protocol breaks.
 Without the hash, bids can be faked.
 Without Sui, there's no trustless settlement.
 All three are required. All three are here."
```

---

## Protocol Flow

```
╔══════════════════════════════════════════════════════════════════╗
║                        COMMIT PHASE                             ║
║                                                                  ║
║  Bidder                                                          ║
║    │                                                             ║
║    ├─► AES-256-GCM Encrypt (Bid Amount + Random Salt)           ║
║    │         [runs entirely in browser, key never leaves]        ║
║    │                                                             ║
║    ├─► Upload Ciphertext ──────────────────► Walrus Blob        ║
║    │         [decentralized, censorship-resistant]    │          ║
║    │                                                  │          ║
║    └─► Post keccak256(bid || salt) + Blob ID <─────── │          ║
║              [on-chain commitment, Sui Mainnet]                  ║
╠══════════════════════════════════════════════════════════════════╣
║                        REVEAL PHASE                             ║
║                                                                  ║
║  Bidder submits: plaintext bid amount + original salt            ║
║  Move contract verifies: keccak256(bid || salt) == stored hash   ║
║  Highest verified bid is tracked as the on-chain leader          ║
╠══════════════════════════════════════════════════════════════════╣
║                       SETTLEMENT                                ║
║                                                                  ║
║  Anyone triggers settle() after reveal deadline                  ║
║  Prize auto-transfers to winner via Move                         ║
║  Full audit trail available via Walrus blob IDs forever          ║
╚══════════════════════════════════════════════════════════════════╝
```

---

## Walrus Integration — The Core, Not a Side Feature

> Walrus is the cryptographic foundation of SealedBid. Removing it breaks the protocol entirely.

| Role | How Walrus is Used |
|------|--------------------|
| **Bid Confidentiality** | AES-256-GCM encrypted bid ciphertext is uploaded as a Walrus blob before any on-chain action |
| **Censorship Resistance** | No central party can suppress or delete a submitted bid before the reveal window |
| **Permanent Audit Trail** | Every bid blob persists on Walrus with its Blob ID anchored on-chain — anyone can verify post-settlement |
| **Commit Binding** | The Blob ID is part of the on-chain `Commitment` object — linking the ciphertext to the hash, permanently |
| **Trustless Verification** | Verifiers can independently fetch any blob from Walrus and confirm the ciphertext matches the on-chain commitment |

**Walrus blob lifecycle:**
```
commit_bid()  → blob uploaded (encrypted ciphertext, 30 epochs)
                blob_id stored in Commitment object on Sui

reveal_bid()  → bidder submits plaintext + salt
                Move verifies hash (blob remains as permanent proof)

post-settle   → any party fetches blob from Walrus to audit
                full auction history is immutably verifiable
```

---

## Tatum Integration

All Sui blockchain interactions are routed through Tatum's RPC gateway:

- **Mainnet RPC** — `https://sui-mainnet.gateway.tatum.io` with API key injection on every request
- **Event Indexing** — `queryEvents` for `AuctionCreated` to power the live auction feed
- **Object Reads** — `getObject` / `multiGetObjects` for real-time auction state
- **Owned Object Queries** — `getOwnedObjects` to fetch a user's `Commitment` objects
- **Transaction Submission** — all PTBs signed and broadcast via Tatum endpoint
- **Split-node Architecture** — client reads via Tatum, wallet signing via official RPC to prevent CORS preflight conflicts

---

## Architecture

```
┌─────────────────────────────────────────────────┐
│               Next.js 14 Frontend               │
│   Sui dApp Kit · Walrus JS SDK · Tatum RPC      │
│   Web Crypto API · @noble/hashes · Tailwind     │
└────────────────┬────────────────────────────────┘
                 │
        ┌────────┴─────────┐
        │                  │
   Walrus Network      Sui Blockchain
   (encrypted blobs)   (via Tatum RPC)
   30-epoch storage    sealed_bid.move
```

### Key Files

| File | Purpose |
|------|---------|
| `move/sources/sealed_bid.move` | Core auction contract — commit, reveal, settle, reclaim |
| `frontend/lib/crypto.ts` | AES-256-GCM encryption + keccak256 commitment hash (BCS-aligned) |
| `frontend/lib/walrus.ts` | Walrus blob upload/fetch with testnet/mainnet switching |
| `frontend/lib/tatum.ts` | Tatum RPC client with API key injection + auction data helpers |
| `frontend/lib/transactions.ts` | Move PTB builders for all entry functions |
| `frontend/app/page.tsx` | Live auction feed homepage |
| `frontend/app/create/page.tsx` | Auction creation UI |
| `frontend/app/auction/[id]/page.tsx` | Bid, reveal, settle, and audit dashboard |

---

## Quick Start

### Prerequisites
- Node.js 18+
- [Sui CLI](https://docs.sui.io/build/install)
- Sui Wallet browser extension
- Free [Tatum API Key](https://dashboard.tatum.io)

### 1. Deploy the Move Contract

```bash
cd move

# Build
sui move build

# Deploy to Sui Mainnet
sui client switch --env mainnet
sui client publish --gas-budget 100000000

# Note the PackageID from the output
```

### 2. Configure and Run Frontend

```bash
cd ../frontend
npm install
cp .env.example .env.local
```

```env
NEXT_PUBLIC_TATUM_API_KEY=your_tatum_api_key
NEXT_PUBLIC_TATUM_RPC_URL=https://sui-mainnet.gateway.tatum.io
NEXT_PUBLIC_NETWORK=mainnet
NEXT_PUBLIC_PACKAGE_ID=0xYOUR_PACKAGE_ID
```

```bash
npm run dev
# Open http://localhost:3000
```

---

## Contract Reference

**Deployed Package (Sui Mainnet):**
```
0x7c529ea0a4d0c4fab1441b283aa9f61212da172b653f931a8ab273a241f56937
```

### Entry Functions

| Function | Description |
|----------|-------------|
| `create_auction(title, description, prize, commit_ms, reveal_ms, clock)` | Creates auction, escrows SUI prize in `Balance<SUI>` |
| `commit_bid(auction, hash, blob_id, clock)` | Submits keccak256 commitment + Walrus blob ID |
| `reveal_bid(auction, commitment, amount, salt, clock)` | Verifies hash, tracks highest bid |
| `settle(auction, clock)` | Transfers prize to winner after reveal phase |
| `reclaim_prize(auction, cap, clock)` | Creator reclaims prize if zero reveals |

### Events

| Event | Emitted When |
|-------|-------------|
| `AuctionCreated` | New auction deployed |
| `BidCommitted` | Encrypted bid + Walrus blob ID registered |
| `BidRevealed` | Bid verified against stored hash |
| `AuctionSettled` | Winner determined, prize transferred |

---

## Security Model

| Threat | Protection |
|--------|-----------|
| Bid sniping | Commit deadline — bids submitted after cutoff are rejected |
| Front-running | Bids are encrypted ciphertext; plaintext never hits the network |
| Fake reveals | keccak256 hash binding — cannot reveal a different amount than committed |
| Reveal griefing | Non-revealing bidders are excluded from winner selection |
| Prize theft | Prize held in Move `Balance<SUI>` — only releasable via `settle()` |
| Auctioneer cheating | No auctioneer role exists — protocol is fully autonomous |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Blockchain | Sui (Move 2024) — Mainnet |
| RPC Gateway | Tatum Sui Mainnet Endpoint |
| Blob Storage | Walrus Decentralized Storage |
| Frontend | Next.js 14, React 18, TypeScript |
| Wallet | Sui dApp Kit |
| Encryption | Web Crypto API (AES-256-GCM) |
| Hashing | `@noble/hashes` — keccak256 |
| Styling | Tailwind CSS + CSS custom properties |
| Deployment | Vercel |

---

## Live Links

| Resource | Link |
|----------|------|
| Live App | [sealedbid-tatum.vercel.app](https://sealedbid-tatum.vercel.app) |
| Contract | [Sui Explorer](https://suiscan.xyz/mainnet/object/0x7c529ea0a4d0c4fab1441b283aa9f61212da172b653f931a8ab273a241f56937) |
| GitHub | [github.com/ritesh59697/Sealedbid](https://github.com/ritesh59697/Sealedbid) |
| Demo Video | [Watch on YouTube](https://youtu.be/_8OZyUK0Txc) |

---

## License

MIT — free to fork, modify, and build upon.

---

<div align="center">

Built for the **Tatum x Walrus Hackathon 2026**

</div>
