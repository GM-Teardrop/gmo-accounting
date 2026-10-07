export type TransactionSource = "gmo-gateway" | "retohub-api" | "retohub-vendor" | "memo";

export type TransactionStatus = "paid" | "pending" | "failed" | "canceled";

export type TransactionType = "payment" | "withdrawal" | "refund" | "subscription" | "memo";

export type PaymentMethod =
  | "credit_card"
  | "debit_card"
  | "qr_code"
  | "bank_transfer"
  | "credit"
  | "manual";

export type Gateway =
  | "2c2p"
  | "scb"
  | "wepay"
  | "catsnsoup"
  | "kabasakal"
  | "ilovecooking"
  | "uid"
  | "rav"
  | "manual"
  | "other";

export interface UnifiedTransaction {
  id: string;
  source: TransactionSource;
  paidDate: Date | null;
  createdAt: Date;
  amount: number;
  currency: string;
  status: TransactionStatus;
  type: TransactionType;
  paymentMethod: PaymentMethod;
  gateway: Gateway;
  reference: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
}

export interface SummaryData {
  totalVolume: number;
  totalCount: number;
  byStatus: Record<TransactionStatus, { count: number; amount: number }>;
  byGateway: Record<string, { count: number; amount: number }>;
  bySource: Record<string, { count: number; amount: number }>;
  byPaymentMethod: Record<string, { count: number; amount: number }>;
}

export interface DateRange {
  from: Date;
  to: Date;
}

export type TimeMode = "utc" | "local" | "localbank";

export interface TransactionFilter {
  dateRange?: DateRange;
  timeMode?: TimeMode;
  source?: TransactionSource[];
  status?: TransactionStatus[];
  gateway?: Gateway[];
  paymentMethod?: PaymentMethod[];
  service?: string[];
  search?: string;
}
