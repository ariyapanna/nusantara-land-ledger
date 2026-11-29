const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const CONTRACT_OUTPUT_PATH = process.env.CONTRACT_OUTPUT_PATH || "/shared/contract.json";
const RPC_URL = process.env.RPC_URL || "http://rpcnode:8545";
const MAX_WAIT_MS = Number(process.env.DEPLOY_WAIT_TIMEOUT_MS || 90000);
const POLL_INTERVAL_MS = 2000;

const DEPLOY_OPTS = { gasLimit: 6000000, gasPrice: 0 };
const TX_OPTS = { gasLimit: 500000, gasPrice: 0 };

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForChainReady(provider) {
  const startedAt = Date.now();
  let attempt = 0;

  while (Date.now() - startedAt < MAX_WAIT_MS) {
    attempt += 1;
    try {
      const blockNumber = await provider.getBlockNumber();
      if (blockNumber >= 1) {
        console.log(`[nll-deployer] RPC siap (${RPC_URL}) di Block #${blockNumber} (percobaan #${attempt}).`);
        return blockNumber;
      }
      console.log(`[nll-deployer] Menunggu QBFT mencetak blok pertama... (blockNumber=${blockNumber}, percobaan #${attempt})`);
    } catch (err) {
      console.log(`[nll-deployer] Menunggu RPC ${RPC_URL} aktif... (percobaan #${attempt}: ${err.shortMessage || err.message})`);
    }
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(`Timeout (${MAX_WAIT_MS}ms) menunggu RPC ${RPC_URL} mencapai blockNumber >= 1.`);
}

async function checkExistingDeployment(provider) {
  if (!fs.existsSync(CONTRACT_OUTPUT_PATH)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(CONTRACT_OUTPUT_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed.contractAddress) return null;

    const code = await provider.getCode(parsed.contractAddress);
    if (code && code !== "0x" && code !== "0x0") {
      return parsed;
    }
    console.log(`[nll-deployer] Alamat ${parsed.contractAddress} di ${CONTRACT_OUTPUT_PATH} tidak ditemukan bytecode on-chain (chain baru/reset). Akan deploy ulang.`);
    return null;
  } catch (err) {
    console.log(`[nll-deployer] Gagal membaca ${CONTRACT_OUTPUT_PATH} (${err.message}). Akan deploy ulang.`);
    return null;
  }
}

async function main() {
  console.log(`[nll-deployer] Memulai inisialisasi kontrak NusantaraLandLedger ke ${RPC_URL}...`);
  const provider = hre.ethers.provider;

  await waitForChainReady(provider);

  const existing = await checkExistingDeployment(provider);
  if (existing) {
    console.log(`[nll-deployer] Kontrak NusantaraLandLedger sudah eksis on-chain di ${existing.contractAddress}. Melewati deploy agar data tetap aman.`);
    return;
  }

  const [admin, bpn, ppat, court, bankA, bankB] = await hre.ethers.getSigners();
  console.log("[nll-deployer] Alamat Role Konsorsium:");
  console.log(`  - Admin : ${admin.address}`);
  console.log(`  - BPN   : ${bpn.address}`);
  console.log(`  - PPAT  : ${ppat.address}`);
  console.log(`  - Court : ${court.address}`);
  console.log(`  - Bank A: ${bankA.address}`);
  console.log(`  - Bank B: ${bankB.address}`);

  console.log("[nll-deployer] Melakukan deploy NusantaraLandLedger...");
  const NLL = await hre.ethers.getContractFactory("NusantaraLandLedger", admin);
  const registry = await NLL.deploy(DEPLOY_OPTS);
  await registry.waitForDeployment();
  const contractAddress = await registry.getAddress();
  const deployTx = registry.deploymentTransaction();
  const deployReceipt = deployTx ? await deployTx.wait() : null;
  console.log(`[nll-deployer] Kontrak berhasil di-deploy di: ${contractAddress} (Block #${deployReceipt?.blockNumber ?? "?"})`);

  console.log("[nll-deployer] Menetapkan RBAC roles...");
  const roleGrants = [
    ["BPN_ROLE", await registry.BPN_ROLE(), bpn.address, "BPN"],
    ["PPAT_ROLE", await registry.PPAT_ROLE(), ppat.address, "PPAT"],
    ["COURT_ROLE", await registry.COURT_ROLE(), court.address, "Pengadilan/MA"],
    ["BANK_ROLE", await registry.BANK_ROLE(), bankA.address, "Bank A"],
    ["BANK_ROLE", await registry.BANK_ROLE(), bankB.address, "Bank B"],
  ];

  for (const [roleName, roleHash, targetAddr, label] of roleGrants) {
    const tx = await registry.grantRole(roleHash, targetAddr, TX_OPTS);
    const rc = await tx.wait();
    console.log(`  [OK] Grant ${roleName} -> ${label} (${targetAddr}) | Block #${rc.blockNumber}`);
  }

  const artifact = await hre.artifacts.readArtifact("NusantaraLandLedger");
  const outputPayload = {
    contractName: "NusantaraLandLedger",
    contractAddress,
    chainId: 1337,
    deployedAt: new Date().toISOString(),
    deployTxHash: deployReceipt?.hash || deployTx?.hash || null,
    deployBlockNumber: deployReceipt?.blockNumber ?? null,
    roles: {
      admin: admin.address,
      bpn: bpn.address,
      ppat: ppat.address,
      court: court.address,
      bankA: bankA.address,
      bankB: bankB.address,
    },
    abi: artifact.abi,
  };

  fs.mkdirSync(path.dirname(CONTRACT_OUTPUT_PATH), { recursive: true });
  const tmpPath = `${CONTRACT_OUTPUT_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(outputPayload, null, 2), "utf8");
  fs.renameSync(tmpPath, CONTRACT_OUTPUT_PATH);

  console.log(`[nll-deployer] Konfigurasi kontrak ditulis ke ${CONTRACT_OUTPUT_PATH}. Selesai!`);
}

main().catch((err) => {
  console.error("[nll-deployer] FATAL ERROR:", err);
  process.exit(1);
});
