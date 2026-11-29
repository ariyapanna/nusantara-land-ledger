"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Blocks,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileCode2,
  RefreshCw,
  ScrollText,
  Search,
  XCircle,
} from "lucide-react";
import type { ExplorerResponse, ExplorerTxDTO } from "@/types/land";

type FilterCategory = "all" | "deploy_role" | "bpn" | "ppat" | "bank" | "court";

const CATEGORY_BADGES: Record<ExplorerTxDTO["category"], { label: string; cls: string }> = {
  deploy: { label: "Deploy Kontrak", cls: "bg-slate-800 text-white" },
  role: { label: "RBAC Role", cls: "bg-violet-100 text-violet-800" },
  bpn: { label: "BPN Terbit", cls: "bg-emerald-100 text-emerald-800" },
  ppat: { label: "PPAT Balik Nama", cls: "bg-indigo-100 text-indigo-800" },
  bank: { label: "Hak Tanggungan", cls: "bg-amber-100 text-amber-800" },
  court: { label: "Sengketa MA", cls: "bg-rose-100 text-rose-800" },
  other: { label: "Kontrak", cls: "bg-slate-100 text-slate-700" },
};

function shortHash(hash: string, head = 10, tail = 6): string {
  if (!hash || hash.length <= head + tail + 3) return hash;
  return `${hash.slice(0, head)}...${hash.slice(-tail)}`;
}

