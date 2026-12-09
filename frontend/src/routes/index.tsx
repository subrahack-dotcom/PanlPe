import { createFileRoute } from '@tanstack/react-router';
import { AuthPreview } from '@/components/panelpay/auth-preview';
export const Route = createFileRoute('/')({
 head: () => ({ meta: [
  { title: 'PanelPay · Sign in' },
  { name: 'description', content: 'Manage FamPay payment activity, transactions, and account setup with PanelPay.' },
  { property: 'og:title', content: 'PanelPay · Sign in' },
  { property: 'og:description', content: 'Your FamPay payment dashboard, with payment activity and transaction insights.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: () => <AuthPreview mode="login" />,
});
