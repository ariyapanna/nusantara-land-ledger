import fs from "fs";
import { ethers } from "ethers";
import type { CertificateDTO, PointDTO } from "@/types/land";
import { getDocumentMeta } from "./storage";

export const BESU_TX_OPTS = {
  gasLimit: 2500000,
  gasPrice: 0,
} as const;

export const COORD_SCALE = 1_000_000;

export interface ContractConfig {
  contractName?: string;
  contractAddress: string;
  chainId?: number;
  deployedAt?: string;
  deployTxHash?: string | null;
  deployBlockNumber?: number | null;
  roles: {
    admin: string;
    bpn: string;
    ppat: string;
    court: string;
    bankA: string;
    bankB: string;
  };
  abi: ethers.InterfaceAbi;
}

export type RoleKey = "admin" | "bpn" | "ppat" | "court" | "bankA" | "bankB";

export const RPC_URLS = {
  kantah: () => process.env.RPC_OBSERVER_KANTAH || "http://rpcnode:8545",
  pemda: () => process.env.RPC_OBSERVER_PEMDA || "http://observer-pemda:8545",
  ippat: () => process.env.RPC_OBSERVER_IPPAT || "http://observer-ippat:8545",
  validator1: () => process.env.RPC_VALIDATOR_1 || "http://validator1:8545",
  validator2: () => process.env.RPC_VALIDATOR_2 || "http://validator2:8545",
  validator3: () => process.env.RPC_VALIDATOR_3 || "http://validator3:8545",
  validator4: () => process.env.RPC_VALIDATOR_4 || "http://validator4:8545",
};

const ROLE_PK_ENV: Record<RoleKey, string> = {
  admin: "PK_ADMIN",
  bpn: "PK_BPN",
  ppat: "PK_PPAT",
  court: "PK_COURT",
  bankA: "PK_BANK_A",
  bankB: "PK_BANK_B",
};

export function loadContractConfig(): ContractConfig {
  const configPath = process.env.CONTRACT_CONFIG_PATH || "/shared/contract.json";
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `Konfigurasi kontrak belum tersedia di ${configPath}. Pastikan container nll-deployer telah selesai berjalan.`
    );
  }
  const raw = fs.readFileSync(configPath, "utf8");
  const parsed = JSON.parse(raw) as ContractConfig;
  if (!parsed.contractAddress || !parsed.abi) {
    throw new Error(`Format ${configPath} tidak valid (contractAddress / abi tidak ditemukan).`);
  }
  return parsed;
}

export function loadContractConfigSafe(): ContractConfig | null {
  try {
    return loadContractConfig();
  } catch {
    return null;
  }
}

export function createProvider(rpcUrl: string): ethers.JsonRpcProvider {
  return new ethers.JsonRpcProvider(rpcUrl, 1337, { staticNetwork: true });
}

export function getPrivateKey(role: RoleKey): string {
  const envName = ROLE_PK_ENV[role];
  const pk = process.env[envName];
  if (!pk) {
    throw new Error(`Environment variable ${envName} belum dikonfigurasi pada container nll-web.`);
  }
  return pk;
}

export function getReadContract(rpcUrl: string): {
  contract: ethers.Contract;
  provider: ethers.JsonRpcProvider;
  config: ContractConfig;
} {
  const config = loadContractConfig();
  const provider = createProvider(rpcUrl);
  const contract = new ethers.Contract(config.contractAddress, config.abi, provider);
  return { contract, provider, config };
}

export function getSignedContract(
  rpcUrl: string,
  role: RoleKey
): {
  contract: ethers.Contract;
  wallet: ethers.Wallet;
  provider: ethers.JsonRpcProvider;
  config: ContractConfig;
} {
  const config = loadContractConfig();
  const provider = createProvider(rpcUrl);
  const wallet = new ethers.Wallet(getPrivateKey(role), provider);
  const contract = new ethers.Contract(config.contractAddress, config.abi, wallet);
  return { contract, wallet, provider, config };
}

