'use client';
import {reportEvent} from '../../lib/site-events';
const measure = (name:'task_ready'|'task_start'|'task_complete'|'export')=>reportEvent(name,{tool:'compress-video'});
import {useEffect,useRef,useState} from 'react';
// Used only when the device cannot complete a native conversion. The worker
// fetches codec bytes, never the recording (the File is structured-cloned).
const fallbackWorker = `
const base = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.';
async function asset(ext, digest) {
  const response = await fetch(base + ext, {credentials:'omit', referrerPolicy:'no-referrer'});
  if (!response.ok) throw Error('codec download');
  const bytes = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if (Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('') !== digest) throw Error('codec checksum');
  return bytes;
}
let decoder;
self.onmessage = async ({data:{file,budget,cap,videoCount,audioCount,large,offset,hasAudio}}) => {
  try {
    let core=decoder;
    if(!core){
    const [script,wasmBinary] = await Promise.all([
      asset('js','b266ab5b952555881dd6310663986994a182acb2b7ff25cf10a25f7a37ac2b21'),
      asset('wasm','9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7')
    ]);
    const code = URL.createObjectURL(new Blob([script],{type:'application/javascript'}));
    try { importScripts(code); } finally { URL.revokeObjectURL(code); }
    core = await createFFmpegCore({wasmBinary});
    core.FS.writeFile('source',new Uint8Array(await file.arrayBuffer()));
    }
    if(typeof offset==='number') {
      decoder=core;
      const args=['-ss',String(offset),'-i','source','-t','4','-map','0:v:0','-an','-vf',"fps=10,scale=w='min(480,iw)':h=-2:flags=fast_bilinear",'-c:v','mjpeg','-threads','1','frame%03d.jpg'];
      if(hasAudio)args.push('-t','4','-map','0:a:0','-vn','-c:a','pcm_s16le','-ac','2','-ar','24000','-f','s16le','samples');
      core.reset();
      if(core.exec(...args)!==0)throw Error('decode');
      const frames=core.FS.readdir('.').filter(n=>/^frame[0-9]+[.]jpg$/.test(n)).sort().map(n=>{const bytes=core.FS.readFile(n);core.FS.unlink(n);return bytes.buffer});
      if(!frames.length)throw Error('no frames');
      const audio=hasAudio?core.FS.readFile('samples').buffer:null;
      if(hasAudio)core.FS.unlink('samples');
      self.postMessage({frames,audio},audio?[...frames,audio]:frames);return;
    }
    const filter=(large?'fps=15,':'')+"scale=w='min(768,iw)':h='min(576,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=fast_bilinear";
    const audioRate = audioCount ? Math.max(1000,Math.min(128000,Math.floor(budget*.16/audioCount))) : 0;
    let videoRate = Math.floor((budget-audioRate*audioCount)/videoCount);
    for(let pass=0;pass<2;pass++) {
      if(videoRate<1000) break;
      let high=0,last=-500;
      core.setProgress(({progress})=>{
        const now=performance.now();
        if(progress>high && now-last>=350){
          high=progress;last=now;
          self.postMessage({pct:Math.min(95,Math.floor(progress*95))});
        }
      });
      self.postMessage({stage:pass?'Adjusting to the size limit':'Encoding MP4 on this device'});
      const rc = core.exec('-threads','1','-i','source','-map','0:v','-map','0:a?',
        '-vf',filter,
        '-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-threads','1','-b:v',String(videoRate),
        '-c:a','aac','-b:a',String(audioRate||64000),'-movflags','+faststart','out.mp4');
      if(rc!==0) throw Error('encode');
      const size=core.FS.stat('out.mp4').size;
      if(size>0 && size<cap) {
        const output=core.FS.readFile('out.mp4');
        self.postMessage({output:output.buffer},[output.buffer]); return;
      }
      core.FS.unlink('out.mp4'); core.reset();
      videoRate=Math.floor(videoRate*cap/size*.85);
    }
    self.postMessage({error:'Could not meet the size limit'});
  } catch { self.postMessage({error:'Could not read or compress this video. Try again or choose another file.'}); }
};`;