function formatTs(ts: number): string {
  if (!ts) return "-";
  return new Date(ts * 1000).toLocaleString("id-ID", {
    hour12: false,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function ExplorerPortal() {
  const [data, setData] = useState<ExplorerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [category, setCategory] = useState<FilterCategory>("all");
  const [query, setQuery] = useState("");
  const [expandedTx, setExpandedTx] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const loadExplorer = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/explorer", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as ExplorerResponse;
        setData(json);
      }
    } catch {
      // keep previous snapshot
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExplorer();
  }, [loadExplorer]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(loadExplorer, 3000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadExplorer]);

  const filteredTxs = useMemo(() => {
    const list = data?.transactions || [];
    const q = query.trim().toLowerCase();
    return list.filter((tx) => {
      if (category === "deploy_role") {
        if (tx.category !== "deploy" && tx.category !== "role") return false;
      } else if (category !== "all" && tx.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        tx.txHash.toLowerCase().includes(q) ||
        tx.method.toLowerCase().includes(q) ||
        tx.summary.toLowerCase().includes(q) ||
        tx.fromLabel.toLowerCase().includes(q) ||
        (tx.nib && tx.nib.toLowerCase().includes(q)) ||
        String(tx.blockNumber).includes(q)
      );
    });
  }, [data, category, query]);

  function copyText(text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 1500);
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-nusantara-950 text-white rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 rounded-full mb-2">
              <ScrollText className="w-3.5 h-3.5" />
              NLL Block & Transaction Explorer (Mini Etherscan)
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">
              Audit Trail & Log Transaksi On-Chain Real-Time
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Seluruh transaksi, receipt, dan event log Smart Contract dibaca langsung dari node konsorsium Hyperledger Besu (Chain ID 1337 • Zero-Gas).
            </p>
          </div>

          <div className="flex items-center gap-2 self-start">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="accent-emerald-400"
              />
              Auto-refresh 3d
            </label>
            <button
              type="button"
              onClick={loadExplorer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Blok Terkini</div>
            <div className="text-lg font-extrabold font-mono text-emerald-300">
              {data ? `#${data.latestBlock}` : "-"}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Transaksi Kontrak</div>
            <div className="text-lg font-extrabold font-mono text-white">
              {data ? data.totalTransactions : "-"}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Event Emitted</div>
            <div className="text-lg font-extrabold font-mono text-amber-300">
              {data ? data.totalEvents : "-"}
            </div>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Alamat Smart Contract</div>
            <div className="text-xs font-mono font-bold text-slate-200 truncate mt-1">
              {data?.contractAddress ? shortHash(data.contractAddress, 12, 8) : "-"}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Transactions Table + Latest Blocks */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Transactions & Event Inspector */}
        <div className="xl:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-nusantara-700" />
              Riwayat Transaksi & Event Log ({filteredTxs.length})
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari TxHash, NIB, Aktor, Blok..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:ring-2 focus:ring-nusantara-600 outline-none"
              />
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "Semua"],
                ["bpn", "BPN Terbit"],
                ["ppat", "PPAT Balik Nama"],
                ["bank", "Perbankan"],
                ["court", "Pengadilan MA"],
                ["deploy_role", "Deploy & RBAC"],
              ] as [FilterCategory, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  category === key
                    ? "bg-nusantara-900 text-white border-nusantara-900"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredTxs.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500">
              Tidak ada transaksi yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {filteredTxs.map((tx) => {
                const isOpen = expandedTx === tx.txHash;
                const badge = CATEGORY_BADGES[tx.category] || CATEGORY_BADGES.other;
                return (
                  <div key={tx.txHash} className="bg-white">
                    <div
                      onClick={() => setExpandedTx(isOpen ? null : tx.txHash)}
                      className="p-3.5 hover:bg-slate-50 cursor-pointer transition flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="flex items-start gap-2.5 flex-1 min-w-0">
                        <div className="mt-0.5 text-slate-400 shrink-0">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="font-mono text-xs font-bold text-nusantara-700">
                              {shortHash(tx.txHash, 12, 6)}
                            </span>
                            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              Block #{tx.blockNumber}
                            </span>
                            {tx.status === "SUCCESS" ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                <CheckCircle2 className="w-3 h-3" /> SUCCESS
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">
                                <XCircle className="w-3 h-3" /> REVERTED
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 leading-snug">
                            {tx.summary}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>
                              Aktor: <strong className="text-slate-700">{tx.fromLabel}</strong>
                            </span>
                            <span>
                              Method: <code className="font-mono text-slate-700">{tx.method}()</code>
                            </span>
                            <span>Gas: {Number(tx.gasUsed).toLocaleString("id-ID")}</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {formatTs(tx.timestamp)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Etherscan-style Inspector */}
                    {isOpen && (
                      <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 space-y-3 text-xs">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white rounded-xl p-3.5 border border-slate-200">
                          <div className="md:col-span-2 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] uppercase text-slate-400 block">Transaction Hash</span>
                              <span className="font-mono text-[11px] text-slate-900 break-all">{tx.txHash}</span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyText(tx.txHash);
                              }}
                              className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"
                              title="Salin TxHash"
                            >
                              {copiedHash === tx.txHash ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">From (Pengirim)</span>
                            <span className="font-semibold text-slate-900 block">{tx.fromLabel}</span>
                            <span className="font-mono text-[11px] text-slate-600 break-all">{tx.from}</span>
                          </div>

                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">To (Tujuan)</span>
                            <span className="font-semibold text-slate-900 block">
                              {tx.isContractCreation ? "[Contract Creation]" : "NusantaraLandLedger"}
                            </span>
                            <span className="font-mono text-[11px] text-slate-600 break-all">
                              {tx.to || data?.contractAddress}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">Block & Nonce</span>
                            <span className="font-mono text-slate-800">
                              Block #{tx.blockNumber} • Nonce #{tx.nonce}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">Gas & Fee</span>
                            <span className="font-mono text-slate-800">
                              {Number(tx.gasUsed).toLocaleString("id-ID")} / {Number(tx.gasLimit).toLocaleString("id-ID")} •{" "}
                              <strong className="text-emerald-700">{tx.gasPriceGwei} Gwei (Zero-Gas)</strong>
                            </span>
                          </div>
                        </div>

                        {/* Event Logs (Etherscan Logs Tab equivalent) */}
                        {tx.events.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                              Event Logs On-Chain ({tx.events.length})
                            </div>
                            {tx.events.map((ev, idx) => (
                              <div
                                key={`${tx.txHash}-ev-${idx}`}
                                className="rounded-xl bg-slate-900 text-slate-100 p-3.5 space-y-2 font-mono text-[11px]"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-emerald-400">
                                    Event: {ev.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400">LogIndex #{ev.logIndex}</span>
                                </div>
                                <div className="space-y-1 border-t border-slate-700 pt-2">
                                  {Object.entries(ev.args).map(([k, v]) => (
                                    <div key={k} className="grid grid-cols-12 gap-2">
                                      <span className="col-span-3 text-slate-400">{k}:</span>
                                      <span className="col-span-9 text-amber-200 break-all">{v}</span>
                                    </div>
                                  ))}
                                </div>
                                <details className="pt-1 border-t border-slate-800 text-[10px] text-slate-400">
                                  <summary className="cursor-pointer hover:text-slate-200">
                                    Lihat Raw Topics & Data Hex
                                  </summary>
                                  <div className="mt-1.5 space-y-1 break-all">
                                    {ev.topics.map((t, ti) => (
                                      <div key={ti}>
                                        topic[{ti}]: {t}
                                      </div>
                                    ))}
                                    <div>data: {ev.data}</div>
                                  </div>
                                </details>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Latest Blocks Sidebar */}
        <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Blocks className="w-4 h-4 text-emerald-600" />
              12 Blok QBFT Terbaru
            </h3>
            <span className="text-[10px] font-mono text-slate-500">Interval 5 detik</span>
          </div>

          <div className="divide-y divide-slate-100">
            {(data?.recentBlocks || []).map((b) => (
              <div key={b.number} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold shrink-0 ${
                      b.txCount > 0
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    #{b.number}
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-slate-800 truncate">
                      {shortHash(b.hash, 10, 6)}
                    </div>
                    <div className="text-[10px] text-slate-500">{formatTs(b.timestamp)}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      b.txCount > 0
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {b.txCount} tx
                  </span>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {Number(b.gasUsed).toLocaleString("id-ID")} gas
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
