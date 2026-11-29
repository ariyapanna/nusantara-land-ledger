const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Jaringan privat zero-gas: pasang gasLimit lega agar tidak terkena bug estimasi gas mepet di Besu 23.4.1
const TX_OPTS = { gasLimit: 500000 };

function simpanDanHashOffChain(namaFile, isiDokumen) {
  const filePath = path.join(__dirname, "..", "storage", namaFile);
  fs.writeFileSync(filePath, isiDokumen);
  const fileBuffer = fs.readFileSync(filePath);
  return "0x" + crypto.createHash("sha256").update(fileBuffer).digest("hex");
}

function ekstrakAlasanRevert(err) {
  if (err.reason) return err.reason;

  const rawData =
    err.data ||
    err.error?.data?.data ||
    err.error?.data ||
    err.info?.error?.data;

  if (typeof rawData === "string" && rawData.startsWith("0x08c379a0")) {
    try {
      const [decoded] = hre.ethers.AbiCoder.defaultAbiCoder().decode(
        ["string"],
        "0x" + rawData.slice(10)
      );
      return decoded;
    } catch (_) {}
  }

  const matchHex = (err.message || "").match(/0x08c379a0[0-9a-fA-F]+/);
  if (matchHex) {
    try {
      const [decoded] = hre.ethers.AbiCoder.defaultAbiCoder().decode(
        ["string"],
        "0x" + matchHex[0].slice(10)
      );
      return decoded;
    } catch (_) {}
  }

  return err.shortMessage || err.message || "Ditolak oleh Smart Contract";
}

async function jalankanEkspektasiGagal(label, staticCallFn) {
  try {
    await staticCallFn();
    console.log(`  [GAGAL TES] ${label} seharusnya ditolak!`);
  } catch (err) {
    console.log(`  [TERBLOKIR OTOMATIS] ${label}`);
    console.log(`   Alasan: ${ekstrakAlasanRevert(err)}`);
  }
}

