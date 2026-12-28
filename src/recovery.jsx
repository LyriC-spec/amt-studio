import React,{useEffect,useRef,useState} from 'react';
import {usePreferences} from './preferences.jsx';
import {networkCode,retryDelay} from './reconnect.mjs';
import {t} from './i18n.mjs';

export function RecoverySetting(){
  const {autoReconnect,setAutoReconnect}=usePreferences();
  return <section className="settings-card connection-preferences">
    <h2>{t('Automatische Wiederverbindung')}</h2>
    <label><input type="checkbox" checked={autoReconnect} onChange={e=>setAutoReconnect(e.target.checked)}/>{t('KVM nach Netzabbrüchen erneut verbinden')}</label>
    <p>{t('Nach 2, 5 und 10 Sekunden. Die Steuerung bleibt gesperrt. SOL und Medien werden nicht neu gestartet.')}</p>
  </section>;
}

// Only retry previously working consoles. A stop from another tab is final.
export function useRecovery(status,code,restart){
  const {autoReconnect}=usePreferences();
  const attempts=useRef(0),wasLive=useRef(false),[paused,setPaused]=useState(false);
  const retry=useRef(restart);
  retry.current=restart;
  const resume=useRef(false);
  useEffect(()=>window.amt?.onKvm(event=>{
    if(event.type==='teamDisconnected')resume.current=autoReconnect&&status==='connected';
    if(event.type==='teamRestored'&&resume.current){
      resume.current=false;
      if(autoReconnect)retry.current();
    }
  }),[status,autoReconnect]);
  const delay=retryDelay({enabled:autoReconnect,connectedBefore:wasLive.current,
    attempt:attempts.current,code:networkCode(code),manual:paused});
  const failed=status==='error'||status==='closed';
  useEffect(()=>{
    if(status==='connected'){
      wasLive.current=true;
      const stable=setTimeout(()=>{attempts.current=0},15000);
      return ()=>clearTimeout(stable);
    }
    if(!failed||!delay)return;
    const timer=setTimeout(()=>{attempts.current++;retry.current()},delay);
    return ()=>clearTimeout(timer);
  },[status,failed,delay]);
  const manual=()=>{setPaused(false);attempts.current=0;wasLive.current=false;retry.current()};
  return {manual,notice:failed&&delay?<div className="retry-note" role="status">
    {t`Neuer Versuch in ${delay/1000} s`} <button className="button" onClick={()=>setPaused(true)}>{t('Abbrechen')}</button>
  </div>:null};
}
