"use client";

import { SuiClientProvider, WalletProvider } from "@mysten/dapp-kit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { suiClient } from "@/lib/tatum";

const queryClient = new QueryClient();

// We pass a pre-configured SuiClient (with Tatum RPC) instead of
// using the default network config — this ensures ALL calls go through Tatum.
const networks = {
  testnet: { url: process.env.NEXT_PUBLIC_TATUM_RPC_URL ?? "https://sui-testnet.gateway.tatum.io" },
};

type Network = "mainnet" | "testnet";
const activeNetwork = (process.env.NEXT_PUBLIC_NETWORK ?? "testnet") as Network;

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SuiClientProvider networks={networks} defaultNetwork={activeNetwork as any}>
        <WalletProvider autoConnect>
          {children}
        </WalletProvider>
      </SuiClientProvider>
    </QueryClientProvider>
  );
}
