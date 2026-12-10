import { createFileRoute, redirect } from '@tanstack/react-router';
import { currentUser } from '@/lib/auth-client';
import { AuthPreview } from '@/components/panelpay/auth-preview';
export const Route = createFileRoute('/register')({
 head: () => ({ meta: [
  { title: 'Create account · PanelPay' },
  { name: 'description', content: 'Create an account for your PanelPay payment workspace.' },
  { property: 'og:title', content: 'Create account · PanelPay' },
  { property: 'og:description', content: 'Create an account for your PanelPay payment workspace.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 ssr: false,
 beforeLoad:async()=>{if(await currentUser())throw redirect({to:'/dashboard',replace:true});},
 component: () => <AuthPreview mode="register" />,
});
