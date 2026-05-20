"use client";

import Link from "next/link";
import Countdown from "./Countdown";
import { mistToSui } from "@/lib/crypto";

export interface AuctionData {
  id: string;
  title: string;
  description: string;
  prize: { value: string } | string;
  commit_end_ms: string;
  reveal_end_ms: string;
  settled: boolean;
  winner: { fields?: { vec: string[] } } | null;
  winning_bid: string;
  total_commitments: string;
  total_reveals: string;
  creator: string;
}

function getPhase(auction: AuctionData): "commit" | "reveal" | "ended" | "settled" {
  if (auction.settled) return "settled";
  const now = Date.now();
  const commitEnd = Number(auction.commit_end_ms);
  const revealEnd = Number(auction.reveal_end_ms);
  if (now < commitEnd) return "commit";
  if (now < revealEnd) return "reveal";
  return "ended";
}

function getPrize(auction: AuctionData): number {
  const raw = typeof auction.prize === "string" ? auction.prize : auction.prize?.value ?? "0";
  return Number(raw);
}

export default function AuctionCard({ auction }: { auction: AuctionData }) {
  const phase = getPhase(auction);
  const prize = getPrize(auction);
  const commitEnd = Number(auction.commit_end_ms);
  const revealEnd = Number(auction.reveal_end_ms);

  const phaseBadge = {
    commit:  { cls: "badge-commit",  label: "Commit Phase",  dot: "dot-commit"  },
    reveal:  { cls: "badge-reveal",  label: "Reveal Phase",  dot: "dot-reveal"  },
    ended:   { cls: "badge-ended",   label: "Ended",         dot: "dot-ended"   },
    settled: { cls: "badge-settled", label: "Settled",       dot: "dot-settled" },
  }[phase];

  return (
    <Link href={`/auction/${auction.id}`} style={{ textDecoration: "none" }}>
      <div
        className={`card ${phase === "commit" ? "accent" : phase === "reveal" ? "green" : ""}`}
        style={{
          cursor: "pointer",
          transition: "border-color 0.2s, transform 0.15s",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.borderColor = "var(--border-bright)";
          (e.currentTarget as HTMLElement).style.transform = "translateY(-2px)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.borderColor = "var(--border)";
          (e.currentTarget as HTMLElement).style.transform = "translateY(0)";
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
          <span className={`badge ${phaseBadge.cls}`}>
            <span className={`dot ${phaseBadge.dot}`} />
            {phaseBadge.label}
          </span>
          <span
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 22,
              fontWeight: 800,
              color: "var(--accent)",
            }}
          >
            {mistToSui(prize)} SUI
          </span>
        </div>

        {/* Title */}
        <h3
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 20,
            fontWeight: 700,
            color: "var(--text-primary)",
            marginBottom: 6,
          }}
        >
          {auction.title}
        </h3>

        <p
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            marginBottom: 16,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {auction.description}
        </p>

        <hr className="divider" />

        {/* Stats row */}
        <div style={{ display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
          <Stat label="Commitments" value={auction.total_commitments} />
          <Stat label="Reveals" value={auction.total_reveals} />

          {phase === "commit" && (
            <div style={{ marginLeft: "auto" }}>
              <Countdown targetMs={commitEnd} label="Commit closes" />
            </div>
          )}
          {phase === "reveal" && (
            <div style={{ marginLeft: "auto" }}>
              <Countdown targetMs={revealEnd} label="Reveal closes" />
            </div>
          )}
          {phase === "settled" && auction.winning_bid !== "0" && (
            <div style={{ marginLeft: "auto" }}>
              <span className="label">Winning Bid</span>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700, color: "var(--green)" }}>
                {mistToSui(Number(auction.winning_bid))} SUI
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <span className="label">{label}</span>
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontSize: 20,
          fontWeight: 700,
          color: "var(--text-primary)",
        }}
      >
        {value}
      </span>
    </div>
  );
}
