import { createFileRoute } from '@tanstack/react-router';
import { Integrations } from '@/components/panelpay/payment-pages';
export const Route = createFileRoute('/_authenticated/integrations')({
 head: () => ({ meta: [
  { title: 'Integrations · PanelPay' },
  { name: 'description', content: 'Connect your FamPay-linked Gmail and review setup instructions.' },
  { property: 'og:title', content: 'Integrations · PanelPay' },
  { property: 'og:description', content: 'Connect your FamPay-linked Gmail and review setup instructions.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 component: Integrations,
});
