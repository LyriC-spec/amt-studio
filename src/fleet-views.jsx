import React,{useState} from 'react';
import {ArrowDown,ArrowUp,ArrowUpDown,ChevronRight,LayoutGrid,List,Monitor,Server,Star} from 'lucide-react';
import {t,dateLocale} from './i18n.mjs';
import {StarButton} from './fleet.jsx';

export function FleetViews({view,change}){
  return <div className="fleet-views" role="group" aria-label={t('Geräteansicht')}>
    {[[ 'standard',LayoutGrid,'Standard'],['compact',List,'Kompakt'],['rack',Server,'Rack']].map(([id,Icon,label])=>
      <button key={id} aria-pressed={view===id} onClick={()=>change(id)}><Icon size={15}/>{t(label)}</button>)}
  </div>;
}

export function CompactList({devices,info,favorites,toggle,details,connect,user,Badge}){
  const [sort,setSort]=useState({key:'',direction:1});
  const collator=new Intl.Collator(dateLocale(),{numeric:true,sensitivity:'base'});
  const value=d=>sort.key==='state'?info[d.id]?.state||'unknown':sort.key==='type'?d.kind||'amt':d[sort.key]||'';
  const order=sort.key?[...devices].sort((a,b)=>sort.direction*collator.compare(value(a),value(b))):devices;
  const columns=[['name','Gerät'],['host','Adresse'],['group','Gruppe'],['type','Typ'],['state','Status']];
  return <div className="compact-table" role="table" aria-label={t('Kompaktansicht')}>
    <div role="row" className="compact-head"><span role="columnheader"><Star size={13}/></span>
      {columns.map(([key,label])=>{
        const active=key===sort.key;
        const Icon=active?(sort.direction===1?ArrowUp:ArrowDown):ArrowUpDown;
        return <div role="columnheader" key={key} className={'col-'+key} aria-sort={active?(sort.direction===1?'ascending':'descending'):'none'}>
          <button onClick={()=>setSort({key,direction:active?-sort.direction:1})}>{t(label)}<Icon size={12}/></button>
        </div>;
      })}<span role="columnheader">KVM</span>
    </div>
    {order.map(d=><div key={d.id} role="row" data-device={d.id} className="compact-row">
      <div role="cell"><StarButton device={d} favorite={favorites.includes(d.id)} toggle={toggle}/></div>
      <div role="cell" className="col-name"><button onClick={()=>details(d)} title={d.name+' · '+d.host}><strong>{d.name}</strong><ChevronRight size={13}/></button></div>
      <span role="cell" className="col-host" title={d.host}>{d.host}</span>
      <span role="cell" className="col-group" title={d.group}>{d.group}</span>
      <span role="cell" className="col-type">{d.kind==='jetkvm'?'JetKVM':'Intel AMT'}</span>
      <div role="cell" className="col-state"><Badge state={info[d.id]?.state||'unknown'}/></div>
      <button role="button" className="compact-connect" title={t`KVM mit ${d.name} verbinden`} aria-label={t`KVM mit ${d.name} verbinden`} disabled={d.kind==='jetkvm'&&user?.role!=='admin'} onClick={()=>connect(d)}><Monitor size={15}/></button>
    </div>)}
  </div>;
}
