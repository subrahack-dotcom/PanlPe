import { createFileRoute } from '@tanstack/react-router';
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
 component: () => <AuthPreview mode="reset" />,
});
