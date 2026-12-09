import { createFileRoute } from '@tanstack/react-router';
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
 component: () => <AuthPreview mode="login" />,
});
