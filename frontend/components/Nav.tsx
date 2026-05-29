"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton, useCurrentAccount } from "@mysten/dapp-kit";
import "@mysten/dapp-kit/dist/index.css";
import { ambientMusic } from "@/lib/ambientMusic";
import { webAudioSynth } from "@/lib/audio";

export default function Nav() {
  const pathname = usePathname();
  const account = useCurrentAccount();
  const [activeHash, setActiveHash] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.15);

  useEffect(() => {
    const currentTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    setTheme(currentTheme);

    // Sync ambient music state
    if (ambientMusic) {
      setIsMusicPlaying(ambientMusic.isPlaying());
      setMusicVolume(ambientMusic.getVolume());
    }
  }, []);

  const toggleTheme = () => {
    webAudioSynth.playTick();
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    if (nextTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("sealedbid:theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("sealedbid:theme", "light");
    }
  };

  const toggleMusic = () => {
    const musicInstance = ambientMusic;
    if (!musicInstance) return;
    webAudioSynth.playTick();
    if (musicInstance.isPlaying()) {
      musicInstance.stop();
      setIsMusicPlaying(false);
    } else {
      musicInstance.start().then(() => {
        setIsMusicPlaying(musicInstance.isPlaying());
      });
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = parseFloat(e.target.value);
    setMusicVolume(vol);
    if (ambientMusic) {
      ambientMusic.setVolume(vol);
    }
  };

  useEffect(() => {
    setActiveHash(window.location.hash);
    const handleHashChange = () => setActiveHash(window.location.hash);
    
    // Listen for hash change events
    window.addEventListener("hashchange", handleHashChange);
    
    // Also poll slightly on click transitions
    const interval = setInterval(() => {
      if (window.location.hash !== activeHash) {
        setActiveHash(window.location.hash);
      }
    }, 200);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      clearInterval(interval);
    };
  }, [activeHash]);

  return (
    <nav className="nav">
      {/* Logo */}
      <Link href="/" className="flex items-center gap-3" style={{ textDecoration: "none" }}>
        <div
          style={{
            width: 28,
            height: 28,
            background: "var(--accent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            fontWeight: 700,
            color: "#111111",
          }}
        >
          ⌘
        </div>
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 800,
            fontSize: 18,
            letterSpacing: "-0.03em",
            color: "var(--text-primary)",
          }}
        >
          SealedBid
        </span>
        <span
          style={{
            fontSize: 10,
            letterSpacing: "0.15em",
            textTransform: "uppercase",
            color: "var(--text-muted)",
            fontFamily: "var(--font-mono)",
            marginTop: 2,
          }}
        >
          / Sui
        </span>
      </Link>

      {/* Links */}
      <div className="nav-links" style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <NavLink href="/" active={pathname === "/" && activeHash !== "#faq"}>
          Auctions
        </NavLink>
        <NavLink href="/create" active={pathname === "/create"}>
          + Create
        </NavLink>
        {account && (
          <NavLink href="/my-bids" active={pathname === "/my-bids"}>
            My Bids
          </NavLink>
        )}
        <NavLink href="/#faq" active={pathname === "/" && activeHash === "#faq"}>
          FAQ
        </NavLink>
      </div>

      {/* Wallet */}
      <div className="nav-actions">
        <div className="nav-toggles" style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {process.env.NEXT_PUBLIC_NETWORK && (
            <span
              style={{
                fontSize: 10,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: process.env.NEXT_PUBLIC_NETWORK === "mainnet" ? "var(--green)" : "var(--accent)",
                fontFamily: "var(--font-mono)",
                padding: "3px 8px",
                border: process.env.NEXT_PUBLIC_NETWORK === "mainnet" 
                  ? "1px solid rgba(16, 185, 129, 0.3)" 
                  : "1px solid var(--accent-dim)",
                borderRadius: 2,
              }}
            >
              {process.env.NEXT_PUBLIC_NETWORK}
            </span>
          )}
          {/* Ambient Music Toggle and Volume Slider */}
          <div className="music-control-wrapper">
            <div className="music-slider-container">
              <span style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--text-muted)", fontWeight: 700 }}>VOL</span>
              <input
                type="range"
                min="0"
                max="0.4"
                step="0.01"
                value={musicVolume}
                onChange={handleVolumeChange}
                className="music-slider"
              />
            </div>
            <button
              onClick={toggleMusic}
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: "50%",
                width: 32,
                height: 32,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                fontSize: 14,
                transition: "all 0.2s ease",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
                padding: 0,
                outline: "none",
              }}
              title={isMusicPlaying ? "Mute Background Music" : "Play Background Music"}
            >
              {isMusicPlaying ? (
                <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  </svg>
                  <div className="music-visualizer playing">
                    <div className="bar" />
                    <div className="bar" />
                    <div className="bar" />
                  </div>
                </div>
              ) : (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--text-secondary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </svg>
              )}
            </button>
          </div>

          <button
            onClick={toggleTheme}
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              borderRadius: "50%",
              width: 32,
              height: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              fontSize: 14,
              transition: "all 0.2s ease",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
              padding: 0,
              outline: "none",
            }}
            title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
          >
            {theme === "light" ? (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--text-secondary)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            )}
          </button>
        </div>
        <div className="nav-wallet" style={{ display: "flex", alignItems: "center" }}>
          <ConnectButton />
        </div>
      </div>
    </nav>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: 12,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        textDecoration: "none",
        padding: "8px 14px",
        color: active ? "var(--accent)" : "var(--text-secondary)",
        borderBottom: active ? "2px solid var(--accent)" : "2px solid transparent",
        transition: "all 0.15s",
      }}
    >
      {children}
    </Link>
  );
}
