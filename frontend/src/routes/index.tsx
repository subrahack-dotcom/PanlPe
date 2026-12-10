import { createFileRoute, redirect } from '@tanstack/react-router';
import { currentUser } from '@/lib/auth-client';
import { Welcome } from '@/components/panelpay/welcome';
export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'PanelPay · Payment Infrastructure for Everyone' },
    { name: 'description', content: 'A secure FamPay payment workspace for orders, payment verification, API keys and webhooks.' },
    { property: 'og:title', content: 'PanelPay · Payment Infrastructure for Everyone' },
    { property: 'og:description', content: 'Manage FamPay payments, API integrations and webhooks in one workspace.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  ssr: false,
  beforeLoad:async()=>{if(await currentUser()) throw redirect({ to: '/dashboard', replace: true }); },
  component: Welcome,
});
