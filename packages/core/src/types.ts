export const CHAIN = 'qorechain-diana' as const;
export const DENOM = 'uqor' as const;
export type TipState = 'CREATED' | 'SIGNING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED' | 'EXPIRED' | 'INVALIDATED' | 'UNKNOWN';
export interface Binding {
  telegramUserId: string; address: string; version: number; pqKeyFingerprint: string;
  status: 'active' | 'suspended'; publicRecognition: boolean;
}
export interface TipIntent {
  id: string; sourceUpdateId: string; chainId: typeof CHAIN;
  sender: string; recipient: string; senderBindingVersion: number; recipientBindingVersion: number;
  amountUqor: string; memo: string; expiresAt: string; state: TipState; txHash?: string;
}
export interface ReceiptV1 {
  version: 1; chainId: typeof CHAIN; txHash: string; sender: string; recipient: string;
  amountUqor: string; denom: typeof DENOM; memo: string; blockHeight?: string;
}
export interface Check { id: string; status: 'pass' | 'fail' | 'unknown'; detail: string }
export interface ProofReport {
  paymentMatches: boolean | null; hybridVerifiedAtCommit: boolean | null;
  signatureReverified: boolean | null; currentKeyStatus: string; checks: Check[];
  committedFailure?: boolean;
}
export interface KeyStatus { registered: boolean; fingerprint: string; popVerified: boolean }
export interface ChainReader {
  key(address: string): Promise<KeyStatus>;
  verifyMessage(address: string, data: string, signature: unknown): Promise<boolean>;
  readProof(receipt: ReceiptV1): Promise<ProofReport>;
}
export class DomainError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
export function requireThat(condition: unknown, code: string, status = 400): asserts condition {
  if (!condition) throw new DomainError(code, status);
}
