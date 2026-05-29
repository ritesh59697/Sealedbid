"use client";

import { SuiClientProvider, WalletProvider } from "@mysten/dapp-kit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { suiClient } from "@/lib/tatum";

const queryClient = new QueryClient();

// We pass standard Sui RPC nodes to the dapp-kit provider — this ensures
// wallet extensions (which send custom headers) can query public RPCs without CORS issues.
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
