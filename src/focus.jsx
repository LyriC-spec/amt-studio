import React,{useEffect,useRef,useState} from 'react';
import {ChevronDown,Focus,Minimize2} from 'lucide-react';
import {t} from './i18n.mjs';

export function useConsoleFocus(surface,active,overview,away){
  const [focused,setFocused]=useState(false),[shown,setShown]=useState(true);
  const timer=useRef();
  const enabled=focused&&active&&!overview;
  function show(){
    clearTimeout(timer.current);
    setShown(true);
    timer.current=setTimeout(()=>setShown(false),2400);
  }
  useEffect(()=>{
    if(!enabled){setFocused(false);return}
    const panel=surface.current,win=panel.ownerDocument.defaultView;
    const escape=e=>{
      if(e.key==='Escape'){
        e.preventDefault();e.stopImmediatePropagation();
        panel.querySelector('canvas:focus, video:focus')?.blur();
        setFocused(false);
      }
    };
    const reveal=e=>{if(e.clientY<32)show()};
    show();
    win.addEventListener('keydown',escape,true);
    panel.addEventListener('pointermove',reveal);
    return ()=>{
      clearTimeout(timer.current);
      win.removeEventListener('keydown',escape,true);
      panel.removeEventListener('pointermove',reveal);
    };
  },[enabled,away]);
  const label=enabled?t('Fokusmodus beenden'):t('Fokusmodus');
  return {
    className:enabled?' focus-panel'+(shown?' tools-shown':''):'',
    button:<button className="focus-toggle" title={label} aria-label={label} aria-pressed={enabled}
      onClick={e=>{e.currentTarget.blur();setFocused(!enabled)}}>{enabled?<Minimize2 size={16}/>:<Focus size={16}/>}</button>,
    handle:enabled&&<button className="focus-handle" onClick={show} onPointerEnter={show} aria-label={t('Werkzeugleiste einblenden')}><ChevronDown size={16}/></button>
  };
}
