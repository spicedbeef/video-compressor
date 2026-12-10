export type SiteEvent = 'page_view' | 'task_ready' | 'task_start' | 'task_complete' | 'export' | 'checkout' | 'purchase';
export function reportEvent(name: SiteEvent, props: Record<string,string> = {}) {
  void fetch('/api/_site/events', {method:'POST', credentials:'omit', keepalive:true, headers:{'Content-Type':'application/json'}, body:JSON.stringify({name,path:location.pathname,props})}).catch(()=>{});
}
