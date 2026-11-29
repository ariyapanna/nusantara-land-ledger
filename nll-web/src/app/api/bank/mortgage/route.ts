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
    const bank = body.bank === "bankB" ? "bankB" : "bankA";
    const action = body.action === "release" ? "release" : "set";

    if (!nib) {
      return NextResponse.json({ ok: false, error: "Pilih NIB terlebih dahulu." }, { status: 400 });
    }

    const rpcUrl = RPC_URLS.kantah();
    const { contract, wallet } = getSignedContract(rpcUrl, bank);
    const method = action === "release" ? "releaseMortgage" : "setMortgage";
    const receipt = await executeWriteTx(contract, method, [nib]);

    return NextResponse.json({
      ok: true,
      nib,
      bank: bank === "bankA" ? "Bank A" : "Bank B",
      action,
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
