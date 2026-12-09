import { createFileRoute } from '@tanstack/react-router';
import { Checkout } from '@/components/panelpay/checkout';
export const Route = createFileRoute('/pay/$orderId')({
 head: () => ({ meta: [
  { title: 'Complete your payment · PanelPay' },
  { name: 'description', content: 'Pay securely by UPI to a FamPay merchant.' },
  { name: 'robots', content: 'noindex' },
  { property: 'og:title', content: 'Complete your payment · PanelPay' },
  { property: 'og:description', content: 'Pay securely by UPI to a FamPay merchant.' },
  { property: 'og:type', content: 'website' },
  { name: 'twitter:card', content: 'summary' },
 ] }),
 component: PayPage,
});
function PayPage() {
 const { orderId } = Route.useParams();
 return <Checkout orderId={orderId} />;
}
