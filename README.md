# 🔒 SealedBid — Trustless Blind Auctions on Sui

[![Sui Mainnet](https://img.shields.io/badge/Sui-Mainnet-blue?logo=sui&style=flat-square)](https://suiscan.xyz/mainnet/home)
[![Walrus Storage](https://img.shields.io/badge/Storage-Walrus-lightgreen?logo=cloud&style=flat-square)](https://walrus.xyz)
[![Tatum RPC](https://img.shields.io/badge/RPC-Tatum-yellow?style=flat-square)](https://tatum.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-gray.svg?style=flat-square)](https://opensource.org/licenses/MIT)

**A decentralized commit-reveal blind auction protocol powered by Sui smart contracts, client-side AES-GCM encryption, and decentralized Walrus blob storage.**

Built for the **[Tatum x Walrus Hackathon](https://tatum.io/tatum-x-walrus-hackathon)** (May 23 – June 6, 2026).

* **Live Contract (Sui Mainnet)**: [`0x7c529ea0a4d0c4fab1441b283aa9f61212da172b653f931a8ab273a241f56937`](https://suiscan.xyz/mainnet/object/0x7c529ea0a4d0c4fab1441b283aa9f61212da172b653f931a8ab273a241f56937)
* **Upgrade Cap ID**: `0xaf545e30e75cc0262ca0f06da5c5b0685c63b282600c0e8c04566864ed8c414b`

---

## 💡 How It Works

SealedBid implements a cryptographic **commit-reveal auction** protocol to prevent front-running, bid-sniping, and MEV:

```
COMMIT PHASE (Bids are Hidden)
  Bidder ──> AES-256-GCM Encrypt(Bid Amount, Salt) 
         ──> Upload Ciphertext to Walrus (Decentralized Storage)
         ──> Register Keccak-256(Bid Amount || Salt) + Walrus Blob ID On-Chain on Sui

REVEAL PHASE (Bids are Verified)
  Bidder ──> Submits Plaintext Bid Amount + Salt to Sui Smart Contract
         ──> Move Smart Contract verifies: Keccak-256(Bid Amount || Salt) == Stored Hash
         ──> Highest verified bid is tracked on-chain as the current leader

SETTLEMENT (Winner Takes All)
  Anyone ──> Triggers Settle() once the Reveal Phase ends
         ──> Smart contract automatically transfers the SUI prize pool to the winner
         ──> Losers reclaim their locked bid deposits
```

No trusted third parties. No central databases. The complete history is permanently verifiable and auditable via decentralized ledger events and Walrus storage.

---

## 🎨 Premium Features & UX Polish

SealedBid goes beyond typical minimal dApp prototypes by incorporating high-end web styling and game-like audio feedback:

* **Central Audio Engine ([audio.ts](frontend/lib/audio.ts))**:
  * **Triumphant Success Fanfare**: Synthesizes a beautiful major-9th chord pad sweep (C3, G3, C4, E4) combined with a rapid ascending arpeggio sweep (C4 up to G5) using blended triangle and sine waves with exponential envelope decay.
  * **Tactile Click Tick**: Plays a short, high-frequency subtle chirp when toggling the music player or switching dark/light modes.
  * **Warning Failure Sweep**: Plays a low, descending warning sweep (A3 down to D3) using a triangle wave when transactions fail or are rejected.
* **Procedural Ambient Soundtrack ([ambientMusic.ts](frontend/lib/ambientMusic.ts))**:
  * Synthesizes a continuous, mellow cyber-synthwave/lo-fi ambient soundtrack on the fly.
  * Weaves slow, swelling backing chords with randomized pentatonic melody swells through a feedback delay line to create depth and width.
  * Saves volume preferences and active playback state directly in `localStorage` to persist across reloads.
* **Interactive Navbar Controls ([Nav.tsx](frontend/components/Nav.tsx))**:
  * Includes a **Speaker Toggle Button** with a volume range slider and an animated **Bouncing Wave Visualizer** next to the dark/light mode toggle.
* **Beginner-Friendly Commit Flow**:
  * Replaces raw text inputs on transaction success with a gorgeous confirmatory summary view showing the bid amount and a checklist of completed cryptographic tasks (encryption, decentralized storage, on-chain registry).
  * Includes a `"💡 What happens next?"` explanation box to guide users on the commit-reveal flow, letting them know when to return.

---

## 🏗️ Architecture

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
| :--- | :--- |
| [`move/sources/sealed_bid.move`](move/sources/sealed_bid.move) | Core Move smart contract: handles create, commit, reveal, and settle |
| [`frontend/lib/audio.ts`](frontend/lib/audio.ts) | Custom Web Audio API synthesizer engine |
| [`frontend/lib/ambientMusic.ts`](frontend/lib/ambientMusic.ts) | Procedural ambient synthesizer loop generator |
| [`frontend/lib/crypto.ts`](frontend/lib/crypto.ts) | AES-256-GCM encryption and Keccak-256 commitment hashing |
| [`frontend/lib/walrus.ts`](frontend/lib/walrus.ts) | Walrus decentralized storage connector |
| [`frontend/lib/tatum.ts`](frontend/lib/tatum.ts) | Tatum API gateway client for optimized Sui RPC queries |
| [`frontend/lib/transactions.ts`](frontend/lib/transactions.ts) | Programmable Transaction Blocks (PTB) builders |
| [`frontend/app/auction/[id]/page.tsx`](frontend/app/auction/[id]/page.tsx) | Interactive commit, reveal, and settle dashboard |

---

## ⚡ Quick Start

### Prerequisites
- Node.js 18+
- [Sui CLI](https://docs.sui.io/build/install) (configured to Mainnet or Testnet)
- A Sui Wallet browser extension with gas funds
- A free [Tatum API Key](https://dashboard.tatum.io)

### 1. Compile & Publish the Contract (Move)
```bash
cd move

# Build the Move modules
sui move build

# Publish to Sui Mainnet (requires real SUI for gas)
sui client publish --gas-budget 50000000
```
*(Note: To republish a fresh copy and clean the history, delete or rename `move/Published.toml` and run the publish command again).*

### 2. Launch the Frontend
```bash
cd ../frontend

# Install dependencies
npm install

# Copy configuration
cp .env.example .env.local
```
Edit your `.env.local` to include your new Package ID and API keys:
```env
NEXT_PUBLIC_TATUM_API_KEY=your-tatum-api-key-here
NEXT_PUBLIC_TATUM_RPC_URL=https://sui-mainnet.gateway.tatum.io
NEXT_PUBLIC_NETWORK=mainnet
NEXT_PUBLIC_PACKAGE_ID=0xYOUR_NEW_PACKAGE_ID
```
Launch the development server:
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser.

---

## 🐋 Walrus Integration Details

Walrus is the cryptographic ledger for bid confidentiality:
1. **Encrypted Storage**: Each bid amount is AES-256-GCM encrypted in the user's browser before leaving the client. The raw amount never touches a network plain.
2. **Censorship Resistance**: The encrypted ciphertext is stored on Walrus's decentralized storage network. No auctioneer, creator, or network provider can inspect, suppress, or modify the bid payload before the reveal phase.
3. **Audit Trail**: The unique **Blob ID** returned by Walrus is posted on-chain during the commit phase. Anyone can inspect this ID, fetch the raw ciphertext, and audit the cryptographic trail after settlement.

---

## ⚙️ Tatum Integration Details

All Sui node communications are routed and optimized via Tatum's RPC gateway:
* **Custom Transport**: Uses a custom fetch layer in `lib/tatum.ts` to query Tatum endpoints while stripping client tracking headers to prevent preflight CORS blocks.
* **Event Queries**: Queries `suiClient.queryEvents` to fetch and parse the `AuctionCreated` indices.
* **Sui Object Management**: Reads and monitors individual auction and user `Commitment` objects on-chain.
* **Reliability**: Resolves wallet extension preflight conflicts by using a split-node architecture, routing client-side reads through Tatum and wallet actions through official public RPC nodes.

---

## 📝 Contract Reference

### Entry Functions
* `create_auction(title, description, prize, commit_ms, reveal_ms, clock)`: Creates an auction and escrows the SUI prize.
* `commit_bid(auction, hash, blob_id, clock)`: Commits the encrypted bid hash and Walrus blob ID.
* `reveal_bid(auction, commitment, amount, salt, clock)`: Submits the bid amount and salt. The contract verifies the hash matches and logs the bid.
* `settle(auction, clock)`: Transacts the escrowed SUI prize to the highest verified bidder.
* `reclaim_prize(auction, cap, clock)`: Allows the creator to reclaim the prize if no active reveals occurred.

### Events
* `AuctionCreated`: Emitted on new auction creations.
* `BidCommitted`: Emitted when an encrypted bid hash and Walrus blob ID are submitted.
* `BidRevealed`: Emitted on successful verification of a bid.
* `AuctionSettled`: Emitted with details of the winner, winning bid amount, and payout.

---

## 📜 License

MIT License. Free to modify and distribute.
