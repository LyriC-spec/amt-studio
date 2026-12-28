import {ConsoleTools,useStreamStats} from './console-tools.jsx';
import {useConsoleFocus} from './focus.jsx';
import {useRecovery} from './recovery.jsx';
import {readPreference,writePreference} from './personal.mjs';
import {t,message} from './i18n.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { Eye, Keyboard, LockKeyhole, Maximize2, Monitor, MousePointer2, RefreshCw, Unplug } from 'lucide-react';
import { AMTDesktop, DataProcessor } from '@device-management-toolkit/ui-toolkit/core';
import {KvmKeyboard,keyPacket} from './kvm-keyboard.mjs';
import {usePreferences,keyboardOptions} from './preferences.jsx';
import {Diagnostics,PictureSize,usePictureSize} from './kvm-view.jsx';
import {decimationRequest,watchDecimation} from './amt-decimation.mjs';
import {DeviceSessions} from './device-status.jsx';

function toBytes(text) { return Uint8Array.from(text, char => char.charCodeAt(0)); }
function binaryText(bytes) { let result = ''; for (let i = 0; i < bytes.length; i += 8192) result += String.fromCharCode(...bytes.subarray(i, i + 8192)); return result; }
function pointerPacket(x, y, buttons) { const bytes = new Uint8Array(6); bytes[0] = 5; bytes[1] = buttons; const view = new DataView(bytes.buffer); view.setUint16(2, x); view.setUint16(4, y); return bytes; }

