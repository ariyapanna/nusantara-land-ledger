import { NextRequest, NextResponse } from "next/server";
import { readStoredDocument } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: { nib: string } }
) {
  const nib = decodeURIComponent(context.params.nib || "").trim();
  if (!nib) {
    return NextResponse.json({ ok: false, error: "NIB tidak valid." }, { status: 400 });
  }

  const stored = readStoredDocument(nib);
  if (!stored) {
    return NextResponse.json(
      { ok: false, error: `Dokumen off-chain untuk NIB "${nib}" tidak ditemukan.` },
      { status: 404 }
    );
  }

  const safeDownloadName = stored.meta.originalName.replace(/["\r\n]/g, "_");

  return new NextResponse(new Uint8Array(stored.buffer), {
    status: 200,
    headers: {
      "Content-Type": stored.meta.mimeType || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeDownloadName}"`,
      "Content-Length": String(stored.buffer.length),
      "X-NLL-SHA256": stored.meta.sha256,
    },
  });
}
