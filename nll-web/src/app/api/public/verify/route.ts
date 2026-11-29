import { NextRequest, NextResponse } from "next/server";
import {
  RPC_URLS,
  decodeRevertReason,
  getReadContract,
  mapCertificateTuple,
} from "@/lib/blockchain";
import { computeSha256Bytes32 } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const nib = String(formData.get("nib") || "").trim();
    const file = formData.get("file");

    if (!nib) {
      return NextResponse.json({ ok: false, error: "Masukkan NIB sertifikat yang ingin diverifikasi." }, { status: 400 });
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ ok: false, error: "Unggah file dokumen sertifikat untuk diperiksa hash SHA-256." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadedHash = computeSha256Bytes32(buffer);

    const { contract, config } = getReadContract(RPC_URLS.kantah());
    const rawCert = await contract.getCertificate(nib);
    const cert = mapCertificateTuple(rawCert, config);

    if (!cert.exists) {
      return NextResponse.json(
        {
          ok: false,
          notFound: true,
          uploadedHash,
          error: `Sertifikat dengan NIB "${nib}" tidak terdaftar di blockchain.`,
        },
        { status: 404 }
      );
    }

    const [hashMatches, ownerName, isDisputed, isMortgaged] = await contract.verifyCertificate(
      nib,
      uploadedHash
    );

    return NextResponse.json({
      ok: true,
      nib,
      hashMatches: Boolean(hashMatches),
      uploadedHash,
      onChainHash: cert.pdfHash,
      uploadedFileName: file.name,
      ownerName: String(ownerName),
      isDisputed: Boolean(isDisputed),
      isMortgaged: Boolean(isMortgaged),
      mortgagedTo: cert.mortgagedTo,
      mortgagedToLabel: cert.mortgagedToLabel,
      area: cert.area,
      updatedAt: cert.updatedAt,
      hasStoredDocument: cert.hasStoredDocument,
      storedFileName: cert.storedFileName,
      node: "API Gateway -> Observer Kantah (rpcnode:8545)",
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: decodeRevertReason(err) },
      { status: 400 }
    );
  }
}
