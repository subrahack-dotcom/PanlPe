import { createFileRoute, redirect } from '@tanstack/react-router';
import { currentUser } from '@/lib/auth-client';
import { AuthPreview } from '@/components/panelpay/auth-preview';
export const Route = createFileRoute('/reset-password')({
 head: () => ({ meta: [
  { title: 'Reset password · PanelPay' },
  { name: 'description', content: 'Set a new password for your PanelPay account.' },
  { property: 'og:title', content: 'Reset password · PanelPay' },
  { property: 'og:description', content: 'Set a new password for your PanelPay account.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary_large_image' },
 ] }),
 ssr: false,
 beforeLoad:async()=>{if(await currentUser())throw redirect({to:'/dashboard',replace:true});},
 component: () => <AuthPreview mode="reset" />,
});
