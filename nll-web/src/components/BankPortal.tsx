"use client";

import React, { useState } from "react";
import {
  Building2,
  CheckCircle2,
  Landmark,
  Lock,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import type { CertificateDTO } from "@/types/land";

interface BankPortalProps {
  certificates: CertificateDTO[];
  onRefresh: () => void;
}

export default function BankPortal({ certificates, onRefresh }: BankPortalProps) {
  const [selectedBank, setSelectedBank] = useState<"bankA" | "bankB">("bankA");
  const [bankNib, setBankNib] = useState("");
  const [bankLoading, setBankLoading] = useState(false);
  const [bankFeedback, setBankFeedback] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);

  const effectiveBankNib = bankNib || certificates[0]?.nib || "";
  const activeCert = certificates.find((c) => c.nib === effectiveBankNib) || null;

  async function handleBankAction(action: "set" | "release") {
    setBankFeedback(null);
    if (!effectiveBankNib) {
      setBankFeedback({ ok: false, message: "Belum ada NIB terdaftar." });
      return;
    }

    setBankLoading(true);
    try {
      const res = await fetch("/api/bank/mortgage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nib: effectiveBankNib,
          bank: selectedBank,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBankFeedback({
          ok: false,
          message: data.error || "Aksi perbankan ditolak oleh Smart Contract.",
        });
      } else {
        setBankFeedback({
          ok: true,
          message:
            action === "set"
              ? `${data.bank} berhasil memasang Hak Tanggungan pada ${data.nib}.`
              : `${data.bank} berhasil melepas Hak Tanggungan pada ${data.nib}.`,
          detail: `Block #${data.blockNumber} • TxHash: ${data.txHash}`,
        });
        onRefresh();
      }
    } catch (err) {
      setBankFeedback({
        ok: false,
        message: err instanceof Error ? err.message : "Gagal menghubungi API Perbankan.",
      });
    } finally {
      setBankLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full mb-2">
          <Landmark className="w-3.5 h-3.5" />
          Portal Perbankan (BANK_ROLE) • API Gateway → Observer Kantah
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          Manajemen Hak Tanggungan & Pencegahan Agunan Ganda
        </h2>
        <p className="text-sm text-slate-600">
          Bank A dan Bank B terhubung sebagai End-User Institusional. Sertifikat yang sudah dikunci Hak Tanggungan oleh Bank A otomatis ditolak jika dicoba diagunkan ulang ke Bank B.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Perbankan */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Kontrol Hak Tanggungan</h3>
              <p className="text-xs text-slate-500">Pilih identitas bank lalu pasang atau lepas agunan</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Identitas Aktor Bank Aktif
            </label>
            <div className="grid grid-cols-2 gap-2.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedBank("bankA")}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
                  selectedBank === "bankA"
                    ? "bg-nusantara-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Bank A (Mandiri)
              </button>
              <button
                type="button"
                onClick={() => setSelectedBank("bankB")}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
                  selectedBank === "bankB"
                    ? "bg-amber-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Bank B (BRI)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pilih NIB Sertifikat
            </label>
            <select
              value={effectiveBankNib}
              onChange={(e) => setBankNib(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-amber-500 outline-none"
            >
              {certificates.length === 0 ? (
                <option value="">-- Belum ada sertifikat terdaftar --</option>
              ) : (
                certificates.map((c) => (
                  <option key={c.nib} value={c.nib}>
                    {c.nib} — {c.ownerName}{" "}
                    {c.isMortgaged ? `(Diagunkan: ${c.mortgagedToLabel})` : "(Bebas Agunan)"}
                  </option>
                ))
              )}
            </select>
          </div>

          {activeCert && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Pemilik Sah:</span>
                <span className="font-bold text-slate-900">{activeCert.ownerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status Agunan:</span>
                <span className="font-semibold">
                  {activeCert.isMortgaged ? (
                    <span className="text-amber-700">{activeCert.mortgagedToLabel}</span>
                  ) : (
                    <span className="text-emerald-700">Bebas Hak Tanggungan</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status Sengketa:</span>
                <span className="font-semibold">
                  {activeCert.isDisputed ? (
                    <span className="text-rose-700">DIBLOKIR PENGADILAN</span>
                  ) : (
                    <span className="text-slate-700">Tidak Sengketa</span>
                  )}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={bankLoading || certificates.length === 0}
              onClick={() => handleBankAction("set")}
              className="py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <Lock className="w-4 h-4" />
              {bankLoading ? "Memproses..." : "Pasang Hak Tanggungan"}
            </button>
            <button
              type="button"
              disabled={bankLoading || certificates.length === 0}
              onClick={() => handleBankAction("release")}
              className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <Unlock className="w-4 h-4" />
              {bankLoading ? "Memproses..." : "Lepas Hak Tanggungan"}
            </button>
          </div>

          {bankFeedback && (
            <div
              className={`rounded-xl p-4 border-2 text-sm space-y-1 ${
                bankFeedback.ok
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : "bg-rose-50 border-rose-300 text-rose-900"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {bankFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                {bankFeedback.ok ? "Berhasil Dicatat On-Chain" : "DITOLAK OLEH SMART CONTRACT"}
              </div>
              <p className="text-xs font-semibold">{bankFeedback.message}</p>
              {bankFeedback.detail && (
                <p className="font-mono text-[11px] break-all opacity-80">{bankFeedback.detail}</p>
              )}
            </div>
          )}
        </div>

        {/* Daftar Status Agunan */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Daftar Status Hak Tanggungan Sertifikat ({certificates.length})
          </h3>
          {certificates.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Belum ada bidang tanah terdaftar. Silakan terbitkan sertifikat di Portal BPN.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 pr-4">NIB</th>
                    <th className="py-2.5 pr-4">Pemilik Sah</th>
                    <th className="py-2.5 pr-4">Status Agunan</th>
                    <th className="py-2.5 pr-4">Kelayakan Kredit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {certificates.map((c) => (
                    <tr key={c.nib}>
                      <td className="py-3 pr-4 font-mono font-bold text-slate-900">{c.nib}</td>
                      <td className="py-3 pr-4 font-medium text-slate-800">{c.ownerName}</td>
                      <td className="py-3 pr-4">
                        {c.isMortgaged ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-semibold">
                            <Lock className="w-3 h-3" /> {c.mortgagedToLabel}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-medium">
                            Bebas Agunan
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {c.isDisputed ? (
                          <span className="text-rose-700 font-semibold">Diblokir Sengketa MA</span>
                        ) : c.isMortgaged ? (
                          <span className="text-amber-700 font-semibold">Terkunci (Anti-Agunan Ganda)</span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">Siap Diagunkan</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
