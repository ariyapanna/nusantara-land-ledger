import { NextRequest, NextResponse } from "next/server";
import {
  RPC_URLS,
  decodeRevertReason,
  executeWriteTx,
  getSignedContract,
} from "@/lib/blockchain";
import { commitDocumentMeta, removeFileSafe, saveDocumentFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let savedFilePath: string | null = null;

  try {
    const formData = await request.formData();
    const nib = String(formData.get("nib") || "").trim();
    const newOwner = String(formData.get("newOwner") || "").trim();
    const file = formData.get("file");

    if (!nib || !newOwner) {
      return NextResponse.json(
        { ok: false, error: "NIB dan Nama Pemilik Baru wajib diisi." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { ok: false, error: "File akta jual beli / sertifikat balik nama wajib diunggah." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { meta, fullPath } = saveDocumentFile({
      nib,
      originalName: file.name || `${nib}-baliknama.txt`,
      mimeType: file.type || "application/octet-stream",
      buffer,
      actor: "PPAT (Observer IPPAT)",
    });
    savedFilePath = fullPath;

    const rpcUrl = RPC_URLS.ippat();
    const { contract, wallet } = getSignedContract(rpcUrl, "ppat");

    const receipt = await executeWriteTx(contract, "transferLand", [
      nib,
      newOwner,
      meta.sha256,
    ]);

    commitDocumentMeta(meta);

    return NextResponse.json({
      ok: true,
      nib,
      newOwner,
      pdfHash: meta.sha256,
      fileName: meta.originalName,
      txHash: receipt.txHash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      signer: wallet.address,
      node: "Observer IPPAT (observer-ippat:8545)",
    });
  } catch (err) {
    if (savedFilePath) {
      removeFileSafe(savedFilePath);
    }
    return NextResponse.json(
      {
        ok: false,
        error: decodeRevertReason(err),
        node: "Observer IPPAT (observer-ippat:8545)",
      },
      { status: 400 }
    );
  }
}
