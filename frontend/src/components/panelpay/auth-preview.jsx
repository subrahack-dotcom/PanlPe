import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Eye, EyeOff, ShieldCheck, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { register, requestPasswordReset, resendConfirmation, resetPassword, signIn, verifyEmail } from '@/lib/auth-client';
import { validateProfile } from '../../lib/profile-validation.js';
import { useAccount } from './auth-state';
import { Brand } from './brand';
const content={login:['Welcome back','Sign in to your PanelPay workspace.','Sign in'],register:['Create your workspace','Start building your FamPay payment experience.','Create account'],forgot:['Forgot your password?','Enter your email and we will send you a 6-digit reset code.','Send reset code'],reset:['Set a new password','Enter the 6-digit code from your email and choose a new password.','Update password'],verify:['Verify your email','Enter the 6-digit code we sent to your email.','Verify email']};
const RESET_EMAIL_KEY='panelpay.reset-email';
export function AuthPreview({mode}) {
 const [feedback,setFeedback]=useState('');const [busy,setBusy]=useState(false);const [done,setDone]=useState(false);
 const [pendingEmail,setPendingEmail]=useState('');const [resetEmail,setResetEmail]=useState('');const [showPw,setShowPw]=useState(false);
 useEffect(()=>{ if(mode==='reset'){ try{setResetEmail(window.sessionStorage.getItem(RESET_EMAIL_KEY)||'');}catch{/* storage blocked */} } },[mode]);
 const {user}=useAccount();const navigate=useNavigate();
 const step=pendingEmail?'verify':mode;const [title,subtitle,action]=content[step]||content.login;
 async function submit(e){
  e.preventDefault();setBusy(true);setFeedback('');const form=new FormData(e.currentTarget);const email=String(form.get('email')??'').trim();const password=String(form.get('password')??'');const code=String(form.get('code')??'').replace(/\s/g,'');
  try{
   if(step==='verify'){
    await verifyEmail(pendingEmail,code);await navigate({to:'/dashboard',replace:true});
   }else if(mode==='register'){
    const profile=validateProfile({full_name:form.get('name'),phone_number:form.get('phone')});
    await register({email,password,full_name:profile.full_name,phone_number:profile.phone_number});
    setPendingEmail(email);setFeedback(`We sent a 6-digit code to ${email}.`);
   }else if(mode==='login'){
    try{await signIn(email,password);await navigate({to:'/dashboard',replace:true});}
    catch(error){ if(error?.code==='verification_required'){setPendingEmail(email);await resendConfirmation(email).catch(()=>{});setFeedback(`Verify your email to continue. We sent a 6-digit code to ${email}.`);}else throw error; }
   }else if(mode==='forgot'){
    await requestPasswordReset(email);
    try{window.sessionStorage.setItem(RESET_EMAIL_KEY,email);}catch{/* storage blocked */}
    await navigate({to:'/reset-password'});
   }else{
    await resetPassword({email,code,password});
    try{window.sessionStorage.removeItem(RESET_EMAIL_KEY);}catch{/* storage blocked */}
    setFeedback('Password updated.');setDone(true);await navigate({to:'/dashboard',replace:true});
   }
  }catch(error){setFeedback(error instanceof Error?error.message:'Something went wrong. Please try again.');}finally{setBusy(false);}
 }
 async function resend(){
  setBusy(true);setFeedback('');
  try{await resendConfirmation(pendingEmail);setFeedback(`We sent a new code to ${pendingEmail}.`);}
  catch(error){setFeedback(error instanceof Error?error.message:'Something went wrong. Please try again.');}finally{setBusy(false);}
 }
 const codeField=<div className="form-field"><label htmlFor="code">Verification code</label><input id="code" name="code" required inputMode="numeric" pattern="[0-9 ]{6,10}" maxLength={10} autoComplete="one-time-code" placeholder="6-digit code"/></div>;
 return <main className="auth-page"><section className="auth-story"><Link to="/welcome"><Brand surface="dark"/></Link><div><Wallet size={45} className="text-primary mb-7"/><h1>Your payments.<br/>Your account.<br/>One workspace.</h1><p>Manage your FamPay payments, accounts, and integrations.</p><div className="payment-network"><ShieldCheck size={20}/><small>Designed for independently verified payments.</small></div></div><small>© 2026 PanelPay</small></section><section className="auth-form-wrap"><div className="auth-form"><Link to="/welcome"><Brand/></Link><h2>{title}</h2><p>{subtitle}</p>{!done&&<form onSubmit={submit} key={step}>{step==='verify'?codeField:<>{mode==='register'&&<><div className="form-field"><label htmlFor="name">Full name</label><input id="name" name="name" required maxLength={100} autoComplete="name" placeholder="Your full name"/></div><div className="form-field"><label htmlFor="phone">Phone number</label><input id="phone" name="phone" type="tel" required autoComplete="tel" placeholder="+91 9876543210"/></div></>}<div className="form-field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" defaultValue={mode==='reset'?resetEmail:''} key={mode==='reset'?resetEmail:'email'}/></div>{mode==='reset'&&codeField}{mode!=='forgot'&&<div className="form-field"><label htmlFor="password">{mode==='reset'?'New password':'Password'}</label><div className="password-field"><input id="password" name="password" type={showPw?'text':'password'} required minLength={8} autoComplete={mode==='login'?'current-password':'new-password'} placeholder="At least 8 characters"/><button type="button" className="password-toggle" onClick={()=>setShowPw(v=>!v)} aria-label={showPw?'Hide password':'Show password'} aria-pressed={showPw} title={showPw?'Hide password':'Show password'}>{showPw?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></div>}{mode==='login'&&<div className="auth-meta"><span/><Link to="/forgot-password" className="auth-link">Forgot password?</Link></div>}</>}<Button className="auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':action}<ArrowRight size={15}/></Button></form>}{step==='verify'&&<Button variant="ghost" className="w-full mt-2" type="button" onClick={resend} disabled={busy}>Send a new code</Button>}{feedback&&<p role="status" className="notice mt-4">{feedback}</p>}<div className="auth-switch">{step==='verify'?<button type="button" className="auth-link" onClick={()=>{setPendingEmail('');setFeedback('');}}>Use a different email</button>:mode==='login'?<>New to PanelPay? <Link className="auth-link" to="/register">Create an account</Link></>:mode==='register'?<>Already have an account? <Link className="auth-link" to="/login">Sign in</Link></>:<Link className="auth-link" to="/login">Back to sign in</Link>}</div>{user&&step!=='verify'&&mode!=='reset'&&<Button variant="outline" className="w-full" asChild><Link to="/dashboard">Open Dashboard<ArrowRight size={14}/></Link></Button>}</div></section></main>;
}
