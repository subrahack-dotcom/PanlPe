import { createFileRoute } from '@tanstack/react-router';
import { MultiAccounts } from '@/components/panelpay/payment-pages';
export const Route = createFileRoute('/_authenticated/multi-accounts')({
 head: () => ({ meta: [
  { title: 'Multi-Accounts · PanelPay' },
  { name: 'description', content: 'Manage primary and standby FamPay receiving accounts.' },
  { property: 'og:title', content: 'Multi-Accounts · PanelPay' },
  { property: 'og:description', content: 'Manage primary and standby FamPay receiving accounts.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: MultiAccounts,
});
