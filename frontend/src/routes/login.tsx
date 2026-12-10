import { createFileRoute, redirect } from '@tanstack/react-router';
import { currentUser } from '@/lib/auth-client';
import { AuthPreview } from '@/components/panelpay/auth-preview';
export const Route = createFileRoute('/login')({
 head: () => ({ meta: [
  { title: 'Account login · PanelPay' },
  { name: 'description', content: 'Sign in to your PanelPay payment workspace.' },
  { property: 'og:title', content: 'Account login · PanelPay' },
  { property: 'og:description', content: 'Sign in to your PanelPay payment workspace.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 ssr: false,
 beforeLoad:async()=>{if(await currentUser())throw redirect({to:'/dashboard',replace:true});},
 component: () => <AuthPreview mode="login" />,
});
