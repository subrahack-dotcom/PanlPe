import { queryOptions } from '@tanstack/react-query';
import { unwrap } from './auth-client';
import { apiCall } from './api';
export type ApiKeyInfo = { key_hint: string; request_count: number; last_used_at: string | null; created_at: string };
export type ApiKeyDay = { day: string; requests: number };
export const getApiKey = (): Promise<{ info: ApiKeyInfo | null; daily?: ApiKeyDay[] }> => unwrap(apiCall("/api/app/api-key"));
export const createApiKey = (): Promise<{ key: string; info: ApiKeyInfo | null }> => unwrap(apiCall("/api/app/api-key/create"));
export const apiKeyOptions = () => queryOptions({ queryKey: ['account-api-key'], queryFn: getApiKey, staleTime: 60_000 });
