import { createFileRoute } from '@tanstack/react-router';
import { ApiKeys } from '@/components/panelpay/payment-pages';
export const Route = createFileRoute('/_authenticated/api-keys')({
 head: () => ({ meta: [
  { title: 'API Keys · PanelPay' },
  { name: 'description', content: 'Manage API credentials and request traffic for your FamPay integration.' },
  { property: 'og:title', content: 'API Keys · PanelPay' },
  { property: 'og:description', content: 'Manage API credentials and request traffic for your FamPay integration.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: ApiKeys,
});
