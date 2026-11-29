"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileUp,
  RefreshCw,
  Server,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import type { CertificateDTO } from "@/types/land";

const LandMap = dynamic(() => import("./LandMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[420px] w-full rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center text-sm text-slate-500">
      Memuat peta spasial Observer Pemda...
    </div>
  ),
});

interface PublicPemdaPortalProps {
  certificates: CertificateDTO[];
}

interface VerifyResponse {
  ok: boolean;
  nib?: string;
  hashMatches?: boolean;
  uploadedHash?: string;
  onChainHash?: string;
  uploadedFileName?: string;
  ownerName?: string;
  isDisputed?: boolean;
  isMortgaged?: boolean;
  mortgagedToLabel?: string | null;
  hasStoredDocument?: boolean;
  storedFileName?: string | null;
  error?: string;
}

export default function PublicPemdaPortal({ certificates }: PublicPemdaPortalProps) {
  const [subTab, setSubTab] = useState<"verify" | "pemda">("verify");

  // Public verification state
  const [nib, setNib] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyRes, setVerifyRes] = useState<VerifyResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Pemda observer read-only state
  const [pemdaCerts, setPemdaCerts] = useState<CertificateDTO[]>([]);
  const [pemdaBlock, setPemdaBlock] = useState<number | null>(null);
  const [pemdaSourceLabel, setPemdaSourceLabel] = useState(
    "Observer Node Pemda (observer-pemda:8545)"
  );
  const [pemdaLoading, setPemdaLoading] = useState(false);
  const [pemdaError, setPemdaError] = useState<string | null>(null);

  const loadPemdaData = useCallback(async () => {
    setPemdaLoading(true);
    setPemdaError(null);
    try {
      const res = await fetch("/api/certificates?source=pemda", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPemdaError(data.error || "Observer Node Pemda sedang offline.");
        setPemdaCerts([]);
      } else {
        setPemdaCerts(data.certificates || []);
        setPemdaBlock(data.blockNumber ?? null);
        if (data.sourceLabel) setPemdaSourceLabel(data.sourceLabel);
      }
    } catch (err) {
      setPemdaError(err instanceof Error ? err.message : "Gagal membaca dari Observer Node Pemda.");
    } finally {
      setPemdaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === "pemda") {
      loadPemdaData();
    }
  }, [subTab, loadPemdaData]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setVerifyRes(null);

    if (!nib.trim()) {
      setVerifyRes({ ok: false, error: "Masukkan NIB terlebih dahulu." });
      return;
    }
    if (!file) {
      setVerifyRes({ ok: false, error: "Unggah file dokumen sertifikat untuk diverifikasi." });
      return;
    }

    setVerifying(true);
    try {
      const fd = new FormData();
      fd.append("nib", nib.trim());
      fd.append("file", file);

      const res = await fetch("/api/public/verify", { method: "POST", body: fd });
      const data = (await res.json()) as VerifyResponse;
      setVerifyRes(data);
    } catch (err) {
      setVerifyRes({
        ok: false,
        error: err instanceof Error ? err.message : "Gagal memverifikasi dokumen.",
      });
    } finally {
      setVerifying(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) setFile(dropped);
  }

  return (
    <div className="space-y-6">
      {/* Sub-tab Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Portal Publik & Pemerintah Daerah</h2>
          <p className="text-xs text-slate-600">
            Verifikasi keaslian dokumen SHA-256 untuk masyarakat & dashboard transparansi read-only untuk Pemda.
          </p>
        </div>
        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setSubTab("verify")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
              subTab === "verify"
                ? "bg-nusantara-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Verifikasi Masyarakat
          </button>
          <button
            type="button"
            onClick={() => setSubTab("pemda")}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
              subTab === "pemda"
                ? "bg-nusantara-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Dashboard Pemda (Read-Only)
          </button>
        </div>
      </div>

      {/* TAB A: VERIFIKASI MASYARAKAT */}
      {subTab === "verify" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cek Keaslian Dokumen Sertifikat (SHA-256 On-Chain)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Unggah salinan sertifikat (PDF/TXT/gambar) untuk membandingkan sidik jari kriptografis SHA-256 terhadap catatan abadi di blockchain.
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Identifikasi Bidang (NIB)
                </label>
                <input
                  type="text"
                  required
                  value={nib}
                  onChange={(e) => setNib(e.target.value)}
                  placeholder="Contoh: NIB-001"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono focus:ring-2 focus:ring-nusantara-600 outline-none"
                />
                {certificates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-[11px] text-slate-500 self-center">Pilih cepat:</span>
                    {certificates.map((c) => (
                      <button
                        key={c.nib}
                        type="button"
                        onClick={() => setNib(c.nib)}
                        className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
                      >
                        {c.nib}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Drag-and-Drop File Dokumen Sertifikat
                </label>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                    isDragging
                      ? "border-nusantara-600 bg-blue-50"
                      : "border-slate-300 hover:border-nusantara-600 bg-slate-50/70"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <FileUp className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                  {file ? (
                    <div className="text-xs">
                      <div className="font-bold text-nusantara-900">{file.name}</div>
                      <div className="text-slate-500 mt-0.5">{(file.size / 1024).toFixed(2)} KB</div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-600">
                      Tarik & lepaskan file dokumen di sini, atau klik untuk memilih file
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-2.5 px-4 rounded-xl bg-nusantara-900 hover:bg-nusantara-800 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition"
              >
                <ShieldCheck className="w-4 h-4" />
                {verifying ? "Memeriksa Hash SHA-256 ke Blockchain..." : "Verifikasi Keaslian Sertifikat"}
              </button>
            </form>

            {/* Download Original Documents Box for Demo Tampering */}
            {certificates.some((c) => c.hasStoredDocument) && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                <div className="text-xs font-bold text-slate-800">
                  Unduh Dokumen Asli Tersimpan (untuk Simulasi Manipulasi 1 Karakter)
                </div>
                <p className="text-[11px] text-slate-600">
                  Unduh dokumen asli di bawah, uji verifikasi (hasil: ASLI), lalu ubah 1 huruf saja dan unggah ulang untuk membuktikan deteksi pemalsuan.
                </p>
                <div className="flex flex-wrap gap-2">
                  {certificates
                    .filter((c) => c.hasStoredDocument)
                    .map((c) => (
                      <a
                        key={c.nib}
                        href={`/api/documents/${encodeURIComponent(c.nib)}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-nusantara-900 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh Asli {c.nib} ({c.storedFileName})
                      </a>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Verification Result Card */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col justify-center">
            {!verifyRes ? (
              <div className="text-center py-12 text-slate-400 space-y-2">
                <ShieldCheck className="w-12 h-12 mx-auto opacity-40" />
                <div className="text-sm font-semibold text-slate-600">
                  Hasil Verifikasi Akan Tampil di Sini
                </div>
                <p className="text-xs max-w-sm mx-auto">
                  Masukkan NIB dan unggah file sertifikat untuk mencocokkan hash SHA-256 secara real-time dengan Smart Contract.
                </p>
              </div>
            ) : !verifyRes.ok ? (
              <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-6 text-center space-y-2">
                <ShieldX className="w-12 h-12 mx-auto text-rose-600" />
                <div className="text-base font-extrabold text-rose-800">
                  VERIFIKASI GAGAL / TIDAK TERDAFTAR
                </div>
                <p className="text-sm text-rose-900 font-medium">{verifyRes.error}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {verifyRes.hashMatches ? (
                  <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 p-5 text-center space-y-1.5">
                    <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-600" />
                    <div className="text-lg font-extrabold text-emerald-900 tracking-tight">
                      SERTIFIKAT ASLI & TERVERIFIKASI
                    </div>
                    <p className="text-xs text-emerald-800">
                      Hash SHA-256 dokumen cocok 100% dengan catatan on-chain di Nusantara Land Ledger.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-rose-50 border-2 border-rose-500 p-5 text-center space-y-1.5">
                    <ShieldX className="w-12 h-12 mx-auto text-rose-600" />
                    <div className="text-lg font-extrabold text-rose-900 tracking-tight">
                      TERINDIKASI PALSU / DOKUMEN DIMODIFIKASI
                    </div>
                    <p className="text-xs text-rose-800">
                      Hash SHA-256 dokumen yang diunggah BERBEDA dari dokumen resmi yang tercatat pada blockchain!
                    </p>
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-slate-500 block">NIB</span>
                      <span className="font-mono font-bold text-slate-900 text-sm">{verifyRes.nib}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Pemilik Sah On-Chain</span>
                      <span className="font-bold text-slate-900 text-sm">{verifyRes.ownerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Status Agunan (Bank)</span>
                      <span className="font-semibold">
                        {verifyRes.isMortgaged ? (
                          <span className="text-amber-700">
                            Diagunkan ({verifyRes.mortgagedToLabel})
                          </span>
                        ) : (
                          <span className="text-emerald-700">Bebas Hak Tanggungan</span>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Status Sengketa (MA)</span>
                      <span className="font-semibold">
                        {verifyRes.isDisputed ? (
                          <span className="text-rose-700">DALAM SENGKETA (DIBLOKIR)</span>
                        ) : (
                          <span className="text-emerald-700">Tidak Dalam Sengketa</span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-1.5 font-mono text-[11px]">
                    <div>
                      <span className="font-sans text-slate-500 block">SHA-256 Dokumen Diunggah:</span>
                      <span className={`break-all ${verifyRes.hashMatches ? "text-emerald-700" : "text-rose-700 font-bold"}`}>
                        {verifyRes.uploadedHash}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-slate-500 block">SHA-256 Resmi On-Chain:</span>
                      <span className="break-all text-slate-800">{verifyRes.onChainHash}</span>
                    </div>
                  </div>

                  {verifyRes.hasStoredDocument && verifyRes.nib && (
                    <div className="pt-2 border-t border-slate-200">
                      <a
                        href={`/api/documents/${encodeURIComponent(verifyRes.nib)}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-nusantara-900 hover:bg-nusantara-800 text-white text-xs font-semibold transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh Dokumen Asli ({verifyRes.storedFileName})
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB B: DASHBOARD PEMDA (READ-ONLY VIA OBSERVER PEMDA) */}
      {subTab === "pemda" && (
        <div className="space-y-5">
          <div className="bg-emerald-950 text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                <Server className="w-4 h-4 text-emerald-300" />
              </div>
              <div>
                <div className="text-xs font-bold text-emerald-300">
                  Sumber: {pemdaSourceLabel}
                </div>
                <div className="text-xs text-emerald-100/80">
                  Mode Read-Only Sinkronisasi P2P • Block Terkini:{" "}
                  <span className="font-mono font-bold text-white">
                    {pemdaBlock !== null ? `#${pemdaBlock}` : "-"}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={loadPemdaData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition self-start"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pemdaLoading ? "animate-spin" : ""}`} />
              Segarkan dari Observer Pemda
            </button>
          </div>

          {pemdaError && (
            <div className="rounded-xl bg-rose-50 border border-rose-300 p-4 text-sm text-rose-800 font-semibold">
              {pemdaError}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Peta Tata Ruang & Kepemilikan Bidang Tanah (Replika Observer Pemda)
            </h3>
            <LandMap certificates={pemdaCerts} heightClass="h-[380px]" />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Tabel Bidang Tanah Terdaftar — Read-Only ({pemdaCerts.length} Sertifikat)
            </h3>
            {pemdaCerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada bidang tanah yang tercatat di replika Observer Node Pemda.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 pr-4">NIB</th>
                      <th className="py-2.5 pr-4">Pemilik Sah</th>
                      <th className="py-2.5 pr-4">Geometri Poligon</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">SHA-256 Dokumen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pemdaCerts.map((c) => (
                      <tr key={c.nib}>
                        <td className="py-2.5 pr-4 font-mono font-bold text-slate-900">{c.nib}</td>
                        <td className="py-2.5 pr-4 font-medium text-slate-800">{c.ownerName}</td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600">
                          <span className="font-sans font-semibold text-slate-800">
                            {c.polygon?.length || 4} titik sudut
                          </span>
                          <br />
                          Lat [{c.area.minLat.toFixed(5)}..{c.area.maxLat.toFixed(5)}]
                        </td>
                        <td className="py-2.5 pr-4">
                          {c.isDisputed ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                              Sengketa
                            </span>
                          ) : c.isMortgaged ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                              Diagunkan
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                              Aktif
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500">
                          {c.pdfHash.slice(0, 18)}...
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
