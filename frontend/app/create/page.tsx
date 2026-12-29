"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Nav from "@/components/Nav";
import { useSignAndExecuteTransaction, useCurrentAccount } from "@mysten/dapp-kit";
import { executeSigned } from "@/lib/sui";
import { buildCreateAuctionTx } from "@/lib/transactions";
import { suiToMist } from "@/lib/crypto";
import confetti from "canvas-confetti";
import { webAudioSynth } from "@/lib/audio";

const MINUTE = 60_000;
const HOUR   = 60 * MINUTE;

const DURATION_OPTIONS = [
  { label: "5 min  (demo)",  ms: 5  * MINUTE },
  { label: "15 min",         ms: 15 * MINUTE },
  { label: "1 hour",         ms: 1  * HOUR   },
  { label: "6 hours",        ms: 6  * HOUR   },
  { label: "24 hours",       ms: 24 * HOUR   },
];

export default function CreatePage() {
  const router  = useRouter();
  const account = useCurrentAccount();
  const { mutate: signAndExecute, isPending } = useSignAndExecuteTransaction({ execute: executeSigned });

  const [title,       setTitle]       = useState("");
  const [description, setDescription] = useState("");
  const [prizeSui,    setPrizeSui]    = useState("");
  const [commitDur,   setCommitDur]   = useState(DURATION_OPTIONS[0].ms);
  const [revealDur,   setRevealDur]   = useState(DURATION_OPTIONS[0].ms);
  const [txHash,      setTxHash]      = useState<string | null>(null);
  const [error,       setError]       = useState<string | null>(null);
  const [descriptionSaved, setDescriptionSaved] = useState(false);

  const canSubmit = title.trim() && Number(prizeSui) > 0 && account && !isPending;

  async function handleCreate() {
    if (!canSubmit) return;
    setError(null);

    const tx = buildCreateAuctionTx({
      title:             title.trim(),
      description:       description.trim(),
      prizeAmountMist:   BigInt(suiToMist(Number(prizeSui))),
      commitDurationMs:  commitDur,
      revealDurationMs:  revealDur,
    });

    const triggerSuccessConfetti = () => {
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.6 }
      });
      confetti({
        particleCount: 50,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.8 }
      });
      confetti({
        particleCount: 50,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.8 }
      });
      try {
        webAudioSynth.playSuccessChime();
      } catch (e) {
        console.warn("Failed to play success sound:", e);
      }
    };

    signAndExecute(
      { transaction: tx as any },
      {
        onSuccess: (result) => {
          triggerSuccessConfetti();
          setTxHash(result.digest);
          setTimeout(() => router.push("/"), 3000);
        },
        onError: (e) => {
          webAudioSynth.playFailureChime();
          setError(e.message);
        },
      }
    );
  }

  return (
    <>
      <Nav />
      <main className="page" style={{ maxWidth: 680 }}>
        <div style={{ marginBottom: 32 }}>
          <span className="label" style={{ marginBottom: 8 }}>New Auction</span>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 36,
              fontWeight: 800,
              letterSpacing: "-0.04em",
            }}
          >
            Create Sealed Auction
          </h1>
        </div>

        {!account && (
          <div className="info-box" style={{ marginBottom: 24 }}>
            Connect your Sui wallet to create an auction.
          </div>
        )}

        {txHash ? (
          <div className="card green" style={{ textAlign: "center", padding: "48px 24px" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>✓</div>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 24,
                fontWeight: 700,
                color: "var(--green)",
                marginBottom: 8,
              }}
            >
              Auction Created!
            </h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: 16 }}>
              Redirecting to auctions list…
            </p>
            <div className="mono-data">{txHash}</div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Title */}
            <div>
              <label className="label">Auction Title *</label>
              <input
                className="input"
                placeholder="e.g. Rare Sui Genesis NFT"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {/* Description */}
            <div>
              <label className="label">Description</label>
              <div
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 6,
                  overflow: "hidden",
                  background: "var(--surface-2)",
                  marginTop: 4,
                  transition: "border-color 0.15s",
                }}
              >
                <textarea
                  id="Description"
                  className="input"
                  style={{
                    width: "100%",
                    resize: "none",
                    border: "none",
                    background: "transparent",
                    color: "var(--text-primary)",
                    padding: 16,
                    minHeight: 100,
                    borderRadius: 0,
                    boxShadow: "none",
                  }}
                  rows={4}
                  placeholder="What are you auctioning? Any rules or conditions?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
 
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "end",
                    gap: 12,
                    borderTop: "1px solid var(--border)",
                    padding: "8px 16px",
                    background: "rgba(0, 0, 0, 0.02)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setDescription("")}
                    className="btn btn-sm btn-ghost"
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 11,
                      textTransform: "uppercase",
                      padding: "6px 12px",
                    }}
                  >
                    Clear
                  </button>
 
                  <button
                    type="button"
                    onClick={() => {
                      setDescriptionSaved(true);
                      setTimeout(() => setDescriptionSaved(false), 1500);
                    }}
                    className="btn btn-sm btn-primary"
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 11,
                      textTransform: "uppercase",
                      padding: "6px 12px",
                    }}
                  >
                    {descriptionSaved ? "✓ Saved!" : "Save"}
                  </button>
                </div>
              </div>
            </div>

            {/* Prize */}
            <div>
              <label className="label">Prize Amount (SUI) *</label>
              <input
                className="input"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="e.g. 10.5"
                value={prizeSui}
                onChange={(e) => setPrizeSui(e.target.value)}
              />
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                This amount is locked in the contract and paid to the winner.
              </p>
            </div>

            {/* Durations */}
            <div className="durations-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label className="label">Commit Phase Duration</label>
                <select
                  className="input"
                  value={commitDur}
                  onChange={(e) => setCommitDur(Number(e.target.value))}
                  style={{ cursor: "pointer" }}
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.ms} value={opt.ms}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Reveal Phase Duration</label>
                <select
                  className="input"
                  value={revealDur}
                  onChange={(e) => setRevealDur(Number(e.target.value))}
                  style={{ cursor: "pointer" }}
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.ms} value={opt.ms}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Summary */}
            <div className="card" style={{ background: "var(--surface-2)" }}>
              <span className="label" style={{ marginBottom: 12, display: "block" }}>Auction Summary</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <SummaryRow label="Prize"    value={`${prizeSui || "0"} SUI`} />
                <SummaryRow label="Commit"   value={DURATION_OPTIONS.find(o => o.ms === commitDur)?.label ?? ""} />
                <SummaryRow label="Reveal"   value={DURATION_OPTIONS.find(o => o.ms === revealDur)?.label ?? ""} />
                <SummaryRow label="Storage"  value="Walrus (encrypted blobs)" accent />
                <SummaryRow label="Contract" value={process.env.NEXT_PUBLIC_NETWORK === "mainnet" ? "Sui Mainnet" : "Sui Testnet"} accent />
              </div>
            </div>

            {error && (
              <div className="card red">
                <p style={{ color: "var(--red)", fontSize: 13 }}>{error}</p>
              </div>
            )}

            <button
              className="btn btn-primary"
              onClick={handleCreate}
              disabled={!canSubmit}
              style={{ width: "100%", justifyContent: "center", padding: "16px 24px", fontSize: 14 }}
            >
              {isPending ? "Confirming…" : "⌘ Deploy Auction"}
            </button>

            <p style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center" }}>
              Transaction will be sent to the Sui network.
            </p>
          </div>
        )}
      </main>
    </>
  );
}

function SummaryRow({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontSize: 12, color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
        {label}
      </span>
      <span
        style={{
          fontSize: 13,
          fontFamily: "var(--font-mono)",
          color: accent ? "var(--green)" : "var(--text-primary)",
        }}
      >
        {value}
      </span>
    </div>
  );
}
