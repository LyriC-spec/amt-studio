import React,{useEffect,useRef,useState} from 'react';
import {Camera,ClipboardPaste,Keyboard,Send,Square,Trash2,X,Save,Activity} from 'lucide-react';
import {t} from './i18n.mjs';
import {sequence,modifiers,keys,chordLabel,stroke,normalizeText} from './typing.mjs';
import {readPreference,writePreference} from './personal.mjs';

export function useStreamStats(status,connection){
  const counters=useRef({bytes:0,updates:0});
  const [sample,setSample]=useState(null);
  useEffect(()=>{
    setSample(null);
    if(status!=='connected')return;
    let previous={...counters.current,time:performance.now()},disposed=false,busy=false;
    const timer=setInterval(async()=>{
      if(busy)return;
      busy=true;
      try{
        let {bytes,updates}=counters.current,loss=null,rtt=null;
        if(connection){
          const stats=await connection.current?.getStats();
          if(!stats)return;
          let stream;
          stats.forEach(r=>{
            if(r.type==='inbound-rtp'&&(r.kind||r.mediaType)==='video')stream=r;
            if(r.type==='candidate-pair'&&r.state==='succeeded'&&r.nominated&&r.currentRoundTripTime!=null)rtt=Math.round(1000*r.currentRoundTripTime);
          });
          if(!stream)return;
          bytes=stream.bytesReceived;updates=stream.framesDecoded||0;loss=stream.packetsLost;
        }
        const time=performance.now(),seconds=(time-previous.time)/1000;
        if(!disposed&&(!connection||previous.jet))setSample({rate:Math.max(0,bytes-previous.bytes)/1024/seconds,
          hz:Math.max(0,updates-previous.updates)/seconds,loss,rtt});
        previous={bytes,updates,time,jet:!!connection};
      }catch{if(!disposed)setSample(null)}finally{busy=false}
    },1000);
    return()=>{disposed=true;clearInterval(timer)};
  },[status,connection]);
  return {counters,sample};
}

