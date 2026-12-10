import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { warmNavigationScreens } from '../../lib/navigation-preload';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { signOut as endSession } from '@/lib/auth-client';
import { useAccount } from './auth-state';
import { profileOptions } from '@/lib/profile-query';
import { LayoutDashboard, ArrowDownLeft, KeyRound, Send, Plug, Wallet, BookOpen, Menu, X, ChevronRight, Copy, Check, LogOut, UserRound, ReceiptText, ArrowRight, CheckCircle2, Clock3, CircleSlash2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Brand } from './brand';
import { rupees, when } from '@/lib/payments-api';
const navigation = [
 ['MAIN', [[LayoutDashboard,'Dashboard','/dashboard'],[ArrowDownLeft,'Transactions','/transactions'],[KeyRound,'API Keys','/api-keys'],[Send,'Webhooks','/webhooks']]],
 ['SETTINGS', [[Plug,'Integrations','/integrations'],[Wallet,'Multi-Accounts','/multi-accounts'],[BookOpen,'Documentation','/documentation'],[Wallet,'Profile','/profile']]],
];
export function PanelShell({ title, description, children, actions }) {
 const [open,setOpen]=useState(false);
 useEffect(()=>{ if(!open)return; const old=document.body.style.overflow; document.body.style.overflow='hidden'; const onKey=e=>{if(e.key==='Escape')setOpen(false);}; window.addEventListener('keydown',onKey); return ()=>{document.body.style.overflow=old;window.removeEventListener('keydown',onKey);}; },[open]);
 const router=useRouter();
 useEffect(()=>{warmNavigationScreens(router,navigation.flatMap(([,items])=>items.map(([, ,to])=>to)));},[router]);
 const {user}=useAccount();const navigate=useNavigate();const queryClient=useQueryClient();
 const {data:profile}=useQuery({...profileOptions(),enabled:Boolean(user)});
 const [signingOut,setSigningOut]=useState(false);
 async function signOut(){setSigningOut(true);await queryClient.cancelQueries();queryClient.clear();await endSession();await navigate({to:"/auth",replace:true});}

 return <div className="fam-shell"><header className="fam-header"><Link to={user?"/dashboard":"/auth"} aria-label="PanelPay dashboard"><Brand surface="dark"/></Link><div className="fam-header-actions"><Button variant="ghost" size="icon" aria-label={open?'Close menu':'Open menu'} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</Button></div></header>{open&&<div className="fam-scrim" onClick={()=>setOpen(false)} aria-hidden="true"/>}<aside className={`fam-sidebar ${open?'is-open':''}`} aria-label="Main navigation"><div className="fam-menu-brand"><Brand surface="dark"/><Button variant="ghost" size="icon" aria-label="Close navigation" onClick={()=>setOpen(false)}><X/></Button></div>{navigation.map(([heading,items])=><div key={heading}><p className="nav-label">{heading}</p>{items.map(([Icon,label,to])=><Button asChild variant="ghost" className={`nav-item ${title===label?'active':''}`} key={to}><Link to={to} preload={false} onClick={()=>flushSync(()=>setOpen(false))}><Icon/>{label}</Link></Button>)}</div>)}<div className="fam-sidebar-account"><p><UserRound size={17}/>{profile?.full_name||user?.full_name||'Your account'}</p><MerchantId/><Button variant="ghost" className="sidebar-signout" onClick={signOut} disabled={signingOut}><LogOut size={17}/>{signingOut?'Signing out…':'Sign out'}</Button></div></aside><main className="fam-main"><div className="fam-page-heading"><div><h1>{title==='Dashboard'?`${(h=>h<12?'Good morning':h<17?'Good afternoon':'Good evening')(new Date().getHours())}, ${profile?.full_name || user?.full_name || 'there'} 👋`:title}</h1><p>{description}</p></div>{actions}</div>{children}</main></div>;
}
export function MerchantId() {
 const {user}=useAccount();const {data:profile,isPending,isError}=useQuery({...profileOptions(),enabled:Boolean(user)});
 const [copied,setCopied]=useState(false);const [copyError,setCopyError]=useState(false);
 async function copy(){if(!profile?.mid)return;try{await navigator.clipboard.writeText(profile.mid);setCopied(true);setCopyError(false);}catch{setCopyError(true);}}
 return <span className="fam-chip merchant-id"><span>MID: <strong>{profile?.mid??(isPending?'Loading…':isError?'Unavailable':'Unavailable')}</strong></span><Button variant="ghost" size="icon" title={copied?'MID copied':'Copy MID'} aria-label={copied?'MID copied':'Copy MID'} disabled={!profile?.mid} onClick={copy}>{copied?<Check/>:<Copy/>}</Button>{copyError&&<span role="status">Copy unavailable</span>}</span>;
}
export function EmptyChart({ period='7D', daily=[], requestsOnly=false }) {
 const days=daily.slice(-(period==='7D'?7:period==='15D'?15:30));
 const max=Math.max(100,...days.map(d=>d.revenue_paise));const maxReq=Math.max(1,...days.map(d=>d.requests));
 const chartMax=requestsOnly?maxReq:max;
 const x=i=>40+(days.length<2?0:i*540/(days.length-1));const y=v=>150-v/chartMax*120;
 const label=d=>new Date(`${d}T00:00:00`).toLocaleDateString('en-IN',{day:'2-digit',month:'short'});
 const step=Math.ceil(days.length/7);
 const points=days.map((d,i)=>({x:x(i),y:y(requestsOnly?d.requests:d.revenue_paise)}));
 const linePath=points.reduce((path,point,i)=>{if(i===0)return `M ${point.x} ${point.y}`;const previous=points[i-1];const middle=(previous.x+point.x)/2;return `${path} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;},'');
 const areaPath=points.length?`${linePath} L ${points[points.length-1].x} 150 L ${points[0].x} 150 Z`:'';
 return <svg className="fam-chart" viewBox="0 0 600 220" role="img" aria-label={`Payment activity for ${period}`}>
 {[0,1,2,3].map(i=>{const v=max*(3-i)/3;const yy=30+i*40;return <g key={i}><line className="chart-grid" x1="40" y1={yy} x2="580" y2={yy}/><text className="chart-label" x="0" y={yy+4}>{requestsOnly?Math.round(maxReq*(3-i)/3):rupees(v).replace('.00','')}</text></g>;})}
 {!requestsOnly&&days.map((d,i)=>d.requests>0&&<rect key={`r${d.day}`} className="chart-bar" x={x(i)-10} y={150-d.requests/maxReq*60} width="20" height={d.requests/maxReq*60} rx="2"><title>{`${d.requests} orders`}</title></rect>)}
 {days.length>0&&<path className="chart-area" d={areaPath}/>}
 {days.length>0&&<path className="chart-line" d={linePath} vectorEffect="non-scaling-stroke"/>}
 {days.length>0&&points.map((point,i)=><circle className="chart-point" key={`p${days[i].day}`} cx={point.x} cy={point.y} r="4.5"/>)}
 {days.map((d,i)=>i%step===0&&<text className="chart-label chart-date-label" key={d.day} x={x(i)} y="200" textAnchor="middle">{label(d.day)}</text>)}
 </svg>;
}
const STATUS={All:null,Captured:'paid',Pending:'pending',Expired:'expired',Failed:'failed','Late payment':'late_payment'};
const STATUS_LABEL={paid:'Captured',pending:'Pending',expired:'Expired',failed:'Failed',late_payment:'Late payment'};
export function PaymentTable({ recent=false, orders=[], loading=false, error='' }) {
 const [filter,setFilter]=useState('All');const [search,setSearch]=useState('');const [range,setRange]=useState('all');const [size,setSize]=useState(25);const [page,setPage]=useState(0);
 const since={all:0,today:new Date(new Date().setHours(0,0,0,0)).getTime(),'7':Date.now()-7*864e5,'30':Date.now()-30*864e5}[range];
 const q=search.trim().toLowerCase();
 const rows=recent?orders.slice(0,10):orders.filter(o=>(!STATUS[filter]||o.status===STATUS[filter])&&new Date(o.created_at).getTime()>=since&&(!q||o.id.toLowerCase().includes(q)||(o.order_reference??'').toLowerCase().includes(q)));
 const pages=Math.max(1,Math.ceil(rows.length/size));const at=Math.min(page,pages-1);const shown=recent?rows:rows.slice(at*size,at*size+size);
 const empty=loading?'Loading transactions…':error?error:search?'No transactions match your search.':filter==='All'?'No transactions yet.':`No ${filter.toLowerCase()} transactions.`;
 return <section className="panel fam-payment-table">{recent?<div className="fam-panel-heading"><div><h2><ReceiptText/>Recent Transactions</h2><p>Your last 10 orders</p></div><Button asChild variant="outline" size="sm"><Link to="/transactions">View All<ArrowRight/></Link></Button></div>:<><div className="fam-tabs" role="tablist" aria-label="Payment status">{Object.keys(STATUS).map(s=><Button key={s} variant="ghost" role="tab" aria-selected={filter===s} className={filter===s?'selected':''} onClick={()=>{setFilter(s);setPage(0);}}>{s}</Button>)}</div><div className="fam-table-controls"><select aria-label="Transaction date range" value={range} onChange={e=>{setRange(e.target.value);setPage(0);}}><option value="all">All Time</option><option value="today">Today</option><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option></select><select aria-label="Transactions per page" value={size} onChange={e=>{setSize(Number(e.target.value));setPage(0);}}><option value={25}>25 items</option><option value={50}>50 items</option></select><input aria-label="Search transactions" placeholder="Search in Order ID or reference…" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></div></>}
 <div className="table-scroll"><table><thead><tr><th>Order ID</th><th>Reference</th><th>Paid to</th><th>Created on</th><th>Amount</th><th>Status</th><th>Paid at</th></tr></thead><tbody>{shown.length===0?<tr><td colSpan={7} className="fam-empty">{empty}</td></tr>:shown.map(o=><tr key={o.id}><td><code>{o.id}</code></td><td>{o.order_reference??'—'}</td><td>{o.upi_id}</td><td>{when(o.created_at)}</td><td><strong>₹{o.amount}</strong></td><td><span className={`fam-status ${o.status}`}>{o.status==='paid'?<CheckCircle2/>:o.status==='pending'||o.status==='late_payment'?<Clock3/>:o.status==='expired'?<CircleSlash2/>:<XCircle/>}{STATUS_LABEL[o.status]??o.status}</span></td><td>{o.paid_at?when(o.paid_at):'—'}</td></tr>)}</tbody></table></div>{!recent&&<div className="fam-table-bottom"><div><Button variant="outline" size="sm" disabled={at===0} onClick={()=>setPage(at-1)}>Prev</Button><Button variant="outline" size="sm" disabled={at>=pages-1} onClick={()=>setPage(at+1)}>Next</Button></div><span>Showing page {at+1} of {pages} · Total {rows.length} records</span></div>}</section>;
}
