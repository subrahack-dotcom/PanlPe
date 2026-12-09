import { createFileRoute } from '@tanstack/react-router';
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
 component: () => <AuthPreview mode="register" />,
});
