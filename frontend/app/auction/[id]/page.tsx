"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Nav from "@/components/Nav";
import Countdown from "@/components/Countdown";
import { fetchAuction, fetchCommitments, executeSigned } from "@/lib/sui";
import { useSignAndExecuteTransaction, useCurrentAccount } from "@mysten/dapp-kit";
import {
  buildCommitBidTx,
  buildRevealBidTx,
  buildSettleTx,
} from "@/lib/transactions";
import {
  encryptBid,
  decryptBid,
  computeCommitmentHash,
  generateSalt,
  saveKeyLocally,
  loadKeyLocally,
  suiToMist,
  suiToMistBigInt,
  mistToSui,
} from "@/lib/crypto";
import { uploadBlob, fetchBlob } from "@/lib/walrus";
import { AuctionData } from "@/components/AuctionCard";
import confetti from "canvas-confetti";
import { webAudioSynth } from "@/lib/audio";

type Phase = "commit" | "reveal" | "ended" | "settled";

function getPhase(auction: AuctionData): Phase {
  if (auction.settled) return "settled";
  const now = Date.now();
  if (now < Number(auction.commit_end_ms)) return "commit";
  if (now < Number(auction.reveal_end_ms)) return "reveal";
  return "ended";
}

export default function AuctionPage() {
  const { id } = useParams<{ id: string }>();
  const account = useCurrentAccount();
  const { mutate: signAndExecute, isPending } = useSignAndExecuteTransaction({ execute: executeSigned });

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

  const [auction,     setAuction]     = useState<AuctionData | null>(null);
  const [phase,       setPhase]       = useState<Phase>("commit");
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState<string | null>(null);
  const [commitments, setCommitments] = useState<any[]>([]);

  // Commit form
  const [bidSui,        setBidSui]        = useState("");
  const [committing,    setCommitting]    = useState(false);
  const [commitStatus,  setCommitStatus]  = useState<string | null>(null);
  const [commitError,   setCommitError]   = useState<string | null>(null);
  const [commitStep,    setCommitStep]    = useState<"idle" | "encrypting" | "uploading" | "onchain" | "success">("idle");

  // Reveal form
  const [selectedCommit, setSelectedCommit] = useState<string>("");
  const [revealing,      setRevealing]      = useState(false);
  const [revealStatus,   setRevealStatus]   = useState<string | null>(null);
  const [revealError,    setRevealError]    = useState<string | null>(null);
  const [hasJustCommitted, setHasJustCommitted] = useState(false);
  const [detectingBid,   setDetectingBid]   = useState(false);
  const [detectedKey,    setDetectedKey]    = useState<{ keyBytes: Uint8Array; salt: Uint8Array } | null>(null);
  const [showAnotherBidForm, setShowAnotherBidForm] = useState(false);
  const [localRevealedCommitments, setLocalRevealedCommitments] = useState<string[]>([]);

  // Settle
  const [settling,     setSettling]     = useState(false);
  const [settleStatus, setSettleStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchAuction(id);
      setAuction(data as AuctionData);
      setPhase(getPhase(data as AuctionData));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const loadCommitments = useCallback(async () => {
    if (account?.address) {
      try {
        const data = await fetchCommitments(account.address);
        const mine = data.filter((c: any) => c?.auction_id === id);
        setCommitments(mine);
        if (mine.length > 0 && mine[0] && mine[0].id) {
          setSelectedCommit(mine[0].id);
        }
      } catch (err) {
        console.error("Error loading commitments:", err);
      }
    }
  }, [account, id]);

  useEffect(() => {
    loadCommitments();
  }, [loadCommitments]);

  const [localSettled, setLocalSettled] = useState(false);

  const pollUntilSettled = useCallback(() => {
    let count = 0;
    const interval = setInterval(async () => {
      count++;
      try {
        const data = await fetchAuction(id);
        if (data && (data as AuctionData).settled) {
          setAuction(data as AuctionData);
          setPhase(getPhase(data as AuctionData));
          clearInterval(interval);
        } else if (count >= 10) {
          clearInterval(interval);
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [id]);

  const pollUntilRevealed = useCallback((commitmentId: string) => {
    let count = 0;
    const interval = setInterval(async () => {
      count++;
      try {
        if (account?.address) {
          const data = await fetchCommitments(account.address);
          const mine = data.filter((c: any) => c?.auction_id === id);
          const target = mine.find((c: any) => c.id === commitmentId) as any;
          if (target && target.revealed) {
            setCommitments(mine);
            clearInterval(interval);
          } else if (count >= 10) {
            clearInterval(interval);
          }
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [account, id]);

  // Helper to normalize the commitment hash to hex string for comparison
  const normalizeToHex = useCallback((val: unknown): string => {
    if (val instanceof Uint8Array) {
      return Array.from(val).map(b => b.toString(16).padStart(2, '0')).join('').toLowerCase();
    }
    if (Array.isArray(val)) {
      return val.map(b => Number(b).toString(16).padStart(2, '0')).join('').toLowerCase();
    }
    if (typeof val === 'string') {
      let clean = val.trim();
      if (clean.startsWith('0x') || clean.startsWith('0X')) {
        clean = clean.slice(2);
      }
      if (/^[0-9a-fA-F]+$/.test(clean)) {
        return clean.toLowerCase();
      }
      try {
        const binary = atob(clean);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('').toLowerCase();
      } catch (e) {
        return clean.toLowerCase();
      }
    }
    return '';
  }, []);

  useEffect(() => {
    async function autoDetectBid() {
      if (!selectedCommit || phase !== "reveal") return;
      const commitment = commitments.find((c) => c.id === selectedCommit);
      if (!commitment || !commitment.blob_id) return;

      setDetectingBid(true);
      setRevealError(null);
      setRevealStatus("Auto-detecting saved bid from Walrus blob...");

      try {
        // Fetch raw encrypted blob from Walrus
        const encryptedBytes = await fetchBlob(commitment.blob_id);

        // Find keys in localStorage
        const allKeys = Object.keys(localStorage).filter((k) => k.startsWith("sealedbid:key:"));
        
        let foundPayload: any = null;
        let foundKey: any = null;

        for (const storageKey of allKeys) {
          const digest = storageKey.replace("sealedbid:key:", "");
          const saved = loadKeyLocally(digest);
          if (saved) {
            try {
              // Try decrypting with this saved key
              const payload = await decryptBid(encryptedBytes, saved.keyBytes);
              if (payload && typeof payload.bidAmount === "number") {
                // Verify commitment hash
                const computedHash = computeCommitmentHash(payload.bidAmount, new Uint8Array(payload.salt));
                if (commitment.hash && normalizeToHex(computedHash) === normalizeToHex(commitment.hash)) {
                  foundPayload = payload;
                  foundKey = saved;
                  break;
                }
              }
            } catch (err) {
              // Incorrect key, ignore and continue
            }
          }
        }

        if (foundPayload && foundKey) {
          const detectedBid = mistToSui(foundPayload.bidAmount);
          setBidSui(detectedBid);
          setDetectedKey(foundKey);
          setRevealStatus(`✓ Bid amount ${detectedBid} SUI auto-detected & verified!`);
        } else {
          setRevealStatus("Could not auto-detect bid. Please enter it manually below.");
        }
      } catch (err: any) {
        console.error("Auto-detect bid error:", err);
        setRevealStatus("Could not auto-detect bid. Please enter it manually below.");
      } finally {
        setDetectingBid(false);
      }
    }

    autoDetectBid();
  }, [selectedCommit, phase, commitments, normalizeToHex]);

  // Inspector
  const [inspectingBlob, setInspectingBlob] = useState<string | null>(null);
  const [inspectPayload, setInspectPayload] = useState<string | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const handleInspectBlob = async (blobId: string) => {
    setInspectingBlob(blobId);
    setInspectLoading(true);
    setInspectPayload(null);
    try {
      const bytes = await fetchBlob(blobId);
      const hex = Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
      setInspectPayload(hex);
    } catch (err: any) {
      setInspectPayload(`Error fetching from Walrus: ${err.message}`);
    } finally {
      setInspectLoading(false);
    }
  };

  // ── Commit Flow ───────────────────────────────────────────────
  async function handleCommit() {
    if (!account || !bidSui) return;
    setCommitting(true);
    setCommitError(null);
    setCommitStep("encrypting");
    setCommitStatus("Encrypting bid…");

    try {
      const bidMist = suiToMist(Number(bidSui));
      const salt    = generateSalt();

      setCommitStep("uploading");
      setCommitStatus("Uploading encrypted bid to Walrus…");
      const { payload, keyBytes } = await encryptBid(bidMist, salt);
      const { blobId } = await uploadBlob(payload);

      setCommitStep("onchain");
      setCommitStatus("Submitting commitment on-chain…");
      const hash = computeCommitmentHash(bidMist, salt);

      const tx = buildCommitBidTx({
        auctionId:       id,
        commitmentHash:  hash,
        blobId,
      });

      signAndExecute(
        { transaction: tx as any },
        {
          onSuccess: (result) => {
            triggerSuccessConfetti();
            // Save key + salt locally for reveal step
            // We need the commitment object ID — fetch it from events or use a fallback
            // For simplicity, use txDigest as key during demo
            saveKeyLocally(result.digest, keyBytes, salt);
            setCommitStep("success");
            setHasJustCommitted(true);
            setCommitStatus(
              `✓ Committed! Blob ID: ${blobId.slice(0, 16)}…\nKey saved locally for reveal.`
            );
            setCommitting(false);
            load();
            loadCommitments();
          },
          onError: (e) => {
            webAudioSynth.playFailureChime();
            setCommitError(e.message);
            setCommitStatus(null);
            setCommitStep("idle");
            setCommitting(false);
          },
        }
      );
    } catch (e: any) {
      webAudioSynth.playFailureChime();
      setCommitError(e.message);
      setCommitStatus(null);
      setCommitStep("idle");
      setCommitting(false);
    }
  }

  // ── Reveal Flow ───────────────────────────────────────────────
  async function handleReveal() {
    if (!selectedCommit) return;
    setRevealing(true);
    setRevealError(null);
    setRevealStatus("Loading saved key…");

    try {
      // Find commitment object
      const commitment = commitments.find((c) => c.id === selectedCommit);
      if (!commitment) throw new Error("Commitment not found in wallet");

      const bidMistBig = suiToMistBigInt(Number(bidSui));
      const bidMist = Number(bidMistBig); // still needed for hash comparison
      
      let matchedSaved = detectedKey;

      if (!matchedSaved) {
        const allKeys = Object.keys(localStorage).filter((k) => k.startsWith("sealedbid:key:"));
        if (allKeys.length === 0) throw new Error("No saved keys found in this browser. Did you commit from this browser?");

        // Search all keys to find the exact match for this bid amount and on-chain commitment hash!
        for (const storageKey of allKeys) {
          const digest = storageKey.replace("sealedbid:key:", "");
          const saved = loadKeyLocally(digest);
          if (saved) {
            const computedHash = computeCommitmentHash(bidMist, saved.salt);
            if (commitment.hash && normalizeToHex(computedHash) === normalizeToHex(commitment.hash)) {
              matchedSaved = saved;
              break;
            }
          }
        }
      }

      if (!matchedSaved) {
        throw new Error(
          `Could not match any saved keys/salt to the bid amount of ${bidSui} SUI for this commitment hash.\n\n` +
          `Please check that:\n` +
          `1. You entered the EXACT same bid amount you committed.\n` +
          `2. You are using the same browser/device that you used to commit.`
        );
      }

      setRevealStatus("Building reveal transaction…");
      const tx = buildRevealBidTx({
        auctionId:     id,
        commitmentId:  selectedCommit,
        bidAmountMist: bidMistBig,
        salt:          matchedSaved.salt,
      });

      signAndExecute(
        { transaction: tx as any },
        {
          onSuccess: () => {
            triggerSuccessConfetti();
            setLocalRevealedCommitments((prev) => [...prev, selectedCommit]);
            setRevealStatus("✓ Bid revealed successfully!");
            setRevealing(false);
            load();
            loadCommitments();
            pollUntilRevealed(selectedCommit);
          },
          onError: (e) => {
            webAudioSynth.playFailureChime();
            setRevealError(e.message);
            setRevealStatus(null);
            setRevealing(false);
          },
        }
      );
    } catch (e: any) {
      webAudioSynth.playFailureChime();
      setRevealError(e.message);
      setRevealStatus(null);
      setRevealing(false);
    }
  }

  // ── Settle ────────────────────────────────────────────────────
  function handleSettle() {
    setSettling(true);
    const tx = buildSettleTx(id);
    signAndExecute(
      { transaction: tx as any },
      {
        onSuccess: () => {
          triggerSuccessConfetti();
          setLocalSettled(true);
          setSettleStatus("✓ Auction settled!");
          setSettling(false);
          load();
          pollUntilSettled();
        },
        onError: (e) => {
          webAudioSynth.playFailureChime();
          setSettleStatus(`Error: ${e.message}`);
          setSettling(false);
        },
      }
    );
  }

  if (loading) {
    return (
      <>
        <Nav />
        <main className="page">
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="skeleton" style={{ height: 40, width: 200 }} />
            <div className="skeleton" style={{ height: 200 }} />
          </div>
        </main>
      </>
    );
  }

  if (error || !auction) {
    return (
      <>
        <Nav />
        <main className="page">
          <div className="card red">
            <p style={{ color: "var(--red)" }}>{error ?? "Auction not found"}</p>
          </div>
        </main>
      </>
    );
  }

  const prize = Number(
    typeof auction.prize === "string" ? auction.prize : (auction.prize as any)?.value ?? "0"
  );

  const phaseMeta = {
    commit:  { badge: "badge-commit",  dot: "dot-commit",  label: "Commit Phase"  },
    reveal:  { badge: "badge-reveal",  dot: "dot-reveal",  label: "Reveal Phase"  },
    ended:   { badge: "badge-ended",   dot: "dot-ended",   label: "Ended"         },
    settled: { badge: "badge-settled", dot: "dot-settled", label: "Settled"       },
  }[phase];

  return (
    <>
      <Nav />
      <main className="page" style={{ maxWidth: 760 }}>
        {/* Header */}
        <div style={{ marginBottom: 32 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
            <span className={`badge ${phaseMeta.badge}`}>
              <span className={`dot ${phaseMeta.dot}`} />
              {phaseMeta.label}
            </span>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {id.slice(0, 8)}…{id.slice(-6)}
            </span>
          </div>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(28px, 5vw, 48px)",
              fontWeight: 800,
              letterSpacing: "-0.04em",
              marginBottom: 8,
            }}
          >
            {auction.title}
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14, lineHeight: 1.7 }}>
            {auction.description}
          </p>
        </div>

        {/* Stats grid */}
        <div
          className="stats-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 1,
            background: "var(--border)",
            border: "1px solid var(--border)",
            borderRadius: 2,
            overflow: "hidden",
            marginBottom: 32,
          }}
        >
          {[
            { label: "Prize",        value: `${mistToSui(prize)} SUI`, color: "var(--accent)" },
            { label: "Commitments",  value: auction.total_commitments,  color: "var(--text-primary)" },
            { label: "Reveals",      value: auction.total_reveals,       color: "var(--text-primary)" },
            {
              label: "Winning Bid",
              value: auction.winning_bid !== "0" ? `${mistToSui(Number(auction.winning_bid))} SUI` : "—",
              color: "var(--green)",
            },
          ].map((stat) => (
            <div key={stat.label} style={{ background: "var(--surface)", padding: "16px 20px" }}>
              <span className="label" style={{ marginBottom: 4, display: "block" }}>{stat.label}</span>
              <span
                style={{
                  fontFamily: "var(--font-display)",
                  fontSize: 22,
                  fontWeight: 800,
                  color: stat.color,
                }}
              >
                {stat.value}
              </span>
            </div>
          ))}
        </div>

        {/* Countdown */}
        {phase === "commit" && (
          <div className="card accent" style={{ marginBottom: 24 }}>
            <Countdown
              targetMs={Number(auction.commit_end_ms)}
              label="Commit phase closes in"
              onExpire={load}
            />
          </div>
        )}
        {phase === "reveal" && (
          <div className="card green" style={{ marginBottom: 24 }}>
            <Countdown
              targetMs={Number(auction.reveal_end_ms)}
              label="Reveal phase closes in"
              onExpire={load}
            />
          </div>
        )}

        {/* Winner display */}
        {phase === "settled" && (
          <div className="card green" style={{ marginBottom: 24 }}>
            <span className="label">Winner</span>
            <p style={{ fontFamily: "var(--font-mono)", color: "var(--green)", fontSize: 14, marginTop: 4 }}>
              {auction.winner ?? "No winner (no valid reveals)"}
            </p>
            {auction.winning_bid !== "0" && (
              <p style={{ color: "var(--text-secondary)", fontSize: 13, marginTop: 8 }}>
                Winning bid: {mistToSui(Number(auction.winning_bid))} SUI
              </p>
            )}
          </div>
        )}

        {/* Action panels */}
        {!account && (
          <div className="info-box" style={{ marginBottom: 24 }}>
            Connect your wallet to participate in this auction.
          </div>
        )}

        {/* ── COMMIT PANEL ── */}
        {phase === "commit" && account && (
          <div className="card accent" style={{ marginBottom: 16 }}>
            {commitStep === "success" ? (
              <div style={{ textAlign: "center", padding: "16px 8px" }}>
                <div style={{ fontSize: 48, marginBottom: 16 }}>🎉</div>
                <h2
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 22,
                    fontWeight: 800,
                    color: "var(--green)",
                    marginBottom: 8,
                  }}
                >
                  Bid Successfully Sealed!
                </h2>
                <p style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 20, maxWidth: 500, marginLeft: "auto", marginRight: "auto", lineHeight: 1.6 }}>
                  Your bid of <strong style={{ color: "var(--text-primary)", fontSize: 15 }}>{bidSui} SUI</strong> has been encrypted locally and registered on the Sui blockchain.
                </p>

                {/* Cryptographic Workflow Progress */}
                <div
                  style={{
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 16,
                    textAlign: "left",
                    marginBottom: 24,
                    maxWidth: 500,
                    marginLeft: "auto",
                    marginRight: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                    <span style={{ color: "var(--green)", fontWeight: "bold" }}>✓</span>
                    <div>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)", display: "block" }}>1. Local Encryption Complete (AES-GCM)</span>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Your bid amount is sealed in this browser.</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                    <span style={{ color: "var(--green)", fontWeight: "bold" }}>✓</span>
                    <div>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)", display: "block" }}>2. Decentralized Upload Complete (Walrus)</span>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Encrypted payload uploaded securely to Walrus.</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                    <span style={{ color: "var(--green)", fontWeight: "bold" }}>✓</span>
                    <div>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)", display: "block" }}>3. On-Chain Commit Complete (Sui)</span>
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Cryptographic commitment hash stored on-chain.</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "center", gap: 12 }}>
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setCommitStep("idle");
                      setHasJustCommitted(true);
                      setBidSui("");
                      setShowAnotherBidForm(false);
                    }}
                    style={{ padding: "8px 20px", fontSize: 12 }}
                  >
                    Got it!
                  </button>
                  <button
                    className="btn btn-outline"
                    onClick={() => {
                      setCommitStep("idle");
                      setHasJustCommitted(true);
                      setBidSui("");
                      setShowAnotherBidForm(true);
                    }}
                    style={{ padding: "8px 16px", fontSize: 12 }}
                  >
                    + Submit Another Bid
                  </button>
                </div>
              </div>
            ) : (commitments.length > 0 || hasJustCommitted) ? (
              <div>
                <h2
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 20,
                    fontWeight: 700,
                    marginBottom: 16,
                    color: "var(--accent)",
                  }}
                >
                  🔒 Bid Committed
                </h2>

                <div className="info-box" style={{ marginBottom: 16 }}>
                  ✓ You have already submitted a sealed bid commitment for this auction.
                </div>

                <div style={{ background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 8, padding: 16, marginBottom: 16 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", marginBottom: 6 }}>💡 What happens next?</h4>
                  <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5, margin: 0 }}>
                    Your bid is safely locked. When this <strong>Commit Phase</strong> ends, the <strong>Reveal Phase</strong> starts. You must return here to reveal your bid using the same wallet and browser.
                  </p>
                </div>

                <div style={{ marginTop: 24, borderTop: "1px solid var(--border)", paddingTop: 20 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                    <div>
                      <h4 style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>
                        Want to submit another bid?
                      </h4>
                      <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "4px 0 0 0" }}>
                        Advanced: You can place multiple bids and choose which one to reveal later.
                      </p>
                    </div>
                    <button
                      className="btn"
                      onClick={() => setShowAnotherBidForm(!showAnotherBidForm)}
                      style={{
                        padding: "8px 16px",
                        fontSize: 13,
                        fontWeight: 600,
                        background: showAnotherBidForm ? "rgba(255, 255, 255, 0.05)" : "var(--surface-3)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        color: "var(--text-primary)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        transition: "all 0.2s ease"
                      }}
                    >
                      {showAnotherBidForm ? "✕ Close Form" : "＋ Submit Another Bid"}
                    </button>
                  </div>

                  {showAnotherBidForm && (
                    <div
                      style={{
                        marginTop: 20,
                        padding: 20,
                        background: "rgba(255, 255, 255, 0.02)",
                        border: "1px dashed var(--border-bright)",
                        borderRadius: 12,
                        animation: "fadeIn 0.3s ease",
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <p style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 16, lineHeight: 1.5 }}>
                        Enter the new bid amount below. This will encrypt a new bid payload, store it on Walrus, and register a new hash on-chain.
                      </p>
                      
                      {/* Nested Bid Form */}
                      <div style={{ marginBottom: 16 }}>
                        <label className="label" style={{ fontWeight: 600 }}>Your Bid (SUI)</label>
                        <input
                          className="input"
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="e.g. 5.25"
                          value={bidSui}
                          onChange={(e) => setBidSui(e.target.value)}
                          style={{ background: "var(--surface-1)" }}
                        />
                      </div>

                      {commitStatus && (
                        <div className="mono-data" style={{ marginBottom: 12, whiteSpace: "pre-line" }}>
                          {commitStatus}
                        </div>
                      )}
                      {commitError && (
                        <div className="card red" style={{ marginBottom: 12 }}>
                          <p style={{ color: "var(--red)", fontSize: 13 }}>{commitError}</p>
                        </div>
                      )}

                      <button
                        className="btn btn-primary"
                        onClick={handleCommit}
                        disabled={!bidSui || committing || isPending}
                        style={{
                          width: "100%",
                          justifyContent: "center",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          transition: "all 0.2s ease",
                          transform: committing ? "scale(0.98)" : "scale(1)",
                          opacity: committing ? 0.9 : 1,
                        }}
                      >
                        {committing && (
                          <svg
                            className="animate-spin h-4 w-4 text-current"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            style={{
                              display: "inline-block",
                              verticalAlign: "middle",
                              width: "16px",
                              height: "16px",
                              animation: "spin-loader 1s linear infinite",
                            }}
                          >
                            <circle
                              className="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              strokeWidth="4"
                              style={{ opacity: 0.25 }}
                            />
                            <path
                              className="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                              style={{ opacity: 0.75 }}
                            />
                          </svg>
                        )}
                        {committing ? commitStatus?.split("\n")[0] ?? "Processing…" : "🔒 Encrypt & Commit Bid"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <h2
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 20,
                    fontWeight: 700,
                    marginBottom: 16,
                  }}
                >
                  Submit Sealed Bid
                </h2>

                <div className="info-box" style={{ marginBottom: 16 }}>
                  Your bid will be encrypted with AES-GCM and stored on{" "}
                  <span style={{ color: "var(--green)" }}>Walrus</span>. Only the hash
                  is posted on-chain — no one can see your bid until you reveal it.
                </div>

                <div style={{ marginBottom: 16 }}>
                  <label className="label">Your Bid (SUI)</label>
                  <input
                    className="input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="e.g. 5.25"
                    value={bidSui}
                    onChange={(e) => setBidSui(e.target.value)}
                  />
                </div>

                {commitStatus && (
                  <div className="mono-data" style={{ marginBottom: 12, whiteSpace: "pre-line" }}>
                    {commitStatus}
                  </div>
                )}
                {commitError && (
                  <div className="card red" style={{ marginBottom: 12 }}>
                    <p style={{ color: "var(--red)", fontSize: 13 }}>{commitError}</p>
                  </div>
                )}

                <button
                  className="btn btn-primary"
                  onClick={handleCommit}
                  disabled={!bidSui || committing || isPending}
                  style={{
                    width: "100%",
                    justifyContent: "center",
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    transition: "all 0.2s ease",
                    transform: committing ? "scale(0.98)" : "scale(1)",
                    opacity: committing ? 0.9 : 1,
                  }}
                >
                  {committing && (
                    <svg
                      className="animate-spin h-4 w-4 text-current"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      style={{
                        display: "inline-block",
                        verticalAlign: "middle",
                        width: "16px",
                        height: "16px",
                        animation: "spin-loader 1s linear infinite",
                      }}
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        style={{ opacity: 0.25 }}
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        style={{ opacity: 0.75 }}
                      />
                    </svg>
                  )}
                  {committing ? commitStatus?.split("\n")[0] ?? "Processing…" : "🔒 Encrypt & Commit Bid"}
                </button>
              </div>
            )}

            {/* Dynamic Interactive Steps */}
            <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: "var(--font-mono)" }}>
                Cryptographic Workflow Progress:
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {[
                  {
                    id: "encrypting",
                    label: "1. AES-GCM Encrypt",
                    active: commitStep === "encrypting",
                    done: ["uploading", "onchain", "success"].includes(commitStep),
                  },
                  {
                    id: "uploading",
                    label: "2. Upload to Walrus Storage",
                    active: commitStep === "uploading",
                    done: ["onchain", "success"].includes(commitStep),
                  },
                  {
                    id: "onchain",
                    label: "3. Commit Hash On-Chain",
                    active: commitStep === "onchain",
                    done: commitStep === "success",
                  },
                ].map((step) => {
                  let bg = "var(--surface-2)";
                  let border = "1px solid var(--border)";
                  let color = "var(--text-secondary)";
                  let icon = "○";
                  let pulseClass = "";

                  if (step.done) {
                    bg = "rgba(16, 185, 129, 0.05)";
                    border = "1px solid rgba(16, 185, 129, 0.3)";
                    color = "var(--green)";
                    icon = "✓";
                  } else if (step.active) {
                    bg = "rgba(234, 179, 8, 0.06)";
                    border = "1px solid var(--border-bright)";
                    color = "var(--text-primary)";
                    icon = "⚡";
                    pulseClass = "pulse-glow";
                  }

                  return (
                    <div
                      key={step.id}
                      className={pulseClass}
                      style={{
                        padding: "6px 12px",
                        borderRadius: 6,
                        background: bg,
                        border: border,
                        color: color,
                        fontSize: 12,
                        fontWeight: 600,
                        fontFamily: "var(--font-sans)",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        transition: "all 0.3s ease",
                      }}
                    >
                      {step.active && (
                        <svg
                          className="animate-spin h-3.5 w-3.5"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          style={{
                            width: "14px",
                            height: "14px",
                            animation: "spin-loader 1s linear infinite",
                          }}
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            style={{ opacity: 0.25 }}
                          />
                          <path
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            style={{ opacity: 0.75 }}
                          />
                        </svg>
                      )}
                      {!step.active && <span style={{ marginRight: 2, fontWeight: 700 }}>{icon}</span>}
                      {step.label}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom spin loader keyframes */}
            <style>{`
              @keyframes spin-loader {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
              @keyframes pulse-glow-keyframes {
                0% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0.4); }
                70% { box-shadow: 0 0 0 6px rgba(234, 179, 8, 0); }
                100% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0); }
              }
              .pulse-glow {
                animation: pulse-glow-keyframes 1.5s infinite;
              }
            `}</style>
          </div>
        )}

        {/* ── REVEAL PANEL ── */}
        {phase === "reveal" && account && (
          <div className="card green" style={{ marginBottom: 16 }}>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 16,
              }}
            >
              Reveal Your Bid
            </h2>

            <div className="info-box" style={{ marginBottom: 16 }}>
              Submit your original bid amount and salt. The contract will verify
              your hash and record the winning bid.
            </div>

            {commitments.length === 0 ? (
              <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                No commitments found in your wallet for this auction.
              </p>
            ) : (() => {
              const currentCommit = commitments.find((c) => c.id === selectedCommit);
              const isAlreadyRevealed = currentCommit?.revealed === true || localRevealedCommitments.includes(selectedCommit);
 
              return (
                <>
                  <div style={{ marginBottom: 16 }}>
                    <label className="label">Your Commitment</label>
                    <select
                      className="input"
                      value={selectedCommit}
                      onChange={(e) => setSelectedCommit(e.target.value)}
                    >
                      {commitments.map((c: any) => {
                        const isThisRevealed = c.revealed === true || localRevealedCommitments.includes(c.id);
                        return (
                          <option key={c.id} value={c.id}>
                            {c.id.slice(0, 12)}… {isThisRevealed ? "(revealed)" : "(pending)"}
                          </option>
                        );
                      })}
                    </select>
                  </div>
 
                  <div style={{ marginBottom: 16 }}>
                    <label className="label">Your Original Bid (SUI)</label>
                    <input
                      className="input"
                      type="number"
                      placeholder="Must match your committed bid exactly"
                      value={bidSui}
                      onChange={(e) => setBidSui(e.target.value)}
                      disabled={isAlreadyRevealed}
                    />
                  </div>
 
                  {isAlreadyRevealed && (
                    <div className="card green" style={{ marginBottom: 16, borderStyle: "dashed", background: "rgba(16, 185, 129, 0.03)" }}>
                      <p style={{ color: "var(--green)", fontSize: 13, fontWeight: 600 }}>
                        ✓ This bid commitment has been successfully revealed on-chain!
                      </p>
                    </div>
                  )}
 
                  {revealStatus && !isAlreadyRevealed && (
                    <div className="mono-data" style={{ marginBottom: 12 }}>{revealStatus}</div>
                  )}
                  {revealError && (
                    <div className="card red" style={{ marginBottom: 12 }}>
                      <p style={{ color: "var(--red)", fontSize: 13 }}>{revealError}</p>
                    </div>
                  )}
 
                  {isAlreadyRevealed ? (
                    <button
                      className="btn btn-primary"
                      disabled={true}
                      style={{
                        background: "rgba(16, 185, 129, 0.05)",
                        border: "2px dashed var(--green)",
                        color: "var(--green)",
                        width: "100%",
                        justifyContent: "center",
                        cursor: "not-allowed",
                        fontWeight: 700,
                        gap: 8,
                      }}
                    >
                      ✓ BID REVEALED ON-CHAIN
                    </button>
                  ) : (
                    <button
                      className="btn btn-primary"
                      style={{
                        background: "var(--green)",
                        color: "var(--black)",
                        borderColor: "var(--green)",
                        width: "100%",
                        justifyContent: "center",
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        transition: "all 0.2s ease",
                        transform: revealing ? "scale(0.98)" : "scale(1)",
                        opacity: revealing ? 0.9 : 1,
                      }}
                      onClick={handleReveal}
                      disabled={!bidSui || revealing || isPending}
                    >
                      {revealing && (
                        <svg
                          className="animate-spin h-4 w-4 text-current"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                          style={{
                            display: "inline-block",
                            verticalAlign: "middle",
                            width: "16px",
                            height: "16px",
                            animation: "spin-loader 1s linear infinite",
                          }}
                        >
                          <circle
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            style={{ opacity: 0.25 }}
                          />
                          <path
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            style={{ opacity: 0.75 }}
                          />
                        </svg>
                      )}
                      {revealing ? "Verifying & Revealing…" : "🔓 Reveal Bid On-Chain"}
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ── SETTLE PANEL ── */}
        {phase === "ended" && !auction.settled && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 20,
                fontWeight: 700,
                marginBottom: 12,
              }}
            >
              Settle Auction
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 13, marginBottom: 16 }}>
              Reveal phase has ended. Anyone can settle the auction to transfer the prize to the winner.
            </p>
            {localSettled && (
              <div className="card green" style={{ marginBottom: 16, borderStyle: "dashed", background: "rgba(16, 185, 129, 0.03)" }}>
                <p style={{ color: "var(--green)", fontSize: 13, fontWeight: 600 }}>
                  ✓ Auction has been successfully settled! Waiting for on-chain confirmation...
                </p>
              </div>
            )}
            {settleStatus && !localSettled && (
              <div className="mono-data" style={{ marginBottom: 12 }}>{settleStatus}</div>
            )}
            <button
              className="btn btn-primary"
              onClick={handleSettle}
              disabled={localSettled || settling || isPending}
              style={{
                width: "100%",
                justifyContent: "center",
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: localSettled ? "rgba(16, 185, 129, 0.05)" : undefined,
                borderColor: localSettled ? "var(--green)" : undefined,
                color: localSettled ? "var(--green)" : undefined,
              }}
            >
              {localSettled ? "✓ AUCTION SETTLED" : settling ? "Settling…" : "⚖️ Settle & Transfer Prize"}
            </button>
          </div>
        )}

        {/* Blob audit trail */}
        {commitments.length > 0 && (
          <div className="card" style={{ marginTop: 24 }}>
            <h3
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 16,
                fontWeight: 700,
                marginBottom: 6,
              }}
            >
              Your Walrus Bid Blobs
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: 12, marginBottom: 16, lineHeight: 1.4 }}>
              Walrus is a decentralized storage network. When you place a bid, the plaintext is encrypted with AES-GCM local-side and uploaded to Walrus. Only the unique <strong>Blob ID</strong> is stored on-chain inside your commitment. Click any blob below to view the secure, encrypted payload stored on the decentralized network!
            </p>
 
            {commitments.map((c: any) => (
              <div
                key={c.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 0",
                  borderBottom: "1px solid var(--surface-3)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button
                    onClick={() => handleInspectBlob(c.blob_id)}
                    title="Open Secure Inline Inspector"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      background: "rgba(16, 185, 129, 0.05)",
                      border: "1px solid rgba(16, 185, 129, 0.2)",
                      color: "var(--green)",
                      padding: "6px 12px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                      outline: "none",
                    }}
                  >
                    🐋 {String(c.blob_id).slice(0, 16)}…
                    <span style={{ fontSize: 10, opacity: 0.6 }}>🔍</span>
                  </button>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {c.revealed ? (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "var(--green)",
                        background: "rgba(16, 185, 129, 0.08)",
                        padding: "4px 10px",
                        borderRadius: 6,
                        border: "1px dashed var(--green)",
                      }}
                    >
                      Revealed: {mistToSui(Number(c.revealed_amount))} SUI
                    </span>
                  ) : (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "var(--accent-dim)",
                        background: "rgba(234, 179, 8, 0.06)",
                        padding: "4px 10px",
                        borderRadius: 6,
                        border: "1px solid var(--border)",
                      }}
                    >
                      Pending Reveal
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Inspector Modal Overlay */}
        {inspectingBlob && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.7)",
              backdropFilter: "blur(6px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: 20,
            }}
            onClick={() => setInspectingBlob(null)}
          >
            <div
              className="card fade-in"
              style={{
                maxWidth: 480,
                width: "100%",
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                padding: 24,
                position: "relative",
                boxShadow: "0 20px 40px rgba(0, 0, 0, 0.35)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Icon Button */}
              <button
                onClick={() => setInspectingBlob(null)}
                style={{
                  position: "absolute",
                  top: 18,
                  right: 18,
                  background: "none",
                  border: "none",
                  fontSize: 22,
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  lineHeight: 1,
                  padding: 0,
                }}
              >
                &times;
              </button>

              {/* Title & Icon Header */}
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <div
                  style={{
                    background: "rgba(16, 185, 129, 0.08)",
                    border: "1px solid rgba(16, 185, 129, 0.2)",
                    borderRadius: 8,
                    width: 38,
                    height: 38,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--green)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="M12 11V7a2 2 0 1 1 4 0v4" />
                    <rect x="9" y="11" width="6" height="5" rx="1" />
                  </svg>
                </div>
                <div>
                  <h3 style={{ fontSize: 18, fontWeight: 800, color: "var(--text-primary)", marginBottom: 2 }}>
                    Walrus Cryptographic Shield
                  </h3>
                  <span style={{ fontSize: 10, color: "var(--green)", fontWeight: 700, fontFamily: "var(--font-mono)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    Decentralized Object Verification
                  </span>
                </div>
              </div>

              {/* Explanatory Paragraph */}
              <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 20, lineHeight: 1.5 }}>
                This encrypted bid payload is securely stored across decentralized storage nodes. Without your local browser-side decryption key, the contents remain cryptographically scrambled and unreadable.
              </p>

              {/* Data Display Blocks */}
              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 24 }}>
                <div>
                  <span className="label" style={{ fontSize: 9, marginBottom: 4 }}>Walrus Blob ID</span>
                  <div className="mono-data" style={{ fontSize: 11, padding: "8px 12px", borderRadius: 6, wordBreak: "break-all", background: "var(--surface-2)" }}>
                    {inspectingBlob}
                  </div>
                </div>

                <div>
                  <span className="label" style={{ fontSize: 9, marginBottom: 4 }}>Decentralized Payload (HEX)</span>
                  <div
                    style={{
                      background: "#080b11",
                      border: "1px solid #1e293b",
                      borderRadius: 8,
                      padding: 16,
                      fontFamily: "var(--font-mono)",
                      fontSize: 12,
                      color: "#34d399",
                      minHeight: 110,
                      maxHeight: 180,
                      overflowY: "auto",
                      wordBreak: "break-all",
                      position: "relative",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {inspectLoading ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, color: "var(--accent)" }}>
                        <svg
                          className="animate-spin"
                          style={{ width: 24, height: 24 }}
                          viewBox="0 0 24 24"
                          fill="none"
                        >
                          <circle
                            style={{ opacity: 0.25 }}
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            style={{ opacity: 0.75 }}
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        <span style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 700 }}>
                          Querying Walrus Nodes...
                        </span>
                      </div>
                    ) : (
                      inspectPayload
                    )}
                  </div>
                </div>
              </div>

              {/* Close CTA Button */}
              <div>
                <button
                  onClick={() => setInspectingBlob(null)}
                  className="btn btn-outline btn-sm"
                  style={{ width: "100%" }}
                >
                  Close Secure Inspector
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
