import React from 'react';
import {Maximize2,Columns2,Grid2X2,Monitor} from 'lucide-react';
import {t} from './i18n.mjs';
import {WindowPanel} from './window-panel.jsx';
import {Kvm} from './remote.jsx';
import {JetKvm} from './jetkvm.jsx';
import {Sol} from './sol.jsx';

export function ViewMode({count,change}){
  return <div className="view-mode" role="group" aria-label={t('Konsolenansicht')}>
    {[[1,Monitor],[2,Columns2],[4,Grid2X2]].map(([n,Icon])=>
      <button key={n} aria-pressed={count===n} onClick={()=>change(n)}><Icon size={15}/>{n===1?t('Einzeln'):n+'× KVM'}</button>)}
  </div>;
}

export function SessionGrid({sessions,selected,visible,count,close,focus,devices,connect,user}){
  const videos=sessions.filter(s=>s.protocol!=='sol');
  const overview=count>1&&videos.some(s=>s.id===selected);
  const shown=overview?videos.slice(0,count).map(s=>s.id):[selected];
  if(overview&&!shown.includes(selected))shown[count-1]=selected;
  const choices=devices.filter(d=>!videos.some(s=>s.device.id===d.id)&&(d.kind!=='jetkvm'||user?.role==='admin'));
  return <div className={'screen-grid '+(overview?'overview grid-'+count:'single')}>
    {sessions.map(s=>{
      const Panel=s.protocol==='sol'?Sol:s.protocol==='jetkvm'?JetKvm:Kvm;
      const active=visible&&shown.includes(s.id);
      return <div key={s.id} className="screen-cell" hidden={!active}>
        {overview&&active&&<button className="screen-focus" onClick={()=>focus(s.id)} title={t('Einzelansicht')}>
          <strong>{s.device.name}</strong><span>{s.device.host}</span><Maximize2 size={15}/>
        </button>}
         {s.protocol==='sol'?<Panel session={s} active={active} overview={overview} onClose={()=>close(s.id)}/>:
          <WindowPanel Panel={Panel} session={s} active={active} overview={overview} onClose={()=>close(s.id)}/>}
      </div>;
    })}
    {overview&&shown.length<count&&<div className="screen-placeholder">
      <Monitor size={24}/><strong>{t('Weitere Konsole')}</strong>
      {choices.length?<select value="" aria-label={t('Gerät für die Mehrfachansicht')} onChange={e=>{const d=choices.find(d=>d.id===e.target.value);if(d)connect(d)}}>
        <option value="">{t('Gerät auswählen')}</option>
        {choices.map(d=><option key={d.id} value={d.id}>{d.name} · {d.host}</option>)}
      </select>:<span>{t('Keine weiteren Geräte verfügbar.')}</span>}
    </div>}
  </div>;
}
