import { createFileRoute } from '@tanstack/react-router';
import { Documentation } from '@/components/panelpay/payment-pages';
export const Route = createFileRoute('/documentation')({
 head: () => ({ meta: [
  { title: 'Documentation · PanelPay' },
  { name: 'description', content: 'Get started with FamPay accounts, API authentication, and payment webhooks.' },
  { property: 'og:title', content: 'Documentation · PanelPay' },
  { property: 'og:description', content: 'Get started with FamPay accounts, API authentication, and payment webhooks.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: Documentation,
});
