import { createFileRoute } from '@tanstack/react-router';
import { AuthPreview } from '@/components/panelpay/auth-preview';
export const Route=createFileRoute('/auth')({
 head:()=>({meta:[{title:'Sign in · PanelPay'},{name:'description',content:'Sign in securely to your FamPay payment account.'},{property:'og:title',content:'Sign in · PanelPay'},{property:'og:description',content:'Access your PanelPay account.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
 component:()=> <AuthPreview mode="login"/>,
});
