const {randomUUID}=require('node:crypto');

function validateRack({height,slots},allowedIds){
  if(!Number.isInteger(height)||height<1||height>48||!Array.isArray(slots)||slots.length>height)
    throw new Error('Ungültige Rack-Größe.');
  const devices=new Set(),occupied=new Set();
  const checked=slots.map(slot=>{
    const {id,unit,size}=slot||{};
    if(typeof id!=='string'||!allowedIds.has(id)||devices.has(id))
      throw new Error('Geräteauswahl im Rack prüfen.');
    if(!Number.isInteger(unit)||!Number.isInteger(size)||unit<1||size<1||size>8||unit+size-1>height)
      throw new Error('Das Gerät passt nicht ins Rack.');
    devices.add(id);
    for(let i=unit;i<unit+size;i++){
      if(occupied.has(i))throw new Error('Höheneinheiten schon belegt.');
      occupied.add(i);
    }
    return {id,unit,size};
  });
  return {height,slots:checked};
}

function saveRack(groups,{groupId,revision,height,slots}){
  const group=groups.get(groupId);
  if((group.rack?.revision??null)!==revision)
    throw new Error('Das Rack wurde geändert. Bitte neu laden.');
  const allowed=new Set(groups.store.devices.filter(d=>d.groupId===groupId).map(d=>d.id));
  const rack={...validateRack({height,slots},allowed),revision:randomUUID()};
  const previous=group.rack;
  group.rack=rack;
  try{groups.persist()}catch(error){group.rack=previous;throw error}
  return rack;
}

module.exports={validateRack,saveRack};
