import {t,dateLocale,message} from './i18n.mjs';
import React, { useEffect, useState } from 'react';
import { Info, RefreshCw, Unplug } from 'lucide-react';
import { confirmAction } from './browser-client.js';
import { api } from './workspace.jsx';
import { version } from '../package.json';

const protocols={kvm:'Intel-AMT-KVM',sol:'SOL',jetkvm:'JetKVM'};
const diagnostics={
  CERTIFICATE:'Zertifikat prüfen', LEGACY_TLS:'TLS-Kompatibilität prüfen',
  AUTHENTICATION:'Anmeldung abgelehnt', RATE_LIMIT:'Anmeldung vorübergehend gesperrt',
  ECONNREFUSED:'Verbindung am Geräteport abgelehnt',
  ENOTFOUND:'Hostname nicht gefunden', EAI_AGAIN:'Namensauflösung fehlgeschlagen',
  EHOSTUNREACH:'Gerät nicht erreichbar', ENETUNREACH:'Gerätenetz nicht erreichbar', ETIMEDOUT:'Gerät antwortet nicht',
  SERVICE_UNAVAILABLE:'Umleitungsdienst nicht verfügbar'
};

export function DeviceDiagnosis({info,device}){
  if(info.state==='error'&&info.error){
    return <div className="inline-error device-diagnosis" role="status"><Info size={17}/><div>
      <strong>{t(diagnostics[info.code]||'')||t("Geräteprüfung fehlgeschlagen")}</strong>
      <span>{message(info.error)}</span>
    </div></div>;
  }
  if(info.state!=='online'||device.kind==='jetkvm')return null;
  // The KVM endpoint can accept a new session even when EnabledState is 6.
  const reason=info.kvm?.EnabledByMEBx==='false'?t("KVM ist im MEBx deaktiviert.")
    :info.kvmServiceState==='3'?t("Der Intel-AMT-KVM-Dienst ist deaktiviert."):null;
  return reason?<div className="device-diagnosis snapshot-note" role="status"><Info size={17}/><span>{reason}{t(" Die AMT-Anmeldung war erfolgreich.")}</span></div>:null;
}

export function DeviceSessions({device,protocol}){
  const [rows,setRows]=useState(null);
  const [failure,setFailure]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true,timer;
    async function poll(){
      try{
        const result=await api('consoleSessions',{id:device.id});
        if(active){setRows(Array.isArray(result)?result.filter(row=>!protocol||row.protocol===protocol):[]);setFailure('');}
      }catch(error){if(active){setRows(null);setFailure(error.message)}}
      finally{if(active)timer=setTimeout(poll,8000)}
    }
    void poll();
    return()=>{active=false;clearTimeout(timer)};
  },[device.id,protocol,revision]);
  async function stop(row){
    setBusy(true);
    try{
      if(!await confirmAction({title:t("Eigene Sitzung trennen?"),detail:t("Die Konsole wird auch dann geschlossen, wenn sie in einem anderen Tab geöffnet ist."),facts:{Gerät:device.name,Sitzung:protocols[row.protocol]},confirm:t("Sitzung trennen")}))return;
      await api('consoleSessionStop',{id:device.id,sessionId:row.id});
      setRows(old=>old?.filter(item=>item.id!==row.id)??null);
      setRevision(value=>value+1);
    }catch(error){setFailure(error.message)}
    finally{setBusy(false)}
  }
  return <section className="device-sessions" aria-label={t("Konsolensitzungen")}>
    <div className="device-sessions-title"><strong>{protocol?t("Belegung in AMT Studio"):t("Konsolensitzungen")}</strong><button className="icon-button" aria-label={t("Sitzungen aktualisieren")} title={t("Sitzungen aktualisieren")} onClick={()=>setRevision(value=>value+1)}><RefreshCw size={14}/></button></div>
    {failure?<p role="status">{message(failure)}</p>:!rows?<p role="status">{t("Sitzungen werden geprüft …")}</p>:rows.length===0
      ?<p>{t("AMT Studio kennt keine aktive Sitzung für dieses Gerät")}{protocol?t(" und diesen Konsolentyp"):''}.</p>
      :rows.map(row=><div className="device-session-line" key={row.id||row.protocol}><span>{protocols[row.protocol]} · {row.own?t("Eigene Sitzung"):t("Durch anderes Konto belegt")}{row.own&&row.startedAt&&t` seit ${new Date(row.startedAt).toLocaleTimeString(dateLocale(),{hour:'2-digit',minute:'2-digit'})}`}</span>
        {row.own&&<button className="button" disabled={busy} onClick={()=>stop(row)}><Unplug size={14}/>{t("Eigene Sitzung trennen")}</button>}</div>)}
  </section>;
}

export function UpdateSettings(){
  const [result,setResult]=useState(null);
  const [failure,setFailure]=useState('');
  const [busy,setBusy]=useState(false);
  async function check(){
    setBusy(true);setFailure('');
    try{setResult(await api('checkUpdate'))}
    catch(error){setResult(null);setFailure(error.message)}
    finally{setBusy(false)}
  }
  return <section className="settings-card update-settings">
    <h2>{t("AMT Studio aktualisieren")}</h2>
    <p>{t("Installierte Version ")}<strong>{result?.installed||version}</strong></p>
    <button className="button" onClick={check} disabled={busy}><RefreshCw size={16}/>{busy?t("Version wird geprüft …"):t("Auf Updates prüfen")}</button>
    {failure&&<p role="status">{t("Versionsprüfung fehlgeschlagen. ")}{message(failure)}</p>}
    {result&&<div role="status"><p>{result.hasUpdate
      ?t`Version ${result.available} ist verfügbar${result.preview?t(" (Vorabversion)"):''}.`
      :result.installed===result.available?t("Du verwendest die aktuelle Version."):t`Zuletzt veröffentlicht: Version ${result.available}.`}</p>
      {result.hasUpdate&&<div className="update-downloads">
        {result.download&&<a href={result.download}>{t("Docker-Archiv für ")}{result.platform.toUpperCase()}</a>}
        {result.checksum&&<a href={result.checksum}>{t("SHA-256-Prüfsumme")}</a>}
        <a href={result.release}>{t("Release und Update-Anleitung")}</a>
      </div>}
    </div>}
  </section>;
}
