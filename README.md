# Nusantara Land Ledger (NLL)

**Nusantara Land Ledger (NLL)** adalah purwarupa sistem **Consortium Blockchain** berbasis **Hyperledger Besu (QBFT)** untuk registrasi, peralihan hak (balik nama), penjaminan (Hak Tanggungan), penetapan sengketa pengadilan, audit log transaksi, dan verifikasi keaslian sertifikat tanah di Indonesia.

Proyek ini dirancang untuk mencegah **sertifikat tanah ganda**, **tumpang tindih lahan (mafia tanah)** menggunakan validasi **geometri poligon 2D eksak on-chain**, **agunan ganda antar bank**, serta **pemalsuan dokumen sertifikat** melalui pendekatan **Hybrid On-Chain + Off-Chain (SHA-256)** — seluruhnya dibungkus **100% Full Docker** (*zero host execution*).

---

## Daftar Isi
1. [Ringkasan Arsitektur Sistem](#1-ringkasan-arsitektur-sistem)
2. [Spesifikasi Jaringan & Konsensus Blockchain](#2-spesifikasi-jaringan--konsensus-blockchain)
3. [Arsitektur Smart Contract & Keamanan On-Chain](#3-arsitektur-smart-contract--keamanan-on-chain)
4. [Struktur Direktori Proyek](#4-struktur-direktori-proyek)
5. [Panduan Instalasi (Dependencies & Deployment)](#5-panduan-instalasi-dependencies--deployment)
6. [Cara Penggunaan Aplikasi (7 Portal)](#6-cara-penggunaan-aplikasi-7-portal)
7. [Skenario Pengujian End-to-End & Fault-Tolerance QBFT](#7-skenario-pengujian-end-to-end--fault-tolerance-qbft)

---

## 1. Ringkasan Arsitektur Sistem

Arsitektur **Nusantara Land Ledger (NLL)** membagi sistem ke dalam **3 layer terintegrasi** yang berjalan dalam satu Docker network internal `nll_net` (`172.16.239.0/24`):

1. **Layer 1 — Jaringan Consortium Blockchain (7 Node Hyperledger Besu):**
   - **4 Validator Nodes (Voting Konsensus QBFT):** ATR/BPN Pusat, Mahkamah Agung / PTUN, Kemenkeu / Ditjen Pajak, dan KPK / Ombudsman RI.
   - **3 Observer / Regular Nodes (Non-Validator, Read-Replica & RPC Gateway):** Observer Kantah Kab/Kota (`rpcnode`), Observer Pemerintah Daerah (`observer-pemda`), dan Observer IPPAT / Asosiasi PPAT (`observer-ippat`).
2. **Layer 2 — Smart Contract & Automated Deployer (`nll-app/`):**
   - Smart Contract `NusantaraLandLedger.sol` (Solidity `0.8.20`) yang menegakkan RBAC, anti-NIB ganda, validasi tumpang tindih poligon 2D eksak, anti-agunan ganda, blokir sengketa, serta verifikasi hash dokumen.
   - Init Container `nll-deployer` yang melakukan deploy secara *idempotent*, memberikan 5 hak akses role konsorsium, lalu menuliskan alamat kontrak, ABI, dan `deployTxHash` ke volume bersama `nll_shared` (`/shared/contract.json`).
3. **Layer 3 — Aplikasi Web, API Gateway & Off-Chain Storage (`nll-web/`):**
   - Aplikasi **Next.js 14 (Standalone)** sebagai antarmuka 7 portal instansi/publik sekaligus **API Gateway** bagi *End-User Institusional* (Bank A, Bank B, MA/PTUN, dan Masyarakat).
   - **Hybrid On-Chain + Off-Chain Storage:** Dokumen asli sertifikat (PDF/TXT/gambar) disimpan secara persisten di storage **off-chain** (`nll_documents:/app/storage/documents`), sedangkan sidik jari kriptografis **SHA-256 (`bytes32`)** dicatat permanen **on-chain** agar ukuran ledger tetap ringan, privasi dokumen terjaga, dan manipulasi 1 karakter pun langsung terdeteksi.
   - **Runtime Dynamic Config:** `nll-web` membaca `/shared/contract.json` secara dinamis saat runtime sehingga reset blockchain (`docker compose down -v`) langsung berfungsi tanpa perlu rebuild image web.

### Diagram Arsitektur Sistem

```mermaid
flowchart TB
    User["Pengguna / Instansi / Masyarakat<br/>Browser: http://localhost:3000"]

    subgraph Docker["Docker Network: nll_net (172.16.239.0/24)"]
        Web["nll-web (Next.js 14 Standalone)<br/>UI 7 Portal + API Gateway + SHA-256 + Explorer"]
        Deployer["nll-deployer (Hardhat Init Container)<br/>Idempotent Deploy & Role Seeding"]

        VolShared[("Volume: nll_shared<br/>/shared/contract.json")]
        VolDocs[("Volume: nll_documents<br/>/app/storage/documents")]

        subgraph Observers["3 Observer / Regular Nodes (Non-Validator)"]
            ObsKantah["nll-rpcnode (172.16.239.15)<br/>Observer Kantah Kab/Kota (:8545)"]
            ObsPemda["nll-observer-pemda (172.16.239.16)<br/>Observer Pemda Read-Only (:8546)"]
            ObsIppat["nll-observer-ippat (172.16.239.17)<br/>Observer IPPAT / PPAT (:8547)"]
        end

        subgraph Validators["4 Validator Nodes — Konsensus QBFT (N=4, f=1, Kuorum=3)"]
            V1["nll-validator1 (172.16.239.11)<br/>ATR/BPN Pusat • Bootnode (:8551)"]
            V2["nll-validator2 (172.16.239.12)<br/>Mahkamah Agung / PTUN (:8552)"]
            V3["nll-validator3 (172.16.239.13)<br/>Kemenkeu / Ditjen Pajak (:8553)"]
            V4["nll-validator4 (172.16.239.14)<br/>KPK / Ombudsman RI (:8554)"]
        end
    end

    User --> Web
    Deployer -- "Write ABI, Address & DeployTx" --> VolShared
    Deployer -- "Deploy & Grant Roles" --> ObsKantah
    Web -- "Runtime Read (ro)" --> VolShared
    Web -- "Off-Chain File Storage" --> VolDocs

    Web -- "BPN, Bank A/B, MA, Publik, Explorer" --> ObsKantah
    Web -- "Dashboard Pemda (Read-Only)" --> ObsPemda
    Web -- "PPAT Balik Nama" --> ObsIppat
    Web -. "Live Health Polling (2s)" .-> Validators

    ObsKantah <--> Validators
    ObsPemda <--> Validators
    ObsIppat <--> Validators
    V1 <--> V2
    V1 <--> V3
    V1 <--> V4
    V2 <--> V3
    V2 <--> V4
    V3 <--> V4
```

### Pemetaan Aktor & 9 Container Docker

| No | Service / Container | Instansi / Peran | Tipe | IP Internal (`nll_net`) | Port Host | Fungsi Utama |
|---:|---|---|---|---|---|---|
| 1 | `validator1` (`nll-validator1`) | ATR / BPN Pusat | Validator QBFT | `172.16.239.11` | `8551:8545` | Bootnode P2P (`:30303`) & Voting QBFT |
| 2 | `validator2` (`nll-validator2`) | Mahkamah Agung / PTUN | Validator QBFT | `172.16.239.12` | `8552:8545` | Voting & Validasi Blok QBFT |
| 3 | `validator3` (`nll-validator3`) | Kemenkeu / Ditjen Pajak | Validator QBFT | `172.16.239.13` | `8553:8545` | Voting & Validasi Blok QBFT |
| 4 | `validator4` (`nll-validator4`) | KPK / Ombudsman RI | Validator QBFT | `172.16.239.14` | `8554:8545` | Voting & Validasi Blok QBFT |
| 5 | `rpcnode` (`nll-rpcnode`) | Kantah Kab/Kota (BPN Daerah) | Observer Node | `172.16.239.15` | `8545:8545` | Gateway RPC BPN, Bank, MA, Publik, Explorer & Deployer |
| 6 | `observer-pemda` (`nll-observer-pemda`) | Pemerintah Daerah | Observer Node | `172.16.239.16` | `8546:8545` | Replika *Read-Only* Dashboard Pemda (auto-generated key) |
| 7 | `observer-ippat` (`nll-observer-ippat`) | IPPAT / Asosiasi PPAT | Observer Node | `172.16.239.17` | `8547:8545` | Gateway RPC Portal PPAT (auto-generated key) |
| 8 | `nll-deployer` (`nll-deployer`) | Deployer Smart Contract | Init Container | Dinamis | — | Compile saat build, deploy idempotent & grant 5 role (`restart: "no"`) |
| 9 | `nll-web` (`nll-web`) | Web Portal & API Gateway | App Container | Dinamis | `3000:3000` | UI 7 Portal, SHA-256 Off-Chain & Explorer (`service_completed_successfully`) |

---

## 2. Spesifikasi Jaringan & Konsensus Blockchain

### Parameter Jaringan & Genesis (`nll-network/config/besu/QBFTgenesis.json`)

| Parameter | Nilai / Spesifikasi | Penjelasan Teknis |
|---|---|---|
| **Blockchain Client** | `hyperledger/besu:23.4.1` | Enterprise Ethereum client (EVM-compatible) |
| **Algoritma Konsensus** | **QBFT** (Quorum / Istanbul BFT 2.0) | Konsensus BFT dengan *instant finality* (tanpa *fork*/*reorg*) |
| **Jumlah Validator ($N$)** | **4 Validator** (`validator1`–`validator4`) | Alamat 4 validator di-encode RLP di field `extraData` Blok #0 |
| **Toleransi Kesalahan ($f$)** | **$f = 1$** ($\lfloor (N-1)/3 \rfloor$) | Tahan hingga 1 validator mati/bermasalah secara bersamaan |
| **Kuorum Konsensus** | **$2f + 1 = 3$ Validator** | Minimal 3 dari 4 validator wajib menandatangani `PREPARE` & `COMMIT` |
| **Chain ID** | `1337` | Identitas jaringan privat (proteksi EIP-155 replay attack) |
| **Versi EVM** | `London` (`londonBlock: 0`) | Diperlukan untuk EIP-1559 `zeroBaseFee` & kompatibilitas opcode Solidity |
| **Model Biaya Gas** | **Zero-Gas Consortium** (`zeroBaseFee: true`, `--min-gas-price=0`) | Transaksi berjalan dengan `gasPrice: 0` (tanpa mata uang kripto publik) |
| **Block Period** | `5 detik` (`blockperiodseconds: 5`) | Interval pencetakan blok baru untuk latensi rendah & *heartbeat* jaringan |
| **Request Timeout** | `10 detik` (`requesttimeoutseconds: 10`) | Batas tunggu sebelum *round-change* bila proposer tidak merespons |
| **Epoch Length** | `30000 blok` (`epochlength: 30000`) | Siklus checkpoint daftar validator & pembersihan voting menggantung |
| **Block Gas Limit** | `0xf7b760` (`16.234.336` gas) | Kapasitas gas maksimum per blok |
| **Topologi P2P** | Full Mesh (`peerCount = 6` per node), Port `30303` TCP/UDP | Bootnode di `validator1` (`172.16.239.11:30303`) + `--discovery-enabled=true` |
| **API JSON-RPC** | HTTP Port `8545` (`ETH,NET,QBFT,WEB3`) | `--host-allowlist=*`, `--rpc-http-cors-origins=all` |
| **Penyimpanan Node** | RocksDB pada Docker Named Volumes (`/opt/besu/data`) | Data persisten lintas restart; reset bersih dengan `docker compose down -v` |

### Mekanisme Fault-Tolerance QBFT ($N=4, f=1$)
- **4/4 Validator Online (Optimal):** Seluruh 4 instansi aktif berpartisipasi dalam putaran *proposer* (*round-robin*) dan menandatangani blok tiap 5 detik.
- **3/4 Validator Online (Mode Fault-Tolerant):** 1 validator mati; kuorum $2f+1 = 3$ masih terpenuhi sehingga pencetakan blok dan transaksi tetap berjalan normal.
- **< 3 Validator Online (Safety Halt / Kuorum Gagal):** 2 atau lebih validator mati; jumlah tanda tangan tidak mencapai 3 sehingga pencetakan blok otomatis berhenti demi mencegah *fork* atau manipulasi data sepihak.

### Pemetaan 6 Akun Konsorsium (Pre-Configured Dev Accounts)
| Role | Alamat Wallet | Hak Akses Smart Contract |
|---|---|---|
| **Admin Konsorsium** | `0xFE3B557E8Fb62b89F4916B721be55cEb828dBd73` | Deploy kontrak & `grantRole()` |
| **BPN (Kantah)** | `0x627306090abaB3A6e1400e9345bC60c78a8BEf57` | `BPN_ROLE` → `registerLand()` |
| **PPAT (IPPAT)** | `0xf17f52151EbEF6C7334FAD080c5704D77216b732` | `PPAT_ROLE` → `transferLand()` |
| **Pengadilan (MA/PTUN)** | `0xC5fdf4076b8F3A5357c5E395ab970B5B54098Fef` | `COURT_ROLE` → `setDisputeStatus()` |
| **Bank A (Mandiri)** | `0x821aEa9a577a9b44299B9c15c88cf3087F3b5544` | `BANK_ROLE` → `setMortgage()`, `releaseMortgage()` |
| **Bank B (BRI)** | `0x0d1d4e623D10F9FBA5Db95830F7d3839406C6AF2` | `BANK_ROLE` → `setMortgage()`, `releaseMortgage()` |

---

## 3. Arsitektur Smart Contract & Keamanan On-Chain

File utama: `nll-app/contracts/NusantaraLandLedger.sol` (Solidity `0.8.20`, `evmVersion: "london"`, `optimizer: { enabled: true, runs: 200 }`).

### Struktur Data Inti
- **`Point`**: `{ int256 lat; int256 lng; }` — koordinat desimal dikali `1.000.000` agar seluruh perhitungan geometri memakai bilangan bulat eksak tanpa *floating point*.
- **`BoundingBox`**: `{ int256 minLat; int256 maxLat; int256 minLng; int256 maxLng; }` — dihitung otomatis dari poligon untuk *fast AABB pre-check*.
- **`LandCertificate`**: `nib`, `ownerName`, `pdfHash` (`bytes32` SHA-256), `area` (`BoundingBox`), `polygon` (`Point[]` CCW), `isDisputed`, `isMortgaged`, `mortgagedTo`, `updatedAt`, `exists`.

### Algoritma Validasi Geometri Poligon 2D On-Chain
1. Validasi jumlah titik (`3 <= polygon.length <= 20`).
2. Perhitungan luas bertanda (rumus *Shoelace*) untuk menolak titik segaris / luas nol, sekaligus menormalisasi urutan titik ke **Counter-Clockwise (CCW)**.
3. Validasi poligon sederhana (menolak garis tepi yang saling memotong sendiri).
4. *Fast AABB Pre-Check* terhadap setiap sertifikat terdaftar.
5. Jika AABB beririsan, jalankan `_polygonsOverlap()` secara eksak:
   - Perpotongan sisi ketat (*proper segment crossing*),
   - Sisi kolinear tumpang tindih dengan arah sama (*collinear same-direction overlap*),
   - *Ray-casting* eksak untuk setiap titik sudut dan titik tengah sisi (skala $2\times$).
   - **Hasil:** Bidang bertetangga yang hanya bersentuhan di batas tepi (termasuk bidang yang masuk pas di lekukan bidang berbentuk huruf **L**) tetap **diterima sah**, sedangkan penyerobotan sekecil apa pun langsung **ditolak**.

### Aturan Validasi & Pesan Revert On-Chain
| Skenario Pelanggaran | Pesan Revert Smart Contract |
|---|---|
| Akses fungsi lintas role | `DITOLAK: Akun tidak memiliki hak akses role ini` |
| Pendaftaran NIB duplikat | `DITOLAK: NIB sudah terdaftar` |
| Jumlah titik poligon `< 3` atau `> 20` | `DITOLAK: Poligon harus memiliki minimal 3 dan maksimal 20 titik koordinat` |
| Titik segaris / luas nol | `DITOLAK: Luas wilayah poligon tidak valid (nol atau segaris)` |
| Garis tepi poligon saling menyilang | `DITOLAK: Garis tepi poligon tidak boleh saling memotong` |
| Poligon tumpang tindih dengan bidang terdaftar | `DITOLAK: Wilayah poligon tumpang tindih dengan sertifikat <NIB>` |
| Agunan ganda oleh bank lain | `DITOLAK: Tanah sudah diagunkan di bank lain` |
| Pelepasan agunan bukan oleh bank pemegang | `DITOLAK: Hanya bank pemegang agunan yang boleh melepas` |
| Balik nama saat tanah diagunkan | `DITOLAK: Tanah masih terikat Hak Tanggungan Bank` |
| Balik nama saat tanah dalam sengketa | `DITOLAK: Tanah sedang diblokir sengketa Pengadilan` |
| Cabut sengketa saat tanah tidak bersengketa | `DITOLAK: Sertifikat tidak sedang dalam status sengketa` |
| Bekukan sengketa saat sudah bersengketa | `DITOLAK: Sertifikat sudah berstatus dalam sengketa` |

### Besu 23.4.1 Gas & Revert Handling
Setiap transaksi tulis pada API Gateway menjalankan **pre-flight `staticCall`** terlebih dahulu agar alasan revert ABI (`0x08c379a0...`) dapat didekode bersih menjadi pesan `"DITOLAK: ..."` sebelum transaksi disiarkan dengan `{ gasLimit: 2500000, gasPrice: 0 }` (mencegah error *Out of Gas* dari bug `eth_estimateGas` pada Besu 23.4.1).

---

## 4. Struktur Direktori Proyek

```text
nusantara-land-ledger/
├── docker-compose.yml                      # Orkestrasi tunggal 9 container + 9 volumes + network nll_net
├── README.md                               # Dokumentasi teknis proyek
│
├── nll-network/                            # Konfigurasi genesis & identitas kriptografis 5 node awal
│   └── config/
│       ├── besu/
│       │   ├── QBFTgenesis.json            # Konfigurasi genesis QBFT (chainId 1337, zeroBaseFee, extraData)
│       │   └── log-config.xml              # Konfigurasi logging Besu
│       └── nodes/
│           ├── validator1/                 # Kunci node & address Validator 1 (ATR/BPN)
│           ├── validator2/                 # Kunci node & address Validator 2 (MA/PTUN)
│           ├── validator3/                 # Kunci node & address Validator 3 (Kemenkeu)
│           ├── validator4/                 # Kunci node & address Validator 4 (KPK)
│           └── rpcnode/                    # Kunci node & address Observer Kantah
│
├── nll-app/                                # Smart Contract Solidity & Dockerized Hardhat Deployer
│   ├── Dockerfile                          # Node 20 Alpine (layer cache solc 0.8.20 + hardhat compile)
│   ├── hardhat.config.js                   # Solidity 0.8.20 (evmVersion: london + optimizer) & 6 akun
│   ├── package.json
│   ├── contracts/
│   │   └── NusantaraLandLedger.sol         # Smart Contract utama (RBAC, poligon 2D, agunan, sengketa)
│   └── scripts/
│       ├── deploy.js                       # Script deploy idempotent + tulis /shared/contract.json
│       └── simulate.js                     # Script simulasi skenario awal
│
└── nll-web/                                # Aplikasi Web Next.js 14 (App Router + TS + Tailwind + Leaflet)
    ├── Dockerfile                          # Multi-stage production build (output: "standalone")
    ├── next.config.mjs                     # Konfigurasi standalone build
    ├── package.json
    └── src/
        ├── types/
        │   └── land.ts                     # Tipe DTO sertifikat poligon, node QBFT & Explorer
        ├── lib/
        │   ├── blockchain.ts               # Runtime contract loader, Besu TX helper, ABI revert decoder
        │   └── storage.ts                  # Off-chain document storage + perhitungan SHA-256
        ├── components/
        │   ├── NllShell.tsx                # Layout utama, navbar instansi & navigasi 7 portal
        │   ├── LandMap.tsx                 # Peta poligon interaktif Leaflet (SSR-safe via next/dynamic)
        │   ├── BpnPortal.tsx               # Portal 1: BPN (klik titik poligon + 3 Quick-Fill Demo)
        │   ├── PpatPortal.tsx              # Portal 2: PPAT (balik nama + daftar kelayakan)
        │   ├── BankPortal.tsx              # Portal 3: Perbankan (Bank A/B Hak Tanggungan)
        │   ├── CourtPortal.tsx             # Portal 4: Pengadilan MA/PTUN (blokir/cabut sengketa)
        │   ├── PublicPemdaPortal.tsx       # Portal 5: Verifikasi Masyarakat & Dashboard Pemda Read-Only
        │   ├── ExplorerPortal.tsx          # Portal 6: Mini Etherscan (Log Transaksi, Event & Blok QBFT)
        │   └── NetworkMonitor.tsx          # Portal 7: Live Monitor 7 Node & Status Kuorum QBFT
        └── app/
            ├── layout.tsx
            ├── page.tsx
            └── api/
                ├── certificates/route.ts       # GET daftar sertifikat + poligon (source=kantah | pemda)
                ├── bpn/register/route.ts       # POST penerbitan sertifikat poligon via rpcnode
                ├── ppat/transfer/route.ts      # POST balik nama via observer-ippat
                ├── bank/mortgage/route.ts      # POST pasang/lepas Hak Tanggungan (Bank A / Bank B)
                ├── court/dispute/route.ts      # POST blokir/cabut status sengketa (MA/PTUN)
                ├── public/verify/route.ts      # POST verifikasi SHA-256 dokumen publik
                ├── documents/[nib]/route.ts    # GET unduh dokumen off-chain asli
                ├── explorer/route.ts           # GET riwayat transaksi, event log & 12 blok terbaru
                └── network-status/route.ts     # GET polling paralel 7 node (timeout 1500ms/node)
```

---

## 5. Panduan Instalasi (Dependencies & Deployment)

Proyek ini menganut prinsip **100% Full Docker (Zero Host Execution)**. Anda **tidak perlu** menginstal Node.js, `npm`, Hardhat, Java, atau Solidity compiler di mesin host.

### A. Dependencies

#### 1. Prasyarat di Mesin Host
- **Docker Engine** (`>= 24.x`)
- **Docker Compose v2** (`docker compose version`)
- **Port Host yang harus tersedia:** `3000` (Web App), `8545`–`8547` (3 Observer RPC), dan `8551`–`8554` (4 Validator RPC).
- **Koneksi Internet** (hanya saat build pertama kali untuk mengunduh base image Docker, paket npm, dan compiler `solc 0.8.20`).

#### 2. Dependencies di Dalam Container (Terinstal Otomatis Saat Build)
| Layer | Base Image | Paket / Library Utama |
|---|---|---|
| **Blockchain Nodes (7x)** | `hyperledger/besu:23.4.1` | Hyperledger Besu QBFT, EVM London, RocksDB |
| **Deployer (`nll-deployer`)** | `node:20-alpine` | `hardhat ^2.30.0`, `@nomicfoundation/hardhat-toolbox ^5.0.0`, Solidity `0.8.20` (di-cache di layer Docker) |
| **Web App (`nll-web`)** | `node:20-alpine` (Multi-stage) | `next 14.2.25`, `react 18.3.1`, `typescript 5.6.3`, `tailwindcss 3.4.15`, `ethers ^6.13.4`, `leaflet ^1.9.4`, `react-leaflet ^4.2.1`, `lucide-react ^0.460.0` |

### B. Langkah Deployment

#### 1. Clone / Masuk ke Direktori Root Proyek
```bash
git clone https://github.com/ariyapanna/nusantara-land-ledger
cd nusantara-land-ledger
```
*(Jika kode proyek sudah diunduh dalam bentuk arsip/folder, cukup ekstrak lalu masuk ke direktori root proyek yang berisi file `docker-compose.yml`.)*

#### 2. Build & Jalankan Seluruh Stack (9 Container)
```bash
docker compose up -d --build
```
Proses otomatis yang berlangsung di balik layar:
1. Docker membangun image `nll-deployer` (menginstal dependensi, men-cache `solc 0.8.20`, dan mengompilasi `NusantaraLandLedger.sol`) serta image `nll-web` (multi-stage Next.js `standalone`).
2. Jaringan internal `nll_net` dan 9 persistent volume dibuat.
3. 4 Validator (`validator1`–`4`) dan 3 Observer (`rpcnode`, `observer-pemda`, `observer-ippat`) menyala dan membentuk *full mesh* P2P (`6 peers` per node).
4. Init container `nll-deployer` menunggu `rpcnode` mencapai `blockNumber >= 1`, men-deploy `NusantaraLandLedger`, melakukan `grantRole` untuk 5 aktor, menyimpan `/shared/contract.json`, lalu keluar dengan `exit 0`.
5. Container `nll-web` otomatis menyala setelah `nll-deployer` selesai (`condition: service_completed_successfully`).

#### 3. Verifikasi Hasil Deployment
```bash
# Pastikan 7 node Besu + nll-web berstatus Up, dan nll-deployer Exited (0)
docker compose ps -a

# Cek alamat kontrak & role yang ter-deploy
docker logs nll-deployer

# Verifikasi HTTP 200 aplikasi web & kesehatan 7 node
curl -I http://localhost:3000/
curl -s http://localhost:3000/api/network-status
```
Buka browser dan akses: **`http://localhost:3000`**.

#### 4. Perintah Operasional Lainnya
```bash
# Rebuild khusus Web App setelah edit UI/API (data blockchain tetap aman)
docker compose up -d --build --no-deps nll-web

# Reset bersih seluruh blockchain, kontrak, & dokumen (tanpa perlu rebuild image)
docker compose down -v && docker compose up -d

# Hentikan sementara tanpa menghapus data
docker compose stop

# Jalankan kembali dengan data yang tersimpan
docker compose start
```

---

## 6. Cara Penggunaan Aplikasi (7 Portal)

Akses `http://localhost:3000`, lalu gunakan bar navigasi di bagian atas untuk berpindah antar 7 portal sesuai peran:

### 1. Portal BPN (`rpcnode:8545`)
Digunakan oleh petugas Kantor Pertanahan (BPN) untuk menerbitkan sertifikat tanah baru:
- Isi **NIB** dan **Nama Pemilik Sah**.
- Tentukan bentuk wilayah tanah dengan **mengklik langsung titik-titik sudut di peta** (`T1`, `T2`, `T3`, ..., maksimal 20 titik) — gunakan tombol **+ Titik**, **Undo**, **Reset**, atau **Fokus Peta** sesuai kebutuhan.
- Atau gunakan salah satu dari **3 tombol Quick-Fill Demo Poligon** (otomatis mengisi koordinat poligon & melampirkan contoh dokumen sertifikat).
- Unggah file sertifikat (PDF/TXT/gambar), lalu klik **Terbitkan Sertifikat Poligon ke Blockchain**.
- Jika sah, muncul kartu bukti transaksi (*Block Number*, *TxHash*, *SHA-256*) dan poligon hijau tampil di peta. Jika NIB ganda atau poligon tumpang tindih, muncul banner penolakan merah dengan alasan langsung dari Smart Contract.

### 2. Portal PPAT (`observer-ippat:8545`)
Digunakan oleh PPAT untuk memproses peralihan hak (balik nama):
- Pilih NIB terdaftar dari dropdown (atau klik langsung baris sertifikat pada tabel kelayakan di sebelah kanan).
- Masukkan **Nama Pemilik Baru** dan unggah dokumen Akta Jual Beli (AJB) / sertifikat baru (tersedia tombol **+ Buat Contoh File AJB Cepat**).
- Klik **Proses Balik Nama**. Transaksi akan otomatis ditolak oleh Smart Contract jika bidang tanah masih diagunkan di Bank atau sedang diblokir sengketa Pengadilan.

### 3. Portal Perbankan (`BANK_ROLE`)
Digunakan oleh bank sebagai *End-User Institusional* untuk mengelola Hak Tanggungan:
- Pilih identitas aktor aktif menggunakan switcher **Bank A (Mandiri)** atau **Bank B (BRI)**.
- Pilih NIB sertifikat, lalu klik **Pasang Hak Tanggungan** atau **Lepas Hak Tanggungan**.
- Jika Bank A telah mengunci Hak Tanggungan pada suatu NIB, percobaan Bank B untuk memasang agunan pada NIB yang sama maupun melepas agunan milik Bank A akan ditolak oleh Smart Contract.

### 4. Portal Pengadilan (`COURT_ROLE`)
Digunakan oleh Mahkamah Agung / PTUN untuk memblokir dan membuka status sengketa:
- Pilih NIB objek perkara dan masukkan **Nomor Perkara / Alasan Penetapan** (akan tercatat abadi di Event Log blockchain).
- Klik **Bekukan (Sengketa)** untuk memblokir balik nama & agunan (warna bidang di peta berubah merah).
- Klik **Cabut Sengketa** setelah perkara *inkracht* untuk mengaktifkan kembali bidang tanah. Tombol yang tidak relevan otomatis dinonaktifkan di UI dan juga dijaga oleh validasi transisi status di Smart Contract.

### 5. Portal Publik & Pemda
Memiliki 2 sub-tab:
- **Verifikasi Masyarakat:** Masukkan NIB (atau klik tombol pilih cepat NIB) dan *drag-and-drop* file sertifikat yang ingin diperiksa. Sistem menghitung hash SHA-256 dokumen dan mencocokkannya dengan Smart Contract, menampilkan lencana **SERTIFIKAT ASLI & TERVERIFIKASI** (hijau) atau **TERINDIKASI PALSU / DOKUMEN DIMODIFIKASI** (merah) beserta status kepemilikan, agunan, dan sengketa. Tersedia pula tautan **Unduh Asli** untuk mensimulasikan pengujian edit 1 karakter.
- **Dashboard Pemda (Read-Only):** Menampilkan peta poligon & tabel seluruh bidang tanah yang dibaca langsung dari replika **Observer Node Pemda (`observer-pemda:8545`)** sebagai bukti sinkronisasi P2P lintas instansi.

### 6. Explorer (Log Tx) — Mini Etherscan
Menampilkan audit trail transparan seluruh aktivitas blockchain:
- Ringkasan blok terkini, total transaksi kontrak, total event yang dipancarkan, dan alamat Smart Contract aktif.
- Pencarian (`TxHash`, `NIB`, nama, aktor, nomor blok) dan filter kategori (`Semua`, `BPN Terbit`, `PPAT Balik Nama`, `Perbankan`, `Pengadilan MA`, `Deploy & RBAC`).
- Klik baris transaksi mana pun untuk membuka inspektor detail: `TxHash`, `From/To`, `Block #`, `Nonce`, `Gas Used` (`0 Gwei`), **Event Logs terdekode**, hingga raw `topics[]` dan `data` hex.
- Panel kanan menampilkan **12 Blok QBFT Terbaru** secara real-time (interval 5 detik).

### 7. Monitor QBFT (Live 7 Nodes)
Memantau kesehatan konsorsium secara langsung (auto-refresh setiap 2 detik):
- **Banner Status Konsensus:** Hijau (4/4 Validator Optimal), Kuning (3/4 Mode Fault-Tolerant, kuorum $2f+1$ terpenuhi), atau Merah (<3 Validator, kuorum gagal & pencetakan blok dihentikan demi keamanan).
- **Grid 7 Kartu Node:** Menampilkan nama instansi, peran (Validator/Observer), status Online/Offline, nomor blok terkini, jumlah peer P2P, serta latensi RPC.

---

## 7. Skenario Pengujian End-to-End & Fault-Tolerance QBFT

1. **Anti-Sertifikat Ganda Poligon (Portal BPN):**
   - Terbitkan **Preset 1 (`NIB-001` — Poligon L 6 titik)** → Sukses.
   - Coba terbitkan **Preset 2 (`NIB-999` — Segitiga Overlap)** → Ditolak (`DITOLAK: Wilayah poligon tumpang tindih dengan sertifikat NIB-001`).
   - Terbitkan **Preset 3 (`NIB-002` — Trapesium di lekukan L `NIB-001`)** → Sukses (membuktikan presisi poligon 2D dibanding bounding box).
2. **Anti-Agunan Ganda & Blokir Balik Nama (Portal Perbankan & PPAT):**
   - **Bank A** pasang Hak Tanggungan pada `NIB-001` → Sukses.
   - **Bank B** coba pasang Hak Tanggungan pada `NIB-001` → Ditolak.
   - **PPAT** coba balik nama `NIB-001` → Ditolak karena masih diagunkan.
   - **Bank A** lepas Hak Tanggungan → **PPAT** balik nama `NIB-001` ke *Andi Wijaya* → Sukses.
3. **Pembekuan Sengketa & Verifikasi SHA-256 (Portal Pengadilan & Publik/Pemda):**
   - **Pengadilan** bekukan `NIB-001` → warna bidang berubah merah; balik nama & agunan terblokir.
   - **Publik** unduh dokumen asli `NIB-001` lalu verifikasi (**ASLI**), kemudian ubah 1 karakter pada file tersebut dan unggah ulang (**TERINDIKASI PALSU**).
   - **Dashboard Pemda** menampilkan data tersinkronisasi langsung dari `observer-pemda:8545`.
4. **Audit Trail (Explorer) & Uji Fault-Tolerance QBFT (Monitor QBFT):**
   - Tunjukkan seluruh jejak transaksi & event log di tab **Explorer (Log Tx)**.
   - Jalankan pengujian ketahanan konsensus QBFT di terminal host sambil memantau tab **Monitor QBFT**:
     ```bash
     # Matikan 1 validator -> 3/4 Aktif (Kuning, Fault-Tolerant, blok tetap berjalan)
     docker stop nll-validator4

     # Matikan validator ke-2 -> 2/4 Aktif (Merah, Kuorum Gagal, pencetakan blok berhenti)
     docker stop nll-validator3

     # Pulihkan kembali ke 4/4 Optimal
     docker start nll-validator3 nll-validator4
     ```
