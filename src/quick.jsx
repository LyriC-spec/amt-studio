import React,{useEffect,useRef,useState} from 'react';
import {CornerDownLeft,Search,Monitor,Power,TerminalSquare,Disc3,Info,RefreshCw,ShieldAlert,ShieldCheck,X} from 'lucide-react';
import {t,dateLocale} from './i18n.mjs';
import {systemsFor,findEndpoints} from './systems.mjs';
import {certificateStatus} from './certificates.mjs';

export function useQuickAccess(devices,blocked){
  const [dialog,open]=useState(null);
  useEffect(()=>{
    function key(e){
      if(blocked||e.defaultPrevented||e.target.closest?.('canvas,video,.xterm,.kvm-panel,textarea,input,select,[contenteditable=true]'))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();open({});
      }
    }
    function context(e){
      if(blocked)return;
      const row=e.target.closest?.('[data-device]');
      if(!row)return;
      const d=devices.find(d=>d.id===row.dataset.device);
      if(d){e.preventDefault();open({id:d.id,x:e.clientX,y:e.clientY})}
    }
    document.addEventListener('keydown',key);document.addEventListener('contextmenu',context);
    return()=>{document.removeEventListener('keydown',key);document.removeEventListener('contextmenu',context)};
  },[devices,blocked]);
  return {dialog,open};
}

const issueLabels={changed:'Zertifikat geändert',future:'Zertifikat noch nicht gültig',expired:'Zertifikat abgelaufen',soon:'Zertifikat läuft bald ab',error:'Zertifikat prüfen'};
export function CertificateNotice({devices,info,details,single=false}){
  const issues=devices.flatMap(d=>{
    const snapshot=info[d.id];
    const cert=snapshot?.certificate||d.certificate;
    let state=certificateStatus({...d,certificate:cert});
    if(snapshot?.pinChanged)state='changed';
    else if(snapshot?.code==='CERTIFICATE'&&!['changed','expired','future'].includes(state))state='error';
    if(!issueLabels[state]&&!(single&&state==='valid'))return [];
    return [{d,state,end:snapshot?.pinChanged?null:cert?.validTo}];
  });
  if(!issues.length)return null;
  return <div className="cert-notices">{issues.map(({d,state,end})=>
    <button key={d.id} type="button" className={state==='valid'?'valid':''} disabled={!details} onClick={()=>details?.(d)}>
      {state==='valid'?<ShieldCheck size={16}/>:<ShieldAlert size={16}/>}
      <span>{!single&&<b>{d.name} · {d.host} — </b>}{t(issueLabels[state]||'Zertifikat gültig')}
      {end&&state!=='error'&&Number.isFinite(Date.parse(end))&&' · '+t('Gültig bis')+' '+new Date(end).toLocaleDateString(dateLocale())}</span>
    </button>)}</div>;
}

export function QuickAccess({dialog,close,devices,user,connect,details,media,power,inspect,busy}){
  const ref=useRef(),[q,query]=useState(''),[cursor,set]=useState(0);
  const items=findEndpoints(systemsFor(devices),q);
  const d=devices.find(x=>x.id===dialog.id);
  const allowed=(d,p)=>!d.permissions||d.permissions.includes(p);
  const kvm=d=>d.kind!=='jetkvm'||user?.role==='admin';
  const run=fn=>()=>{close();fn()};
  useEffect(()=>{
    const el=ref.current;
    el.showModal();
    if(dialog.id){
      const scale=parseFloat(document.documentElement.style.zoom)||1;
      el.style.margin='0';
      el.style.left=Math.max(0,Math.min(dialog.x/scale,innerWidth/scale-el.offsetWidth-5))+'px';
      el.style.top=Math.max(0,Math.min(dialog.y/scale,innerHeight/scale-el.offsetHeight-5))+'px';
    }
    return()=>el.close();
  },[]);
  useEffect(()=>{ref.current.querySelector('.quick-current')?.scrollIntoView({block:'nearest'})},[cursor]);
  function key(e){
    if(!items.length)return;
    const i=Math.min(cursor,items.length-1);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();set((i+(e.key==='ArrowUp'?-1:1)+items.length)%items.length)}
    if(e.key==='Enter'&&kvm(items[i].device))run(()=>connect(items[i].device))();
  }
  return <dialog className={'quick-box'+(dialog.id?' context-box':'')} ref={ref} aria-label={t(dialog.id?'Geräteaktionen':'Schnellzugriff')}
    onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
    {!dialog.id?<><header><Search size={19}/><input autoFocus aria-label={t('Schnellzugriff')} placeholder={t('Name, Adresse oder Gruppe …')} value={q} onChange={e=>{query(e.target.value);set(0)}} onKeyDown={key}/>
      <button onClick={close} aria-label={t('Schließen')}><X size={16}/></button></header>
      <div className="quick-results">{items.map(({device:d,protocol},i)=><button key={d.id} className={i===Math.min(cursor,items.length-1)?'quick-current':''} onClick={run(()=>connect(d))} disabled={!kvm(d)}>
        <Monitor size={17}/><span><strong>{d.name}</strong><small>{d.host} · {d.group}</small></span><small>{protocol==='amt'?'Intel AMT':'JetKVM'}</small><CornerDownLeft aria-hidden="true"/></button>)}
      {!items.length&&<p>{t('Kein passendes Gerät')}</p>}</div></>:
      d?<><header><span><strong>{d.name}</strong><small>{d.host}</small></span><button aria-label={t('Schließen')} onClick={close}><X size={15}/></button></header>
      <button onClick={run(()=>connect(d))} disabled={!kvm(d)}><Monitor/>{t('KVM öffnen')}</button>
      {d.kind!=='jetkvm'&&allowed(d,'sol')&&<button onClick={run(()=>connect(d,'sol'))}><TerminalSquare/>{t('SOL-Konsole öffnen')}</button>}
      {kvm(d)&&allowed(d,'media')&&<button onClick={run(()=>media(d))}><Disc3/>{t('Medien')}</button>}
      <button onClick={run(()=>details(d))}><Info/>{t('Details')}</button>
      <button onClick={run(()=>inspect(d))}><RefreshCw/>{t('Prüfen')}</button>
      {d.kind!=='jetkvm'&&allowed(d,'power')&&<div className="quick-power">{[['on','Einschalten'],['restart','Neu starten'],['off','Ausschalten']].map(([action,label])=>
        <button key={action} disabled={busy} onClick={run(()=>power(d,action))}><Power/>{t(label)}</button>)}</div>}
      {d.kind==='jetkvm'&&kvm(d)&&<button onClick={run(()=>media(d,'atx'))}><Power/>ATX</button>}</>:<button onClick={close}>{t('Schließen')}</button>}
  </dialog>;
}