async function main() {
  const [admin, bpn, ppat, court, bankA, bankB] = await hre.ethers.getSigners();

  console.log("=== 1. DEPLOY NUSANTARA LAND LEDGER & PEMBAGIAN ROLE ===");
  const NLL = await hre.ethers.getContractFactory("NusantaraLandLedger", admin);
  const registry = await NLL.deploy({ gasLimit: 3000000 });
  await registry.waitForDeployment();
  const contractAddr = await registry.getAddress();
  console.log(`Contract deployed via Observer Node (Kantah) di: ${contractAddr}`);

  await (await registry.grantRole(await registry.BPN_ROLE(), bpn.address, TX_OPTS)).wait();
  await (await registry.grantRole(await registry.PPAT_ROLE(), ppat.address, TX_OPTS)).wait();
  await (await registry.grantRole(await registry.COURT_ROLE(), court.address, TX_OPTS)).wait();
  await (await registry.grantRole(await registry.BANK_ROLE(), bankA.address, TX_OPTS)).wait();
  await (await registry.grantRole(await registry.BANK_ROLE(), bankB.address, TX_OPTS)).wait();
  console.log("Role BPN, PPAT, MA (Court), Bank A, dan Bank B aktif.\n");

  console.log("=== 2. BPN TERBITKAN SERTIFIKAT BARU (ON-CHAIN + OFF-CHAIN) ===");
  const hashAsli = simpanDanHashOffChain(
    "SHM-001.txt",
    "SERTIFIKAT HAK MILIK | NIB-001 | Pemilik: Budi Santoso | Tangerang 200m2"
  );
  const tx1 = await registry.connect(bpn).registerLand(
    "NIB-001", "Budi Santoso", hashAsli,
    -6250000, -6249000, 106610000, 106611000,
    TX_OPTS
  );
  const rc1 = await tx1.wait();
  console.log(`SUKSES! NIB-001 tercatat di Block #${rc1.blockNumber} | Hash PDF: ${hashAsli.slice(0, 18)}...\n`);

  console.log("=== 3. UJI KEAMANAN: RBAC & ANTI-SERTIFIKAT GANDA ===");
  await jalankanEkspektasiGagal(
    "PPAT coba terbitkan sertifikat baru tanpa izin BPN",
    () => registry.connect(ppat).registerLand.staticCall(
      "NIB-002", "Siti", hashAsli, -6260000, -6259000, 106620000, 106621000, TX_OPTS
    )
  );
  await jalankanEkspektasiGagal(
    "Oknum BPN coba terbitkan sertifikat ganda (koordinat menyerobot NIB-001)",
    () => registry.connect(bpn).registerLand.staticCall(
      "NIB-999", "Mafia Tanah", hashAsli, -6249500, -6248500, 106610500, 106611500, TX_OPTS
    )
  );
  console.log("");

  console.log("=== 4. BANK A PASANG HAK TANGGUNGAN ===");
  const txMortgage = await registry.connect(bankA).setMortgage("NIB-001", TX_OPTS);
  const rcMortgage = await txMortgage.wait();
  console.log(`Bank A mengunci Hak Tanggungan pada NIB-001 (Block #${rcMortgage.blockNumber} | Gas: ${rcMortgage.gasUsed}).`);

  await jalankanEkspektasiGagal(
    "Bank B coba mengagunkan ulang sertifikat yang sama",
    () => registry.connect(bankB).setMortgage.staticCall("NIB-001", TX_OPTS)
  );
  await jalankanEkspektasiGagal(
    "PPAT coba balik nama saat tanah masih diagunkan di Bank A",
    () => registry.connect(ppat).transferLand.staticCall("NIB-001", "Pembeli Baru", hashAsli, TX_OPTS)
  );

  await (await registry.connect(bankA).releaseMortgage("NIB-001", TX_OPTS)).wait();
  console.log("KPR lunas -> Bank A melepas Hak Tanggungan.\n");

  console.log("=== 5. PPAT PROSES BALIK NAMA & MA BLOKIR SENGKETA ===");
  const hashBaru = simpanDanHashOffChain(
    "SHM-001-v2.txt",
    "SERTIFIKAT HAK MILIK | NIB-001 | Pemilik: Andi Wijaya | Tangerang 200m2"
  );
  await (await registry.connect(ppat).transferLand("NIB-001", "Andi Wijaya", hashBaru, TX_OPTS)).wait();
  console.log("SUKSES! PPAT menyelesaikan balik nama NIB-001 ke Andi Wijaya.");

  await (await registry.connect(court).setDisputeStatus("NIB-001", true, "Gugatan Waris PTUN #42", TX_OPTS)).wait();
  console.log("Pengadilan (MA) menetapkan status SENGKETA pada NIB-001.");

  await jalankanEkspektasiGagal(
    "PPAT coba balik nama tanah yang sedang diblokir Pengadilan",
    () => registry.connect(ppat).transferLand.staticCall("NIB-001", "Pihak Ketiga", hashBaru, TX_OPTS)
  );
  console.log("");

  console.log("=== 6. VERIFIKASI PUBLIK OLEH MASYARAKAT ===");
  const resAsli = await registry.verifyCertificate("NIB-001", hashBaru);
  console.log(`Cek Dokumen Asli   -> Valid: ${resAsli.hashMatches} | Pemilik: ${resAsli.ownerName} | Sengketa: ${resAsli.isDisputed}`);

  const hashPalsu = simpanDanHashOffChain(
    "SHM-001-palsu.txt",
    "SERTIFIKAT HAK MILIK | NIB-001 | Pemilik: Andi Wijayaa | Tangerang 200m2"
  );
  const resPalsu = await registry.verifyCertificate("NIB-001", hashPalsu);
  console.log(`Cek Dokumen Diedit -> Valid: ${resPalsu.hashMatches} (Manipulasi terdeteksi!)`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
