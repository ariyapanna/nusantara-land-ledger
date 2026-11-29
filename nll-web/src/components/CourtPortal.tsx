"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Gavel,
  Scale,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
} from "lucide-react";
import type { CertificateDTO } from "@/types/land";

interface CourtPortalProps {
  certificates: CertificateDTO[];
  onRefresh: () => void;
}

export default function CourtPortal({ certificates, onRefresh }: CourtPortalProps) {
  const [courtNib, setCourtNib] = useState("");
  const [courtReason, setCourtReason] = useState("Gugatan Waris PTUN #42/2026");
  const [courtLoading, setCourtLoading] = useState(false);
  const [courtFeedback, setCourtFeedback] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);

  const effectiveCourtNib = courtNib || certificates[0]?.nib || "";
  const activeCert = certificates.find((c) => c.nib === effectiveCourtNib) || null;
  const disputedCount = certificates.filter((c) => c.isDisputed).length;

  async function handleCourtAction(status: boolean) {
    setCourtFeedback(null);
    if (!effectiveCourtNib) {
      setCourtFeedback({ ok: false, message: "Belum ada NIB terdaftar." });
      return;
    }

    setCourtLoading(true);
    try {
      const res = await fetch("/api/court/dispute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nib: effectiveCourtNib,
          status,
          reason: courtReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCourtFeedback({
          ok: false,
          message: data.error || "Aksi pengadilan ditolak oleh Smart Contract.",
        });
      } else {
        setCourtFeedback({
          ok: true,
          message: status
            ? `Pengadilan (MA/PTUN) membekukan ${data.nib} dalam STATUS SENGKETA.`
            : `Pengadilan (MA/PTUN) mencabut status sengketa pada ${data.nib}.`,
          detail: `Perkara/Alasan: ${data.reason} • Block #${data.blockNumber} • TxHash: ${data.txHash}`,
        });
        onRefresh();
      }
    } catch (err) {
      setCourtFeedback({
        ok: false,
        message: err instanceof Error ? err.message : "Gagal menghubungi API Pengadilan.",
      });
    } finally {
      setCourtLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full mb-2">
            <Scale className="w-3.5 h-3.5" />
            Portal Pengadilan — Mahkamah Agung / PTUN (COURT_ROLE)
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            Penetapan & Pencabutan Status Sengketa Tanah (Blokir Hukum On-Chain)
          </h2>
          <p className="text-sm text-slate-600">
            Begitu Pengadilan membekukan suatu NIB, Smart Contract secara otomatis memblokir seluruh transaksi balik nama (PPAT) dan pemasangan Hak Tanggungan (Bank) hingga sengketa inkracht dicabut.
          </p>
        </div>

        <div className="flex gap-3 shrink-0">
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase text-rose-700">Diblokir Sengketa</div>
            <div className="text-xl font-extrabold font-mono text-rose-800">{disputedCount}</div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-center">
            <div className="text-[10px] font-bold uppercase text-emerald-700">Aktif / Bebas</div>
            <div className="text-xl font-extrabold font-mono text-emerald-800">
              {certificates.length - disputedCount}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Pengadilan */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
              <Gavel className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Eksekusi Penetapan Pengadilan</h3>
              <p className="text-xs text-slate-500">Hanya akun COURT_ROLE yang dapat mengubah status sengketa</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pilih NIB Objek Sengketa
            </label>
            <select
              value={effectiveCourtNib}
              onChange={(e) => setCourtNib(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-rose-500 outline-none"
            >
              {certificates.length === 0 ? (
                <option value="">-- Belum ada sertifikat terdaftar --</option>
              ) : (
                certificates.map((c) => (
                  <option key={c.nib} value={c.nib}>
                    {c.nib} — {c.ownerName} {c.isDisputed ? "[DALAM SENGKETA]" : "[TIDAK SENGKETA]"}
                  </option>
                ))
              )}
            </select>
          </div>

          {activeCert && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Pemilik Tercatat:</span>
                <span className="font-bold text-slate-900">{activeCert.ownerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status Hukum Saat Ini:</span>
                <span className="font-bold">
                  {activeCert.isDisputed ? (
                    <span className="text-rose-700">DIBLOKIR SENGKETA</span>
                  ) : (
                    <span className="text-emerald-700">TIDAK DALAM SENGKETA</span>
                  )}
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nomor Perkara / Alasan Penetapan (Tercatat di Event Log Blockchain)
            </label>
            <input
              type="text"
              value={courtReason}
              onChange={(e) => setCourtReason(e.target.value)}
              placeholder="Contoh: Gugatan Waris PTUN #42/2026"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-rose-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={courtLoading || !activeCert || activeCert.isDisputed}
              onClick={() => handleCourtAction(true)}
              title={
                activeCert?.isDisputed
                  ? "Sertifikat ini sudah dalam status sengketa"
                  : "Bekukan sertifikat ke status sengketa"
              }
              className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <ShieldBan className="w-4 h-4" />
              {courtLoading ? "Memproses..." : "Bekukan (Sengketa)"}
            </button>
            <button
              type="button"
              disabled={courtLoading || !activeCert || !activeCert.isDisputed}
              onClick={() => handleCourtAction(false)}
              title={
                !activeCert?.isDisputed
                  ? "Sertifikat ini tidak sedang dalam status sengketa"
                  : "Cabut status sengketa sertifikat"
              }
              className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              {courtLoading ? "Memproses..." : "Cabut Sengketa"}
            </button>
          </div>

          {courtFeedback && (
            <div
              className={`rounded-xl p-4 border-2 text-sm space-y-1 ${
                courtFeedback.ok
                  ? "bg-emerald-50 border-emerald-300 text-emerald-950"
                  : "bg-rose-50 border-rose-300 text-rose-900"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {courtFeedback.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                {courtFeedback.ok ? "Putusan Tercatat Abadi di Blockchain" : "Aksi Gagal"}
              </div>
              <p className="text-xs font-semibold">{courtFeedback.message}</p>
              {courtFeedback.detail && (
                <p className="font-mono text-[11px] break-all opacity-80">{courtFeedback.detail}</p>
              )}
            </div>
          )}
        </div>

        {/* Daftar Status Sengketa */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Monitor Status Hukum Bidang Tanah ({certificates.length})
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
                    <th className="py-2.5 pr-4">Status Sengketa</th>
                    <th className="py-2.5 pr-4">Dampak Smart Contract</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {certificates.map((c) => (
                    <tr key={c.nib} className={c.isDisputed ? "bg-rose-50/40" : ""}>
                      <td className="py-3 pr-4 font-mono font-bold text-slate-900">{c.nib}</td>
                      <td className="py-3 pr-4 font-medium text-slate-800">{c.ownerName}</td>
                      <td className="py-3 pr-4">
                        {c.isDisputed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-bold">
                            <Gavel className="w-3 h-3" /> DIBLOKIR SENGKETA
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                            Bebas Sengketa
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {c.isDisputed
                          ? "Balik nama PPAT & Agunan Bank diblokir otomatis"
                          : "Dapat diproses secara normal"}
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
