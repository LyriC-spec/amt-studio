import React,{useEffect,useRef,useState} from 'react';
import {ArrowDownToLine,Box,Check,ChevronRight,GripVertical,Monitor,RefreshCw,Server,WandSparkles} from 'lucide-react';
import {personalKey,readPreference,writePreference} from './personal.mjs';
import {api} from './workspace.jsx';
import {t,message} from './i18n.mjs';

const empty={height:12,slots:[],revision:null};
const numbers=n=>Array.from({length:n},(_,i)=>i+1);
const u=unit=>String(unit).padStart(2,'0');
const unitLabel=n=>n+' '+t('HE');
const fits=({height,slots},id,unit,size)=>unit>=1&&size>=1&&size<=8&&unit+size<=height+1&&
  !slots.some(s=>s.id!==id&&s.unit<unit+size&&unit<s.unit+s.size);

export function RackView({groups,devices,user,info,connect,details,refresh,onUpdate,rackId,pickRack}){
  const group=groups.find(g=>g.id===rackId)||groups.find(g=>devices.some(d=>d.groupId===g.id))||groups[0];
  if(!group)return <div className="empty-list"><Server/><h3>{t('Noch kein Rack')}</h3><p>{t('Lege eine Gruppe an, um ein Rack einzurichten.')}</p></div>;
  const members=devices.filter(d=>d.groupId===group.id);
  const editable=user?.role==='admin'||members.some(d=>d.permissions?.includes('manage'))||
    user?.grants?.some(g=>g.groupId===group.id&&g.role==='manager');
  return <Rack key={group.id} {...{groups,group,members,info,connect,details,refresh,onUpdate,editable,user}}
    pick={pickRack}/>;
}

