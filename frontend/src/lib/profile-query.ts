import { queryOptions } from '@tanstack/react-query';
import { getProfile } from './profile-api';
export const profileOptions=()=>queryOptions({queryKey:['account-profile'],queryFn:()=>getProfile(),staleTime:60_000});
