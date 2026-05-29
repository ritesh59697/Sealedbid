"use client";

import React from "react";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-content">
        <div className="footer-left">
          <span className="footer-logo">⌘ SealedBid</span>
          <p className="footer-desc">
            Decentralized and trustless commit-reveal blind auctions on the Sui blockchain.
          </p>
        </div>
        <div className="footer-right">
          <div className="footer-info">
            <span>© {new Date().getFullYear()} SealedBid. All rights reserved.</span>
            <span className="footer-separator">•</span>
            <span>
              Built by{" "}
              <a
                href="https://twitter.com/ritesh5969"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-link"
                id="footer-twitter-link"
              >
                @ritesh5969
              </a>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