// Reset the idle deadline only on forward progress, not repeated callbacks.
async function watched<T>(ms:number, signal:AbortSignal, run:(pulse:()=>void)=>Promise<T>):Promise<T>{
  let timer:number|undefined, active=true;
  let stop:()=>void=()=>{};
  try {
    signal.throwIfAborted();
    const stalled=new Promise<never>((_,reject)=>{
      stop=()=>reject(Error('Could not finish processing. Try again or choose another file.'));
      signal.addEventListener('abort',stop,{once:true});
    });
    const pulse=()=>{if(active){window.clearTimeout(timer);timer=window.setTimeout(stop,ms)}};
    pulse();
    return await Promise.race([stalled,run(pulse)]);
  } finally {active=false;window.clearTimeout(timer);signal.removeEventListener('abort',stop)}
}

async function encodeLocally(file:File, budget:number, cap:number, videoCount:number, audioCount:number, large:boolean, signal:AbortSignal,
  progress:(n:number)=>void, stage:(s:string)=>void) {
  stage('Loading the local encoder (31 MB)');
  const url=URL.createObjectURL(new Blob([fallbackWorker],{type:'application/javascript'}));
  let worker:Worker|undefined;
  try {
    const w=worker=new Worker(url);
    return await watched(60000,signal,pulse=>new Promise<Blob>((resolve,reject)=>{
      w.onerror=w.onmessageerror=()=>reject(Error('Could not start the local encoder.'));
      w.onmessage=({data})=>{
        if(data.error) reject(Error(data.error));
        else if(data.output) resolve(new Blob([data.output],{type:'video/mp4'}));
        else if(data.stage) {pulse();stage(data.stage);progress(0)}
        else if(Number.isFinite(data.pct)) {pulse();progress(data.pct)}
      };
      w.postMessage({file,budget,cap,videoCount,audioCount,large});
    }));
  } finally {worker?.terminate();URL.revokeObjectURL(url)}
}