export function decodeRevertReason(err: unknown): string {
  if (!err || typeof err !== "object") {
    return String(err || "Transaksi ditolak oleh Smart Contract");
  }

  const e = err as Record<string, any>;

  if (typeof e.reason === "string" && e.reason.trim().length > 0 && e.reason !== "require(false)") {
    return e.reason;
  }

  const candidates = [
    e.data,
    e.error?.data?.data,
    e.error?.data,
    e.info?.error?.data,
    e.revert?.args?.[0],
  ];

  for (const raw of candidates) {
    if (typeof raw === "string") {
      if (raw.startsWith("0x08c379a0")) {
        try {
          const [decoded] = ethers.AbiCoder.defaultAbiCoder().decode(
            ["string"],
            "0x" + raw.slice(10)
          );
          if (typeof decoded === "string" && decoded.trim()) return decoded;
        } catch {
          // continue
        }
      } else if (raw.startsWith("DITOLAK:") || raw.includes("Sertifikat")) {
        return raw;
      }
    }
  }

  const combinedText = [
    typeof e.message === "string" ? e.message : "",
    typeof e.shortMessage === "string" ? e.shortMessage : "",
    (() => {
      try {
        return JSON.stringify(e);
      } catch {
        return "";
      }
    })(),
  ].join(" ");

  const hexMatch = combinedText.match(/0x08c379a0[0-9a-fA-F]+/);
  if (hexMatch) {
    try {
      const [decoded] = ethers.AbiCoder.defaultAbiCoder().decode(
        ["string"],
        "0x" + hexMatch[0].slice(10)
      );
      if (typeof decoded === "string" && decoded.trim()) return decoded;
    } catch {
      // continue
    }
  }

  const ditolakMatch = combinedText.match(/DITOLAK:[^"\\]+/);
  if (ditolakMatch) {
    return ditolakMatch[0].trim();
  }

  if (e.code === "TIMEOUT" || combinedText.includes("timeout")) {
    return "Transaksi tertahan: kuorum konsensus QBFT (< 3 validator aktif) tidak cukup untuk mencetak blok baru.";
  }

  if (
    e.code === "ECONNREFUSED" ||
    combinedText.includes("ECONNREFUSED") ||
    combinedText.includes("fetch failed")
  ) {
    return "Node RPC tujuan sedang offline atau tidak dapat dijangkau.";
  }

  return e.shortMessage || e.message || "Transaksi ditolak oleh Smart Contract";
}

export async function executeWriteTx(
  contract: ethers.Contract,
  methodName: string,
  args: unknown[],
  timeoutMs = 20000
): Promise<{ txHash: string; blockNumber: number; gasUsed: string }> {
  const fn = contract.getFunction(methodName);

  // 1. Pre-flight staticCall so Besu 23.4.1 returns exact ABI revert reason cleanly
  await fn.staticCall(...args, BESU_TX_OPTS);

  // 2. Submit actual zero-gas transaction with explicit gasLimit for Besu 23.4.1
  const tx = await fn(...args, BESU_TX_OPTS);

  // 3. Wait for block confirmation with timeout (important for QBFT <3 validator fault-tolerance demo)
  const receipt = await Promise.race([
    tx.wait(1),
    new Promise<never>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              `TIMEOUT: Transaksi (${tx.hash}) telah masuk mempool tetapi blok belum tercipta dalam ${Math.round(
                timeoutMs / 1000
              )} detik. Cek status kuorum QBFT (minimal 3/4 validator aktif).`
            )
          ),
        timeoutMs
      )
    ),
  ]);

  if (!receipt || receipt.status === 0) {
    throw new Error("Transaksi di-revert pada saat eksekusi on-chain.");
  }

  return {
    txHash: receipt.hash,
    blockNumber: Number(receipt.blockNumber),
    gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : "0",
  };
}

export function resolveBankLabel(address: string, config: ContractConfig): string | null {
  if (!address || address === ethers.ZeroAddress) return null;
  const normalized = address.toLowerCase();
  if (config.roles?.bankA && config.roles.bankA.toLowerCase() === normalized) {
    return "Bank A (Bank Mandiri / Konsorsium)";
  }
  if (config.roles?.bankB && config.roles.bankB.toLowerCase() === normalized) {
    return "Bank B (Bank BRI / Konsorsium)";
  }
  return address;
}

export function resolveActorLabel(
  address: string,
  config: ContractConfig
): { label: string; role: string } {
  const norm = (address || "").toLowerCase();
  const r = config.roles;
  if (r?.admin && r.admin.toLowerCase() === norm) {
    return { label: "Admin Konsorsium", role: "ADMIN" };
  }
  if (r?.bpn && r.bpn.toLowerCase() === norm) {
    return { label: "BPN (Kantah Kab/Kota)", role: "BPN_ROLE" };
  }
  if (r?.ppat && r.ppat.toLowerCase() === norm) {
    return { label: "PPAT (Observer IPPAT)", role: "PPAT_ROLE" };
  }
  if (r?.court && r.court.toLowerCase() === norm) {
    return { label: "Pengadilan (MA / PTUN)", role: "COURT_ROLE" };
  }
  if (r?.bankA && r.bankA.toLowerCase() === norm) {
    return { label: "Bank A (Mandiri)", role: "BANK_ROLE" };
  }
  if (r?.bankB && r.bankB.toLowerCase() === norm) {
    return { label: "Bank B (BRI)", role: "BANK_ROLE" };
  }
  return { label: address, role: "UNKNOWN" };
}

export function mapCertificateTuple(raw: any, config: ContractConfig): CertificateDTO {
  const nib = String(raw.nib ?? raw[0] ?? "");
  const ownerName = String(raw.ownerName ?? raw[1] ?? "");
  const pdfHash = String(raw.pdfHash ?? raw[2] ?? "");
  const areaRaw = raw.area ?? raw[3];
  const polygonRaw = raw.polygon ?? raw[4] ?? [];
  const isDisputed = Boolean(raw.isDisputed ?? raw[5]);
  const isMortgaged = Boolean(raw.isMortgaged ?? raw[6]);
  const mortgagedTo = String(raw.mortgagedTo ?? raw[7] ?? ethers.ZeroAddress);
  const updatedAt = Number(raw.updatedAt ?? raw[8] ?? 0);
  const exists = Boolean(raw.exists ?? raw[9]);

  const polygon: PointDTO[] = Array.from(polygonRaw).map((p: any) => ({
    lat: Number(p.lat ?? p[0]) / COORD_SCALE,
    lng: Number(p.lng ?? p[1]) / COORD_SCALE,
  }));

  const docMeta = nib ? getDocumentMeta(nib) : null;

  return {
    nib,
    ownerName,
    pdfHash,
    area: {
      minLat: Number(areaRaw.minLat ?? areaRaw[0]) / COORD_SCALE,
      maxLat: Number(areaRaw.maxLat ?? areaRaw[1]) / COORD_SCALE,
      minLng: Number(areaRaw.minLng ?? areaRaw[2]) / COORD_SCALE,
      maxLng: Number(areaRaw.maxLng ?? areaRaw[3]) / COORD_SCALE,
    },
    polygon,
    isDisputed,
    isMortgaged,
    mortgagedTo,
    mortgagedToLabel: isMortgaged ? resolveBankLabel(mortgagedTo, config) : null,
    updatedAt,
    exists,
    hasStoredDocument: Boolean(docMeta),
    storedFileName: docMeta?.originalName ?? null,
    storedFileSize: docMeta?.size ?? null,
  };
}
