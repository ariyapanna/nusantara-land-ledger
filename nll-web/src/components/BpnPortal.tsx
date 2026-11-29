"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  FileUp,
  MapPin,
  MousePointerClick,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import type { CertificateDTO, PointDTO } from "@/types/land";

const LandMap = dynamic(() => import("./LandMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[520px] w-full rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center text-sm text-slate-500">
      Memuat peta poligon interaktif...
    </div>
  ),
});

interface BpnPortalProps {
  certificates: CertificateDTO[];
  loadingCerts: boolean;
  onRefresh: () => void;
}

interface RegisterSuccess {
  nib: string;
  ownerName: string;
  vertexCount: number;
  pdfHash: string;
  fileName: string;
  txHash: string;
  blockNumber: number;
  gasUsed: string;
  node: string;
}

interface DemoPreset {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  tone: "emerald" | "rose" | "blue";
  nib: string;
  ownerName: string;
  polygon: PointDTO[];
  fileName: string;
  fileContent: string;
}

const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "valid-l-shape",
    label: "Isi Data Sah (NIB-001 - Budi Santoso)",
    subtitle: "Poligon bentuk huruf L (6 titik sudut)",
    badge: "Preset 1 • Poligon L Sah",
    tone: "emerald",
    nib: "NIB-001",
    ownerName: "Budi Santoso",
    polygon: [
      { lat: -6.2500, lng: 106.6100 },
      { lat: -6.2500, lng: 106.6112 },
      { lat: -6.2494, lng: 106.6112 },
      { lat: -6.2494, lng: 106.6106 },
      { lat: -6.2490, lng: 106.6106 },
      { lat: -6.2490, lng: 106.6100 },
    ],
    fileName: "SHM-NIB-001-Budi-Santoso.txt",
    fileContent:
      "SERTIFIKAT HAK MILIK (SHM)\nNomor Identifikasi Bidang: NIB-001\nPemegang Hak: Budi Santoso\nLokasi: Kel. Babakan, Kota Tangerang, Banten\nBentuk Bidang: Poligon Huruf L (6 Titik Sudut)\nDiterbitkan oleh: Kantor Pertanahan (ATR/BPN) melalui Nusantara Land Ledger\n",
  },
  {
    id: "overlap-triangle",
    label: "Isi Data Mafia Tanah Overlap (NIB-999)",
    subtitle: "Poligon segitiga menyerobot sebagian NIB-001",
    badge: "Preset 2 • Uji Tolak Overlap",
    tone: "rose",
    nib: "NIB-999",
    ownerName: "Mafia Tanah (PT Serobot Lahan)",
    polygon: [
      { lat: -6.2496, lng: 106.6103 },
      { lat: -6.2496, lng: 106.6115 },
      { lat: -6.2487, lng: 106.6109 },
    ],
    fileName: "SHM-NIB-999-Mafia-Overlap.txt",
    fileContent:
      "SERTIFIKAT HAK MILIK GANDA (SIMULASI MAFIA TANAH)\nNomor Identifikasi Bidang: NIB-999\nPemegang Hak: Mafia Tanah (PT Serobot Lahan)\nCatatan: Poligon segitiga menyerobot sebagian bidang NIB-001!\n",
  },
  {
    id: "valid-notch",
    label: "Isi Data Sah Berdampingan (NIB-002 - Siti Aminah)",
    subtitle: "Poligon trapesium pas di lekukan L NIB-001",
    badge: "Preset 3 • Pas di Lekukan L",
    tone: "blue",
    nib: "NIB-002",
    ownerName: "Siti Aminah",
    polygon: [
      { lat: -6.2494, lng: 106.6106 },
      { lat: -6.2494, lng: 106.6112 },
      { lat: -6.2487, lng: 106.6114 },
      { lat: -6.2487, lng: 106.6106 },
    ],
    fileName: "SHM-NIB-002-Siti-Aminah.txt",
    fileContent:
      "SERTIFIKAT HAK MILIK (SHM)\nNomor Identifikasi Bidang: NIB-002\nPemegang Hak: Siti Aminah\nLokasi: Kel. Babakan, Kota Tangerang, Banten (Pas di lekukan kanan-atas NIB-001)\nBentuk Bidang: Poligon Trapesium (4 Titik Sudut)\nDiterbitkan oleh: Kantor Pertanahan (ATR/BPN) melalui Nusantara Land Ledger\n",
  },
];

