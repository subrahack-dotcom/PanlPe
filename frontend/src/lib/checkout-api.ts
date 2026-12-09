import { queryOptions } from '@tanstack/react-query';
import { unwrap } from './auth-client';
import { apiCall } from './api';
export type CheckoutOrder = {
  id: string; order_reference: string | null; amount: string; currency: string; status: string;
  upi_id: string; upi_link: string; qr_svg: string; expires_at: string; paid_at: string | null; payee_name: string;
};
// Public: the customer has no PanelPay account. Polls while the order still waits for money;
// each poll also lets the server look for the payment email (at most once every few seconds).
export const checkoutOptions = (orderId: string) => queryOptions({
  queryKey: ['checkout', orderId],
  queryFn: (): Promise<CheckoutOrder> => unwrap(apiCall(`/api/checkout/${encodeURIComponent(orderId)}`)),
  retry: 1,
  refetchInterval: (query) => (query.state.data?.status === 'pending' ? 5000 : false),
});
