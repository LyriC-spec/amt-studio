import {t,dateLocale} from './i18n.mjs';
import React from 'react';
import {Settings2,Trash2,Monitor,RefreshCw,ShieldCheck,ArrowUpRight} from 'lucide-react';
import {DeviceDiagnosis} from './device-status.jsx';
export function JetDetails({device,info,user,onEdit,onRemove,onConnect,onInspect,onTrust}){
 return <><div className="details-top"><span>JETKVM</span><div><button className="button device-edit-button" title={t("Gerät bearbeiten")} aria-label={t("Gerät bearbeiten")} disabled={device.permissions&&!device.permissions.includes('manage')} onClick={onEdit}><Settings2 size={15}/>{t("Bearbeiten")}</button><button className="icon-button" title={t("Gerät entfernen")} aria-label={t("Gerät entfernen")} onClick={onRemove}><Trash2 size={18}/></button></div></div>
 <div className="device-illustration"><div className="device-glow"/><Monitor size={80}/><span className="illustration-chip">JetKVM · HDMI + USB</span></div>
 <div className="detail-name"><h2>{device.name}</h2><span>{device.host}</span></div>
 <div className="detail-status"><span className={`badge ${info.state}`}><i/>{({online:t("Erreichbar"),cached:t("Gespeichert"),checking:t("Wird geprüft"),error:t("Prüfen")})[info.state]||t("Nicht geprüft")}</span><span>{info.checkedAt?new Date(info.checkedAt).toLocaleString(dateLocale()):t("Noch nicht geprüft")}</span></div>
 <button className="button primary wide" disabled={user?.role!=='admin'} onClick={onConnect}><Monitor size={16}/>{t("KVM öffnen")}<ArrowUpRight size={16}/></button>
 <div className="detail-actions"><button className="button" disabled={info.state==='checking'} onClick={onInspect}><RefreshCw size={16}/>{t("Prüfen")}</button></div>
 <DeviceDiagnosis info={info} device={device}/>
 <div className="detail-grid"><span>{t("Gerätetyp")}</span><strong>JetKVM</strong><span>{t("Verbindung")}</span><strong>{device.jetProtocol?.toUpperCase()} · Port {device.jetPort}</strong><span>{t("Kennwort")}</span><strong>{device.hasPassword?t("Hinterlegt"):t("Nicht hinterlegt")}</strong><span>{t("Gruppe")}</span><strong>{device.group}</strong></div>
 {device.jetProtocol==='https'&&<div className="certificate-card"><ShieldCheck size={19}/><div><strong>{device.fingerprint?t("Zertifikat gespeichert"):'TLS-Zertifikat'}</strong><span>{device.fingerprint?t("SHA-256-Fingerabdruck hinterlegt"):t("Eigene Zertifikate hier bestätigen")}</span></div><button title={t("Zertifikat prüfen")} onClick={onTrust}><ArrowUpRight size={16}/></button></div>}
 <p className="jet-detail-note">{t("Bild, Tastatur und Maus über WebRTC im LAN oder VPN. Der Browser benötigt eine direkte Verbindung zum JetKVM. Die Konsole ist Administratoren vorbehalten.")}</p>
 <p className="jet-detail-note">{t("In der Konsole findest du „Medien“ für ISO-/IMG-Dateien und „ATX“ für die angeschlossene ATX-Platine. SOL und AMT-Startoptionen gehören zu Intel-AMT-Geräten.")}</p>
 </>;
}
