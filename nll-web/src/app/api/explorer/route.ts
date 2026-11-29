import { NextResponse } from "next/server";
import { ethers } from "ethers";
import {
  RPC_URLS,
  decodeRevertReason,
  getReadContract,
  resolveActorLabel,
} from "@/lib/blockchain";
import type {
  ExplorerBlockDTO,
  ExplorerEventLogDTO,
  ExplorerResponse,
  ExplorerTxDTO,
} from "@/types/land";

export const dynamic = "force-dynamic";

const ROLE_HASH_LABELS: Record<string, string> = {
  [ethers.id("BPN_ROLE").toLowerCase()]: "BPN_ROLE",
  [ethers.id("PPAT_ROLE").toLowerCase()]: "PPAT_ROLE",
  [ethers.id("COURT_ROLE").toLowerCase()]: "COURT_ROLE",
  [ethers.id("BANK_ROLE").toLowerCase()]: "BANK_ROLE",
};

function formatRoleHash(hash: string): string {
  return ROLE_HASH_LABELS[hash.toLowerCase()] || hash;
}

export async function GET() {
  try {
    const { contract, provider, config } = getReadContract(RPC_URLS.kantah());
    const latestBlock = await provider.getBlockNumber();

    // 1. Fetch all logs emitted by NusantaraLandLedger contract since block 0
    const rawLogs = await provider.getLogs({
      address: config.contractAddress,
      fromBlock: 0,
      toBlock: latestBlock,
    });

    // Group logs by transaction hash
    const logsByTx = new Map<string, ethers.Log[]>();
    for (const log of rawLogs) {
      const list = logsByTx.get(log.transactionHash) || [];
      list.push(log);
      logsByTx.set(log.transactionHash, list);
    }

    // Collect unique tx hashes (including contract deployment tx if recorded)
    const txHashSet = new Set<string>();
    if (config.deployTxHash) {
      txHashSet.add(config.deployTxHash);
    }
    for (const txHash of Array.from(logsByTx.keys())) {
      txHashSet.add(txHash);
    }

    // Block cache to avoid duplicate eth_getBlockByNumber calls
    const blockCache = new Map<number, ethers.Block | null>();
    const getBlockCached = async (blockNumber: number): Promise<ethers.Block | null> => {
      if (blockCache.has(blockNumber)) return blockCache.get(blockNumber) ?? null;
      const b = await provider.getBlock(blockNumber);
      blockCache.set(blockNumber, b);
      return b;
    };

    // 2. Build Etherscan-style transaction items
    const txItems: ExplorerTxDTO[] = [];
    const iface = contract.interface;

    await Promise.all(
      Array.from(txHashSet).map(async (txHash) => {
        const [tx, receipt] = await Promise.all([
          provider.getTransaction(txHash),
          provider.getTransactionReceipt(txHash),
        ]);
        if (!tx || !receipt) return;

        const block = await getBlockCached(Number(receipt.blockNumber));
        const actor = resolveActorLabel(tx.from, config);
        const isContractCreation = !tx.to;

        // Parse event logs belonging to this transaction
        const txLogs = logsByTx.get(txHash) || [];
        const parsedEvents: ExplorerEventLogDTO[] = [];

        for (const lg of txLogs) {
          try {
            const parsed = iface.parseLog({
              topics: Array.from(lg.topics),
              data: lg.data,
            });
            if (parsed) {
              const argsObj: Record<string, string> = {};
              parsed.fragment.inputs.forEach((input, idx) => {
                const val = parsed.args[idx];
                let strVal = typeof val === "bigint" ? val.toString() : String(val);
                if (parsed.name === "RoleGranted" && input.name === "role") {
                  strVal = `${formatRoleHash(strVal)} (${strVal.slice(0, 12)}...)`;
                }
                if (input.name === "account" || input.name === "byBpn" || input.name === "byPpat" || input.name === "byCourt" || input.name === "byBank") {
                  const targetActor = resolveActorLabel(strVal, config);
                  if (targetActor.role !== "UNKNOWN") {
                    strVal = `${targetActor.label} (${strVal.slice(0, 10)}...)`;
                  }
                }
                argsObj[input.name || `arg${idx}`] = strVal;
              });
              parsedEvents.push({
                logIndex: Number(lg.index),
                name: parsed.name,
                args: argsObj,
                topics: Array.from(lg.topics),
                data: lg.data,
              });
            }
          } catch {
            parsedEvents.push({
              logIndex: Number(lg.index),
              name: "UnknownEvent",
              args: {},
              topics: Array.from(lg.topics),
              data: lg.data,
            });
          }
        }

        // Determine method, category, NIB, and human summary
        let method = isContractCreation ? "Contract Deploy" : "Contract Call";
        let category: ExplorerTxDTO["category"] = isContractCreation ? "deploy" : "other";
        let summary = isContractCreation
          ? `Deploy Smart Contract NusantaraLandLedger di ${config.contractAddress}`
          : "Eksekusi transaksi pada Smart Contract";
        let nib: string | null = null;

        if (!isContractCreation && tx.data && tx.data !== "0x") {
          try {
            const decodedFn = iface.parseTransaction({ data: tx.data });
            if (decodedFn) {
              method = decodedFn.name;
            }
          } catch {
            // keep default
          }
        }

        const primaryEvent = parsedEvents[0];
        if (primaryEvent) {
          switch (primaryEvent.name) {
            case "RoleGranted": {
              category = "role";
              summary = `Pemberian hak akses ${primaryEvent.args.role?.split(" ")[0] || "ROLE"} kepada ${primaryEvent.args.account || "-"}`;
              break;
            }
            case "LandRegistered": {
              category = "bpn";
              nib = primaryEvent.args.nib || null;
              const vCount = primaryEvent.args.vertexCount ? ` (${primaryEvent.args.vertexCount} titik poligon)` : "";
              summary = `Penerbitan sertifikat baru ${primaryEvent.args.nib} atas nama ${primaryEvent.args.ownerName}${vCount}`;
              break;
            }
            case "LandTransferred": {
              category = "ppat";
              nib = primaryEvent.args.nib || null;
              summary = `Balik nama ${primaryEvent.args.nib}: ${primaryEvent.args.oldOwner} → ${primaryEvent.args.newOwner}`;
              break;
            }
            case "MortgageUpdated": {
              category = "bank";
              nib = primaryEvent.args.nib || null;
              const isMort = primaryEvent.args.isMortgaged === "true";
              summary = isMort
                ? `Pemasangan Hak Tanggungan pada ${primaryEvent.args.nib} oleh ${actor.label}`
                : `Pelepasan Hak Tanggungan pada ${primaryEvent.args.nib} oleh ${actor.label}`;
              break;
            }
            case "DisputeUpdated": {
              category = "court";
              nib = primaryEvent.args.nib || null;
              const isDisp = primaryEvent.args.isDisputed === "true";
              summary = isDisp
                ? `Pembekuan SENGKETA pada ${primaryEvent.args.nib} — ${primaryEvent.args.reason || "-"}`
                : `Pencabutan status sengketa pada ${primaryEvent.args.nib} — ${primaryEvent.args.reason || "-"}`;
              break;
            }
          }
        }

        txItems.push({
          txHash: receipt.hash,
          blockNumber: Number(receipt.blockNumber),
          blockHash: receipt.blockHash,
          timestamp: block ? Number(block.timestamp) : 0,
          from: tx.from,
          fromLabel: actor.label,
          fromRole: actor.role,
          to: tx.to,
          isContractCreation,
          method,
          category,
          summary,
          nib,
          status: receipt.status === 1 ? "SUCCESS" : "REVERTED",
          gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : "0",
          gasLimit: tx.gasLimit ? tx.gasLimit.toString() : "0",
          gasPriceGwei: tx.gasPrice ? ethers.formatUnits(tx.gasPrice, "gwei") : "0",
          nonce: Number(tx.nonce),
          events: parsedEvents,
        });
      })
    );

    // Sort newest first (blockNumber desc, then nonce desc)
    txItems.sort((a, b) => {
      if (b.blockNumber !== a.blockNumber) return b.blockNumber - a.blockNumber;
      return b.nonce - a.nonce;
    });

    // 3. Fetch 12 latest blocks for the Latest Blocks panel
    const recentBlockNums: number[] = [];
    const minRecent = Math.max(0, latestBlock - 11);
    for (let n = latestBlock; n >= minRecent; n--) {
      recentBlockNums.push(n);
    }

    const recentBlocksRaw = await Promise.all(recentBlockNums.map((n) => getBlockCached(n)));
    const recentBlocks: ExplorerBlockDTO[] = recentBlocksRaw
      .filter((b): b is ethers.Block => Boolean(b))
      .map((b) => ({
        number: Number(b.number),
        hash: b.hash || "",
        timestamp: Number(b.timestamp),
        txCount: b.transactions.length,
        gasUsed: b.gasUsed.toString(),
        gasLimit: b.gasLimit.toString(),
        miner: b.miner,
      }));

    const payload: ExplorerResponse = {
      ok: true,
      chainId: 1337,
      latestBlock: Number(latestBlock),
      contractAddress: config.contractAddress,
      totalTransactions: txItems.length,
      totalEvents: rawLogs.length,
      transactions: txItems,
      recentBlocks,
    };

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        chainId: 1337,
        latestBlock: 0,
        contractAddress: "",
        totalTransactions: 0,
        totalEvents: 0,
        transactions: [],
        recentBlocks: [],
        error: decodeRevertReason(err),
      },
      { status: 503 }
    );
  }
}
