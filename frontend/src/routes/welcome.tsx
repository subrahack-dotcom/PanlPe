import { createFileRoute, redirect } from '@tanstack/react-router';
import { currentUser } from '@/lib/auth-client';
import { Welcome } from '@/components/panelpay/welcome';
export const Route = createFileRoute('/welcome')({
 head: () => ({ meta: [
  { title: 'PanelPay · Your FamPay payment workspace' },
  { name: 'description', content: 'PanelPay brings FamPay payment orders, receiving accounts, and merchant integrations into one workspace.' },
  { property: 'og:title', content: 'PanelPay · Your FamPay payment workspace' },
  { property: 'og:description', content: 'Explore PanelPay, payment infrastructure for everyone.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 ssr: false,
 beforeLoad:async()=>{if(await currentUser())throw redirect({to:'/dashboard',replace:true});},
 component: Welcome,
});
