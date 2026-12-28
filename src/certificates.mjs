const normalize=s=>String(s||'').replaceAll(':','').toLowerCase();
export function certificateStatus(device,now=Date.now()){
  if(device.kind==='jetkvm'&&device.jetProtocol==='http')return 'none';
  if(!device.fingerprint)return 'untrusted';
  const cert=device.certificate;
  if(cert?.fingerprint&&normalize(cert.fingerprint)!==normalize(device.fingerprint))return 'changed';
  const start=Date.parse(cert?.validFrom),end=Date.parse(cert?.validTo);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return 'unknown';
  if(now<start)return 'future';
  if(now>=end)return 'expired';
  return end-now<=30*86400000?'soon':'valid';
}
