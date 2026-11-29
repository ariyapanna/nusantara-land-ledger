export interface PointDTO {
  lat: number;
  lng: number;
}

export interface BoundingBoxDTO {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface CertificateDTO {
  nib: string;
  ownerName: string;
  pdfHash: string;
  area: BoundingBoxDTO;
  polygon: PointDTO[];
  isDisputed: boolean;
  isMortgaged: boolean;
  mortgagedTo: string;
  mortgagedToLabel: string | null;
  updatedAt: number;
  exists: boolean;
  hasStoredDocument: boolean;
  storedFileName: string | null;
  storedFileSize: number | null;
}

export interface NodeStatusDTO {
  id: string;
  containerName: string;
  name: string;
  institution: string;
  role: "validator" | "observer";
  rpcInternal: string;
  hostPort: number;
  online: boolean;
  blockNumber: number | null;
  peerCount: number | null;
  latencyMs: number | null;
  error?: string;
}

export interface NetworkStatusResponse {
  timestamp: string;
  consensus: {
    algorithm: string;
    totalValidators: number;
    onlineValidators: number;
    quorumRequired: number;
    faultToleranceF: number;
    status: "optimal" | "degraded" | "halted";
    message: string;
  };
  summary: {
    totalNodes: number;
    onlineNodes: number;
    onlineObservers: number;
    totalObservers: number;
    highestBlock: number;
  };
  contract: {
    address: string | null;
    deployedAt: string | null;
  };
  nodes: NodeStatusDTO[];
}

export interface ExplorerEventLogDTO {
  logIndex: number;
  name: string;
  args: Record<string, string>;
  topics: string[];
  data: string;
}

export interface ExplorerTxDTO {
  txHash: string;
  blockNumber: number;
  blockHash: string;
  timestamp: number;
  from: string;
  fromLabel: string;
  fromRole: string;
  to: string | null;
  isContractCreation: boolean;
  method: string;
  category: "deploy" | "role" | "bpn" | "ppat" | "bank" | "court" | "other";
  summary: string;
  nib: string | null;
  status: "SUCCESS" | "REVERTED";
  gasUsed: string;
  gasLimit: string;
  gasPriceGwei: string;
  nonce: number;
  events: ExplorerEventLogDTO[];
}

export interface ExplorerBlockDTO {
  number: number;
  hash: string;
  timestamp: number;
  txCount: number;
  gasUsed: string;
  gasLimit: string;
  miner: string;
}

export interface ExplorerResponse {
  ok: boolean;
  chainId: number;
  latestBlock: number;
  contractAddress: string;
  totalTransactions: number;
  totalEvents: number;
  transactions: ExplorerTxDTO[];
  recentBlocks: ExplorerBlockDTO[];
  error?: string;
}