function Rack({groups,group,members,info,connect,details,refresh,onUpdate,editable,user,pick}){
  const pref=personalKey(user,'rackDisplay',group.id);
  const [display,setDisplay]=useState(()=>readPreference(pref));
  function customize(values){
    const next={...display,...values};setDisplay(next);
    if(!writePreference(pref,next))setError(t('Browser konnte die Auswahl nicht speichern.'));
  }
  const rack=group.rack||empty;
  const {height,slots}=rack;
  const [selected,select]=useState(null), [draft,setDraft]=useState(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const drag=useRef(null);
  const [over,setOver]=useState(null);
  const free=members.filter(d=>!slots.some(s=>s.id===d.id));
  const device=members.find(d=>d.id===selected)||free[0]||members[0];
  const current=slots.find(s=>s.id===device?.id);
  const unit=draft?.unit??current?.unit??numbers(height).find(i=>fits(rack,device?.id,i,1))??1;
  const size=draft?.size??current?.size??1;
  const used=slots.reduce((total,s)=>total+s.size,0);
  const available=fits(rack,device?.id,unit,size);
  const stale=!!draft&&(draft.revision!==rack.revision||draft.deviceId!==device?.id);
  const label=state=>t(({online:'Erreichbar',checking:'Wird geprüft',error:'Prüfen',cached:'Gespeichert'})[state]||'Nicht geprüft');
  const units=numbers(height).reverse();
  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3200);return()=>clearTimeout(id)},[notice]);
  function choose(id){select(id);setDraft(null);setError('');setNotice('')}
  function change(values){setDraft({unit,size,deviceId:device?.id,revision:draft?draft.revision:rack.revision,...values});setError('');setNotice('')}
  async function save(nextSlots,nextHeight=height){
    if(!editable||busy||stale)return;
    setBusy(true);setError('');setNotice('');
    try{
      const data=await api('saveRack',{groupId:group.id,revision:rack.revision,height:nextHeight,slots:nextSlots});
      onUpdate(group.id,data);setDraft(null);setNotice(t('Rack gespeichert.'));
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  function place(id,unit,size){
    if(!fits(rack,id,unit,size)){setError(t('Kein freier Platz an dieser Position.'));return}
    select(id);void save([...slots.filter(s=>s.id!==id),{id,unit,size}]);
  }
  function fill(){
    const next=[...slots];
    for(const d of free){
      const unit=numbers(height).find(i=>fits({height,slots:next},d.id,i,1));
      if(!unit)break;
      next.push({id:d.id,unit,size:1});
    }
    void save(next);
  }
  function begin(e,id){
    drag.current={id,size:slots.find(s=>s.id===id)?.size||1,revision:rack.revision};
    e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';
  }
  function end(){drag.current=null;setOver(null)}
  function drop(e,unit){
    e.preventDefault();
    const item=drag.current;end();
    if(item&&item.revision===rack.revision)place(item.id,unit,item.size);
  }
  const canStart=d=>d.kind!=='jetkvm'||user?.role==='admin';
  return <div className="rack-layout">
    <section className="rack-stage">
      <div className="rack-heading">
        <label><Server size={17}/><select aria-label={t('Rack-Gruppe')} value={group.id} disabled={busy} onChange={e=>pick(e.target.value)}>
          {groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        </select></label>
        <span>{unitLabel(used)} / {unitLabel(height)}</span>
        <button className="icon-button" disabled={busy} onClick={refresh} title={t('Neu laden')} aria-label={t('Neu laden')}><RefreshCw size={15}/></button>
      </div>
      <div className="rack-meter">{numbers(height).map(i=><i key={i} className={slots.some(s=>s.unit<=i&&i<s.unit+s.size)?'filled':''}/>)}</div>
      <div className="cabinet">
        <div className="rack-crown"><span>AMT STUDIO</span><i/><span>{height}U</span></div>
        <div className={'rack-units'+(display.compact?' dense':'')+(display.units===false?' no-units':'')} style={{'--units':height}}>
          {units.map(i=>{
            const slot=slots.find(s=>i>=s.unit&&i<s.unit+s.size);
            return <React.Fragment key={i}>
              <span className="rack-number" style={{gridRow:height-i+1}}>{u(i)}</span>
              <span className="rail" style={{gridRow:height-i+1}}/>
              {!slot&&<button type="button" className={'rack-empty'+(over===i?' over':'')+(draft&&i>=unit&&i<unit+size?' target':'')}
                style={{gridRow:height-i+1}} disabled={!editable||!device||busy} aria-label={t`Freie Position ${i}`}
                onClick={()=>change({unit:i})} onDragOver={e=>{if(drag.current){e.preventDefault();setOver(i)}}}
                onDragLeave={()=>setOver(null)} onDrop={e=>drop(e,i)}><span>+ {u(i)}</span></button>}
            </React.Fragment>;
          })}
          {slots.map(s=>{
            const d=members.find(m=>m.id===s.id);if(!d)return null;
            const state=info[d.id]?.state;
            return <div key={s.id} data-device={d.id} className={'rack-server '+(d.kind==='jetkvm'?'jet':'amt')+(d.id===device?.id?' picked':'')}
              style={{gridRow:(height-s.unit-s.size+2)+' / span '+s.size}} draggable={editable&&!busy}
              onDragStart={e=>begin(e,d.id)} onDragEnd={end}>
              <button className="rack-face" disabled={busy} onClick={()=>choose(d.id)} title={d.name+' · '+d.host+' · '+label(state)}>
                <i className={'rack-light '+state} aria-label={label(state)}/>
                <span className="rack-caption"><strong>{display.names?.[d.id]||d.name}</strong><small>{display.status?label(state):d.host}</small></span>
                <span className="rack-vents"/><span className="rack-drives" aria-hidden="true"><i/><i/><i/><i/></span>
                <span className="rack-type">{d.kind==='jetkvm'?'JetKVM':'AMT'}</span>
              </button>
              <button className="rack-connect" disabled={!canStart(d)} aria-label={t`KVM mit ${d.name} verbinden`} onClick={()=>connect(d)}><Monitor size={15}/></button>
            </div>;
          })}
        </div>
        <div className="rack-foot"><i/><i/></div>
      </div>
    </section>
    <aside className="rack-side">
      <section>
        <div className="rack-title"><Box size={17}/><h2>{t('Belegung')}</h2>
          {editable&&<select aria-label={t('Rack-Höhe')} value={height} disabled={busy}
            onChange={e=>save(slots,Number(e.target.value))}>
            {numbers(48).map(n=><option key={n} value={n} disabled={slots.some(s=>s.unit+s.size-1>n)}>{unitLabel(n)}</option>)}
          </select>}
        </div>
        {device?<><label className="rack-field">{t('Gerät')}
          <select value={device.id} disabled={busy} onChange={e=>choose(e.target.value)}>
            {members.map(d=><option key={d.id} value={d.id}>{d.name} · {d.host}</option>)}
          </select></label>
          <div className="rack-state"><i className={'rack-light '+info[device.id]?.state}/>{label(info[device.id]?.state)}<button onClick={()=>details(device)}>{t('Details')}<ChevronRight size={14}/></button></div>
          {editable?<><div className="rack-dimensions">
            <label className="rack-field">{t('Unterste HE')}<select value={unit} disabled={busy} onChange={e=>change({unit:Number(e.target.value)})}>{units.map(n=><option key={n} value={n}>{u(n)}</option>)}</select></label>
            <label className="rack-field">{t('Gerätehöhe')}<select value={size} disabled={busy} onChange={e=>change({size:Number(e.target.value)})}>{numbers(Math.min(8,height)).map(n=><option key={n} value={n}>{unitLabel(n)}</option>)}</select></label>
          </div>
          <div className="rack-actions">
            <button className="button primary" disabled={busy||!available||!!stale||(unit===current?.unit&&size===current?.size)} onClick={()=>place(device.id,unit,size)}>
              <ArrowDownToLine size={15}/>{current?t('Position speichern'):t('Einsetzen')}</button>
            {current&&<button className="button" disabled={busy} onClick={()=>save(slots.filter(s=>s.id!==device.id))}>{t('Herausnehmen')}</button>}
          </div></>:<p>{current?unitLabel(current.unit)+' · '+unitLabel(current.size)+' '+t('Höhe'):t('Nicht platziert')}</p>}
        </>:<p>{t('Keine Geräte in dieser Gruppe.')}</p>}
        {editable&&<p>{t('Ziehe Geräte auf freie Plätze oder wähle die unterste Höheneinheit. Änderungen gelten für die Gruppe.')}</p>}
        {(error||stale||(!available&&device&&editable))?<div role="alert">{message(error)||(stale?t('Das Rack wurde geändert. Bitte neu laden.'):t('Kein freier Platz an dieser Position.'))}
          {(stale||error)&&<button onClick={()=>{choose(null);refresh()}}>{t('Neu laden')}</button>}</div>:notice&&<div role="status"><Check size={14}/>{notice}</div>}
      </section>
      <details className="rack-custom">
        <summary>{t('Meine Rack-Ansicht')}</summary>
        {device&&<label className="rack-field">{t('Anzeigename')} · {device.name}<input value={display.names?.[device.id]||''} maxLength={54} placeholder={device.name} onChange={e=>customize({names:{...display.names,[device.id]:e.target.value}})}/></label>}
        {[['units','HE anzeigen'],['status','Status statt Adresse'],['compact','Flache Einschübe']].map(([key,title])=>
          <label key={key}><input type="checkbox" checked={display[key]??(key==='units')} onChange={e=>customize({[key]:e.target.checked})}/>{t(title)}</label>)}
      </details>
      <section><div className="rack-title"><h2>{t('Nicht platziert')}</h2><b>{free.length}</b></div>
        {free.map(d=><button key={d.id} className="loose-device" data-device={d.id} disabled={busy} draggable={editable&&!busy}
          onClick={()=>choose(d.id)} onDragStart={e=>begin(e,d.id)} onDragEnd={end} aria-pressed={device?.id===d.id}>
          {editable&&<GripVertical size={14}/>}<span>{d.name}<small>{d.host}</small></span><i className={'rack-light '+info[d.id]?.state}/></button>)}
        {editable&&free.length>0&&<button className="button fill-rack" disabled={busy||used===height} onClick={fill}><WandSparkles size={15}/>{t('Freie Plätze füllen · je 1 HE')}</button>}
        {!free.length&&<p>{t('Alle Geräte sind platziert.')}</p>}
      </section>
    </aside>
  </div>;
}
