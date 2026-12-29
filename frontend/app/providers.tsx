"use client";

import { SuiClientProvider, WalletProvider } from "@mysten/dapp-kit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient();

// Only tells the wallet kit which network we are on. Sui switched off JSON-RPC on
// these nodes, so all reads and submissions go through lib/sui.ts instead.
const networks = {
  testnet: { url: "https://fullnode.testnet.sui.io:443" },
  mainnet: { url: "https://fullnode.mainnet.sui.io:443" },
};

type Network = "mainnet" | "testnet";
const activeNetwork = (process.env.NEXT_PUBLIC_NETWORK ?? "testnet") as Network;

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SuiClientProvider
        networks={networks}
        defaultNetwork={activeNetwork as any}
      >
        <WalletProvider autoConnect>
          {children}
        </WalletProvider>
      </SuiClientProvider>
    </QueryClientProvider>
  );
}
