"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Nav from "@/components/Nav";
import AuctionCard, { AuctionData } from "@/components/AuctionCard";
import { fetchAllAuctions } from "@/lib/tatum";
import { ParallaxHeroImages } from "@/components/ui/parallax-hero-images";
import { BorderBeam } from "@/components/ui/border-beam";
import { SparklesText } from "@/components/ui/sparkles-text";

const heroImages = [
  "https://images.unsplash.com/photo-1518156677180-95a2893f3e9f?auto=format&fit=crop&w=600&q=80", // Sui Deep Waves (Top-Left)
  "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=600&q=80", // Cryptographic Code Matrix (Top-Right)
  "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=600&q=80", // Decentralized Node Net (Mid-Left)
  "https://images.unsplash.com/photo-1639322537228-f710d846310a?auto=format&fit=crop&w=600&q=80", // Reliable Cryptography Blockchain Block (Mid-Right)
  "/walrus-logo.svg", // Official Walrus Mascot SVG (Loaded Locally!) (Bottom-Left)
  "https://raw.githubusercontent.com/madenix/Crypto-logo-cdn/main/Logos/SUI.svg", // Official Sui Vector Logo SVG (Bottom-Right)
];

export default function HomePage() {
  const [auctions, setAuctions] = useState<AuctionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    fetchAllAuctions()
      .then((data) => setAuctions(data as AuctionData[]))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <Nav />
      <main className="page">
        {/* Hero */}
        <div className="relative overflow-hidden w-full min-h-[500px] flex flex-col justify-center items-center text-center border border-border/40 rounded-lg p-8 sm:p-12 mb-12 bg-surface/20 backdrop-blur-[2px] shadow-2xl">
          <ParallaxHeroImages images={heroImages} className="hidden md:block" />
          <BorderBeam />

          <div className="relative z-10 max-w-2xl px-4 flex flex-col items-center">
            <div
              style={{
                fontSize: 11,
                letterSpacing: "0.25em",
                textTransform: "uppercase",
                color: "var(--accent)",
                fontFamily: "var(--font-mono)",
                marginBottom: 16,
                fontWeight: 700,
              }}
            >
              Commit ─── Reveal ─── Settle
            </div>
            <h1
              style={{
                fontFamily: "var(--font-display)",
                fontSize: "clamp(36px, 5vw, 60px)",
                fontWeight: 900,
                lineHeight: 1.1,
                letterSpacing: "-0.04em",
                marginBottom: 20,
              }}
            >
              Trustless <SparklesText text="Blind Auctions" className="text-[var(--accent)] font-extrabold" /><br />
              on Sui.
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 15, lineHeight: 1.8, marginBottom: 32, maxWidth: 540 }}>
              Encrypted bids stored on{" "}
              <span style={{ color: "var(--green)" }}>Walrus</span> decentralized storage.
              Commitments verified on-chain. No auctioneer. No trust required.
            </p>

            <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap" }}>
              <Link href="/create">
                <button className="btn btn-primary" style={{ padding: "14px 28px", fontSize: 13 }}>
                  <span>⌘</span> Create Auction
                </button>
              </Link>
              <a
                href="https://github.com/ritesh59697/Sealedbid"
                target="_blank"
                rel="noopener noreferrer"
              >
                <button className="btn btn-outline" style={{ padding: "14px 28px", fontSize: 13 }}>
                  ↗ GitHub
                </button>
              </a>
            </div>
          </div>
        </div>

        {/* How it works */}
        <div
          className="how-it-works-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 1,
            background: "var(--border)",
            border: "1px solid var(--border)",
            marginBottom: 48,
            borderRadius: 2,
            overflow: "hidden",
          }}
        >
          {[
            {
              step: "01",
              title: "Commit",
              desc: "Encrypt your bid with AES-GCM. Upload ciphertext to Walrus. Submit hash + blob ID on-chain.",
              color: "var(--accent)",
            },
            {
              step: "02",
              title: "Reveal",
              desc: "After commit phase ends, submit your plaintext bid + salt. Move contract verifies the hash.",
              color: "var(--green)",
            },
            {
              step: "03",
              title: "Settle",
              desc: "Highest verified bid wins. Prize auto-transfers on-chain. Every bid is auditable via Walrus.",
              color: "var(--text-secondary)",
            },
          ].map((item) => (
            <div
              key={item.step}
              style={{
                background: "var(--surface)",
                padding: "24px 20px",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  color: item.color,
                  letterSpacing: "0.15em",
                  marginBottom: 8,
                }}
              >
                {item.step}
              </div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 18,
                  fontWeight: 700,
                  marginBottom: 8,
                  color: "var(--text-primary)",
                }}
              >
                {item.title}
              </div>
              <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Auction list */}
        <div style={{ marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            Live Auctions
          </h2>
          {!loading && (
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {auctions.length} auction{auctions.length !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {loading && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 180, borderRadius: 2 }} />
            ))}
          </div>
        )}

        {error && (
          <div className="card red">
            <p style={{ color: "var(--red)", fontSize: 13 }}>
              Failed to load auctions: {error}
            </p>
          </div>
        )}

        {!loading && !error && auctions.length === 0 && (
          <div className="card" style={{ textAlign: "center", padding: "64px 24px" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>⌘</div>
            <p style={{ color: "var(--text-secondary)", marginBottom: 20 }}>
              No auctions yet. Be the first to create one.
            </p>
            <Link href="/create">
              <button className="btn btn-primary btn-sm">Create Auction</button>
            </Link>
          </div>
        )}

        {!loading && !error && auctions.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {auctions.map((auction) => (
              <div key={auction.id} className="fade-in">
                <AuctionCard auction={auction} />
              </div>
            ))}
          </div>
        )}

        {/* FAQ Section */}
        <div id="faq" style={{ marginTop: 64, marginBottom: 48 }}>
          <div style={{ textAlign: "center", marginBottom: 32 }}>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 28,
                fontWeight: 700,
                letterSpacing: "-0.03em",
                color: "var(--text-primary)",
                marginBottom: 12,
              }}
            >
              Frequently Asked Questions
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, maxWidth: 500, margin: "0 auto" }}>
              New to decentralized blind auctions? Here is everything you need to know about the cryptography, storage, and rules of SealedBid.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 800, margin: "0 auto" }}>
            {[
              {
                q: "What is a \"Sealed-Bid\" Auction?",
                a: "Unlike standard open auctions (where bidders see everyone else's bids and bid higher step-by-step), in a sealed-bid auction, every bidder submits their bid in secret. Nobody knows what others are bidding until the bidding phase ends, preventing bid-sniping or psychological manipulation."
              },
              {
                q: "How does this trustless system work without an auctioneer?",
                a: "Traditionally, a trusted third-party auctioneer collects the secret bids and opens them. SealedBid replaces this third party with cryptography and Sui smart contracts using a two-phase workflow:\n\n1. Commit Phase: You encrypt your bid locally in your browser with AES-GCM and store it on Walrus decentralized storage. You only submit a lightweight cryptographic hash of your bid to the Sui blockchain.\n\n2. Reveal Phase: You submit your decryption key. The Sui smart contract automatically verifies that the revealed bid matches your original on-chain commitment hash."
              },
              {
                q: "What is \"Walrus\" and why is it used?",
                a: "Walrus is a decentralized blob storage network designed by Mysten Labs. Instead of storing large encrypted files directly on the Sui blockchain (which would be extremely expensive in gas fees), SealedBid stores the encrypted bids safely and cheaply on Walrus. Only the small, lightweight cryptographic hashes are stored on-chain!"
              },
              {
                q: "What happens if I commit a bid but forget to reveal it?",
                a: "If a bidder fails to reveal their bid during the designated \"Reveal Phase,\" their bid cannot be opened or verified by the smart contract. Their bid will be disqualified, and their committed funds are safely refunded once the auction settles."
              },
              {
                q: "How is the winner selected, and is it secure?",
                a: "The winner is selected automatically on-chain by the Sui Move smart contract. It compares all successfully revealed bids and awards the auction to the highest bidder. Because the math and verification happen entirely in the immutable Sui blockchain, the process is completely secure, transparent, and immune to tampering."
              },
              {
                q: "Can the creator of the auction steal my funds or see my bids?",
                a: "No. The auction creator has no special power. They cannot see your bids because they are fully encrypted with AES-GCM before leaving your browser. They cannot steal your funds because all bidding stakes are held securely in the escrow of the smart contract and only disbursed to the verified winner and refunded bidders."
              }
            ].map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  style={{
                    background: "var(--surface)",
                    border: "1px solid " + (isOpen ? "var(--accent)" : "var(--border)"),
                    borderRadius: 6,
                    padding: "16px 20px",
                    cursor: "pointer",
                    transition: "all 0.2s ease-in-out",
                    boxShadow: isOpen ? "0 4px 12px rgba(234,179,8,0.04)" : "none",
                  }}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: 15,
                        fontWeight: 600,
                        color: isOpen ? "var(--text-primary)" : "var(--text-primary)",
                      }}
                    >
                      {faq.q}
                    </span>
                    <span
                      style={{
                        fontSize: 16,
                        color: isOpen ? "var(--accent)" : "var(--text-muted)",
                        transform: isOpen ? "rotate(45deg)" : "none",
                        transition: "transform 0.2s ease",
                      }}
                    >
                      +
                    </span>
                  </div>
                  {isOpen && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: "1px solid var(--border)",
                        fontSize: 13,
                        color: "var(--text-secondary)",
                        lineHeight: 1.6,
                        whiteSpace: "pre-line",
                      }}
                    >
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </>
  );
}
