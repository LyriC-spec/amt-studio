import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ExternalLink,PanelTopClose} from 'lucide-react';
import {t} from './i18n.mjs';

// Moving a stable portal host keeps the transport, canvas, React handlers and zoom alive.
export function WindowPanel({Panel,session,active,overview,onClose}){
  const [host]=useState(()=>document.createElement('div'));
  const anchor=useRef(),child=useRef();
  const [away,setAway]=useState(false),[blocked,setBlocked]=useState(false);
  function dock(){
    if(!child.current)return;
    const w=child.current;child.current=null;
    anchor.current?.append(host);setAway(false);
    if(!w.closed)w.close();
  }
  useLayoutEffect(()=>{
    host.className='video-host';
    anchor.current.append(host);
    const close=()=>child.current?.close();
    window.addEventListener('pagehide',close);
    return()=>{window.removeEventListener('pagehide',close);const w=child.current;child.current=null;host.remove();w?.close()};
  },[]);
  useEffect(()=>{
    if(!away)return;
    const w=child.current;
    function theme(){
      const root=w.document.documentElement;
      Object.assign(root.dataset,document.documentElement.dataset);
      root.lang=document.documentElement.lang;
      root.style.cssText=document.documentElement.style.cssText;
    }
    theme();
    const observer=new MutationObserver(theme);
    observer.observe(document.documentElement,{attributes:true});
    const timer=setInterval(()=>{if(w.closed)dock()},500);
    return()=>{observer.disconnect();clearInterval(timer)};
  },[away]);
  function pop(){
    const w=window.open('','_blank','popup,width=1320,height=850');
    if(!w){setBlocked(true);return}
    w.opener=null;
    setBlocked(false);
    const doc=w.document;
    doc.title=session.device.name+' · AMT Studio';
    for(const style of document.querySelectorAll('style,link[rel=stylesheet]')){
      const copy=style.cloneNode(true);
      if(style.href)copy.href=style.href;
      doc.head.append(copy);
    }
    doc.body.className='kvm-window';
    doc.body.append(host);
    child.current=w;setAway(true);
    w.addEventListener('pagehide',dock,{once:true});
  }
  const label=away?t('Ins Hauptfenster holen'):t('In eigenem Fenster öffnen');
  const windowButton=<button aria-label={label} title={label} onClick={away?dock:pop}>
    {away?<PanelTopClose size={16}/>:<ExternalLink size={16}/>}
  </button>;
  return <><div className="portal-anchor" ref={anchor}/>
    {away&&<div className="screen-placeholder"><ExternalLink/><strong>{session.device.name}</strong>
      <button className="button" onClick={()=>child.current?.focus()}>{t('Fenster anzeigen')}</button>
      <button className="button" onClick={dock}>{label}</button></div>}
    {blocked&&<div role="alert">{t('Erlaube Pop-ups für AMT Studio.')}</div>}
    {createPortal(<Panel session={session} active={active||away} overview={!away&&overview} away={away} windowButton={windowButton} onClose={onClose}/>,host)}
  </>;
}
