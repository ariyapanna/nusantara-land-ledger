import fs from "fs";
import path from "path";
import crypto from "crypto";

export interface StoredDocumentMeta {
  nib: string;
  storedFileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  sha256: string;
  uploadedAt: string;
  actor: string;
}

type DocumentIndex = Record<string, StoredDocumentMeta>;

export function getDocumentsDir(): string {
  const dir = process.env.DOCUMENTS_DIR || "/app/storage/documents";
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getIndexPath(): string {
  return path.join(getDocumentsDir(), "index.json");
}

function readIndex(): DocumentIndex {
  const idxPath = getIndexPath();
  if (!fs.existsSync(idxPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(idxPath, "utf8")) as DocumentIndex;
  } catch {
    return {};
  }
}

function writeIndex(index: DocumentIndex): void {
  const idxPath = getIndexPath();
  const tmpPath = `${idxPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(index, null, 2), "utf8");
  fs.renameSync(tmpPath, idxPath);
}

export function computeSha256Bytes32(buffer: Buffer): string {
  return "0x" + crypto.createHash("sha256").update(buffer).digest("hex");
}

function sanitizeSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "dokumen";
}

export function saveDocumentFile(params: {
  nib: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  actor: string;
}): { meta: StoredDocumentMeta; fullPath: string } {
  const dir = getDocumentsDir();
  const sha256 = computeSha256Bytes32(params.buffer);
  const safeNib = sanitizeSegment(params.nib);
  const safeName = sanitizeSegment(params.originalName);
  const storedFileName = `${safeNib}-${Date.now()}-${safeName}`;
  const fullPath = path.join(dir, storedFileName);

  fs.writeFileSync(fullPath, params.buffer);

  const meta: StoredDocumentMeta = {
    nib: params.nib,
    storedFileName,
    originalName: params.originalName || `${safeNib}.txt`,
    mimeType: params.mimeType || "application/octet-stream",
    size: params.buffer.length,
    sha256,
    uploadedAt: new Date().toISOString(),
    actor: params.actor,
  };

  return { meta, fullPath };
}

export function commitDocumentMeta(meta: StoredDocumentMeta): void {
  const index = readIndex();
  index[meta.nib] = meta;
  writeIndex(index);
}

export function removeFileSafe(fullPath: string): void {
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // ignore cleanup error
  }
}

export function getDocumentMeta(nib: string): StoredDocumentMeta | null {
  const index = readIndex();
  const meta = index[nib];
  if (!meta) return null;
  const fullPath = path.join(getDocumentsDir(), path.basename(meta.storedFileName));
  if (!fs.existsSync(fullPath)) return null;
  return meta;
}

export function readStoredDocument(nib: string): {
  meta: StoredDocumentMeta;
  buffer: Buffer;
} | null {
  const meta = getDocumentMeta(nib);
  if (!meta) return null;
  const fullPath = path.join(getDocumentsDir(), path.basename(meta.storedFileName));
  const buffer = fs.readFileSync(fullPath);
  return { meta, buffer };
}
