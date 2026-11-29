"use client";

import React from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { NetworkStatusResponse } from "@/types/land";

interface NetworkMonitorProps {
  status: NetworkStatusResponse | null;
}

export default function NetworkMonitor({ status }: NetworkMonitorProps) {
  const consensus = status?.consensus;
  const bannerStyle =
    consensus?.status === "optimal"
      ? "bg-emerald-50 border-emerald-400 text-emerald-950"
      : consensus?.status === "degraded"
      ? "bg-amber-50 border-amber-400 text-amber-950"
      : "bg-rose-50 border-rose-500 text-rose-950";

  return (
    <div className="space-y-6">
      {/* Live Consensus Status Banner */}
      <div className={`rounded-2xl border-2 p-5 shadow-sm transition-colors ${bannerStyle}`}>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            {consensus?.status === "optimal" ? (
              <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0 mt-0.5" />
            ) : consensus?.status === "degraded" ? (
              <AlertTriangle className="w-8 h-8 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <AlertOctagon className="w-8 h-8 text-rose-600 shrink-0 mt-0.5 animate-pulse" />
            )}
            <div>
              <div className="text-xs font-bold uppercase tracking-wider opacity-80">
                Status Konsensus Hyperledger Besu QBFT (N = 4, f = 1, Kuorum = 2f + 1 = 3)
              </div>
              <h2 className="text-lg md:text-xl font-extrabold mt-0.5">
                {consensus?.message || "Memuat status jaringan 7 node..."}
              </h2>
              <p className="text-xs opacity-80 mt-1">
                Auto-refresh setiap 2 detik • Pembaruan terakhir:{" "}
                <span className="font-mono">
                  {status?.timestamp ? new Date(status.timestamp).toLocaleTimeString("id-ID") : "-"}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center shrink-0">
            <div className="bg-white/80 rounded-xl px-3.5 py-2 border border-black/10">
              <div className="text-[10px] font-bold uppercase opacity-70">Validator</div>
              <div className="text-lg font-extrabold font-mono">
                {consensus ? `${consensus.onlineValidators}/4` : "-"}
              </div>
            </div>
            <div className="bg-white/80 rounded-xl px-3.5 py-2 border border-black/10">
              <div className="text-[10px] font-bold uppercase opacity-70">Observer</div>
              <div className="text-lg font-extrabold font-mono">
                {status ? `${status.summary.onlineObservers}/3` : "-"}
              </div>
            </div>
            <div className="bg-white/80 rounded-xl px-3.5 py-2 border border-black/10">
              <div className="text-[10px] font-bold uppercase opacity-70">Blok Tertinggi</div>
              <div className="text-lg font-extrabold font-mono">
                {status ? `#${status.summary.highestBlock}` : "-"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7 Nodes Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-nusantara-700" />
            Topologi Live 7 Node Konsorsium (4 Validator QBFT + 3 Observer)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {(status?.nodes || []).map((node) => (
            <div
              key={node.id}
              className={`rounded-2xl border p-4 bg-white shadow-sm transition ${
                node.online ? "border-slate-200" : "border-rose-300 bg-rose-50/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      node.role === "validator"
                        ? "bg-nusantara-900 text-white"
                        : "bg-slate-200 text-slate-800"
                    }`}
                  >
                    {node.role === "validator" ? (
                      <ShieldCheck className="w-3 h-3" />
                    ) : (
                      <Eye className="w-3 h-3" />
                    )}
                    {node.role === "validator" ? "Validator QBFT" : "Observer Node"}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 mt-1.5">{node.institution}</h4>
                  <div className="text-[11px] font-mono text-slate-500">{node.containerName}</div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                    node.online
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {node.online ? (
                    <>
                      <Wifi className="w-3 h-3" /> ONLINE
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3" /> OFFLINE
                    </>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div>
                  <span className="text-[10px] text-slate-500 block">Block Number</span>
                  <span className="font-mono font-bold text-slate-900">
                    {node.online && node.blockNumber !== null ? `#${node.blockNumber}` : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Peer Count</span>
                  <span className="font-mono font-bold text-slate-900">
                    {node.online && node.peerCount !== null ? `${node.peerCount} peers` : "—"}
                  </span>
                </div>
                <div className="col-span-2 pt-1 border-t border-slate-200/70 flex items-center justify-between text-[10px] font-mono text-slate-500">
                  <span>{node.rpcInternal}</span>
                  <span>
                    {node.online && node.latencyMs !== null ? `${node.latencyMs}ms` : `:${node.hostPort}`}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
