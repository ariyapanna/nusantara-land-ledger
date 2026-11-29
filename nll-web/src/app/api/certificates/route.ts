import { NextRequest, NextResponse } from "next/server";
import {
  RPC_URLS,
  decodeRevertReason,
  getReadContract,
  mapCertificateTuple,
} from "@/lib/blockchain";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const source = request.nextUrl.searchParams.get("source") || "kantah";
  const isPemda = source === "pemda";
  const rpcUrl = isPemda ? RPC_URLS.pemda() : RPC_URLS.kantah();
  const sourceLabel = isPemda
    ? "Observer Node Pemda (observer-pemda:8545)"
    : "Observer Node Kantah Kab/Kota (rpcnode:8545)";

  try {
    const { contract, provider, config } = getReadContract(rpcUrl);
    const [rawCerts, blockNumber] = await Promise.all([
      contract.getAllCertificates(),
      provider.getBlockNumber(),
    ]);

    const certificates = Array.from(rawCerts).map((c) => mapCertificateTuple(c, config));

    return NextResponse.json({
      ok: true,
      source: isPemda ? "pemda" : "kantah",
      sourceLabel,
      rpcUrl,
      blockNumber: Number(blockNumber),
      contractAddress: config.contractAddress,
      roles: config.roles,
      certificates,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        source: isPemda ? "pemda" : "kantah",
        sourceLabel,
        error: decodeRevertReason(err),
        certificates: [],
      },
      { status: 503 }
    );
  }
}
