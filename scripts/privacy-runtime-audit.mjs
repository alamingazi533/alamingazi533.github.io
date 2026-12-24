#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const origin='http://127.0.0.1:4173';
const server=spawn('python3',['-m','http.server','4173','--bind','127.0.0.1'],{stdio:'ignore'});
const requests=new Map(), blockedBackend=[], geoResponses=[], failures=[];
let browser;

function safeValue(name,value){
  const k=String(name).toLowerCase();
  if(['action','device','location','src','ret','stage','event','en','tid','dl','dt','ul','sr','gcs','gcd'].includes(k)) return String(value).slice(0,160);
  if(['cid','client','app_id','subscription_id','token'].includes(k)) return '[redacted identifier]';
  return '[value omitted]';
}
function summarize(req){
  const u=new URL(req.url()), keys=[...new Set([...u.searchParams.keys()])].sort(), query={};
  for(const k of keys) query[k]=u.searchParams.getAll(k).map(v=>safeValue(k,v));
  let body=null, raw=req.postData();
  if(raw){
    try{body={format:'json',keys:Object.keys(JSON.parse(raw)).sort()};}
    catch{body={format:'form-or-text',keys:[...new Set([...new URLSearchParams(raw).keys()])].sort()};}
  }
  return {host:u.hostname,path:u.pathname,method:req.method(),resourceType:req.resourceType(),queryKeys:keys,query,body};
}
function record(req){
  let x; try{x=summarize(req);}catch{return;}
  if(x.host==='127.0.0.1'||x.host==='localhost')return;
  const k=x.host+x.path+' '+x.method, item=requests.get(k)||{...x,count:0,statuses:[],failures:[]};
  item.count++; requests.set(k,item);
}
async function waitServer(){
  for(let i=0;i<50;i++){try{const r=await fetch(origin);if(r.ok)return;}catch{} await delay(200);}
  throw new Error('Local preview server did not start');
}
try{
  await waitServer();
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1365,height:900},serviceWorkers:'allow'});
  await context.addInitScript(()=>{
    try{Object.defineProperty(Navigator.prototype,'webdriver',{configurable:true,get:()=>false});}catch{}
    try{Object.defineProperty(navigator,'webdriver',{configurable:true,get:()=>false});}catch{}
    try{const ua=navigator.userAgent.replace(/HeadlessChrome/ig,'Chrome');Object.defineProperty(Navigator.prototype,'userAgent',{configurable:true,get:()=>ua});Object.defineProperty(navigator,'userAgent',{configurable:true,get:()=>ua});}catch{}
    window.__privacyCapture={permissionCalls:0};
    try{Notification.requestPermission=function(){window.__privacyCapture.permissionCalls++;return Promise.resolve('default');};}catch{}
  });
  const page=await context.newPage();
  page.on('request',record);
  page.on('requestfailed',req=>{
    const u=new URL(req.url());if(u.hostname==='127.0.0.1'||u.hostname==='localhost')return;const k=u.hostname+u.pathname+' '+req.method();
    const item=requests.get(k)||{host:u.hostname,path:u.pathname,method:req.method(),resourceType:req.resourceType(),queryKeys:[],query:{},body:null,count:0,statuses:[],failures:[]};
    item.failures.push(req.failure()?.errorText||'request failed');requests.set(k,item);
  });
  page.on('response',async res=>{
    const req=res.request(),u=new URL(res.url()),k=u.hostname+u.pathname+' '+req.method(),item=requests.get(k);
    if(item)item.statuses.push(res.status());
    if(u.hostname==='get.geojs.io'&&u.pathname.includes('/ip/geo.json')){
      try{const d=await res.json();geoResponses.push({status:res.status(),city:d.city||null,country:d.country||null,country_code:d.country_code||null,note:'CI runner egress only, not a real visitor'});}
      catch{geoResponses.push({status:res.status(),parseError:true});}
    }
  });
  await context.route('**/macros/s/**',async route=>{
    const req=route.request(),u=new URL(req.url()),x=summarize(req);
    blockedBackend.push({...x,action:u.searchParams.get('action')||null,attemptedLocation:u.searchParams.get('location')||null,attemptedDevice:u.searchParams.get('device')||null,attemptedSource:u.searchParams.get('src')||null,attemptedReturningFlag:u.searchParams.get('ret')||null,disposition:'blocked before dispatch; production Apps Script/Sheets unchanged'});
    await route.abort('blockedbyclient');
  });
  const response=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:45000});
  if(!response||!response.ok())failures.push('Local homepage did not return HTTP success');
  await page.waitForLoadState('load',{timeout:30000}).catch(()=>{});
  await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/site-app.js')),null,{timeout:20000}).catch(()=>{});
  await page.waitForTimeout(1500);
  const runtimeDiagnostics=await page.evaluate(()=>({webdriver:navigator.webdriver,userAgent:navigator.userAgent,siteAppLoaded:performance.getEntriesByType('resource').some(e=>e.name.includes('/site-app.js')),noTrack:localStorage.getItem('noTrack'),readyState:document.readyState}));
  await page.mouse.move(420,360);
  await page.evaluate(()=>{window.dispatchEvent(new Event('mousemove'));window.dispatchEvent(new Event('scroll'));});
  await page.waitForTimeout(8000);
  await page.waitForTimeout(16000);
  const storage=await page.evaluate(()=>{
    const keys=s=>{try{return Array.from({length:s.length},(_,i)=>s.key(i)).filter(Boolean).sort();}catch{return[];}};
    const visible=Array.from(document.querySelectorAll('[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],[class*="cmp" i]'))
      .filter(e=>{const s=getComputedStyle(e);return s.display!=='none'&&s.visibility!=='hidden'&&e.getBoundingClientRect().width>0;})
      .map(e=>({tag:e.tagName,id:e.id||null,className:String(e.className||'').slice(0,100),text:String(e.innerText||'').trim().slice(0,160)})).slice(0,12);
    return {localStorageKeys:keys(localStorage),sessionStorageKeys:keys(sessionStorage),documentCookieNames:document.cookie.split(';').map(v=>v.trim().split('=')[0]).filter(Boolean).sort(),notificationPermission:('Notification'in window)?Notification.permission:'unsupported',notificationPermissionCalls:window.__privacyCapture?.permissionCalls||0,visibleConsentLikeNodes:visible};
  });
  const serviceWorkers=await page.evaluate(async()=>{
    if(!navigator.serviceWorker?.getRegistrations)return[];
    return(await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:!!r.active,waiting:!!r.waiting,installing:!!r.installing}));
  }).catch(()=>[]);
  const cookies=(await context.cookies()).map(c=>({name:c.name,domain:c.domain,path:c.path,expires:c.expires,httpOnly:c.httpOnly,secure:c.secure,sameSite:c.sameSite})).sort((a,b)=>(a.domain+a.name).localeCompare(b.domain+b.name));
  const thirdPartyRequests=[...requests.values()].sort((a,b)=>(a.host+a.path).localeCompare(b.host+b.path));
  const vendorHosts=[...new Set(thirdPartyRequests.map(x=>x.host))].sort();
  const report={generatedAt:new Date().toISOString(),environment:{browser:'Chromium/Playwright',pageOrigin:origin,viewport:'1365x900',note:'Local preview; vendors see the GitHub Actions runner IP and localhost origin. Apps Script calls are blocked before dispatch to avoid production data writes.'},thirdPartyRequests,vendorHosts,geojsResponses:geoResponses,attemptedAppsScriptRequestsBlocked:blockedBackend,runtimeDiagnostics,browserStorage:{...storage,serviceWorkers},browserCookies:cookies,failures};
  await mkdir('artifacts',{recursive:true});
  await writeFile('artifacts/privacy-runtime-audit.json',JSON.stringify(report,null,2)+'\n');
  const lines=[
    '# Third-party privacy runtime audit','',
    'Generated: '+report.generatedAt,'',
    '## Environment',
    '- Chromium against the local repository preview.',
    '- Vendor requests allowed; Apps Script requests intercepted before dispatch to prevent production Sheets writes.',
    '- Vendors see the CI runner network address, not a real visitor IP.','',
    '## Third-party hosts',...(vendorHosts.length?vendorHosts.map(x=>'- '+x):['- None observed.']),'',
    '## Runtime trigger diagnostics',
    '- navigator.webdriver: '+String(runtimeDiagnostics.webdriver),
    '- site-app.js loaded: '+String(runtimeDiagnostics.siteAppLoaded),
    '- noTrack flag: '+String(runtimeDiagnostics.noTrack),
    '- document readyState: '+runtimeDiagnostics.readyState,'',
    '## GeoJS',...(geoResponses.length?geoResponses.map(x=>'- HTTP '+x.status+': '+(x.city||'city unavailable')+', '+(x.country||'country unavailable')+' (CI runner only).'):['- No response observed.']),'',
    '## Blocked Apps Script attempts',...(blockedBackend.length?blockedBackend.map(x=>'- '+(x.action||'unknown')+'; device='+(x.attemptedDevice||'n/a')+'; location='+(x.attemptedLocation||'not supplied')+'; source='+(x.attemptedSource||'n/a')+'; returning='+(x.attemptedReturningFlag||'n/a')):['- None observed.']),'',
    '## Browser storage',
    '- localStorage keys: '+(storage.localStorageKeys.join(', ')||'none'),
    '- sessionStorage keys: '+(storage.sessionStorageKeys.join(', ')||'none'),
    '- cookie names/domains: '+(cookies.map(x=>x.name+'@'+x.domain).join(', ')||'none'),
    '- notification permission: '+storage.notificationPermission+'; requestPermission calls intercepted: '+storage.notificationPermissionCalls,
    '- service worker registrations: '+serviceWorkers.length,
    '- visible consent-like UI nodes: '+storage.visibleConsentLikeNodes.length,'',
    '## Network evidence',...thirdPartyRequests.map(x=>'- '+x.host+x.path+' — '+x.method+', count='+x.count+', statuses='+(x.statuses.join('/')||'no response')+', query keys='+(x.queryKeys.join(',')||'none')+(x.failures.length?', failures='+x.failures.join('; '):'')),'',
    '## Limitations',
    '- This represents one local Chromium run, not all browsers, countries, consent states, vendor accounts or ad auctions.',
    '- Cookie and storage values are redacted; only names, domains and storage keys are retained.'
  ];
  await writeFile('artifacts/privacy-runtime-audit.md',lines.join('\n')+'\n');
  console.log(lines.join('\n'));
  if(failures.length)process.exitCode=1;
}finally{if(browser)await browser.close().catch(()=>{});server.kill('SIGTERM');}