type Chunk = {frames:string[], audio:Int16Array|null};
type Preview = {read:(time:number)=>Promise<Chunk>,close:()=>void,first:Chunk,duration:number};
function discard(chunk:Chunk){chunk.frames.forEach(url=>URL.revokeObjectURL(url))}
async function softwarePreview(file:Blob,duration:number,hasAudio:boolean,signal:AbortSignal):Promise<Preview>{
  const script=URL.createObjectURL(new Blob([fallbackWorker],{type:'application/javascript'}));
  let worker:Worker;
  try {worker=new Worker(script)} finally {URL.revokeObjectURL(script)}
  let initial=true;
  const controller=new AbortController();
  const close=()=>{controller.abort();worker.terminate();signal.removeEventListener('abort',close)};
  signal.addEventListener('abort',close,{once:true});
  const read=(offset:number)=>watched(45000,controller.signal,()=>new Promise<Chunk>((resolve,reject)=>{
    worker.onerror=worker.onmessageerror=()=>reject(Error('Could not verify playback.'));
    worker.onmessage=({data})=>{
      if(data.error)reject(Error('Could not verify playback.'));
      else if(data.frames)resolve({frames:data.frames.map((x:ArrayBuffer)=>URL.createObjectURL(new Blob([x],{type:'image/jpeg'}))),audio:data.audio?new Int16Array(data.audio):null});
    };
    worker.postMessage({file:initial?file:undefined,offset,hasAudio});initial=false;
  })).catch(error=>{close();throw error});
  try {const first=await read(0);return {read,first,duration,close}}catch(error){close();throw error}
}
function LocalPreview({preview}:{preview:Preview}){
  const [frame,F]=useState(preview.first.frames[0]),[playing,P]=useState(false),[waiting,W]=useState(false),[time,T]=useState(0),[error,E]=useState('');
  const session=useRef({chunk:preview.first,start:0,time:0,token:0,audio:null as AudioContext|null,source:null as AudioBufferSourceNode|null});
  function stop(){const s=session.current;s.token++;s.source?.stop();s.source=null;P(false)}
  useEffect(()=>()=>{const s=session.current;s.token++;void s.audio?.close();if(s.chunk!==preview.first)discard(s.chunk)},[preview]);
  async function show(t:number,play:boolean){
    stop();const s=session.current,id=s.token;
    try{
      if(play && preview.first.audio){s.audio??=new AudioContext();await s.audio.resume();if(id!==s.token)return}
      while(id===s.token){
        const start=Math.floor(t/4)*4;
        if(start!==s.start){W(true);const next=start===0?preview.first:await preview.read(start);if(id!==s.token){if(next!==preview.first)discard(next);return}if(s.chunk!==preview.first)discard(s.chunk);s.chunk=next;s.start=start;W(false)}
        const frameAt=(x:number)=>{s.time=x;T(x);F(s.chunk.frames[Math.min(s.chunk.frames.length-1,Math.max(0,Math.floor((x-start)*10)))])};
        frameAt(t);if(!play)return;P(true);
        if(s.audio && s.chunk.audio?.length){const samples=s.chunk.audio,buf=s.audio.createBuffer(2,Math.floor(samples.length/2),24000);for(let c=0;c<2;c++){const channel=buf.getChannelData(c);for(let i=0;i<channel.length;i++)channel[i]=samples[2*i+c]/32768}const source=s.audio.createBufferSource();source.buffer=buf;source.connect(s.audio.destination);source.start(0,Math.min(buf.duration,t-start));s.source=source}
        const end=Math.min(preview.duration,start+4),clock=performance.now();
        while(id===s.token && t+(performance.now()-clock)/1000<end){frameAt(t+(performance.now()-clock)/1000);await new Promise(r=>setTimeout(r,70))}
        if(id!==s.token)return;s.source?.stop();s.source=null;t=end;if(end>=preview.duration){s.time=0;T(0);P(false);return}
      }
    }catch{if(id===s.token){W(false);stop();E('Could not preview this section.')}}
  }
  return <div><img src={frame} alt="Compressed video preview" style={{maxWidth:'100%',height:160,objectFit:'contain'}}/><button type="button" disabled={waiting} onClick={()=>playing?stop():void show(session.current.time,true)}>{waiting?'Loading preview...':playing?'Pause preview':'Play preview'}</button><label>Preview position<input type="range" min={0} max={Math.max(0,preview.duration-.1)} step="0.1" value={time} disabled={waiting} onChange={e=>void show(Number(e.target.value),false)}/></label>{error}</div>
}
export default function Compressor(){const [file,F]=useState<File>(),[limit,L]=useState('10000000'),[phase,P]=useState('idle'),[pct,G]=useState(0),[msg,M]=useState(''),[url,U]=useState(''),[preview,V]=useState<Preview>();useEffect(()=>()=>{if(preview){preview.close();discard(preview.first)}},[preview]);useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]); const busy=phase==='working';function reset(){V(undefined);U('');P('idle');M('')}
const job=useRef<AbortController|null>(null);
useEffect(()=>()=>job.current?.abort(),[]);
async function run(){reset();if(!file){P('error');M('Choose a video first.');return}measure('task_start');P('working');G(0);
job.current?.abort();
const {signal}=job.current=new AbortController();
try{
  const cap=Number(limit);
  if(!Number.isSafeInteger(cap)||cap<2)throw Error('Could not meet the size limit');
  M('Reading your video');
  const b=await import('mediabunny');
  const input=new b.Input({source:new b.BlobSource(file),formats:b.ALL_FORMATS});
  let duration:number, audioCount:number, videoCount:number, large=false;
  let blob:Blob|undefined;
  try {
    const videos=await input.getVideoTracks(), audios=await input.getAudioTracks();
    videoCount=videos.length;audioCount=audios.length;
    duration=await input.computeDuration();
    if(!videoCount||!Number.isFinite(duration)||duration<=0)throw Error();
    if(file.size<cap && await input.getFormat()===b.MP4)blob=file;
    else {
      M('Encoding MP4 on this device');
      const width=await videos[0].getDisplayWidth(), height=await videos[0].getDisplayHeight();
      large=width*height>960*720;
      const scale=Math.min(1,960/width,720/height);
      const budget=Math.floor((cap-1)*7.4/duration);
      const video={width:2*Math.floor(width*scale/2),height:2*Math.floor(height*scale/2),bitrate:Math.max(1,Math.floor(budget*.84))};
      const audio={bitrate:Math.max(1,Math.min(128000,Math.floor(budget*.16/audioCount)))};
      let conversion:import('mediabunny').Conversion|undefined;
      let active=true;
      try {
        blob=await watched(20000,signal,async pulse=>{
          if(videoCount!==1 || typeof VideoEncoder==='undefined' || typeof VideoDecoder==='undefined' ||
            !await b.canEncodeVideo('avc',video) || !await videos[0].canDecode())throw Error();
          for(const track of audios){
            if(typeof AudioEncoder==='undefined'||typeof AudioDecoder==='undefined'||!await track.canDecode()||
              !await b.canEncodeAudio('aac',{...audio,numberOfChannels:await track.getNumberOfChannels(),sampleRate:await track.getSampleRate()}))throw Error();
          }
          if(!active)throw Error();
          const target=new b.BufferTarget();
          const conv=await b.Conversion.init({input,output:new b.Output({format:new b.Mp4OutputFormat(),target}),
            video:{...video,fit:'contain',codec:'avc',forceTranscode:true},audio:{...audio,codec:'aac'}});
          if(!active){await conv.cancel();throw Error()}
          conversion=conv;
          if(!conv.isValid||conv.discardedTracks.length)throw Error();
          let high=0;
          conv.onProgress=p=>{if(active&&p>high){high=p;pulse();G(Math.round(p*95))}};
          await conv.execute();
          if(!target.buffer?.byteLength||target.buffer.byteLength>=cap)throw Error();
          return new Blob([target.buffer],{type:'video/mp4'});
        });
      } catch {
        active=false;
        if(conversion)await conversion.cancel().catch(()=>{});
      }
    }
  } finally {input.dispose()}
  signal.throwIfAborted();
  if(!blob){
    G(0);
    blob=await encodeLocally(file,Math.floor((cap-1)*7.4/duration),cap,videoCount,audioCount,large,signal,G,M);
  }
  if(!blob.size||blob.size>=cap)throw Error('Could not meet the size limit');
  G(96);
  M('Checking playback and bytes');const candidate=URL.createObjectURL(blob);try{await new Promise<void>((resolve,reject)=>{let v=document.createElement('video');const end=(ok:boolean)=>{clearTimeout(timer);v.onloadeddata=v.onerror=null;v.removeAttribute('src');v.load();ok?resolve():reject(Error())};let timer=setTimeout(()=>end(false),8000);v.onloadeddata=()=>end(v.videoWidth>0);v.onerror=()=>end(false);v.preload='auto';v.src=candidate})}catch{M('Checking the saved MP4 with the local decoder');try{signal.throwIfAborted();V(await softwarePreview(blob,duration,audioCount>0,signal))}catch(e){URL.revokeObjectURL(candidate);throw e}}if(signal.aborted){URL.revokeObjectURL(candidate);return}U(candidate);M(`Fits · ${blob.size.toLocaleString('en-US')} bytes · ${(file.size-blob.size).toLocaleString('en-US')} bytes saved`);P('success');measure('task_complete')}catch(e){M(e instanceof Error&&/^(Could not|This browser)/.test(e.message)?e.message:'Could not read or compress this video. Choose a playable video or try another browser.');P('error')}}return <section id="compressor" className="workbench ss-tool" data-capability="compress-video" data-operation="tool-spec" data-state={phase} data-tool-id="compress-video"><div className="ss-tool-body" data-split={url||undefined}><div className="ss-tool-part"><label className="picker"><span className="file-action">{file?'Change video':'Choose video'}</span><span className="filename">{file?file.name:'Select a video from your device'}</span><input id="video" data-tool-input="video" type="file" accept="video/*" disabled={busy} onChange={e=>{reset();F(e.target.files?.[0]);if(e.target.files?.[0])measure('task_ready')}}/></label><div className="settings ss-repel"><label>Size limit (bytes)<input id="limit" data-tool-input="limit" type="number" min="1" value={limit} disabled={busy} onChange={e=>{reset();L(e.target.value)}}/><small>{Number(limit)>0 && Number.isFinite(Number(limit))?`${Number(limit)/1000000} MB`:"Enter a byte limit"}</small></label><button className="primary" style={{cursor:busy?'progress':'pointer'}} data-jtbd-action data-tool-primary disabled={busy||!file} onClick={run}>Compress video</button></div></div><div data-tool-output data-state={phase} aria-live="polite">{msg}{busy&&<progress aria-label="Compression progress" max={100} value={pct}/ >}{url&&<>{preview?<LocalPreview preview={preview}/>:<video src={url} controls style={{maxWidth:'100%',height:160}}/>}<a onClick={()=>measure('export')} download="compressed.mp4" href={url}>Download MP4</a><details><summary>Size-check details</summary>Largest passing size: {(Number(limit)-1).toLocaleString('en-US')} bytes</details></>}</div></div></section>}
