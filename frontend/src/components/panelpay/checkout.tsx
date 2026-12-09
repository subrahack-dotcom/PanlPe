import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock3, Smartphone, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Brand } from './brand';
import { checkoutOptions } from '@/lib/checkout-api';

function useCountdown(until: string | undefined) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!until || now === null) return null;
  return Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
}

export function Checkout({ orderId }: { orderId: string }) {
  const { data, isPending, error } = useQuery(checkoutOptions(orderId));
  const left = useCountdown(data?.expires_at);
  const expired = data?.status === 'expired' || (data?.status === 'pending' && left === 0);
  const body = isPending ? <p className="text-center text-sm text-muted-foreground">Loading payment…</p>
    : error || !data ? <State icon={<XCircle className="size-10 text-destructive" />} title="Payment link not found" text={error?.message ?? 'Check the link with the shop that sent it.'} />
    : data.status === 'paid' ? <State icon={<CheckCircle2 className="size-12 text-success" />} title="Payment received" text={`₹${data.amount} paid to ${data.payee_name}. You can close this page.`} />
    : data.status === 'late_payment' ? <State icon={<Clock3 className="size-10 text-warning" />} title="Payment arrived after this link expired" text="Your payment was received late and is not confirmed yet. Contact the shop with the order ID below; they can confirm or refund it." />
    : expired ? <State icon={<Clock3 className="size-10 text-warning" />} title="This payment link has expired" text="Ask the shop for a new payment link. If money left your account, contact the shop with the order ID below." />
    : data.status !== 'pending' ? <State icon={<XCircle className="size-10 text-destructive" />} title="Payment failed" text="Ask the shop for a new payment link." />
    : <>
      <div className="text-center">
        <p className="text-xs font-semibold tracking-widest text-muted-foreground">PAY {data.payee_name.toUpperCase()}</p>
        <p className="mt-2 text-4xl font-extrabold">₹{data.amount}</p>
      </div>
      <div className="mx-auto mt-6 w-56 rounded-lg border border-border bg-white p-3 [&_svg]:h-auto [&_svg]:w-full" aria-label="UPI QR code" role="img" dangerouslySetInnerHTML={{ __html: data.qr_svg }} />
      <p className="mt-3 text-center text-xs text-muted-foreground">Scan with any UPI app · to <span className="font-mono">{data.upi_id}</span></p>
      <Button asChild className="mt-5 w-full md:hidden"><a href={data.upi_link}><Smartphone />Open UPI app</a></Button>
      <div className="mt-5 flex items-center justify-center gap-2 rounded-md bg-muted px-3 py-2 text-sm" role="status">
        <span className="size-2 animate-pulse rounded-full bg-primary" />Waiting for payment{left !== null && <> · {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left</>}
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">Order <span className="font-mono">{data.id}</span> · valid until {new Date(data.expires_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</p>
      <p className="mt-1 text-center text-xs text-muted-foreground">Pay the exact amount and keep the payment note unchanged. This page updates by itself once the money arrives.</p>
    </>;
  return <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
    <div className="w-full max-w-sm">
      <div className="mb-5 flex justify-center"><Brand /></div>
      <section className="panel p-6">{body}</section>
      <p className="mt-4 text-center text-xs text-muted-foreground">Order <span className="font-mono">{orderId}</span>{data?.order_reference ? ` · Ref ${data.order_reference}` : ''}</p>
      <p className="mt-1 text-center text-xs text-muted-foreground">Secured by PanelPay · FamPay UPI gateway</p>
    </div>
  </main>;
}
function State({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="flex flex-col items-center gap-3 py-4 text-center">{icon}<h1 className="text-xl font-bold">{title}</h1><p className="text-sm text-muted-foreground">{text}</p></div>;
}
