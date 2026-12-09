import { useState } from 'react';
import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { updateProfile } from '@/lib/profile-api';
import { validateProfile } from '../../lib/profile-validation.js';
import { profileOptions } from '@/lib/profile-query';
import { PanelShell } from './shell';
import { useAccount } from './auth-state';
export function Profile() {
 const {data:profile}=useSuspenseQuery(profileOptions());const {user}=useAccount();
 const [name,setName]=useState(profile?.full_name??'');const [phone,setPhone]=useState(profile?.phone_number??'');
 const [address,setAddress]=useState({pin_code:profile?.pin_code??'',state:profile?.state??'',district:profile?.district??'',full_address:profile?.full_address??''});
 const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);const queryClient=useQueryClient();
 async function submit(e){e.preventDefault();setBusy(true);setMessage('');try{const input=validateProfile({full_name:name,phone_number:phone,...address});const saved=await updateProfile(input);queryClient.setQueryData(['account-profile'],saved);setName(saved.full_name);setPhone(saved.phone_number??'');setMessage('Profile saved.');}catch(error){setMessage(error instanceof Error?error.message:'Unable to save profile.');}finally{setBusy(false);}}
 return <PanelShell title="Profile" description="Manage your account details."><section className="panel fam-integration"><h2>Account information</h2><p className="profile-mid">MID: {profile?.mid??'Unavailable'}</p><form onSubmit={submit}><div className="form-field"><label htmlFor="profile-name">Full name</label><input id="profile-name" required maxLength={100} value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></div><div className="form-field"><label htmlFor="profile-email">Email address</label><input id="profile-email" value={user?.email??''} readOnly/></div><div className="form-field"><label htmlFor="profile-phone">Phone number (WhatsApp)</label><input id="profile-phone" type="tel" required value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" placeholder="+91 9876543210"/></div><div className="profile-address-grid">{[['pin_code','PIN code','postal-code'],['state','State','address-level1'],['district','District','address-level2'],['full_address','Full address (Street / Area / City)','street-address']].map(([key,label,complete])=><div className={`form-field ${key==='full_address'?'profile-address-wide':''}`} key={key}><label htmlFor={`profile-${key}`}>{label}</label><input id={`profile-${key}`} value={address[key]} maxLength={key==='full_address'?500:key==='pin_code'?6:100} inputMode={key==='pin_code'?'numeric':'text'} autoComplete={complete} onChange={e=>setAddress({...address,[key]:e.target.value})}/></div>)}</div><Button type="submit" disabled={busy}>{busy?'Saving…':'Save changes'}</Button>{message&&<p className="fam-form-message" role="status">{message}</p>}</form></section></PanelShell>;
}
