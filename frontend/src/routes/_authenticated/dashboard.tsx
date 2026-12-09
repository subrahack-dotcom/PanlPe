import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/components/panelpay/dashboard';
export const Route = createFileRoute('/_authenticated/dashboard')({
 head: () => ({ meta: [
  { title: 'Dashboard · PanelPay' },
  { name: 'description', content: 'Manage FamPay payment activity, transactions, and account setup with PanelPay.' },
  { property: 'og:title', content: 'Dashboard · PanelPay' },
  { property: 'og:description', content: 'Your FamPay payment dashboard, with payment activity and transaction insights.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: Dashboard,
});
