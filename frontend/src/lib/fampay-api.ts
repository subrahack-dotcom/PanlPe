import { queryOptions } from '@tanstack/react-query';
import { unwrap } from './auth-client';
import { apiCall } from './api';

export type FampayAccount = { id: string; gmail_address: string; upi_id: string; status: string; is_primary: boolean; connected_at: string; last_checked_at: string | null };
export type FampayState = { accounts: FampayAccount[]; primary: FampayAccount | null; account: FampayAccount | null };
export type ConnectInput = { gmail_address: string; upi_id: string; app_password: string };

export const MAX_FAMPAY_ACCOUNTS = 5;
export const getFampay = (): Promise<FampayState> => unwrap(apiCall("/api/app/fampay"));
export const connectFampay = (body: ConnectInput): Promise<FampayState & { fampay_alerts: number }> => unwrap(apiCall("/api/app/fampay/connect", body));
export const setPrimaryFampay = (id: string): Promise<FampayState> => unwrap(apiCall("/api/app/fampay/primary", { id }));
export const disconnectFampay = (id?: string): Promise<FampayState> => unwrap(apiCall("/api/app/fampay/disconnect", { id: id ?? null }));
export const fampayOptions = () => queryOptions({ queryKey: ['fampay-account'], queryFn: getFampay, staleTime: 60_000 });
