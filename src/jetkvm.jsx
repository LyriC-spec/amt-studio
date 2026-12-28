import {ConsoleTools,useStreamStats} from './console-tools.jsx';
import {useConsoleFocus} from './focus.jsx';
import {useRecovery} from './recovery.jsx';
import {readPreference,writePreference} from './personal.mjs';
import {t,message} from './i18n.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {Monitor,Eye,MousePointer2,Maximize2,Unplug,RefreshCw,Keyboard,Disc3,Power} from 'lucide-react';
import {usePreferences,keyboardOptions} from './preferences.jsx';
import {jetKeyboard,jetPointer} from './jetkvm-input.mjs';
import {JetRpc} from './jetkvm-rpc.mjs';
import {JetTools} from './jetkvm-tools.jsx';
import {Diagnostics,PictureSize,usePictureSize} from './kvm-view.jsx';
import {DeviceSessions} from './device-status.jsx';
import './jetkvm.css';

export function JetKvm({session,active,overview,away,windowButton,onClose}){
 const surface=useRef(),video=useRef(),connection=useRef(),hid=useRef(),rpc=useRef(),keys=useRef(),pointer=useRef({x:0,y:0,used:false}),enabled=useRef(false);
 const [status,setStatus]=useState('connecting'),[error,setError]=useState(''),[input,setInput]=useState(false),[generation,setGeneration]=useState(0),[size,setSize]=useState(null),[version,setVersion]=useState('');
 const {keyboardLayout,setKeyboardLayout}=usePreferences();
 const focus=useConsoleFocus(surface,active,overview,away);
  const stats=useStreamStats(status,connection);
  useEffect(()=>{setInput(false);release();if(video.current?.srcObject)void video.current.play().catch(()=>{})},[away]);
  const picture=usePictureSize(size,session.pictureKey,overview,away);
 const [failureCode,setFailureCode]=useState('');
 const [toolsClient,setToolsClient]=useState(null),[transportId,setTransportId]=useState(''),[toolPanel,setToolPanel]=useState(null);
 useEffect(()=>{
   if(session.openTool){setInput(false);setToolPanel(session.openTool.tool)}
 },[session.openTool]);
 const recovery=useRecovery(status,failureCode,()=>setGeneration(n=>n+1));
 useEffect(()=>{if(!active||overview){setInput(false);setToolPanel(null)}},[active,overview]);
 const send=bytes=>{if(hid.current?.readyState==='open'&&hid.current.bufferedAmount<65536)hid.current.send(bytes)};
 const release=()=>{keys.current?.release();if(pointer.current.used){send(jetPointer(pointer.current.x,pointer.current.y,0));pointer.current.used=false}};
 useEffect(()=>{enabled.current=input&&active&&!overview&&status==='connected';if(!enabled.current)release();else video.current?.focus()},[input,active,overview,status]);
 useEffect(()=>{release()},[keyboardLayout]);
 useEffect(()=>{const blur=()=>release();const win=surface.current.ownerDocument.defaultView;win.addEventListener('blur',blur);return()=>win.removeEventListener('blur',blur)},[away]);
 useEffect(()=>{
  let disposed=false,ended=false,started=false,queue=Promise.resolve(),candidates=[];const id=crypto.randomUUID();let pc,timer,keepalive,jetRpc;
  setTransportId(id);setToolsClient(null);
  setStatus('connecting');setError('');setFailureCode('');setInput(false);setSize(null);setVersion('');
  const signal=(type,data)=>window.amt.sendKvm(id,new TextEncoder().encode(JSON.stringify({type,data})));
  const stop=()=>{ended=true;enabled.current=false;release();clearTimeout(timer);clearInterval(keepalive);jetRpc?.close();pc?.close();if(!disposed)setToolsClient(null);if(video.current)video.current.srcObject=null;void window.amt.action('stopSession',{sessionId:id})};
  const fail=(message,code)=>{if(disposed||ended)return;if(code)setFailureCode(code);setError(message);setStatus('error');stop()};
  async function receive(message){
   if(disposed||ended)return;
   if(message.type==='other-session-connected'){fail(t("Eine andere Verbindung hat die JetKVM-Sitzung übernommen."));return}
   if(message.type==='device-metadata'&&!started){
    started=true;setVersion(String(message.data?.deviceVersion||''));
    pc=new RTCPeerConnection({iceServers:[]});connection.current=pc;
    const transceiver=pc.addTransceiver('video',{direction:'recvonly'});
    const codecs=RTCRtpReceiver.getCapabilities?.('video')?.codecs.filter(c=>c.mimeType!=='video/H265');if(codecs?.length)transceiver.setCodecPreferences?.(codecs);
    hid.current=pc.createDataChannel('hidrpc',{ordered:true});rpc.current=pc.createDataChannel('rpc',{ordered:true});
    jetRpc=new JetRpc(rpc.current);rpc.current.onopen=()=>{if(!disposed&&!ended)setToolsClient(jetRpc)};rpc.current.addEventListener('close',()=>{if(!disposed)setToolsClient(null)});
    hid.current.onopen=()=>send(new Uint8Array([1,1]));
    rpc.current.onmessage=event=>{try{const message=JSON.parse(event.data);if(message.method==='otherSessionConnected')fail(t("Eine andere Verbindung hat die JetKVM-Sitzung übernommen."))}catch{}};
    keys.current=jetKeyboard(send);
    // Keep pressed keys alive on firmware that supports the v1 keepalive report.
    keepalive=setInterval(()=>{if(enabled.current&&keys.current?.pressed.size)send(new Uint8Array([9]))},1000);
    pc.onicecandidate=({candidate})=>{if(candidate&&!disposed)signal('new-ice-candidate',candidate.toJSON())};
    pc.ontrack=({track})=>{if(!disposed&&video.current){video.current.srcObject=new MediaStream([track]);void video.current.play().catch(()=>{})}};
    pc.onconnectionstatechange=()=>{if(disposed||ended)return;if(pc.connectionState==='connected'){clearTimeout(timer);setStatus('connected')}else if(['failed','disconnected'].includes(pc.connectionState))fail(t("Die direkte WebRTC-Verbindung wurde unterbrochen. Browser und JetKVM müssen über LAN oder VPN erreichbar sein."),"NETWORK")};
    await pc.setLocalDescription(await pc.createOffer());if(!disposed&&!ended)signal('offer',{sd:btoa(JSON.stringify(pc.localDescription))});
   }else if(message.type==='answer'&&pc){
    await pc.setRemoteDescription(JSON.parse(atob(message.data)));for(const c of candidates)await pc.addIceCandidate(c);candidates=[];
   }else if(message.type==='new-ice-candidate'&&pc){if(pc.remoteDescription)await pc.addIceCandidate(message.data);else candidates.push(message.data)}
  }
  const unsubscribe=window.amt.onKvm(event=>{if(disposed||ended)return;
    if(event.type==='teamDisconnected'){setFailureCode('TEAM');setStatus('closed');setInput(false);stop();return}
    if(event.sessionId!==id)return;if(event.type==='jetSignal')queue=queue.then(()=>receive(event.signal)).catch(()=>fail(t("Die JetKVM-WebRTC-Aushandlung ist fehlgeschlagen.")));else if(event.type==='error')fail(event.message,event.code);else if(event.type==='closed'){if(event.reason)setFailureCode(event.reason);stop();setStatus(s=>s==='error'?s:'closed')}});
  timer=setTimeout(()=>fail(t("Keine Bildverbindung. Prüfe die direkte UDP-Erreichbarkeit des JetKVM über LAN oder VPN."),"TIMEOUT"),25000);
  void window.amt.action('startJetKvm',{id:session.device.id,sessionId:id}).then(result=>{if(!result.ok){if(!disposed)setFailureCode(result.code);fail(result.error)}else if(disposed)void window.amt.action('stopSession',{sessionId:id})});
  return()=>{disposed=true;unsubscribe();stop();hid.current=null;rpc.current=null;connection.current=null};
 },[session.id,generation]);
 const key=(e,down)=>{if(!enabled.current)return;e.preventDefault();e.stopPropagation();if(e.ctrlKey&&e.altKey&&e.shiftKey){release();setInput(false);video.current.blur();return}keys.current?.handle(e,down,keyboardLayout)};
 const move=e=>{if(!enabled.current||!video.current.videoWidth)return;e.preventDefault();const r=video.current.getBoundingClientRect();const scale=Math.min(r.width/video.current.videoWidth,r.height/video.current.videoHeight),w=video.current.videoWidth*scale,h=video.current.videoHeight*scale;const x=(e.clientX-r.left-(r.width-w)/2)/w,y=(e.clientY-r.top-(r.height-h)/2)/h;if(e.type==='pointerdown'&&(x<0||x>1||y<0||y>1))return;pointer.current={x:x*32767,y:y*32767,used:true};send(jetPointer(pointer.current.x,pointer.current.y,e.buttons));if(e.type==='pointerdown'){video.current.focus();video.current.setPointerCapture(e.pointerId)}};
 const wheel=e=>{if(!enabled.current||rpc.current?.readyState!=='open')return;rpc.current.send(JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'wheelReport',params:{wheelY:-Math.sign(e.deltaY),wheelX:Math.sign(e.deltaX)}}))};
 const labels={connecting:t("JetKVM wird verbunden …"),connected:t("Verbunden"),closed:t("Sitzung beendet"),error:t("Verbindung fehlgeschlagen")};
 return <section className={'kvm-panel jet-panel'+focus.className} ref={surface} style={{display:active?'flex':'none'}}>
  {focus.handle}
   <div className="kvm-toolbar jet-toolbar"><div className="jet-identity"><span className={`tiny-dot ${status==='connected'?'green':''}`}/><strong>{session.device.host}</strong><span className="kvm-status-text">{labels[status]}</span><span className="jet-version" title={`JetKVM · WebRTC${version?` · ${version}`:''}`}>JetKVM{version?` ${version}`:''}</span></div><div className="jet-controls">
   <Diagnostics device={session.device} protocol="jetkvm" status={status} size={size} code={failureCode} version={version}/>
   <PictureSize value={picture.mode} onChange={picture.changeMode} disabled={status!=='connected'||!size}/>
   <label className="keyboard-select" title={t("Tastaturbelegung des Zielgeräts")}><Keyboard size={15}/><select aria-label={t("KVM-Tastaturbelegung")} value={keyboardLayout} onChange={e=>setKeyboardLayout(e.target.value)}>{keyboardOptions.map(([v,label])=><option value={v} key={v}>{t(label)}</option>)}</select></label>
   <button aria-expanded={toolPanel==='media'} disabled={!toolsClient} onClick={()=>{release();setInput(false);setToolPanel(toolPanel==='media'?null:'media')}}><Disc3 size={16}/>{t("Medien")}</button>
   <button aria-expanded={toolPanel==='atx'} disabled={!toolsClient} onClick={()=>{release();setInput(false);setToolPanel(toolPanel==='atx'?null:'atx')}}><Power size={16}/>ATX</button>
   <button disabled={status!=='connected'} className={input?'input-enabled':''} title={input?t("Strg + Alt + Umschalt löst die Eingabe."):t("Nur ansehen. Hier klicken, um Tastatur und Maus freizugeben.")} onClick={()=>{release();setInput(!input)}}>{input?<MousePointer2 size={16}/>:<Eye size={16}/ >}{input?t("Steuerung beenden"):t("Tastatur & Maus aktivieren")}</button>
   <button title={t("Strg + Alt + Entf senden")} disabled={!input||status!=='connected'} onClick={()=>{for(const k of [224,226,76])send(new Uint8Array([5,k,1]));for(const k of [76,226,224])send(new Uint8Array([5,k,0]))}}><Keyboard size={16}/><span>{t("Strg Alt Entf")}</span></button>
   <ConsoleTools {...{session,active,overview,away,status}} sample={stats.sample} layout={keyboardLayout} screen={video} keyboard={keys} enabled={input} release={release}/>
      {!overview&&windowButton}{!overview&&focus.button}<button title={t("Vollbild")} onClick={()=>surface.current.ownerDocument.fullscreenElement?surface.current.ownerDocument.exitFullscreen():surface.current.requestFullscreen()}><Maximize2 size={17}/></button><button title={t("Verbindung trennen")} onClick={onClose}><Unplug size={17}/></button>
  </div></div>
  {active&&status==='error'&&failureCode==='SESSION_BUSY'&&<DeviceSessions device={session.device} protocol="jetkvm"/>}
  <JetTools client={toolsClient} sessionId={transportId} device={session.device} panel={toolPanel} onClose={()=>setToolPanel(null)}/>
  <div className={`kvm-surface kvm-picture-surface ${input?'input-ready':''}`}><div className="kvm-picture-viewport" ref={picture.viewport} tabIndex={0} aria-label={t("KVM-Bildbereich")}><div className="kvm-picture-frame" style={picture.style}><video ref={video} autoPlay playsInline muted tabIndex={input?0:-1} aria-label={t`Remote-Bildschirm ${session.device.name}`} onResize={()=>setSize(video.current.videoWidth?{width:video.current.videoWidth,height:video.current.videoHeight}:null)} onKeyDown={e=>key(e,true)} onKeyUp={e=>key(e,false)} onPointerDown={move} onPointerMove={move} onPointerUp={move} onPointerCancel={release} onBlur={release} onContextMenu={e=>e.preventDefault()} onWheel={wheel}/></div></div>
  {status!=='connected'&&<div className="kvm-overlay"><Monitor size={38}/><h2>{labels[status]}</h2><p>{message(error)||t("Anmeldung über den Teamserver, Bildübertragung direkt über LAN oder VPN.")}</p>{recovery.notice}{['error','closed'].includes(status)&&<button className="button primary" onClick={recovery.manual}><RefreshCw size={16}/>{t("Erneut verbinden")}</button>}</div>}
  {status==='connected'&&!size&&<div className="jet-no-video">{t("Verbunden · Warte auf das HDMI-Bildsignal …")}</div>}</div>
  <div className="kvm-footer"><span>{t("JetKVM · Verschlüsselte WebRTC-Bildübertragung")}</span><span>{size?`${size.width} × ${size.height}`:t("Noch kein Bildsignal")} · {input?t("Steuerung aktiv"):t("Nur ansehen")}</span></div>
 </section>;
}