export default function BpnPortal({ certificates, loadingCerts, onRefresh }: BpnPortalProps) {
  const [nib, setNib] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [points, setPoints] = useState<PointDTO[]>([]);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<RegisterSuccess | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleAddPointFromMap(pt: PointDTO) {
    setPoints((prev) => {
      if (prev.length >= 20) return prev;
      return [...prev, pt];
    });
  }

  function handleAddManualPoint() {
    if (points.length >= 20) return;
    const base = points[points.length - 1] || { lat: -6.2495, lng: 106.6105 };
    setPoints((prev) => [
      ...prev,
      {
        lat: Number((base.lat + 0.0003).toFixed(6)),
        lng: Number((base.lng + 0.0003).toFixed(6)),
      },
    ]);
  }

  function handleUpdatePoint(index: number, field: "lat" | "lng", value: string) {
    const num = Number(value);
    setPoints((prev) =>
      prev.map((pt, idx) =>
        idx === index ? { ...pt, [field]: Number.isFinite(num) ? num : pt[field] } : pt
      )
    );
  }

  function handleRemovePoint(index: number) {
    setPoints((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleUndoPoint() {
    setPoints((prev) => prev.slice(0, -1));
  }

  function handleClearPoints() {
    setPoints([]);
  }

  function applyPreset(preset: DemoPreset) {
    setNib(preset.nib);
    setOwnerName(preset.ownerName);
    setPoints(preset.polygon.map((p) => ({ ...p })));
    setFile(new File([preset.fileContent], preset.fileName, { type: "text/plain" }));
    setFitTrigger((n) => n + 1);
    setErrorMsg(null);
    setSuccess(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccess(null);

    if (points.length < 3) {
      setErrorMsg(
        "Poligon wilayah membutuhkan minimal 3 titik koordinat. Klik titik-titik sudut wilayah pada peta di sebelah kanan (atau gunakan tombol Quick-Fill)."
      );
      return;
    }

    if (!file) {
      setErrorMsg("Unggah file dokumen sertifikat terlebih dahulu (atau klik tombol Quick-Fill Demo).");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("nib", nib.trim());
      fd.append("ownerName", ownerName.trim());
      fd.append("polygon", JSON.stringify(points));
      fd.append("file", file);

      const res = await fetch("/api/bpn/register", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Transaksi ditolak oleh Smart Contract.");
      } else {
        setSuccess(data as RegisterSuccess);
        setPoints([]);
        onRefresh();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghubungi server API BPN.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Quick-Fill Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full mb-2">
              <MapPin className="w-3.5 h-3.5" />
              Portal BPN (Kantah) • RPC: Observer Kantah (rpcnode:8545)
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Penerbitan Sertifikat Tanah Berbasis Poligon Interaktif (On-Chain + Off-Chain)
            </h2>
            <p className="text-sm text-slate-600">
              Klik titik-titik sudut wilayah langsung di peta (3–20 titik) untuk membentuk poligon fleksibel. Smart Contract memeriksa geometri 2D eksak anti-tumpang tindih secara otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingCerts ? "animate-spin" : ""}`} />
            Segarkan Data Chain
          </button>
        </div>

        {/* 3 Quick-Fill Demo Presets */}
        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Quick-Fill Demo Poligon (Menunjukkan Keunggulan Poligon Bentuk L & Lekukan vs Bounding Box)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {DEMO_PRESETS.map((preset) => {
              const colorClasses =
                preset.tone === "emerald"
                  ? "border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-emerald-900"
                  : preset.tone === "rose"
                  ? "border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-rose-900"
                  : "border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-blue-900";
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`text-left p-3 rounded-xl border transition shadow-sm ${colorClasses}`}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                    {preset.badge}
                  </div>
                  <div className="text-xs font-semibold mt-0.5 leading-snug">{preset.label}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{preset.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split: Form & Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-nusantara-600 focus:border-nusantara-600 outline-none font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Pemilik Sah
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-nusantara-600 focus:border-nusantara-600 outline-none"
                />
              </div>
            </div>

            {/* Polygon Vertex List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Titik Sudut Poligon ({points.length}/20 titik • min. 3)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddManualPoint}
                    disabled={points.length >= 20}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 disabled:opacity-40"
                    title="Tambah titik manual"
                  >
                    <Plus className="w-3 h-3" /> Titik
                  </button>
                  <button
                    type="button"
                    onClick={handleUndoPoint}
                    disabled={points.length === 0}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700 disabled:opacity-40"
                    title="Batalkan titik terakhir"
                  >
                    <Undo2 className="w-3 h-3" /> Undo
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPoints}
                    disabled={points.length === 0}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 disabled:opacity-40"
                    title="Hapus semua titik"
                  >
                    <Trash2 className="w-3 h-3" /> Reset
                  </button>
                </div>
              </div>

              {points.length === 0 ? (
                <div className="rounded-xl border border-dashed border-blue-300 bg-blue-50/50 p-3.5 text-xs text-blue-900 flex items-start gap-2">
                  <MousePointerClick className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Klik langsung di peta sebelah kanan untuk menitik-nitikkan batas wilayah tanah, atau pilih salah satu tombol <strong>Quick-Fill Demo</strong> di atas.
                  </span>
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 border border-slate-200 rounded-xl p-2 bg-slate-50/70">
                  {points.map((pt, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-1.5 items-center bg-white rounded-lg px-2 py-1.5 border border-slate-200"
                    >
                      <span className="col-span-2 text-[11px] font-mono font-bold text-blue-700">
                        T{idx + 1}
                      </span>
                      <input
                        type="number"
                        step="0.000001"
                        value={pt.lat}
                        onChange={(e) => handleUpdatePoint(idx, "lat", e.target.value)}
                        aria-label={`Latitude titik ${idx + 1}`}
                        className="col-span-4 px-1.5 py-1 text-[11px] font-mono rounded border border-slate-300 outline-none focus:border-blue-500"
                      />
                      <input
                        type="number"
                        step="0.000001"
                        value={pt.lng}
                        onChange={(e) => handleUpdatePoint(idx, "lng", e.target.value)}
                        aria-label={`Longitude titik ${idx + 1}`}
                        className="col-span-5 px-1.5 py-1 text-[11px] font-mono rounded border border-slate-300 outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemovePoint(idx)}
                        className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                        title="Hapus titik ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Dokumen Sertifikat Off-Chain (PDF / TXT / Gambar)
              </label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-nusantara-600 rounded-xl p-4 text-center cursor-pointer transition bg-slate-50/70"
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
                    <div className="font-semibold text-nusantara-800">{file.name}</div>
                    <div className="text-slate-500 mt-0.5">
                      {(file.size / 1024).toFixed(2)} KB • Akan disimpan off-chain & di-hash SHA-256
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Klik untuk pilih file PDF/TXT/gambar, atau gunakan tombol Quick-Fill di atas
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-nusantara-900 hover:bg-nusantara-800 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition shadow-sm"
            >
              <Upload className="w-4 h-4" />
              {submitting ? "Memvalidasi Geometri & Konsensus QBFT..." : "Terbitkan Sertifikat Poligon ke Blockchain"}
            </button>
          </form>

          {/* Error Banner (Smart Contract Rejection) */}
          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border-2 border-rose-300 p-4 text-rose-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sm text-rose-800">
                <ShieldAlert className="w-5 h-5 shrink-0 text-rose-600" />
                TRANSAKSI DITOLAK SMART CONTRACT
              </div>
              <p className="text-sm font-semibold leading-relaxed bg-white/80 rounded-lg px-3 py-2 border border-rose-200">
                {errorMsg}
              </p>
              <p className="text-[11px] text-rose-700 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Dokumen tidak dicatat ke buku besar blockchain dan tidak menimpa data sah.
              </p>
            </div>
          )}

          {/* Success Receipt Card */}
          {success && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-4 text-emerald-950 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                Sertifikat {success.nib} ({success.vertexCount} Titik Poligon) Tercatat On-Chain!
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs bg-white/90 rounded-lg p-3 border border-emerald-200">
                <div>
                  <span className="text-slate-500 block">Block Number</span>
                  <span className="font-mono font-bold text-slate-900">#{success.blockNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Node RPC</span>
                  <span className="font-semibold text-slate-900">{success.node}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block">Transaction Hash (TxHash)</span>
                  <span className="font-mono text-[11px] break-all text-slate-800">{success.txHash}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 block">SHA-256 Dokumen ({success.fileName})</span>
                  <span className="font-mono text-[11px] break-all text-emerald-800">{success.pdfHash}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Interactive Map Card */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Peta Spasial Interaktif ({certificates.length} Bidang Terdaftar)
              </h3>
              <p className="text-xs text-slate-500">
                Klik langsung pada peta untuk menitikkan koordinat poligon (T1, T2, T3, ...).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFitTrigger((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 border border-slate-200 self-start"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Fokus Peta
            </button>
          </div>
          <LandMap
            certificates={certificates}
            draftPoints={points}
            draftLabel={nib ? `Draft: ${nib}` : "Draft Poligon Baru"}
            interactive={true}
            onAddPoint={handleAddPointFromMap}
            fitTrigger={fitTrigger}
            heightClass="h-[520px]"
          />
        </div>
      </div>
    </div>
  );
}
