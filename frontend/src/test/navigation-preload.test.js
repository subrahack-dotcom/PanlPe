import { describe,expect,it,vi } from 'vitest';
import { warmNavigationScreens } from '../lib/navigation-preload';
describe('Sidebar screen warming',()=>{
 it('warms shared screen code once without running account guards or route loaders',async()=>{
  const gate={id:'gate'},transactions={id:'transactions'},profile={id:'profile'};
  const router={routesById:{gate,transactions,profile},matchRoutes:path=>[{routeId:'gate'},{routeId:path}],loadRouteChunk:vi.fn(()=>Promise.resolve()),preloadRoute:vi.fn()};
  warmNavigationScreens(router,['transactions','profile']);
  expect(router.loadRouteChunk.mock.calls).toEqual([[gate],[transactions],[profile]]);
  expect(router.preloadRoute).not.toHaveBeenCalled();
 });
 it('handles chunk failures without stopping later screen warming',async()=>{
  const router={routesById:{one:{id:'one'},two:{id:'two'}},matchRoutes:path=>[{routeId:path}],loadRouteChunk:vi.fn(()=>Promise.reject(new Error('offline')))};
  warmNavigationScreens(router,['one','two']);await Promise.resolve();
  expect(router.loadRouteChunk).toHaveBeenCalledTimes(2);
 });
});
