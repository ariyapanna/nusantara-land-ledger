import { NextRequest, NextResponse } from "next/server";
import {
  COORD_SCALE,
  RPC_URLS,
  decodeRevertReason,
  executeWriteTx,
  getSignedContract,
} from "@/lib/blockchain";
import { commitDocumentMeta, removeFileSafe, saveDocumentFile } from "@/lib/storage";
import type { PointDTO } from "@/types/land";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let savedFilePath: string | null = null;

  try {
    const formData = await request.formData();
    const nib = String(formData.get("nib") || "").trim();
    const ownerName = String(formData.get("ownerName") || "").trim();
    const polygonJson = String(formData.get("polygon") || "").trim();
    const file = formData.get("file");

    if (!nib || !ownerName) {
      return NextResponse.json(
        { ok: false, error: "NIB dan Nama Pemilik wajib diisi." },
        { status: 400 }
      );
    }

    let polygonPoints: PointDTO[] = [];
    if (polygonJson) {
      try {
        const parsed = JSON.parse(polygonJson);
        if (Array.isArray(parsed)) {
          polygonPoints = parsed.map((p: any) => ({
            lat: Number(p.lat),
            lng: Number(p.lng),
          }));
        }
      } catch {
        return NextResponse.json(
          { ok: false, error: "Format JSON titik koordinat poligon tidak valid." },
          { status: 400 }
        );
      }
    } else {
      // Fallback compatibility if 4 bounding-box fields are supplied
      const minLat = Number(formData.get("minLat"));
      const maxLat = Number(formData.get("maxLat"));
      const minLng = Number(formData.get("minLng"));
      const maxLng = Number(formData.get("maxLng"));
      if ([minLat, maxLat, minLng, maxLng].every(Number.isFinite)) {
        polygonPoints = [
          { lat: minLat, lng: minLng },
          { lat: minLat, lng: maxLng },
          { lat: maxLat, lng: maxLng },
          { lat: maxLat, lng: minLng },
        ];
      }
    }

    if (
      polygonPoints.length < 3 ||
      polygonPoints.length > 20 ||
      polygonPoints.some((p) => !Number.isFinite(p.lat) || !Number.isFinite(p.lng))
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Poligon wilayah harus memiliki minimal 3 dan maksimal 20 titik koordinat (klik titik-titik sudut di peta).",
        },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { ok: false, error: "File dokumen sertifikat (PDF/TXT/gambar) wajib diunggah." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { meta, fullPath } = saveDocumentFile({
      nib,
      originalName: file.name || `${nib}.txt`,
      mimeType: file.type || "application/octet-stream",
      buffer,
      actor: "BPN (Kantah)",
    });
    savedFilePath = fullPath;

    const polygonSolidity = polygonPoints.map((p) => ({
      lat: BigInt(Math.round(p.lat * COORD_SCALE)),
      lng: BigInt(Math.round(p.lng * COORD_SCALE)),
    }));

    const rpcUrl = RPC_URLS.kantah();
    const { contract, wallet } = getSignedContract(rpcUrl, "bpn");

    const receipt = await executeWriteTx(contract, "registerLand", [
      nib,
      ownerName,
      meta.sha256,
      polygonSolidity,
    ]);

    commitDocumentMeta(meta);

    return NextResponse.json({
      ok: true,
      nib,
      ownerName,
      vertexCount: polygonPoints.length,
      pdfHash: meta.sha256,
      fileName: meta.originalName,
      fileSize: meta.size,
      txHash: receipt.txHash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      signer: wallet.address,
      node: "Observer Kantah (rpcnode:8545)",
    });
  } catch (err) {
    if (savedFilePath) {
      removeFileSafe(savedFilePath);
    }
    const reason = decodeRevertReason(err);
    return NextResponse.json(
      {
        ok: false,
        error: reason,
        node: "Observer Kantah (rpcnode:8545)",
      },
      { status: 400 }
    );
  }
}
