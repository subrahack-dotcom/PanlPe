import { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { currentUser, onAuthChange } from '@/lib/auth-client';
const AuthContext=createContext({ user:null, ready:false });
// The one place that listens for sign-in and sign-out. Screens read the user from here.
export function AuthProvider({children}) {
 const [user,setUser]=useState(null);const [ready,setReady]=useState(false);
 const router=useRouter();const queryClient=useQueryClient();
 useEffect(()=>{
  let live=true;
  void currentUser().then((found)=>{ if(live){setUser((now)=>now??found);setReady(true);} });
  const stop=onAuthChange((event,next)=>{
   setUser(next);setReady(true);
   if(event==='SIGNED_OUT')queryClient.clear();
   queueMicrotask(()=>{void router.invalidate();if(event!=='SIGNED_OUT')void queryClient.invalidateQueries();});
  });
  return ()=>{live=false;stop();};
 },[router,queryClient]);
 return <AuthContext.Provider value={{user,ready}}>{children}</AuthContext.Provider>;
}
export const useAccount=()=>useContext(AuthContext);
