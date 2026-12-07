"use client";

import React, { useContext, useEffect, useState } from "react";
import { WalletContext } from "../../WalletContext";
import { WALLET_ADAPTERS } from "@/lib/walletAdapters";
import { getNetworkLabel } from "@/services/stellar/networkConfig";

export interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function truncateAddress(address: string): string {
  if (address.length <= 14) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    status,
    busy,
    pendingWalletId,
    address,
    balance,
    connected,
    authenticated,
    authenticating,
    error,
    sessionError,
    network,
    networkMismatch,
    activeWalletId,
    connect,
    disconnect,
    refreshBalance,
    reauthenticate,
  } = useContext(WalletContext);

  const [availability, setAvailability] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const detected: Record<string, boolean> = {};
    for (const adapter of WALLET_ADAPTERS) {
      detected[adapter.id] = adapter.isAvailable();
    }
    setAvailability(detected);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyAddress = async () => {
    if (!address || typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission failures.
    }
  };

  const handleConnect = async (adapterId: string) => {
    await connect(adapterId);
  };

  const handleSignIn = async () => {
    try {
      await reauthenticate();
    } catch {
      // Error state is surfaced via WalletContext.sessionError.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="wallet-modal-title"
              className="text-lg font-semibold tracking-tight text-white"
            >
              {connected ? "Connected Wallet" : "Connect a Stellar Wallet"}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {connected
                ? "Manage your active Stellar account, balance, and session."
                : "Select a wallet adapter to connect to Stellar DanceFun."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet dialog"
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-sm text-slate-300 transition hover:border-slate-500 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            ✕
          </button>
        </div>

        {(error || sessionError) && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
          >
            {error ?? sessionError}
          </div>
        )}

        {connected && address ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Address
                </span>
                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-200">
                  {activeWalletId ?? "wallet"}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <code
                  title={address}
                  className="font-mono text-sm text-slate-100"
                >
                  {truncateAddress(address)}
                </code>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  XLM Balance
                </span>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-base font-semibold text-white">
                    {balance ?? "—"}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshBalance()}
                    disabled={busy}
                    className="text-xs text-sky-400 transition hover:text-sky-300 disabled:opacity-50"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Network
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      networkMismatch ? "bg-amber-400" : "bg-emerald-400"
                    }`}
                  />
                  <span className="text-sm font-medium text-white">
                    {getNetworkLabel(network)}
                  </span>
                </div>
              </div>
            </div>

            {networkMismatch && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
              >
                Your wallet network does not match the configured Stellar
                network. Switch networks in your wallet extension before
                signing transactions.
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Session Status
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-100">
                  {authenticated
                    ? "Authenticated"
                    : `Connected (${status})`}
                </p>
              </div>
              {!authenticated && (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={authenticating || busy}
                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                >
                  {authenticating ? "Signing in..." : "Sign In"}
                </button>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  disconnect();
                  onClose();
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-500"
              >
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {WALLET_ADAPTERS.map((adapter) => {
              const installed = availability[adapter.id] ?? false;
              const isPending = pendingWalletId === adapter.id;

              return (
                <div
                  key={adapter.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white">
                        {adapter.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          installed
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {installed ? "Detected" : "Not detected"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {adapter.description}
                    </p>
                  </div>

                  {installed ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConnect(adapter.id)}
                      className="shrink-0 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
                    >
                      {isPending ? "Connecting..." : "Connect"}
                    </button>
                  ) : (
                    <a
                      href={adapter.installUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
                    >
                      Install
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default WalletModal;