export function Kvm({ session,active,overview,away,windowButton,onClose }) {
  const {keyboardLayout,setKeyboardLayout}=usePreferences();
  const canvas = useRef(null), surface = useRef(null), controller = useRef(null);
  const keyboard=useRef(null);
  const pendingStop=useRef(Promise.resolve({ok:true}));
  if(!keyboard.current)keyboard.current=new KvmKeyboard(bytes=>controller.current?.sendBytes(bytes));
  const [keyboardHint,setKeyboardHint]=useState('');
  const [status, setStatus] = useState('connecting'), [error, setError] = useState('');
  const [size, setSize] = useState(null), [inputEnabled, setInputEnabled] = useState(false), [focused, setFocused] = useState(false);
  const [generation, setGeneration] = useState(0), [received, setReceived] = useState(0);
  const depthKey=session.pictureKey+'-depth';
  const [colorDepth, setColorDepth] = useState(()=>readPreference(depthKey)===8?8:16);
  const [decimation,setDecimation]=useState(null);
  const [failureCode,setFailureCode]=useState('');
  const focus=useConsoleFocus(surface,active,overview,away);
  const stats=useStreamStats(status);
  useEffect(()=>{setInputEnabled(false);releaseInput()},[away]);
  const picture=usePictureSize(size,session.pictureKey,overview,away);
  const pointer = useRef({ x: 0, y: 0 }), pointerUsed = useRef(false);
  const recovery=useRecovery(status,failureCode,()=>setGeneration(n=>n+1));
  const reduction=decimation?.mode>0?(decimation.active?t("Pixelreduktion aktiv · AMT überträgt weniger Bildpunkte"):t("Pixelreduktion inaktiv")):t('Pixelreduktion unbekannt');
  useEffect(()=>{if(overview||!active)setInputEnabled(false)},[overview,active]);
  const inputAllowed = active && !overview && inputEnabled && status === 'connected';
  function releaseInput() {
    keyboard.current.release();
    const c = controller.current;
    if (pointerUsed.current) c?.sendBytes(pointerPacket(pointer.current.x, pointer.current.y, 0)); pointerUsed.current = false;
    setFocused(false);
  }
  useEffect(() => {
    if (!inputAllowed) releaseInput();
    else canvas.current?.focus();
    const release = () => releaseInput(); const win=surface.current.ownerDocument.defaultView;win.addEventListener('blur', release);
    return () => win.removeEventListener('blur', release);
  }, [inputAllowed,away]);
  useEffect(() => {
    if (!inputAllowed) return;
    const target = canvas.current;
    function wheel(event) {
      if (!event.deltaY) return;
      event.preventDefault();
      const {x,y}=pointer.current;
      controller.current?.sendBytes(pointerPacket(x,y,event.deltaY<0?8:16));
      controller.current?.sendBytes(pointerPacket(x,y,0));
    }
    target.addEventListener('wheel',wheel,{passive:false});
    return () => target.removeEventListener('wheel',wheel);
  }, [inputAllowed,away]);
  useEffect(()=>{releaseInput();setKeyboardHint('')},[keyboardLayout]);
  useEffect(() => {
    const sessionId = crypto.randomUUID(); let disposed = false, handshake = '', bytesReceived = 0, updateTimer, captureTimer, captureSupported=false, dimensions='';
    setStatus('connecting'); setError(''); setSize(null); setReceived(0); setInputEnabled(false);
    setDecimation(null); setFailureCode('');
    const desktop = new AMTDesktop(canvas.current.getContext('2d'));
    desktop.bpp = colorDepth / 8; desktop.useZRLE = true;
    const comm = { send: text => {
      window.amt.sendKvm(sessionId, toBytes(text));
      if (text.charCodeAt(0) === 2 && colorDepth === 16) window.amt.sendKvm(sessionId, new Uint8Array([0,0,0,0,16,16,0,1,0,31,0,63,0,31,11,5,0,0,0,0]));
    } };
    const processor = new DataProcessor(comm, desktop);
    const sendBytes = bytes => window.amt.sendKvm(sessionId, bytes);
    desktop.onSend = comm.send;
    // Count parsed RFB framebuffer update headers. A static desktop may legitimately send none.
    const handler=processor.stateProcessorFac?.getProcessor(4);
    if(handler?.processState){
      const process=handler.processState.bind(handler);
      handler.processState=acc=>{
        const consumed=process(acc);
        if(consumed>0&&acc.charCodeAt(0)===0)stats.counters.current.updates++;
        return consumed;
      };
    }
    const canReadCapture=watchDecimation(processor,value=>{if(!disposed){clearTimeout(captureTimer);setDecimation(value)}});
    function queryCapture() {
      if(disposed||!captureSupported||!canReadCapture||desktop.state<4)return;
      clearTimeout(captureTimer);
      setDecimation(null);
      let remaining=3;
      function request(){
        if(disposed)return;
        if(--remaining>0)captureTimer=setTimeout(request,1600);
        sendBytes(decimationRequest);
      }
      captureTimer=setTimeout(request,300);
    }
    desktop.onStateChange = state => { if (state === 3 && !disposed) {setStatus('connected');queryCapture();} };
    desktop.updateScreenDimensions = (width, height) => {
      if (!disposed && dimensions!==`${width}x${height}`) {
        dimensions=`${width}x${height}`;
        setSize({ width, height });
        queryCapture();
      }
    };
    desktop.onScreenSizeChange = desktop.updateScreenDimensions;
    desktop.onScreenResize = desktop.updateScreenDimensions;
    desktop.onKvmData = () => {};
    desktop.onProcessData = data => processor.processData(data);
    controller.current = { sendBytes, refresh: () => { const bytes = new Uint8Array(10); bytes[0] = 3; const v = new DataView(bytes.buffer); v.setUint16(6, canvas.current.width); v.setUint16(8, canvas.current.height); sendBytes(bytes); }, release: releaseInput };
    const receive = data => {
      // The toolkit assumes complete security negotiation frames. Buffer them explicitly
      // because TCP/IPC can split any field at an arbitrary byte boundary.
      if (desktop.state >= 4) { processor.processData(data); return; }
      handshake += data;
      while (desktop.state < 4) {
        const state = desktop.state;
        let needed = state === 0 ? 12 : state === 1 ? (handshake.length ? 1 + handshake.charCodeAt(0) : 1) : state === 2 ? 4 : 24;
        if (handshake.length < needed) return;
        if (state === 0 && !/^RFB \d{3}\.\d{3}\n/.test(handshake.slice(0, 12))) throw new Error(t("Das Gerät sendet keine gültige RFB-Begrüßung."));
        if (state === 1 && !handshake.slice(1, needed).includes('\x01')) throw new Error(t("RFB bietet nach AMT-Anmeldung keinen unterstützten Sicherheitsmodus."));
        if (state === 3) {
          const nameLength = ((handshake.charCodeAt(20) << 24) >>> 0) + (handshake.charCodeAt(21) << 16) + (handshake.charCodeAt(22) << 8) + handshake.charCodeAt(23);
          if (nameLength > 4096) throw new Error(t("Ungültiger RFB-Servername."));
          needed = 24 + nameLength; if (handshake.length < needed) return;
          const width = handshake.charCodeAt(0) * 256 + handshake.charCodeAt(1), height = handshake.charCodeAt(2) * 256 + handshake.charCodeAt(3);
          if (!width || !height || width > 8192 || height > 8192 || width * height > 16777216) throw new Error(t("Nicht unterstützte KVM-Auflösung."));
        }
        processor.processData(handshake.slice(0, needed)); handshake = handshake.slice(needed);
      }
      if (handshake) { processor.processData(handshake); handshake = ''; }
    };
    const unsubscribe = window.amt.onKvm(event => {
      if(disposed)return;
      if(event.type==='teamDisconnected'){
        clearTimeout(captureTimer);setInputEnabled(false);setFailureCode('TEAM');setStatus('closed');return;
      }
      if (event.sessionId !== sessionId) return;
      if (event.type === 'ready') { desktop.start(); setStatus('negotiating'); }
      else if (event.type === 'data') {
        try { bytesReceived += event.data.length; stats.counters.current.bytes+=event.data.length; receive(binaryText(event.data)); }
        catch (error) { setError(error.message); setStatus('error'); void window.amt.stopKvm(sessionId); }
      } else if (event.type === 'error') { clearTimeout(captureTimer);setError(event.message); setFailureCode(event.code); setStatus('error'); }
      else if (event.type === 'closed') {
        clearTimeout(captureTimer);
        if(event.reason)setFailureCode(event.reason);
        setStatus(old=>old==='error'?old:'closed');
      }
    });
    updateTimer = setInterval(() => { if (!disposed) setReceived(bytesReceived); }, 1000);
    // Reconnect and quality changes must wait for the previous server-side stop.
    // A slow start may also finish after unmount; its cleanup must run afterwards.
    const started = pendingStop.current.then(result => {
      if (disposed) return;
      if (result?.ok === false) throw new Error(result.error || t("Die vorherige Sitzung konnte nicht beendet werden."));
      return window.amt.startKvm(session.device.id, sessionId);
    }).then(result => {
      if(!result||disposed)return;
      if(!result.ok){setError(result.error);setFailureCode(result.code);setStatus('error');return}
      captureSupported=result.data?.decimationSupported===true;
      queryCapture();
    })
      .catch(error => { if (!disposed) { setError(error.message); setStatus('error'); } });
    return () => { releaseInput(); disposed = true; unsubscribe(); clearInterval(updateTimer); clearTimeout(captureTimer); pendingStop.current = started.then(() => window.amt.stopKvm(sessionId)).catch(error => ({ok:false,error:error.message})); controller.current = null; };
  }, [session.id, generation, colorDepth]);
  function onKey(e, down) {
    if (!inputAllowed) return;
    if (e.ctrlKey && e.altKey && e.shiftKey) { e.preventDefault(); releaseInput(); setInputEnabled(false); canvas.current.blur(); return; }
    e.preventDefault(); e.stopPropagation();
    if(keyboard.current.handle(e,down,keyboardLayout))setKeyboardHint('');
    else if(down)setKeyboardHint(t("Diese Taste ist in der gewählten Belegung nicht verfügbar. Bei Bedarf „Tastenpositionen unverändert“ wählen."));
  }
  function onPointer(e) {
    if (!inputAllowed) return;
    e.preventDefault(); const rect = canvas.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(canvas.current.width - 1, Math.floor((e.clientX - rect.left) * canvas.current.width / rect.width)));
    const y = Math.max(0, Math.min(canvas.current.height - 1, Math.floor((e.clientY - rect.top) * canvas.current.height / rect.height)));
    const mask = (e.buttons & 1) | ((e.buttons & 4) >> 1) | ((e.buttons & 2) << 1);
    pointer.current = { x, y }; pointerUsed.current = true; controller.current.sendBytes(pointerPacket(x, y, mask));
    if (e.type === 'pointerdown') { canvas.current.focus(); canvas.current.setPointerCapture(e.pointerId); }
  }
  function specialKeys() {
    if (!inputAllowed) return;
    for (const code of [0xffe3, 0xffe9, 0xffff]) controller.current.sendBytes(keyPacket(code, true));
    for (const code of [0xffff, 0xffe9, 0xffe3]) controller.current.sendBytes(keyPacket(code, false));
  }
  const labels = { connecting: t("AMT-Verbindung wird aufgebaut …"), negotiating: t("Bildübertragung wird gestartet …"), connected: t("Verbunden"), error: t("Verbindung fehlgeschlagen"), closed: t("Sitzung beendet") };
  const inputHint = inputEnabled ? t("Strg + Alt + Umschalt löst die Eingabe.") : session.device.permissions&&!session.device.permissions.includes('control') ? t("Nur ansehen: Dein Konto hat keine Steuerungsrechte.") : t("Nur ansehen. Hier klicken, um Tastatur und Maus freizugeben.");
  return <section className={'kvm-panel amt-panel'+focus.className} style={{ display: active ? 'flex' : 'none' }} ref={surface}>
    {focus.handle}
   <div className="kvm-toolbar compact-toolbar"><div className="console-identity"><span className={`tiny-dot ${status === 'connected' ? 'green' : ''}`} /><strong>{session.device.host}</strong><span className="kvm-status-text">{labels[status]}</span></div><div className="console-controls">
      <Diagnostics device={session.device} protocol="kvm" status={status} size={size} bytes={received} code={failureCode} reduction={reduction} depth={colorDepth}/>
   <PictureSize value={picture.mode} onChange={picture.changeMode} disabled={status!=='connected'||!size} />
      <select className="quality-select" aria-label={t("Farbtiefe")} title={t("Bildqualität: Ein Wechsel der Farbtiefe verbindet die Sitzung neu.")} value={colorDepth} onChange={e => {const value=Number(e.target.value);writePreference(depthKey,value);setColorDepth(value)}}><option value={16}>{t("16 Bit · Farbe")}</option><option value={8}>{t("8 Bit · Sparsam")}</option></select>
      <label className="keyboard-select" title={t("Tastaturbelegung des Zielgeräts")}><Keyboard size={15}/><select aria-label={t("KVM-Tastaturbelegung")} value={keyboardLayout} onChange={e=>setKeyboardLayout(e.target.value)}>{keyboardOptions.map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>
      <button className={inputEnabled ? 'input-enabled' : ''} title={inputHint} onClick={() => { releaseInput(); setInputEnabled(!inputEnabled); }} disabled={status !== 'connected'||(session.device.permissions&&!session.device.permissions.includes('control'))}>{inputEnabled ? <MousePointer2 size={16} /> : <Eye size={16} />}{inputEnabled ? t("Steuerung beenden") : t("Tastatur & Maus aktivieren")}</button><button title={t("Strg + Alt + Entf senden")} onClick={specialKeys} disabled={!inputAllowed}><Keyboard size={16} /><span>{t("Strg Alt Entf")}</span></button><button title={t("Bild neu anfordern")} onClick={() => controller.current?.refresh()} disabled={status !== 'connected'}><RefreshCw size={16} /></button><ConsoleTools {...{session,active,overview,away,status}} sample={stats.sample} layout={keyboardLayout} screen={canvas} keyboard={keyboard} enabled={inputAllowed} release={releaseInput}/>
      {!overview&&windowButton}{!overview&&focus.button}<button title={t("Vollbild")} onClick={() => surface.current.ownerDocument.fullscreenElement ? surface.current.ownerDocument.exitFullscreen() : surface.current.requestFullscreen()}><Maximize2 size={17} /></button><button title={t("Verbindung trennen")} onClick={onClose}><Unplug size={17} /></button>
    </div></div>
    {active&&status==='error'&&['SESSION_BUSY','DEVICE_BUSY'].includes(failureCode)&&<DeviceSessions device={session.device} protocol="kvm"/>}
    {keyboardHint&&<div className="kvm-input-hint" role="status">{message(keyboardHint)}</div>}<div className={`kvm-surface kvm-picture-surface ${inputAllowed ? 'input-ready' : ''}`}>
      <div className="kvm-picture-viewport" ref={picture.viewport} tabIndex={0} aria-label={t("KVM-Bildbereich")}>
        <div className="kvm-picture-frame" style={picture.style}><canvas ref={canvas} tabIndex={inputAllowed ? 0 : -1} aria-label={t`Remote-Bildschirm ${session.device.name}`} width={1280} height={720} style={{ visibility: status === 'connected' ? 'visible' : 'hidden' }} onKeyDown={e => onKey(e, true)} onKeyUp={e => onKey(e, false)} onPointerDown={onPointer} onPointerUp={onPointer} onPointerMove={onPointer} onPointerCancel={releaseInput} onContextMenu={e => e.preventDefault()} onFocus={() => setFocused(true)} onBlur={releaseInput} /></div>
      </div>
      {status !== 'connected' && <div className="kvm-overlay"><Monitor size={38} /><h2>{labels[status]}</h2><p>{message(error) || (status === 'closed' ? t("Du kannst die Verbindung erneut öffnen.") : t("Authentifizierung und Bildübertragung über Intel AMT."))}</p>{recovery.notice}{['error','closed'].includes(status) && <button className="button primary" onClick={recovery.manual}><RefreshCw size={16} />{t("Erneut verbinden")}</button>}</div>}
    </div>
    <div className="kvm-footer">
      <span><LockKeyhole size={13} />TLS · AMT Redirection</span>
      <span className="kvm-footer-details">
        <span>{size ? `${size.width} × ${size.height}` : t("Auflösung wird ermittelt")}</span>
        <span>{(received / 1024).toFixed(0)}{t(" KB empfangen")}</span>
        {status==='connected'&&<span className={decimation?.active?'kvm-reduction-active':''}>{reduction}</span>}
        <span>{inputEnabled ? focused ? t("Tastatur am Remote-Gerät") : t("Zum Steuern ins Bild klicken") : t("Eingabe gesperrt · Nur ansehen")}</span>
      </span>
    </div>
  </section>;
}
