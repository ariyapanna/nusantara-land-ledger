"use client";

import React, { useRef, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  FileUp,
  Gavel,
  Lock,
  ShieldAlert,
} from "lucide-react";
import type { CertificateDTO } from "@/types/land";

interface PpatPortalProps {
  certificates: CertificateDTO[];
  onRefresh: () => void;
}

export default function PpatPortal({ certificates, onRefresh }: PpatPortalProps) {
  const [selectedNib, setSelectedNib] = useState("");
  const [newOwner, setNewOwner] = useState("Andi Wijaya");
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [transferSuccess, setTransferSuccess] = useState<{
    nib: string;
    newOwner: string;
    txHash: string;
    blockNumber: number;
    pdfHash: string;
    node: string;
  } | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  const effectiveNib = selectedNib || certificates[0]?.nib || "";
  const activeCert = certificates.find((c) => c.nib === effectiveNib) || null;

  function generateSampleDeed() {
    if (!effectiveNib) return;
    const content = `AKTA JUAL BELI (AJB) & SERTIFIKAT BALIK NAMA\nNIB: ${effectiveNib}\nPemilik Sebelumnya: ${
      activeCert?.ownerName || "-"
    }\nPemilik Baru: ${newOwner || "Andi Wijaya"}\nDivalidasi oleh: PPAT melalui Observer Node IPPAT\nTanggal: ${new Date().toISOString()}\n`;
    setFile(
      new File(
        [content],
        `AJB-${effectiveNib}-${(newOwner || "PemilikBaru").replace(/\s+/g, "-")}.txt`,
        { type: "text/plain" }
      )
    );
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setTransferError(null);
    setTransferSuccess(null);

    if (!effectiveNib) {
      setTransferError("Belum ada sertifikat terdaftar. Terbitkan sertifikat terlebih dahulu di Portal BPN.");
      return;
    }
    if (!file) {
      setTransferError("Unggah dokumen AJB / sertifikat baru terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("nib", effectiveNib);
      fd.append("newOwner", newOwner.trim());
      fd.append("file", file);

      const res = await fetch("/api/ppat/transfer", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setTransferError(data.error || "Balik nama ditolak oleh Smart Contract.");
      } else {
        setTransferSuccess(data);
        onRefresh();
      }
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : "Gagal memproses transaksi balik nama.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-full mb-2">
          <ArrowRightLeft className="w-3.5 h-3.5" />
          Portal PPAT • RPC: Observer IPPAT (observer-ippat:8545)
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          Layanan Balik Nama Kepemilikan Sertifikat Tanah
        </h2>
        <p className="text-sm text-slate-600">
          PPAT memproses peralihan hak (balik nama) pada bidang tanah yang berstatus bersih (tidak terikat Hak Tanggungan Bank dan tidak sedang diblokir sengketa Pengadilan).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Transfer Form */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <h3 className="text-base font-bold text-slate-900">Formulir Balik Nama Sertifikat</h3>

          <form onSubmit={handleTransfer} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pilih NIB Sertifikat Terdaftar
              </label>
              <select
                value={effectiveNib}
                onChange={(e) => setSelectedNib(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-600 outline-none"
              >
                {certificates.length === 0 ? (
                  <option value="">-- Belum ada sertifikat terdaftar di blockchain --</option>
                ) : (
                  certificates.map((c) => (
                    <option key={c.nib} value={c.nib}>
                      {c.nib} — Pemilik: {c.ownerName}
                      {c.isDisputed ? " [SENGKETA]" : ""}
                      {c.isMortgaged ? " [DIAGUNKAN]" : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            {activeCert && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500 block">Pemilik Saat Ini</span>
                  <span className="font-semibold text-slate-900">{activeCert.ownerName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Status Pembebanan</span>
                  <span className="font-semibold">
                    {activeCert.isDisputed ? (
                      <span className="text-rose-700">Diblokir Sengketa MA</span>
                    ) : activeCert.isMortgaged ? (
                      <span className="text-amber-700">
                        Terikat Hak Tanggungan ({activeCert.mortgagedToLabel})
                      </span>
                    ) : (
                      <span className="text-emerald-700">Bersih / Dapat Dibalik Nama</span>
                    )}
                  </span>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Pemilik Baru (Pembeli / Penerima Hak)
              </label>
              <input
                type="text"
                required
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value)}
                placeholder="Contoh: Andi Wijaya"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-600 outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Dokumen Akta Jual Beli (AJB) / Sertifikat Baru
                </label>
                <button
                  type="button"
                  onClick={generateSampleDeed}
                  disabled={!effectiveNib}
                  className="text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-40"
                >
                  + Buat Contoh File AJB Cepat
                </button>
              </div>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-4 text-center cursor-pointer bg-slate-50/70 transition"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <FileUp className="w-6 h-6 mx-auto text-slate-400 mb-1.5" />
                {file ? (
                  <div className="text-xs">
                    <span className="font-semibold text-indigo-800">{file.name}</span>
                    <span className="block text-slate-500 mt-0.5">
                      {(file.size / 1024).toFixed(2)} KB • Hash SHA-256 baru akan menggantikan hash on-chain
                    </span>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Klik untuk mengunggah file akta / sertifikat baru
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || certificates.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition shadow-sm"
            >
              <ArrowRightLeft className="w-4 h-4" />
              {submitting ? "Memproses Balik Nama via Observer IPPAT..." : "Proses Balik Nama"}
            </button>
          </form>

          {transferError && (
            <div className="rounded-xl bg-rose-50 border-2 border-rose-300 p-4 text-rose-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sm text-rose-800">
                <ShieldAlert className="w-5 h-5 shrink-0 text-rose-600" />
                BALIK NAMA DITOLAK SMART CONTRACT
              </div>
              <p className="text-sm font-semibold bg-white/80 rounded-lg px-3 py-2 border border-rose-200">
                {transferError}
              </p>
            </div>
          )}

          {transferSuccess && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-4 text-emerald-950 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                Balik Nama {transferSuccess.nib} ke {transferSuccess.newOwner} Berhasil!
              </div>
              <div className="text-xs bg-white/90 rounded-lg p-3 border border-emerald-200 space-y-1">
                <div>
                  <span className="text-slate-500">Block:</span>{" "}
                  <span className="font-mono font-bold">#{transferSuccess.blockNumber}</span> •{" "}
                  <span className="text-slate-500">Node:</span> {transferSuccess.node}
                </div>
                <div className="font-mono text-[11px] break-all">
                  <span className="text-slate-500 font-sans">TxHash: </span>
                  {transferSuccess.txHash}
                </div>
                <div className="font-mono text-[11px] break-all text-emerald-800">
                  <span className="text-slate-500 font-sans">SHA-256 Baru: </span>
                  {transferSuccess.pdfHash}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Status Kelayakan Balik Nama Bidang Tanah */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Daftar Sertifikat & Status Kelayakan Balik Nama ({certificates.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik salah satu baris untuk memilih NIB secara cepat pada formulir di samping.
            </p>
          </div>

          {certificates.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Belum ada bidang tanah terdaftar. Terbitkan sertifikat terlebih dahulu di Portal BPN.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 pr-3">NIB</th>
                    <th className="py-2.5 pr-3">Pemilik Saat Ini</th>
                    <th className="py-2.5 pr-3">Kelayakan Balik Nama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {certificates.map((c) => {
                    const isSelected = c.nib === effectiveNib;
                    return (
                      <tr
                        key={c.nib}
                        onClick={() => setSelectedNib(c.nib)}
                        className={`cursor-pointer transition ${
                          isSelected ? "bg-indigo-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="py-3 pr-3 font-mono font-bold text-slate-900">{c.nib}</td>
                        <td className="py-3 pr-3 font-medium text-slate-800">{c.ownerName}</td>
                        <td className="py-3 pr-3">
                          {c.isDisputed ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                              <Gavel className="w-3 h-3" /> Terblokir Sengketa
                            </span>
                          ) : c.isMortgaged ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                              <Lock className="w-3 h-3" /> Terikat Bank
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Siap Balik Nama
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
