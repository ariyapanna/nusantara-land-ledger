import { NextRequest, NextResponse } from "next/server";
import {
  RPC_URLS,
  decodeRevertReason,
  executeWriteTx,
  getSignedContract,
} from "@/lib/blockchain";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const nib = String(body.nib || "").trim();
    const status = Boolean(body.status);
    const reason =
      String(body.reason || "").trim() ||
      (status ? "Penetapan Sengketa PTUN / MA" : "Pencabutan Status Sengketa (Inkracht)");

    if (!nib) {
      return NextResponse.json({ ok: false, error: "Pilih NIB terlebih dahulu." }, { status: 400 });
    }

    const rpcUrl = RPC_URLS.kantah();
    const { contract, wallet } = getSignedContract(rpcUrl, "court");
    const receipt = await executeWriteTx(contract, "setDisputeStatus", [nib, status, reason]);

    return NextResponse.json({
      ok: true,
      nib,
      status,
      reason,
      txHash: receipt.txHash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed,
      signer: wallet.address,
      node: "API Gateway -> Observer Kantah (rpcnode:8545)",
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: decodeRevertReason(err),
        node: "API Gateway -> Observer Kantah (rpcnode:8545)",
      },
      { status: 400 }
    );
  }
}
