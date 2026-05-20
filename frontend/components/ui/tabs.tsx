"use client";

import React, { createContext, useContext, useState } from "react";
import { cn } from "@/lib/utils";

interface TabsContextType {
  value: string;
  onValueChange: (value: string) => void;
}

const TabsContext = createContext<TabsContextType | null>(null);

export function Tabs({
  defaultValue,
  value: controlledValue,
  onValueChange,
  children,
  className,
}: {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const [localValue, setLocalValue] = useState(defaultValue || "");
  const activeValue = controlledValue !== undefined ? controlledValue : localValue;

  const handleValueChange = (val: string) => {
    if (controlledValue === undefined) {
      setLocalValue(val);
    }
    if (onValueChange) {
      onValueChange(val);
    }
  };

  return (
    <TabsContext.Provider value={{ value: activeValue, onValueChange: handleValueChange }}>
      <div className={cn("w-full", className)}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div style={{ borderBottom: "1px solid var(--border)" }}>
      <div role="tablist" className={cn("-mb-px flex gap-4", className)}>
        {children}
      </div>
    </div>
  );
}

export function TabsTrigger({
  value,
  children,
  className,
}: {
  value: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error("TabsTrigger must be used within Tabs");

  const isActive = ctx.value === value;

  return (
    <button
      role="tab"
      aria-selected={isActive}
      onClick={() => ctx.onValueChange(value)}
      className={cn(
        "px-4 py-2.5 font-medium transition-all duration-150 text-sm focus:outline-0",
        className
      )}
      style={{
        borderBottom: isActive ? "2px solid var(--accent)" : "2px solid transparent",
        color: isActive ? "var(--accent)" : "var(--text-muted)",
        fontWeight: isActive ? 700 : 500,
        background: "transparent",
      }}
    >
      {children}
    </button>
  );
}

export function TabsContent({
  value,
  children,
  className,
}: {
  value: string;
  children: React.ReactNode;
  className?: string;
}) {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error("TabsContent must be used within Tabs");

  const isActive = ctx.value === value;

  if (!isActive) return null;

  return (
    <div
      role="tabpanel"
      className={cn("-mt-px rounded-b-lg", className)}
      style={{
        border: "1px solid var(--border)",
        background: "var(--surface)",
        color: "var(--text-primary)",
        padding: 24,
      }}
    >
      {children}
    </div>
  );
}
