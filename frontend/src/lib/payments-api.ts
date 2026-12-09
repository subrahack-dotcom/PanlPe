import { queryOptions } from '@tanstack/react-query';
import { unwrap } from './auth-client';
import { apiCall } from './api';

export type Transaction = { id: string; order_reference: string | null; amount: string; upi_id: string; status: 'pending' | 'paid' | 'expired' | 'failed' | 'late_payment'; created_at: string; paid_at: string | null };
export type OrderSummary = { total: number; paid: number; pending: number; expired: number; failed: number; collected_paise: number };
export type DayTotal = { day: string; requests: number; revenue_paise: number };
export type TransactionsData = { summary: OrderSummary; daily: DayTotal[]; orders: Transaction[] };
export const getTransactions = (): Promise<TransactionsData> => unwrap(apiCall("/api/app/transactions")) as Promise<TransactionsData>;
export const transactionsOptions = () => queryOptions({ queryKey: ['transactions'], queryFn: getTransactions, staleTime: 30_000 });

export type WebhookEndpoint = { id: string; name: string; url: string; created_at: string };
export type WebhookDelivery = { id: string; endpoint_url: string; event: string; order_id: string | null; status_code: number | null; ok: boolean; error: string | null; created_at: string; attempt: number; status: string; response_body: string | null };
export type WebhooksData = { endpoints: WebhookEndpoint[]; deliveries: WebhookDelivery[]; max_endpoints: number };
export const getWebhooks = (): Promise<WebhooksData> => unwrap(apiCall("/api/app/webhooks"));
export const addWebhook = (body: { name: string; url: string }): Promise<WebhooksData & { secret: string }> => unwrap(apiCall("/api/app/webhooks/add", body));
export const removeWebhook = (id: string): Promise<WebhooksData> => unwrap(apiCall("/api/app/webhooks/remove", { id }));
export const testWebhook = (id: string): Promise<WebhooksData & { delivered: boolean }> => unwrap(apiCall("/api/app/webhooks/test", { id }));
export const retryWebhook = (id: string): Promise<WebhooksData & { delivered: boolean }> => unwrap(apiCall("/api/app/webhooks/retry", { id }));
export const webhooksOptions = () => queryOptions({ queryKey: ['webhooks'], queryFn: getWebhooks, staleTime: 30_000 });

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Payment emails waiting for the merchant's decision.
export type ReviewAlert = { id: string; mailbox: string; sender: string; subject: string; amount_paise: number | null; named_order_id: string | null; txn_ref: string | null; received_at: string | null; status: string; reason: string | null; order_id: string | null; created_at: string };
export const getReview = (): Promise<ReviewAlert[]> => unwrap(apiCall("/api/app/review"));
export const acceptAlert = (body: { id: string; order_id: string }): Promise<ReviewAlert[]> => unwrap(apiCall("/api/app/review/accept", body));
export const dismissAlert = (id: string): Promise<ReviewAlert[]> => unwrap(apiCall("/api/app/review/dismiss", { id }));
export const reviewOptions = () => queryOptions({ queryKey: ['payment-review'], queryFn: getReview, staleTime: 30_000 });
