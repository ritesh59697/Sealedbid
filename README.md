# SealedBid 🔒

**Trustless blind auctions on Sui — encrypted bids on Walrus, verified on-chain.**

Built for the [Tatum x Walrus Hackathon](https://tatum.io/tatum-x-walrus-hackathon) (May 23 – June 6, 2026).

---

## How It Works

SealedBid implements a cryptographic **commit-reveal auction** protocol:

```
COMMIT PHASE
  bidder → AES-GCM encrypt(bid, salt)
         → upload ciphertext blob to Walrus
         → post keccak256(bid || salt) + blob_id on-chain

REVEAL PHASE
  bidder → submit plaintext bid + salt to contract
         → Move verifies: keccak256(bid || salt) == stored hash
         → highest bid tracked on-chain

SETTLE
  anyone → call settle() after reveal phase ends
         → prize auto-transfers to winner
```

No trusted auctioneer. No MEV. Every bid is permanently auditable via its Walrus blob ID.

---

## Architecture

```
┌─────────────────────────────────────┐
│          Next.js Frontend           │
│  Sui dApp Kit · Walrus JS · Tatum   │
└──────────────┬──────────────────────┘
               │
       ┌───────┴────────┐
       │                │
  Walrus Blobs     Sui Mainnet
  (encrypted bids)  (via Tatum RPC)
                   sealed_bid.move
```

### Key Files

| File | Purpose |
|------|---------|
| `move/sources/sealed_bid.move` | Core auction contract — commit, reveal, settle |
| `frontend/lib/crypto.ts` | AES-GCM encryption + keccak256 commitment hash |
| `frontend/lib/walrus.ts` | Walrus blob upload/fetch |
| `frontend/lib/tatum.ts` | Tatum Sui RPC client + data helpers |
| `frontend/lib/transactions.ts` | Move PTB builders for every entry function |
| `frontend/app/page.tsx` | Auction list homepage |
| `frontend/app/create/page.tsx` | Create auction UI |
| `frontend/app/auction/[id]/page.tsx` | Bid, reveal, settle UI |

---

## Quick Start

### Prerequisites

- Node.js 18+
- [Sui CLI](https://docs.sui.io/build/install) — `npm install -g @mysten/sui`
- A Sui wallet (Sui Wallet browser extension)
- [Tatum API key](https://dashboard.tatum.io) — free tier works

### 1. Deploy the Move Contract

```bash
cd move

# Build
sui move build

# Deploy to testnet
sui client switch --env testnet
sui client publish --gas-budget 50000000

# Note the "Package ID" from the output — you'll need it in .env.local
```

For mainnet:
```bash
sui client switch --env mainnet
sui client publish --gas-budget 100000000
```

### 2. Set Up Frontend

```bash
cd frontend

# Install dependencies
npm install

# Copy and fill in environment variables
cp .env.example .env.local
# Edit .env.local:
#   NEXT_PUBLIC_TATUM_API_KEY=your_key
#   NEXT_PUBLIC_PACKAGE_ID=0x_your_package_id
#   NEXT_PUBLIC_NETWORK=testnet  (or mainnet)

# Run dev server
npm run dev
```

Open http://localhost:3000

---

## Walrus Integration (Deep Dive)

Walrus is not a side feature — it's the cryptographic foundation of SealedBid:

1. **Encrypted bid storage** — Each bid is AES-256-GCM encrypted client-side and uploaded to Walrus as a blob. The blob ID is the on-chain reference.

2. **Censorship resistance** — Because bids live on Walrus (decentralized), no party can suppress or delete a committed bid before reveal.

3. **Permanent audit trail** — Every bid blob remains on Walrus for the storage duration. Anyone can fetch and verify the ciphertext matches the on-chain commitment hash.

4. **Verifiable reveals** — During reveal, the on-chain Move contract recomputes `keccak256(bid || salt)` and verifies it against the stored hash — the Walrus blob proves the ciphertext existed at commit time.

### Walrus Blob Lifecycle

```
commit_bid()  →  blob uploaded to Walrus (encrypted)
                 blob_id stored in Commitment object

reveal_bid()  →  bidder submits plaintext + salt
                 Move verifies hash (blob remains on Walrus as proof)

post-settle   →  anyone can fetch blob from Walrus to audit
                 the full auction history is permanently verifiable
```

---

## Tatum Integration

All Sui blockchain interactions go through Tatum's RPC:

- **Mainnet RPC**: `https://sui-mainnet.gateway.tatum.io`
- **Event queries**: `suiClient.queryEvents` to find all `AuctionCreated` events
- **Object fetching**: `suiClient.getObject` / `multiGetObjects` for auction state
- **Transaction submission**: All PTBs signed and submitted via Tatum endpoint
- **Owned objects**: `suiClient.getOwnedObjects` to find a user's Commitment objects

The Tatum client is configured in `lib/tatum.ts` with the API key injected on every fetch call.

---

## Contract Reference

### Entry Functions

| Function | Description |
|----------|-------------|
| `create_auction(title, description, prize, commit_ms, reveal_ms, clock)` | Create a new auction with SUI prize |
| `commit_bid(auction, hash, blob_id, clock)` | Submit encrypted bid commitment |
| `reveal_bid(auction, commitment, amount, salt, clock)` | Reveal plaintext bid for verification |
| `settle(auction, clock)` | Settle auction and transfer prize to winner |
| `reclaim_prize(auction, cap, clock)` | Creator reclaims prize if no participants |

### Events

| Event | Fields |
|-------|--------|
| `AuctionCreated` | auction_id, creator, title, prize_amount, commit_end_ms, reveal_end_ms |
| `BidCommitted` | auction_id, bidder, commitment_id, blob_id |
| `BidRevealed` | auction_id, bidder, amount |
| `AuctionSettled` | auction_id, winner, winning_bid, prize_amount |

---

## Security Notes

- **Bid privacy**: Bids are AES-256-GCM encrypted with a per-bid key. Only the bidder holds the decryption key (stored in localStorage during the hackathon demo).
- **Commitment binding**: `keccak256(bid_bytes || salt)` binds the bid to the commitment — a bidder cannot change their bid between commit and reveal.
- **Griefing protection**: Bidders who don't reveal during the reveal window simply don't participate — their commitments are ignored during settlement.
- **Prize security**: The prize is held in the `Auction` object's `Balance<SUI>` — Move's ownership model ensures it can only be released by `settle()`.

---

## Demo Script (2-min version)

1. **Create** — Show creating an auction with 5-min commit + reveal phases
2. **Commit** — Connect wallet, enter a bid → watch it encrypt → Walrus upload → on-chain hash
3. **Reveal** — Phase flips to reveal → submit plaintext → Move verifies hash
4. **Settle** — Call settle → prize transfers to winner → show the full Walrus blob audit

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Blockchain | Sui (Move) |
| RPC | Tatum Sui Mainnet/Testnet |
| Blob Storage | Walrus |
| Frontend | Next.js 14, React 18 |
| Wallet | Sui dApp Kit |
| Crypto | Web Crypto API (AES-GCM) + @noble/hashes (keccak256) |
| Styling | Tailwind CSS + CSS variables |

---

## License

MIT
