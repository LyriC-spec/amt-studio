import {t} from './i18n.mjs';
import React, { useLayoutEffect, useRef, useState } from 'react';
import {readPreference,writePreference} from "./personal.mjs";
import { Activity,ScanLine } from 'lucide-react';

export function PictureSize({ value, onChange, disabled }) {
  return <label className="picture-size" title={t("Größe des KVM-Bildes. Die Geräteauflösung bleibt gleich.")}>
    <ScanLine size={15} aria-hidden="true" />
    <select aria-label={t("KVM-Bildgröße")} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
      <option value="fit">{t("Einpassen")}</option>
      <option value="100">{t("Originalgröße (1:1)")}</option>
      <option value="125">Zoom 125 %</option>
      <option value="150">Zoom 150 %</option>
      <option value="200">Zoom 200 %</option>
    </select>
  </label>;
}

export function usePictureSize(size,key,overview=false,away=false) {
  const viewport = useRef(null);
  const initial=useRef(null);
  if(!initial.current)initial.current=readPreference(key);
  const [savedMode,setMode]=useState(()=>['100','125','150','200'].includes(initial.current.mode)?initial.current.mode:'fit');
  const mode=overview?'fit':savedMode;
  const [available,setAvailable]=useState(null);
  const position=useRef(initial.current);
  useLayoutEffect(()=>{
    // Moving the portal keeps this element alive but changes its document.
    // Observe it in the window that now owns the viewport, including after docking.
    const el=viewport.current;
    const owner=el.ownerDocument.defaultView;
    const observer=new owner.ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(width>0&&height>0)setAvailable({width,height});
    });
    observer.observe(el);
    return ()=>observer.disconnect();
  },[away]);
  useLayoutEffect(()=>{
    const el=viewport.current;
    if(!size||!el||!el.clientWidth)return;
    if(mode==='fit'){el.scrollTo(0,0);return}
    const {x,y}=position.current;
    el.scrollTo(Number(x)||0,Number(y)||0);
    const remember=()=>{
      if(!el.clientWidth)return;
      position.current={mode,x:el.scrollLeft,y:el.scrollTop};
      writePreference(key,position.current);
    };
    el.addEventListener('scroll',remember);
    return ()=>el.removeEventListener('scroll',remember);
  },[key,mode,size?.width,size?.height,available]);
  function changeMode(value){
    position.current={mode:value,x:0,y:0};
    writePreference(key,position.current);
    setMode(value);
  }
  let style;
  if (size?.width && size.height) {
    if (mode === 'fit' && available) {
      const scale = Math.min(available.width / size.width, available.height / size.height);
      style = { width: size.width * scale, height: size.height * scale };
    } else if (mode !== 'fit') {
      const scale = Number(mode) / 100;
      style = {
        width: `calc(${size.width * scale}px / var(--ui-scale, 1))`,
        height: `calc(${size.height * scale}px / var(--ui-scale, 1))`
      };
    }
  }
  return { viewport, mode, changeMode, style };
}

export function Diagnostics({device,protocol,status,size,bytes,code,reduction,depth,version}){
  const [open,setOpen]=useState(false);
  return <>
    <button className="diagnostic-toggle" title={t('KVM-Diagnose')} aria-label={t('KVM-Diagnose')} aria-expanded={open} onClick={()=>setOpen(!open)}><Activity size={16}/></button>
    {open&&<div className="kvm-diagnostics">
      <strong>{t('KVM-Diagnose')}</strong>
      <span>{device.host} · {protocol==='kvm'?'AMT / TLS · '+(device.redirectionPort||16995):'JetKVM / WebRTC '+version}</span>
      <span>{size?size.width+' × '+size.height:t('Noch kein Bildsignal')}{depth?' · '+depth+' Bit':''}</span>
      {bytes!=null&&<span>{Math.round(bytes/1024)} KiB</span>}
      {reduction&&<span>{reduction}</span>}
      {reduction===t('Pixelreduktion unbekannt')&&status==='connected'&&
        <span>{t('Kein Messwert von AMT. Der Zoom verändert nur die Anzeige im Browser.')}</span>}
      <span>{code|| (status==='connected'?t('Verbunden'):t('Keine aktive Bildverbindung'))}</span>
    </div>}
  </>;
}
