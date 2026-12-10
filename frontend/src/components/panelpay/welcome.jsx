import { Link } from '@tanstack/react-router';
import { ArrowRight, CheckCircle2, Code2, QrCode, Send, ShieldCheck, Wallet, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Brand } from './brand';
import { useAccount } from './auth-state';

const features = [
 [Wallet,'Your FamPay accounts, one workspace','Connect up to five FamPay UPI receiving accounts and keep every order paid to them in one place.','blue'],
 [Code2,'Built for your integrations','Create orders from your own server with an API key, and get back the UPI link and QR the customer pays against.','violet'],
 [Send,'Updates you can trust','When a payment is confirmed, PanelPay POSTs a signed payment.captured event to your endpoint.','green'],
];
const steps = [
 ['Connect FamPay','Link the Gmail that receives your FamPay payment alerts.'],
 ['Create an order','Call the API with an amount and get back a UPI link and QR.'],
 ['Get notified','We confirm the payment and send a signed webhook to your server.'],
];

export function Welcome() {
 const {user}=useAccount();
 return <main className="lp">
  <header className="lp-nav"><Link to="/welcome"><Brand surface="dark"/></Link><nav className="lp-links"><a href="#features">Features</a><a href="#how">How it works</a><Link to="/documentation">Docs</Link></nav><div className="lp-nav-actions"><Button variant="ghost" asChild className="lp-btn-signin"><Link to={user?"/dashboard":"/login"}>{user?"Dashboard":"Sign in"}</Link></Button><Button asChild className="lp-btn"><Link to="/register">Get started<ArrowRight/></Link></Button></div></header>

  <section className="lp-hero">
   <div className="lp-blob lp-blob-a" aria-hidden="true"/><div className="lp-blob lp-blob-b" aria-hidden="true"/>
   <div className="lp-hero-copy">
    <span className="lp-pill"><Zap size={14}/>FamPay UPI payment gateway</span>
    <h1>Accept UPI payments <span className="lp-grad">the moment they land.</span></h1>
    <p>Send an amount and a FamPay UPI ID to the API, show your customer the QR, and get a signed webhook as soon as the money arrives.</p>
    <div className="lp-actions"><Button size="lg" asChild className="lp-btn"><Link to="/register">Create a workspace<ArrowRight/></Link></Button><Button size="lg" variant="outline" asChild className="lp-btn-outline"><Link to="/dashboard">Open Dashboard</Link></Button></div>
    <ul className="lp-checks"><li><CheckCircle2/>Signed webhooks</li><li><CheckCircle2/>Up to 5 UPI accounts</li><li><CheckCircle2/>Simple REST API</li></ul>
   </div>
   <div className="lp-visual" aria-hidden="true">
    <div className="lp-card lp-card-main">
     <div className="lp-card-head"><span>Payment</span><span className="lp-badge">Paid</span></div>
     <div className="lp-amount">₹1,499.00</div>
     <div className="lp-qr"><QrCode/></div>
     <div className="lp-row"><span>Pay to</span><strong>shop@fam</strong></div>
     <div className="lp-row"><span>Order</span><strong>INV1042</strong></div>
    </div>
    <div className="lp-card lp-card-float"><ShieldCheck/><div><strong>payment.captured</strong><small>Webhook delivered · 200</small></div></div>
   </div>
  </section>

  <section id="features" className="lp-section">
   <p className="lp-eyebrow">Why PanelPay</p><h2>A clear view of every payment.</h2>
   <div className="lp-features">{features.map(([Icon,title,text,tone])=><article key={title} className="lp-feature"><span className={`lp-icon ${tone}`}><Icon/></span><h3>{title}</h3><p>{text}</p></article>)}</div>
  </section>

  <section id="how" className="lp-section lp-how">
   <div><p className="lp-eyebrow">How it works</p><h2>Live in three steps.</h2>
    <ol className="lp-steps">{steps.map(([t,d],i)=><li key={t}><span>{i+1}</span><div><h3>{t}</h3><p>{d}</p></div></li>)}</ol></div>
   <pre className="lp-code" aria-label="Example API request"><span className="c">// Create an order</span>{"\n"}POST /api/public/v1/orders{"\n"}Authorization: Bearer YOUR_API_KEY{"\n\n"}{"{"}{"\n"}  <span className="k">"amount"</span>: <span className="s">"1499.00"</span>,{"\n"}  <span className="k">"order_reference"</span>: <span className="s">"INV1042"</span>{"\n"}{"}"}</pre>
  </section>

  <section className="lp-cta"><h2>Ready to accept FamPay payments?</h2><p>Create your workspace and connect your first UPI account.</p><Button size="lg" asChild className="lp-btn lp-btn-white"><Link to="/register">Get started<ArrowRight/></Link></Button></section>

  <footer className="lp-footer"><Brand lockup /><span>© 2026 PanelPay</span><Link to="/documentation">Documentation</Link></footer>
 </main>;
}
