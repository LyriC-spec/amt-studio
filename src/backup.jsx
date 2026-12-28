import React,{useState} from 'react';
import {Archive,Download,Upload} from 'lucide-react';
import {transferArchive} from './browser-client.js';
import {message,t} from './i18n.mjs';

export function BackupSettings(){
  const [restore,mode]=useState(false),[busy,start]=useState(false),[notice,show]=useState(''),[error,fail]=useState('');
  async function submit(e){
    e.preventDefault();
    const form=e.currentTarget,fields=new FormData(form);
    const file=restore?fields.get('file'):null;
    const password=fields.get('password'),passphrase=fields.get('passphrase'),confirm=fields.get('confirm');
    show('');fail('');
    if(!restore&&passphrase!==fields.get('repeat')){fail(t('Die Kennwörter stimmen nicht überein.'));return}
    if(restore&&(!file?.size||confirm!=='RESTORE')){fail(t('Bestätigung fehlt.'));return}
    start(true);
    try{
      const name='amt-studio-'+new Date().toISOString().slice(0,10)+'.amtbackup';
      const handle=!restore&&window.showSaveFilePicker?await window.showSaveFilePicker({suggestedName:name}):null;
      await transferArchive({file,password,passphrase,confirm,handle,name});
      form.reset();
      if(restore)location.reload();
      else show(t('Sicherung übertragen. Bewahre Datei und Kennwort getrennt auf.'));
    }catch(err){if(err.name!=='AbortError')fail(message(err.message))}
    finally{start(false)}
  }
  return <section className="settings-card backup-card"><details>
    <summary><Archive size={18}/>{t('Verschlüsselte Teamsicherung')}</summary>
    <p>{t('Enthält Geräte, Tresor, Konten, Gruppen, Racks, Protokolle und alle Medien. Sichere TLS, Compose und Browser-Einstellungen separat. Schließe vorher alle Konsolen und Medien.')}</p>
    <div className="macro-row">{[false,true].map(value=><button key={String(value)} className="button" aria-pressed={restore===value} disabled={busy}
      onClick={()=>{mode(value);show('');fail('')}}>{value?t('Wiederherstellen'):t('Sichern')}</button>)}</div>
    <form key={String(restore)} onSubmit={submit} autoComplete="off">
      {restore&&<><label>{t('Sicherungsdatei')}<input type="file" name="file" accept=".amtbackup" required/></label>
        <p className="warning">{t('Ersetzt die gesamten Teamdaten und meldet alle ab. Nutze nur eigene Sicherungen. Sichere zuerst den aktuellen Stand. Danach gelten die Konten aus der Sicherung.')}</p></>}
      <label>{t('Aktuelles Administratorkennwort')}<input type="password" autoComplete="current-password" name="password" required maxLength={256}/></label>
      <label>{t('Sicherungskennwort (12–256 Zeichen)')}<input type="password" autoComplete="new-password" name="passphrase" required minLength={12} maxLength={256}/></label>
      {restore?<label>{t('Zur Bestätigung RESTORE eingeben')}<input name="confirm" pattern="RESTORE" required/></label>:
        <label>{t('Sicherungskennwort wiederholen')}<input type="password" autoComplete="new-password" name="repeat" required/></label>}
      <button className="button primary" disabled={busy}>{restore?<Upload size={15}/>:<Download size={15}/>}{busy?t('Übertragung läuft …'):restore?t('Teamdaten ersetzen'):t('Sicherung herunterladen')}</button>
    </form>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
  </details></section>;
}
