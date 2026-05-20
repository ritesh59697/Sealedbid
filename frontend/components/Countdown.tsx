"use client";

import { useEffect, useState } from "react";

interface CountdownProps {
  targetMs: number;
  onExpire?: () => void;
  label?: string;
}

export default function Countdown({ targetMs, onExpire, label }: CountdownProps) {
  const [remaining, setRemaining] = useState(Math.max(0, targetMs - Date.now()));

  useEffect(() => {
    const interval = setInterval(() => {
      const r = Math.max(0, targetMs - Date.now());
      setRemaining(r);
      if (r === 0) {
        clearInterval(interval);
        onExpire?.();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [targetMs, onExpire]);

  const hours   = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);

  const pad = (n: number) => String(n).padStart(2, "0");

  if (remaining === 0) {
    return (
      <span style={{ fontFamily: "var(--font-display)", color: "var(--text-muted)", fontSize: 20 }}>
        Expired
      </span>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {label && (
        <span className="label" style={{ marginBottom: 4 }}>
          {label}
        </span>
      )}
      <div style={{ display: "flex", alignItems: "baseline", gap: 2 }}>
        <span className="countdown">{pad(hours)}</span>
        <span style={{ color: "var(--accent-dim)", fontSize: 20, fontFamily: "var(--font-display)" }}>h</span>
        <span className="countdown" style={{ marginLeft: 6 }}>{pad(minutes)}</span>
        <span style={{ color: "var(--accent-dim)", fontSize: 20, fontFamily: "var(--font-display)" }}>m</span>
        <span className="countdown" style={{ marginLeft: 6 }}>{pad(seconds)}</span>
        <span style={{ color: "var(--accent-dim)", fontSize: 20, fontFamily: "var(--font-display)" }}>s</span>
      </div>
    </div>
  );
}
