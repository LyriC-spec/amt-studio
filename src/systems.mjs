// A system can have several endpoints. Only an explicit system ID links them,
// never a shared name or address. Input is already filtered by team grants.
export function systemsFor(devices){
  const systems=new Map();
  for(const d of devices){
    const id=d.systemId?'system:'+d.systemId:'endpoint:'+d.id;
    if(!systems.has(id))systems.set(id,{id,name:d.name,endpoints:[]});
    systems.get(id).endpoints.push({device:d,protocol:d.kind==='jetkvm'?'jetkvm':'amt'});
  }
  return [...systems.values()];
}
export function findEndpoints(systems,query){
  const parts=query.trim().toLowerCase().split(/\s+/);
  return systems.flatMap(system=>system.endpoints.filter(({device:d,protocol})=>{
    const value=[system.name,d.name,d.host,d.group,protocol].join(' ').toLowerCase();
    return parts.every(word=>value.includes(word));
  }));
}
