import { createFileRoute } from '@tanstack/react-router';
import { Webhooks } from '@/components/panelpay/payment-pages';
export const Route = createFileRoute('/_authenticated/webhooks')({
 head: () => ({ meta: [
  { title: 'Webhooks · PanelPay' },
  { name: 'description', content: 'Configure payment notification endpoints and review delivery history.' },
  { property: 'og:title', content: 'Webhooks · PanelPay' },
  { property: 'og:description', content: 'Configure payment notification endpoints and review delivery history.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: Webhooks,
});
