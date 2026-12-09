// Warm screen code only; full route preloading also runs the account gate.
export function warmNavigationScreens(router, paths) {
 const routes=new Set();
 for(const path of paths) {
  for(const match of router.matchRoutes(path)) {
   const route=router.routesById[match.routeId];
   if(route) routes.add(route);
  }
 }
 for(const route of routes) {
  void Promise.resolve(router.loadRouteChunk(route)).catch(()=>{});
 }
}
