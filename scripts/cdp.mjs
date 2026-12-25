import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const CHROME = process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function waitJson(url, timeout=25000) { const t=Date.now(); let last; while(Date.now()-t<timeout){ try{ const r=await fetch(url); if(r.ok) return await r.json(); }catch(e){last=e;} await sleep(150); } throw new Error('timeout '+url+' '+(last?.message||'')); }
export async function launchChrome({port=9341,width=1500,height=1000,profileDir,extraArgs=[]}={}) {
  let version; try{ version=await waitJson(`http://127.0.0.1:${port}/json/version`,500); }catch{}
  if(!version){
    const dir=profileDir||path.join(os.tmpdir(),'gnm-mh-cdp-'+port); fs.mkdirSync(dir,{recursive:true});
    const args=['--headless=new',`--remote-debugging-port=${port}`,`--user-data-dir=${dir}`,'--no-first-run','--no-default-browser-check','--disable-extensions',`--window-size=${width},${height}`,'--hide-scrollbars','--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--autoplay-policy=no-user-gesture-required',...extraArgs,'about:blank'];
    const child=spawn(CHROME,args,{detached:true,stdio:'ignore',windowsHide:true}); child.unref();
    version=await waitJson(`http://127.0.0.1:${port}/json/version`,25000);
  }
  return {port,version};
}
export class CDP {
  constructor(wsUrl){this.wsUrl=wsUrl;this.nextId=1;this.pending=new Map();this.handlers=new Map();this.logs=[];}
  async connect(){
    this.ws=new WebSocket(this.wsUrl); await new Promise((res,rej)=>{this.ws.addEventListener('open',res,{once:true});this.ws.addEventListener('error',rej,{once:true});}); this.ws.addEventListener('close',()=>{for(const p of this.pending.values())p.reject(new Error('CDP websocket closed'));this.pending.clear();});
    this.ws.addEventListener('message',ev=>{const m=JSON.parse(typeof ev.data==='string'?ev.data:Buffer.from(ev.data).toString('utf8')); if(m.id){const p=this.pending.get(m.id);this.pending.delete(m.id); if(m.error)p.reject(new Error(JSON.stringify(m.error)));else p.resolve(m.result);} else { if(m.method==='Runtime.consoleAPICalled'){const t=m.params.args.map(a=>a.value??a.description??'').join(' '); this.logs.push({type:m.params.type,text:t});} else if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;this.logs.push({type:'exception',text:(d.text||'')+' '+(d.exception?.description||'')});} else if(m.method==='Log.entryAdded'){this.logs.push({type:'log-'+m.params.entry.level,text:m.params.entry.text});} const hs=this.handlers.get(m.method); if(hs)for(const h of hs)h(m.params); }});
    await this.send('Runtime.enable'); await this.send('Page.enable'); await this.send('Log.enable'); return this;
  }
  send(method,params={}){const id=this.nextId++;return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.ws.send(JSON.stringify({id,method,params}));});}
  on(method,fn){if(!this.handlers.has(method))this.handlers.set(method,[]);this.handlers.get(method).push(fn);}
  async evaluate(expression,{awaitPromise=true,returnByValue=true}={}){const r=await this.send('Runtime.evaluate',{expression,awaitPromise,returnByValue,userGesture:true}); if(r.exceptionDetails)throw new Error('evaluate failed: '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text)); return r.result?.value;}
  async waitFor(expression,timeout=30000){const t=Date.now(); let last; while(Date.now()-t<timeout){try{const v=await this.evaluate(expression);if(v)return v;}catch(e){last=e;} await sleep(200);} throw new Error('waitFor timeout: '+expression+' '+(last?.message||''));}
  async screenshot(file){const r=await this.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(r.data,'base64'));return file;}
  async navigate(url,wait=400){await this.send('Page.navigate',{url});await sleep(wait);}
  async setViewport(width,height,deviceScaleFactor=1,mobile=false){await this.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});await sleep(200);}
  close(){try{this.ws.close();}catch{}}
}
export async function newTarget(port){const r=await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'});return await r.json();}
