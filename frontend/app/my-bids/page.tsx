"use client";

import { useEffect, useState } from "react";
import Nav from "@/components/Nav";
import { useCurrentAccount } from "@mysten/dapp-kit";
import { fetchCommitments, fetchAuction } from "@/lib/tatum";
import Link from "next/link";
import { mistToSui } from "@/lib/crypto";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

export default function MyBidsPage() {
  const account = useCurrentAccount();
  const [bids, setBids] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!account) {
      setBids([]);
      return;
    }

    setLoading(true);
    fetchCommitments(account.address)
      .then(async (commitments) => {
        // Fetch auction details for each commitment to show the title
        const bidsWithAuctions = await Promise.all(
          (commitments || []).map(async (c: any) => {
            if (!c || !c.auction_id) return { ...c, auction: null };
            try {
              const auction = await fetchAuction(c.auction_id);
              return { ...c, auction };
            } catch (e) {
              return { ...c, auction: null };
            }
          })
        );
        // Sort: newest first or unrevealed first
        bidsWithAuctions.sort((a, b) => {
          if (a.revealed === b.revealed) return 0;
          return a.revealed ? 1 : -1; // Unrevealed first
        });
        setBids(bidsWithAuctions);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [account]);

  const renderBids = (filteredBids: any[]) => {
    if (filteredBids.length === 0) {
      return (
        <div style={{ textAlign: "center", padding: "40px 16px" }}>
          <p style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600 }}>No bids found in this category.</p>
        </div>
      );
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {filteredBids.map((bid) => {
          const phase = bid.auction 
            ? (Date.now() < Number(bid.auction.commit_end_ms) ? "commit" : Date.now() < Number(bid.auction.reveal_end_ms) ? "reveal" : "ended") 
            : "ended";

          return (
            <div 
              key={bid.id} 
              className="card fade-in"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
                padding: "20px 24px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ color: "var(--text-muted)", fontWeight: 600, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 }}>
                    Auction Title
                  </div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>
                    {bid.auction?.title || (bid.auction_id.slice(0, 8) + "...")}
                  </h3>
                </div>
                
                <span className={bid.revealed ? "badge badge-reveal" : "badge badge-commit"}>
                  {bid.revealed ? "Revealed" : "Committed"}
                </span>
              </div>
 
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                <div>
                  <span style={{ color: "var(--text-muted)", fontWeight: 600, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6, display: "block" }}>
                    Bid Status
                  </span>
                  {bid.revealed ? (
                    <div style={{ fontWeight: 800, fontSize: 20, color: "var(--green)" }}>
                      {mistToSui(Number(bid.revealed_amount))} SUI
                    </div>
                  ) : (
                    <div className="mono-data" style={{ padding: "4px 10px", fontSize: 11, borderRadius: 6 }}>
                      Encrypted (Hidden)
                    </div>
                  )}
                </div>
 
                <Link href={`/auction/${bid.auction_id}`}>
                  <button className={`btn btn-sm ${
                    phase === "reveal" && !bid.revealed 
                      ? "btn-primary" 
                      : "btn-outline"
                  }`}>
                    {phase === "reveal" && !bid.revealed ? "Reveal Now" : "View Auction"}
                  </button>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <Nav />
      <main className="page" style={{ maxWidth: 680 }}>
        <div style={{ marginBottom: 32 }}>
          <span className="label" style={{ marginBottom: 8 }}>Your Activity</span>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize: 36,
              fontWeight: 800,
              letterSpacing: "-0.04em",
            }}
          >
            My Bids
          </h1>
        </div>

        {!account ? (
          <div className="info-box" style={{ marginBottom: 24 }}>
            Connect your Sui wallet to view your bids.
          </div>
        ) : loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton" style={{ height: 120, borderRadius: 2 }} />
            ))}
          </div>
        ) : error ? (
          <div className="card red">
            <p style={{ color: "var(--red)", fontSize: 13 }}>Failed to load bids: {error}</p>
          </div>
        ) : bids.length === 0 ? (
          <div className="card" style={{ textAlign: "center", padding: "64px 24px" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>📂</div>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize: 24,
                fontWeight: 700,
                color: "var(--text-primary)",
                marginBottom: 8,
              }}
            >
              No Bids Yet
            </h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: 20 }}>
              You haven't participated in any sealed-bid auctions.
            </p>
            <Link href="/">
              <button className="btn btn-primary btn-sm">Explore Auctions</button>
            </Link>
          </div>
        ) : (
          <Tabs defaultValue="all">
            <TabsList className="mb-6">
              <TabsTrigger value="all">All Bids ({bids.length})</TabsTrigger>
              <TabsTrigger value="pending">Pending Reveal ({bids.filter((b) => !b.revealed).length})</TabsTrigger>
              <TabsTrigger value="revealed">Revealed ({bids.filter((b) => b.revealed).length})</TabsTrigger>
            </TabsList>

            <TabsContent value="all">
              {renderBids(bids)}
            </TabsContent>

            <TabsContent value="pending">
              {renderBids(bids.filter((b) => !b.revealed))}
            </TabsContent>

            <TabsContent value="revealed">
              {renderBids(bids.filter((b) => b.revealed))}
            </TabsContent>
          </Tabs>
        )}
      </main>
    </>
  );
}
