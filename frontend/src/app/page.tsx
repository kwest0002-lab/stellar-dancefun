"use client";

import React, { useContext, useState } from "react";
import { WalletContext } from "@/context/WalletContext";
import { WalletModal } from "@/context/components/modals/wallet-modal";
import { getNetworkLabel } from "@/services/stellar/networkConfig";

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export default function HomePage() {
  const {
    status,
    connected,
    address,
    balance,
    network,
    networkMismatch,
    authenticated,
  } = useContext(WalletContext);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">
            Stellar DanceFun
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            Stream Console
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              connected
                ? networkMismatch
                  ? "bg-amber-900"
                  : "bg-emerald-950"
                : "bg-slate-950/60"
            }`}
          />
          {connected && address ? shortAddress(address) : "Connect Wallet"}
        </button>
      </header>

      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Wallet Status
          </p>
          <p className="mt-2 text-lg font-semibold capitalize text-white">
            {status}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {authenticated
              ? "Authenticated session active"
              : connected
                ? "Connected without active API session"
                : "No wallet connected"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Network
          </p>
          <p className="mt-2 text-lg font-semibold text-white">
            {network ? getNetworkLabel(network) : "Testnet (Default)"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {networkMismatch
              ? "Wallet network differs from configured target"
              : "Matches configured Stellar network"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            XLM Balance
          </p>
          <p className="mt-2 font-mono text-lg font-semibold text-white">
            {balance ? `${balance} XLM` : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Fetched directly from Stellar Horizon
          </p>
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
        <h2 className="text-base font-semibold text-white">
          Monorepo Architecture
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          This repository is a unified full-stack TypeScript monorepo: the
          Node.js Stellar API, Horizon trade streaming engine, and CLI live in{" "}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-sky-300">
            backend/
          </code>{" "}
          and this Next.js App Router application lives in{" "}
          <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-sky-300">
            frontend/
          </code>
          .
        </p>
      </section>

      <WalletModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </main>
  );
}