export function ConsoleTools({session,active,away,overview,keyboard,layout,enabled,screen,status,sample,release}){
  const [open,setOpen]=useState(false),[name,setName]=useState(''),[error,setError]=useState('');
  const [macro,edit]=useState({kind:'text',text:'',mods:[],code:'F1'});
  const [confirm,review]=useState(false),[progress,setProgress]=useState(0);
  const [saved,setSaved]=useState([]);
  const timer=useRef();
  const jet=session.protocol==='jetkvm';
  const canSend=enabled&&status==='connected'&&active&&!overview;
  function cancel(){clearTimeout(timer.current);setProgress(0);review(false)}
  function reset(){cancel();setOpen(false);setError('');edit({kind:'text',text:'',mods:[],code:'F1'});setName('')}
  useEffect(()=>{reset()},[active,overview,away,status]);
  useEffect(()=>{
    cancel();
    const win=screen.current?.ownerDocument.defaultView||window;
    win.addEventListener('blur',cancel);
    return()=>{clearTimeout(timer.current);win.removeEventListener('blur',cancel)};
  },[canSend,layout,away,open]);
  function toggle(){
    if(open){reset();return}
    const saved=readPreference(session.macroKey);
    setSaved(Array.isArray(saved)?saved.filter(m=>m&&typeof m.name==='string'&&typeof m.text==='string'&&Array.isArray(m.mods)&&m.mods.every(x=>modifiers.includes(x))&&keys.includes(m.code)):[]);
    setOpen(true);
  }
  function change(values){edit({...macro,...values});review(false);setError('')}
  function store(items){
    if(!writePreference(session.macroKey,items)){setError(t('Browser konnte die Auswahl nicht speichern.'));return}
    setSaved(items);setError('');
  }
  function prepare(){
    if(!sequence(macro,layout)){setError(t('Belegung oder Zeichen nicht unterstützt. Wähle Deutsch oder US und prüfe den Text.'));return false}
    setError('');return true;
  }
  function start(){
    if(!canSend||!confirm||!prepare())return;
    const steps=sequence(macro,layout);
    release();
    let index=0;
    function next(){
      if(!keyboard.current||!screen.current?.isConnected){cancel();return}
      stroke(keyboard.current,steps[index++],layout);
      if(index===steps.length){reset();return}
      setProgress(index);timer.current=setTimeout(next,42);
    }
    next();
  }
  function capture(){
    const el=screen.current;
    const canvas=el.ownerDocument.createElement('canvas');
    canvas.width=jet?el.videoWidth:el.width;canvas.height=jet?el.videoHeight:el.height;
    if(!canvas.width||!canvas.height||status!=='connected'){setError(t('Noch kein Bildsignal'));return}
    try{
      canvas.getContext('2d').drawImage(el,0,0);
      canvas.toBlob(blob=>{
        if(!blob){setError(t('PNG konnte nicht erstellt werden.'));return}
        const link=el.ownerDocument.createElement('a');
        link.download=session.device.name.replace(/[^\w.-]/g,'_')+'-'+new Date().toISOString().replaceAll(':','-')+'.png';
        link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      },'image/png');
    }catch{setError(t('PNG konnte nicht erstellt werden.'))}
  }
  const text=macro.kind==='text';
  if(overview)return null;
  return <>
    <button className="console-extra" title={t('KVM-Werkzeuge')} aria-label={t('KVM-Werkzeuge')} aria-expanded={open} onClick={toggle}><Keyboard size={16}/></button>
    <button aria-label={t('Bild als PNG speichern')} title={t('Bild als PNG speichern')} disabled={status!=='connected'} onClick={capture}><Camera size={16}/></button>
    {open&&<section className="console-drawer" aria-label={t('Text und Makros')}>
      <header><Activity size={15}/><strong>{status==='connected'?t('Verbunden'):t('Getrennt')}</strong>
        {sample&&<span>{sample.rate.toFixed(1)} KiB/s · {sample.hz.toFixed(1)} {jet?'FPS':t('Bildupdates/s')}
        {sample.rtt!=null&&' · '+sample.rtt+' ms RTT'}{sample.loss!=null&&' · '+t('Paketverluste')+' '+sample.loss}</span>}
        <button aria-label={t('Schließen')} onClick={reset}><X size={15}/></button></header>
      {!canSend?<p>{t('Nur ansehen. Zum Senden zuerst Tastatur und Maus aktivieren.')}</p>:
        <><div className="macro-row">
          <button disabled={!!progress} aria-pressed={text} onClick={()=>change({kind:'text'})}>{t('Text einfügen')}</button>
          <button disabled={!!progress} aria-pressed={!text} onClick={()=>change({kind:'chord'})}>{t('Tastenkombination')}</button>
          {text&&<button disabled={!!progress} onClick={async()=>{
            try{const value=await screen.current.ownerDocument.defaultView.navigator.clipboard.readText();
              if(value.length>4096)throw Error();change({text:value})}
            catch{setError(t('Bitte direkt ins Textfeld einfügen. Maximal 4096 Zeichen.'))}
          }}><ClipboardPaste size={14}/>{t('Zwischenablage lesen')}</button>}
          {saved.length>0&&<select aria-label={t('Gespeicherte Makros')} disabled={!!progress} value="" onChange={e=>{
            const item=saved[Number(e.target.value)];change(item);setName(item.name);
          }}><option disabled value="">{t('Gespeicherte Makros')}</option>{saved.map((m,i)=><option value={i} key={m.name}>{m.name}</option>)}</select>}
        </div>
        {text?<textarea maxLength={4096} autoComplete="off" spellCheck={false} aria-label={t('Textvorschau')} value={macro.text} readOnly={!!progress} onChange={e=>change({text:e.target.value})}/>:
        <div className="macro-row">{modifiers.map(code=><button key={code} disabled={!!progress} aria-pressed={macro.mods.includes(code)} onClick={()=>change({mods:macro.mods.includes(code)?macro.mods.filter(m=>m!==code):[...macro.mods,code]})}>{code.replace('Left','').replace('Control','Ctrl')}</button>)}
          <select aria-label={t('Taste')} disabled={!!progress} value={macro.code} onChange={e=>change({code:e.target.value})}>{keys.map(k=><option key={k} value={k}>{k.replace(/^(Key|Digit)/,'')}</option>)}</select></div>}
        {confirm?<div className="macro-row warning">
          <span>{session.device.name} · {session.device.host} · {layout.toUpperCase()} · {text?t`${macro.text.length} Zeichen, ${normalizeText(macro.text).split('\n').length-1} × Enter`:chordLabel(macro)}</span>
          {text&&/[\n\r\t]/.test(macro.text)&&<strong>{t('Enter oder Tab kann Aktionen auslösen.')}</strong>}
          {progress?<button onClick={cancel}><Square size={13}/>{t('Abbrechen')} · {progress}</button>:<>
            <button onClick={cancel}>{t('Abbrechen')}</button><button onClick={start}><Send size={14}/>{t('Jetzt senden')}</button></>}
        </div>:<><div className="macro-row">
          <input placeholder={t('Makroname')} aria-label={t('Makroname')} value={name} maxLength={40} onChange={e=>setName(e.target.value)}/>
          {saved.some(m=>m.name===name.trim())?<button onClick={()=>store(saved.filter(m=>m.name!==name.trim()))}><Trash2 size={14}/>{t('Makro löschen')}</button>:
          <button disabled={!name.trim()||saved.length>=32} onClick={()=>{if(prepare())store([...saved,{...macro,name:name.trim()}])}}><Save size={14}/>{t('Makro speichern')}</button>}
          <button className="send-preview" onClick={()=>{if(prepare())review(true)}}>{t('Senden prüfen')}</button>
        </div><small>{t('Makros bleiben unverschlüsselt in diesem Browser. Keine Kennwörter speichern. Die Belegung muss zum Ziel passen.')}</small></>}
        </>}
    </section>}
    {error&&<span role="alert" className="macro-error">{error}</span>}
  </>;
}
