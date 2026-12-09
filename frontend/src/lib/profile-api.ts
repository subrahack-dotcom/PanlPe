import { unwrap } from './auth-client';
import { apiCall } from './api';
export type AccountProfile = { id: string; full_name: string; phone_number: string | null; pin_code: string; state: string; district: string; full_address: string; mid: string | null };
export type ProfileInput = { full_name: string; phone_number: string; pin_code?: string; state?: string; district?: string; full_address?: string };
export const getProfile = (): Promise<AccountProfile> => unwrap(apiCall("/api/app/profile"));
export const updateProfile = (data: ProfileInput): Promise<AccountProfile> => unwrap(apiCall("/api/app/profile/update", data));
