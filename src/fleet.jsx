import React,{useState} from 'react';
import {Activity,ChevronRight,Monitor,RefreshCw,Star,StickyNote} from 'lucide-react';
import {t,message} from './i18n.mjs';
import {api} from './workspace.jsx';

export function StarButton({favorite,toggle,device}){
  const label=favorite?t('Aus Favoriten entfernen'):t('Zu Favoriten hinzufügen');
  return <button className="pin-star" aria-label={label+' · '+device.name} aria-pressed={favorite} title={label}
    onClick={e=>{e.stopPropagation();toggle(device.id)}}>
    <Star size={16} fill={favorite?'currentColor':'none'}/>
  </button>;
}

export function DeviceNote({device,onSaved}){
  const [draft,setDraft]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const canEdit=device.permissions?.includes('manage');
  async function save(){
    setBusy(true);
    try{
      const data=await api('saveNote',{id:device.id,...draft});
      onSaved(data.note);
      setDraft(null);
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  return <section className="device-note">
    <div><StickyNote size={15}/><strong>{t('Teamnotiz')}</strong>
      {!draft&&canEdit&&<button onClick={()=>{setError('');setDraft({previous:device.note||'',note:device.note||''})}}>{t('Notiz bearbeiten')}</button>}
    </div>
    {!draft?<p>{device.note||t('Keine Notiz hinterlegt.')}</p>:<>
      <textarea aria-label={t('Teamnotiz')} rows={4} maxLength={2000} value={draft.note} disabled={busy}
        onChange={e=>setDraft({...draft,note:e.target.value})}/>
      <small>{t('Für alle mit Gerätezugriff sichtbar. Keine Kennwörter eintragen.')}</small>
      {error&&<p role="alert">{message(error)}</p>}
      <div><button disabled={busy} onClick={()=>setDraft(null)}>{t('Abbrechen')}</button>
      <button className="button primary" disabled={busy||draft.note===draft.previous} onClick={save}>{t('Notiz speichern')}</button></div>
    </>}
  </section>;
}

export function Dashboard({devices,info,favorites,toggle,open,connect,sessions,check,busy,user}){
  const online=devices.filter(d=>info[d.id]?.state==='online').length;
  const issues=devices.filter(d=>info[d.id]?.state==='error');
  const pending=devices.length-online-issues.length;
  const pinned=devices.filter(d=>favorites.includes(d.id));
  const groups=Map.groupBy ? Map.groupBy(devices,d=>d.group) : devices.reduce((m,d)=>m.set(d.group,[...(m.get(d.group)||[]),d]),new Map());
  const share=count=>devices.length?100*count/devices.length:0;
  function rows(list){
    return list.map(d=><div key={d.id} data-device={d.id} className="dash-row">
      <StarButton favorite={favorites.includes(d.id)} toggle={toggle} device={d}/>
      <button className="dash-name" onClick={()=>open(d)}><strong>{d.name}</strong><small>{d.host} · {d.group}</small>
        {info[d.id]?.state==='error'&&<small className="issue-text">{message(info[d.id].error)}</small>}
      </button>
      <button className="button" disabled={d.kind==='jetkvm'&&user?.role!=='admin'} onClick={()=>connect(d)}><Monitor size={14}/>KVM</button>
    </div>);
  }
  return <div className="page-content dashboard">
    <div className="page-heading"><div><div className="eyebrow">AMT STUDIO / {t('ÜBERSICHT')}</div>
      <h1>Dashboard</h1></div>
      <button className="button primary" disabled={busy||!devices.length} onClick={check}><RefreshCw size={16}/>{busy?t('Wird geprüft'):t('Alle Geräte prüfen')}</button>
    </div>
    <div className="dash-grid">
      <section className="dash-health"><div className="dash-ring" style={{'--ok':share(online)+'%','--bad':share(online+issues.length)+'%'}}>
        <div><strong>{online} / {devices.length}</strong><span>{t('Erreichbar')}</span></div></div>
        <div className="dash-counts"><h2><Activity size={18}/>{t('Gerätestatus')}</h2>
          <span>{t('Zu prüfen')}<b>{issues.length}</b></span><span>{t('Ohne aktuellen Status')}<b>{pending}</b></span>
          <span>{t('Geöffnete Sitzungstabs')}<b>{sessions.length}</b></span>
        </div>
      </section>
      <section><h2>{t('Gruppen')}</h2>
        {[...groups].map(([group,members])=>{
          const up=members.filter(d=>info[d.id]?.state==='online').length;
          return <button key={group} className="dash-group" onClick={()=>open(null,group)}>
            <strong>{group}</strong><span>{up} / {members.length}</span><ChevronRight size={14}/>
            <i><i style={{width:100*up/members.length+'%'}}/></i></button>;
        })}
        {!groups.size&&<p>{t('Noch keine Geräte.')}</p>}
      </section>
      <section><h2><Star size={17}/>{t('Favoriten')}</h2>
        {pinned.length?rows(pinned):<p>{t('Markiere Geräte mit dem Stern, um sie hier zu sehen.')}</p>}
        <button className="dash-more" onClick={()=>open()}>{t('Alle Geräte')} <ChevronRight size={14}/></button>
      </section>
      <section><h2>{t('Fehlgeschlagene Prüfungen')}</h2>
        {issues.length?rows(issues):<p>{t('Keine fehlgeschlagenen Prüfungen.')}</p>}
      </section>
    </div>
  </div>;
}
