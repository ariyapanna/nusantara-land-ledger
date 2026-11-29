"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRightLeft,
  Gavel,
  Globe,
  Landmark,
  MapPin,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import type { CertificateDTO, NetworkStatusResponse } from "@/types/land";
import BpnPortal from "./BpnPortal";
import PpatPortal from "./PpatPortal";
import BankPortal from "./BankPortal";
import CourtPortal from "./CourtPortal";
import PublicPemdaPortal from "./PublicPemdaPortal";
import ExplorerPortal from "./ExplorerPortal";
import NetworkMonitor from "./NetworkMonitor";

type PortalTab = "bpn" | "ppat" | "bank" | "court" | "public" | "explorer" | "network";

const TABS: {
  id: PortalTab;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "bpn", label: "Portal BPN", sub: "Poligon • rpcnode", icon: MapPin },
  { id: "ppat", label: "Portal PPAT", sub: "Balik Nama • ippat", icon: ArrowRightLeft },
  { id: "bank", label: "Portal Perbankan", sub: "Bank A/B • Agunan", icon: Landmark },
  { id: "court", label: "Portal Pengadilan", sub: "MA/PTUN • Sengketa", icon: Gavel },
  { id: "public", label: "Publik & Pemda", sub: "Verifikasi & Read-Only", icon: Globe },
  { id: "explorer", label: "Explorer (Log Tx)", sub: "Mini Etherscan Live", icon: ScrollText },
  { id: "network", label: "Monitor QBFT", sub: "Live 7 Nodes", icon: Activity },
];

export default function NllShell() {
  const [activeTab, setActiveTab] = useState<PortalTab>("bpn");
  const [certificates, setCertificates] = useState<CertificateDTO[]>([]);
  const [loadingCerts, setLoadingCerts] = useState(false);
  const [networkStatus, setNetworkStatus] = useState<NetworkStatusResponse | null>(null);

  const fetchCertificates = useCallback(async () => {
    setLoadingCerts(true);
    try {
      const res = await fetch("/api/certificates?source=kantah", { cache: "no-store" });
      const data = await res.json();
      if (data.ok && Array.isArray(data.certificates)) {
        setCertificates(data.certificates);
      }
    } catch {
      // handled gracefully
    } finally {
      setLoadingCerts(false);
    }
  }, []);

  const fetchNetworkStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/network-status", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as NetworkStatusResponse;
        setNetworkStatus(data);
      }
    } catch {
      // keep previous status
    }
  }, []);

  useEffect(() => {
    fetchCertificates();
    fetchNetworkStatus();

    const interval = setInterval(() => {
      fetchNetworkStatus();
    }, 2000);

    return () => clearInterval(interval);
  }, [fetchCertificates, fetchNetworkStatus]);

  const consensusStatus = networkStatus?.consensus.status;
  const pillColor =
    consensusStatus === "optimal"
      ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
      : consensusStatus === "degraded"
      ? "bg-amber-500/20 text-amber-200 border-amber-400/40"
      : "bg-rose-500/25 text-rose-200 border-rose-400/50";

  const dotColor =
    consensusStatus === "optimal"
      ? "bg-emerald-400"
      : consensusStatus === "degraded"
      ? "bg-amber-400"
      : "bg-rose-500 animate-ping";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Institutional Navbar */}
      <header className="bg-nusantara-950 text-white border-b border-white/10 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center shadow-inner shrink-0">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight">
                Nusantara Land Ledger (NLL)
              </h1>
              <p className="text-[11px] text-slate-300">
                Consortium Blockchain Pertanahan Nasional • Hyperledger Besu QBFT (Chain ID 1337)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {networkStatus?.contract.address && (
              <button
                type="button"
                onClick={() => setActiveTab("explorer")}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 font-mono text-[11px] text-slate-300 transition"
                title="Buka Explorer Transaksi"
              >
                Kontrak:{" "}
                <span className="text-white font-semibold">
                  {networkStatus.contract.address.slice(0, 10)}...
                  {networkStatus.contract.address.slice(-6)}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab("network")}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border font-semibold transition ${pillColor}`}
            >
              <span className={`w-2 h-2 rounded-full ${dotColor}`} />
              <span>
                QBFT {networkStatus ? `${networkStatus.consensus.onlineValidators}/4` : "..."} Validator
                {networkStatus ? ` • Blok #${networkStatus.summary.highestBlock}` : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Portal Navigation Bar */}
        <div className="bg-nusantara-900/90 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1 py-2">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-left transition shrink-0 ${
                    isActive
                      ? "bg-white text-nusantara-950 shadow-sm"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-emerald-600" : "text-slate-400"}`} />
                  <div>
                    <div className="text-xs font-bold leading-tight">{tab.label}</div>
                    <div
                      className={`text-[10px] leading-tight ${
                        isActive ? "text-slate-500" : "text-slate-400"
                      }`}
                    >
                      {tab.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "bpn" && (
          <BpnPortal
            certificates={certificates}
            loadingCerts={loadingCerts}
            onRefresh={fetchCertificates}
          />
        )}
        {activeTab === "ppat" && (
          <PpatPortal certificates={certificates} onRefresh={fetchCertificates} />
        )}
        {activeTab === "bank" && (
          <BankPortal certificates={certificates} onRefresh={fetchCertificates} />
        )}
        {activeTab === "court" && (
          <CourtPortal certificates={certificates} onRefresh={fetchCertificates} />
        )}
        {activeTab === "public" && <PublicPemdaPortal certificates={certificates} />}
        {activeTab === "explorer" && <ExplorerPortal />}
        {activeTab === "network" && <NetworkMonitor status={networkStatus} />}
      </main>

      <footer className="border-t border-slate-200 bg-white py-3.5 text-center text-xs text-slate-500">
        Nusantara Land Ledger (NLL) • Hyperledger Besu 23.4.1 QBFT (4 Validator + 3 Observer) • 100% Dockerized Stack
      </footer>
    </div>
  );
}
