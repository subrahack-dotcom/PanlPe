import { createFileRoute } from '@tanstack/react-router';
import { Profile } from '@/components/panelpay/profile';
import { profileOptions } from '@/lib/profile-query';
export const Route=createFileRoute('/_authenticated/profile')({
 head:()=>({meta:[{title:'Profile · PanelPay'},{name:'description',content:'Manage your PanelPay merchant ID, contact details and address.'},{property:'og:title',content:'Profile · PanelPay'},{property:'og:description',content:'Your account details.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
 loader:({context})=>context.queryClient.ensureQueryData(profileOptions()),
 component:Profile,
});
