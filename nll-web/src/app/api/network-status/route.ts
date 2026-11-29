import { NextResponse } from "next/server";
import { RPC_URLS, loadContractConfigSafe } from "@/lib/blockchain";
import type { NetworkStatusResponse, NodeStatusDTO } from "@/types/land";

export const dynamic = "force-dynamic";

interface NodeSpec {
  id: string;
  containerName: string;
  name: string;
  institution: string;
  role: "validator" | "observer";
  rpcUrl: () => string;
  hostPort: number;
}

const NODE_SPECS: NodeSpec[] = [
  {
    id: "validator1",
    containerName: "nll-validator1",
    name: "Validator 1",
    institution: "ATR / BPN Pusat",
    role: "validator",
    rpcUrl: RPC_URLS.validator1,
    hostPort: 8551,
  },
  {
    id: "validator2",
    containerName: "nll-validator2",
    name: "Validator 2",
    institution: "Mahkamah Agung / PTUN",
    role: "validator",
    rpcUrl: RPC_URLS.validator2,
    hostPort: 8552,
  },
  {
    id: "validator3",
    containerName: "nll-validator3",
    name: "Validator 3",
    institution: "Kemenkeu / Ditjen Pajak",
    role: "validator",
    rpcUrl: RPC_URLS.validator3,
    hostPort: 8553,
  },
  {
    id: "validator4",
    containerName: "nll-validator4",
    name: "Validator 4",
    institution: "KPK / Ombudsman RI",
    role: "validator",
    rpcUrl: RPC_URLS.validator4,
    hostPort: 8554,
  },
  {
    id: "rpcnode",
    containerName: "nll-rpcnode",
    name: "Observer Kantah",
    institution: "Kantah Kab/Kota (BPN Daerah)",
    role: "observer",
    rpcUrl: RPC_URLS.kantah,
    hostPort: 8545,
  },
  {
    id: "observer-pemda",
    containerName: "nll-observer-pemda",
    name: "Observer Pemda",
    institution: "Pemerintah Daerah (Read-Only)",
    role: "observer",
    rpcUrl: RPC_URLS.pemda,
    hostPort: 8546,
  },
  {
    id: "observer-ippat",
    containerName: "nll-observer-ippat",
    name: "Observer IPPAT",
    institution: "IPPAT / Asosiasi PPAT",
    role: "observer",
    rpcUrl: RPC_URLS.ippat,
    hostPort: 8547,
  },
];

async function pollNode(spec: NodeSpec): Promise<NodeStatusDTO> {
  const url = spec.rpcUrl();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([
        { jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] },
        { jsonrpc: "2.0", id: 2, method: "net_peerCount", params: [] },
      ]),
      signal: controller.signal,
      cache: "no-store",
    });

    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const payload = (await res.json()) as Array<{ id: number; result?: string; error?: { message: string } }>;
    const blockEntry = payload.find((p) => p.id === 1);
    const peerEntry = payload.find((p) => p.id === 2);

    const blockNumber = blockEntry?.result ? parseInt(blockEntry.result, 16) : null;
    const peerCount = peerEntry?.result ? parseInt(peerEntry.result, 16) : null;

    return {
      id: spec.id,
      containerName: spec.containerName,
      name: spec.name,
      institution: spec.institution,
      role: spec.role,
      rpcInternal: url.replace(/^https?:\/\//, ""),
      hostPort: spec.hostPort,
      online: blockNumber !== null,
      blockNumber,
      peerCount,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      id: spec.id,
      containerName: spec.containerName,
      name: spec.name,
      institution: spec.institution,
      role: spec.role,
      rpcInternal: url.replace(/^https?:\/\//, ""),
      hostPort: spec.hostPort,
      online: false,
      blockNumber: null,
      peerCount: null,
      latencyMs: null,
      error: err instanceof Error ? err.message : "Offline",
    };
  }
}

export async function GET() {
  const nodes = await Promise.all(NODE_SPECS.map(pollNode));

  const validators = nodes.filter((n) => n.role === "validator");
  const observers = nodes.filter((n) => n.role === "observer");

  const onlineValidators = validators.filter((n) => n.online).length;
  const onlineObservers = observers.filter((n) => n.online).length;
  const onlineNodes = onlineValidators + onlineObservers;
  const highestBlock = nodes.reduce((max, n) => (n.blockNumber !== null && n.blockNumber > max ? n.blockNumber : max), 0);

  let status: "optimal" | "degraded" | "halted";
  let message: string;

  if (onlineValidators === 4) {
    status = "optimal";
    message = "Konsensus QBFT Optimal — 4/4 Validator Aktif";
  } else if (onlineValidators === 3) {
    status = "degraded";
    message = "Mode Fault-Tolerant — 3/4 Validator Aktif, Kuorum 2f+1 Terpenuhi";
  } else {
    status = "halted";
    message = "KUORUM GAGAL (< 3 Validator) — Pencetakan Blok & Transaksi Dihentikan demi Keamanan";
  }

  const contractCfg = loadContractConfigSafe();

  const body: NetworkStatusResponse = {
    timestamp: new Date().toISOString(),
    consensus: {
      algorithm: "QBFT (Istanbul BFT 2.0)",
      totalValidators: 4,
      onlineValidators,
      quorumRequired: 3,
      faultToleranceF: 1,
      status,
      message,
    },
    summary: {
      totalNodes: nodes.length,
      onlineNodes,
      onlineObservers,
      totalObservers: observers.length,
      highestBlock,
    },
    contract: {
      address: contractCfg?.contractAddress ?? null,
      deployedAt: contractCfg?.deployedAt ?? null,
    },
    nodes,
  };

  return NextResponse.json(body);
}
