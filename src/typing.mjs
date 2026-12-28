import {KvmKeyboard} from './kvm-keyboard.mjs';

export const modifiers=['ControlLeft','AltLeft','ShiftLeft','MetaLeft'];
export const keys=['Enter','Tab','Escape','Backspace','Delete','Insert','Home','End','PageUp','PageDown','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','PrintScreen',
  ...Array.from({length:12},(_,i)=>'F'+(i+1)),...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>'Key'+c),...Array.from('0123456789',c=>'Digit'+c)];
export const normalizeText=text=>text.replace(/\r\n?/g,'\n');
export const chordLabel=macro=>[...macro.mods.map(m=>m.replace('Left','').replace('Control','Ctrl')),macro.code.replace(/^(Key|Digit)/,'')].join(' + ');
export function sequence(macro,layout){
  if(macro.kind==='chord'){
    if(!keys.includes(macro.code)||!Array.isArray(macro.mods)||macro.mods.length>4||
       new Set(macro.mods).size!==macro.mods.length||macro.mods.some(m=>!modifiers.includes(m)))return null;
    const letter=macro.code.startsWith('Key')?macro.code.slice(3).toLowerCase():undefined;
    return [[...macro.mods.map(code=>({code})),{code:macro.code,key:letter,chord:true}]];
  }
  if(macro.kind!=='text'||!['de','us'].includes(layout)||typeof macro.text!=='string'||!macro.text.length||macro.text.length>4096)return null;
  const check=new KvmKeyboard(()=>{}),steps=[];
  for(const key of normalizeText(macro.text)){
    const event=key==='\n'?{code:'Enter'}:key==='\t'?{code:'Tab'}:{key};
    if(!check.handle(event,true,layout))return null;
    check.handle(event,false,layout);
    steps.push([event]);
  }
  return steps;
}
export function stroke(keyboard,events,layout){
  try{for(const event of events)keyboard.handle(event,true,layout)}
  finally{for(const event of [...events].reverse())keyboard.handle(event,false,layout)}
}
