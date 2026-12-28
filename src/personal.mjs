export function personalKey(user,kind,id=''){
  return JSON.stringify(['amt-personal',user?.id||user?.username||'local',kind,id]);
}
export function readPreference(key){
  try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
}
export function writePreference(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
