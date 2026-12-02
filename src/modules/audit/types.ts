export interface AuditEntry {
  seq: number;
  time: string;
  actor: string;
  action: string;
  requestId: string | null;
  message: string;
  prevHash: string;
  hash: string;
}

export interface AuditVerification {
  intact: boolean;
  firstBrokenSeq?: number;
}
