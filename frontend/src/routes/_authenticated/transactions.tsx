import { createFileRoute } from '@tanstack/react-router';
import { Transactions } from '@/components/panelpay/payment-pages';
export const Route = createFileRoute('/_authenticated/transactions')({
 head: () => ({ meta: [
  { title: 'Transactions · PanelPay' },
  { name: 'description', content: 'View and manage your FamPay payments.' },
  { property: 'og:title', content: 'Transactions · PanelPay' },
  { property: 'og:description', content: 'View and manage your FamPay payments.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: Transactions,
});
