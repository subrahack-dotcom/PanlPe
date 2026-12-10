import { createFileRoute, redirect } from '@tanstack/react-router';
import { currentUser } from '@/lib/auth-client';
import { AuthPreview } from '@/components/panelpay/auth-preview';
export const Route=createFileRoute('/auth')({
 head:()=>({meta:[{title:'Sign in · PanelPay'},{name:'description',content:'Sign in securely to your FamPay payment account.'},{property:'og:title',content:'Sign in · PanelPay'},{property:'og:description',content:'Access your PanelPay account.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
 ssr: false,
 beforeLoad:async()=>{if(await currentUser())throw redirect({to:'/dashboard',replace:true});},
 component:()=> <AuthPreview mode="login"/>,
});
