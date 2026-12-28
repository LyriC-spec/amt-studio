import './browser-client.js';
import {AppearanceProvider,AppearancePanel,AppearanceButton,useAppearance} from './appearance.jsx';
import {PreferencesProvider,ConnectionSettings,DisplaySettings,usePreferences} from './preferences.jsx';
import {BrowserGate,BrowserAccount,ConfirmationHost} from './web-shell.jsx';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowDownLeft, ArrowUpRight, Check, ChevronDown, ChevronRight, CircleHelp, Command, Cpu, Ellipsis, Folder, Globe2, HardDrive, Keyboard, LayoutGrid, LockKeyhole, Maximize2, Monitor, Moon, MousePointer2, Plus, Power, RefreshCw, Search, Server, Settings2, ShieldCheck, Sun, TerminalSquare, Trash2, Unplug, X } from 'lucide-react';
import {SessionGrid,ViewMode} from './session-grid.jsx';
import {Dashboard,StarButton,DeviceNote} from './fleet.jsx';
import {personalKey,readPreference,writePreference} from './personal.mjs';
import {RecoverySetting} from './recovery.jsx';
import {JetDetails} from './jetkvm-details.jsx';
import {DeviceForm} from './device-form.jsx';
import {DeviceDiagnosis,DeviceSessions,UpdateSettings} from './device-status.jsx';
import {LanguageSettings,useLanguage} from './language.jsx';
import {dateLocale,message,t} from './i18n.mjs';
import { version } from '../package.json';
import {WorkspacePage,api} from './workspace.jsx';
import {Disc3,Users} from 'lucide-react';
import './style.css';
import './readability.css';
import './designs.css';
import './layouts.css';
import './scale.css';
import './kvm-toolbar.css';
import './studio.css';
import './views.css';
import './comfort.css';
import {QuickAccess,useQuickAccess,CertificateNotice} from './quick.jsx';
import {BackupSettings} from './backup.jsx';
import {FleetViews,CompactList} from './fleet-views.jsx';
import {RackView} from './rack.jsx';

const desktop = Boolean(window.amt);
const browser=Boolean(window.amt?.browser);
const previewDevices = [
  { id: 'preview-1', name: 'MS-02 Ultra', host: '192.0.2.5', username: 'admin', group: 'Homelab', legacyConnect: true, hasPassword: true },
  { id: 'preview-2', name: 'Compute 02', host: '192.0.2.6', username: 'admin', group: 'Homelab', legacyConnect: true, hasPassword: true },
  { id: 'preview-3', name: 'Compute 03', host: '192.0.2.7', username: 'admin', group: 'Homelab', legacyConnect: true, hasPassword: true },
];
const previewInfo = { hostName: 'Designvorschau', firmware: '16.1.25', powerState: '2', kvm: { EnabledByMEBx: 'true', OptInPolicy: 'false' }, checkedAt: new Date().toISOString() };
const prettyTime = value => value ? new Date(value).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit' }) : t("Noch nicht geprüft");
const prettySnapshot = value => value ? new Date(value).toLocaleString(dateLocale(), {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : t("Noch nicht geprüft");
const Button = ({ children, icon: Icon, variant = '', className = '', ...props }) => <button className={`button ${variant} ${className}`} {...props}>{Icon && <Icon size={16} />}{children}</button>;
const IconButton = ({ icon: Icon, title, ...props }) => <button className="icon-button" title={title} aria-label={title} {...props}><Icon size={18} /></button>;
const ClockSnapshot=()=> <RefreshCw size={15} aria-hidden="true"/>;
function Badge({ state }) { const labels = { online: t("Erreichbar"), cached:t("Gespeichert"), error: t("Prüfen"), checking: t("Wird geprüft"), unknown: t("Nicht geprüft") }; return <span className={`badge ${state}`}><i />{labels[state]}</span>; }

function DeviceEntry({device,index,selected,info,design,onSelect,onConnect,favorite,toggle}){
  return <div role="button" tabIndex={0} aria-label={t`${device.name}, ${device.host}, Details anzeigen`} onKeyDown={e=>{if(e.target===e.currentTarget&&['Enter',' '].includes(e.key)){e.preventDefault();onSelect()}}} data-device={device.id} className={`device-row ${selected?'selected':''}`} onClick={onSelect}>
    {design==='orbit'&&<span className="device-index" aria-hidden="true">{String(index+1).padStart(2,'0')}</span>}
    <div className={`device-icon icon-${index%3}`}><Server size={22}/></div>
    <div className="device-name"><strong><StarButton favorite={favorite} toggle={toggle} device={device}/>{device.name}</strong><span>{device.host}<i/>{device.group}</span></div>
    <Badge state={info?.state||'unknown'}/>
    {design==='luma'&&<div className="device-card-facts"><span><ShieldCheck size={13}/>{device.kind==='jetkvm'?device.jetProtocol==='https'?'HTTPS':t("Lokales HTTP"):device.fingerprint?t("Zertifikat bestätigt"):t("Zertifikat offen")}</span><span><Cpu size={13}/>{device.kind==='jetkvm'?'JetKVM':info?.firmware?`AMT ${info.firmware}`:'Intel AMT'}</span></div>}
    {design==='orbit'&&<span className="device-pin-state"><ShieldCheck size={13}/>{device.kind==='jetkvm'?'JETKVM':device.fingerprint?'PIN OK':t("PIN OFFEN")}</span>}
    <button className="connect-small" onClick={e=>{e.stopPropagation();onConnect()}} aria-label={t`KVM mit ${device.name} verbinden`}><Monitor size={15}/>{design==='luma'?t("Konsole öffnen"):'KVM'}<ArrowUpRight size={15}/></button>
  </div>
}

function App() {
  useLanguage();
  const {mode:theme,setMode:setTheme,design}=useAppearance();
  const {refreshSeconds}=usePreferences();
  const refreshInterval=useRef(refreshSeconds*1000),reschedulePolling=useRef(null);
  const [devices, setDevices] = useState(desktop ? [] : previewDevices);
  const [selected, setSelected] = useState(null);
  const [info, setInfo] = useState(desktop ? {} : Object.fromEntries(previewDevices.map(d => [d.id, { state: 'online', ...previewInfo }])));
  const [page, setPage] = useState('devices');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const searchInput = useRef(null);
  const [form, setForm] = useState(null);
  const [toast, setToast] = useState(null);
  const [activity, setActivity] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const hasSessions = sessions.length > 0;
  useEffect(()=>{
    if(!sessions.some(s=>s.id===activeSession))setActiveSession(sessions[0]?.id||null);
    if(!sessions.some(s=>s.protocol!=='sol'))setViewCount(1);
  },[sessions,activeSession,hasSessions]);
  useLayoutEffect(() => {
    // Luma's sticky navigation can cover the heading at the previous scroll position.
    if (design === 'luma' && page === 'sessions') window.scrollTo(0, 0);
  }, [design, page, hasSessions]);
  const [encryptionAvailable, setEncryptionAvailable] = useState(false);
  const [checkingAll, setCheckingAll] = useState(false);
  const alive = useRef(false), checkingBatch = useRef(false), inspections = useRef(new Map());
  const deviceVersions=useRef(new Map());
  const [busy, setBusy] = useState(false);
  const [groups,setGroups]=useState([]),[user,setUser]=useState(null),[workspace,setWorkspace]=useState({mode:browser?'team':'local',browser});
  const [viewCount,setViewCount]=useState(1);
  const quick=useQuickAccess(devices,!!form);
  const [mediaTarget,setMediaTarget]=useState(null);
  function openMedia(device,tool='media'){
    if(device.kind==='jetkvm'){
      connect(device);
      setViewCount(1);
      setSessions(old=>old.map(s=>s.device.id===device.id?{...s,openTool:{tool}}:s));
    }else{
      setMediaTarget(device.id);setPage('media');
    }
  }
  const rackKey=personalKey(user,'rack');
  const [rackChoice,setRackChoice]=useState({});
  const rackId=rackChoice.key===rackKey?rackChoice.id:readPreference(rackKey).groupId;
  function pickRack(id){
    setRackChoice({key:rackKey,id});
    writePreference(rackKey,{groupId:id});
  }
  const viewKey=personalKey(user,'fleetView');
  const [layout,setLayout]=useState({});
  const view=layout.key===viewKey?layout.value:'standard';
  useEffect(()=>{
    const value=readPreference(viewKey);
    setLayout({key:viewKey,value:['rack','compact'].includes(value)?value:'standard'});
  },[viewKey]);
  function changeView(value){
    setLayout({key:viewKey,value});
    if(!writePreference(viewKey,value))setToast(t('Browser konnte die Auswahl nicht speichern.'));
  }
  function details(d){
    setPage('devices');setSelected(d.id);setSearch('');setFilter('all');changeView('standard');
    requestAnimationFrame(()=>document.querySelector('.details')?.scrollIntoView({block:'center'}));
  }
  const favoriteKey=personalKey(user,'favorites');
  const [pins,setPins]=useState({});
  const favorites=pins.key===favoriteKey?pins.ids:[];
  useEffect(()=>{
    const ids=readPreference(favoriteKey);
    setPins({key:favoriteKey,ids:Array.isArray(ids)?ids:[]});
  },[favoriteKey]);
  function toggle(id){
    const ids=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];
    setPins({key:favoriteKey,ids});
    if(!writePreference(favoriteKey,ids))setToast(t('Browser konnte die Auswahl nicht speichern.'));
  }
  async function refreshWorkspace(){setSessions([]);setActiveSession(null);setInfo({});setSelected(null);setSearch('');setWorkspace(await api('workspaceStatus'));await refreshList()}
  useEffect(()=>window.amt?.onKvm(event=>{if(event.type==='teamDisconnected'){
    setSessions(old=>old.filter(s=>s.protocol!=='sol'));
  }}),[]);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('amt-theme', theme); }, [theme]);
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(null), 6500); return () => clearTimeout(timer); } }, [toast]);
  async function refreshList() {
    if (!desktop) return;
    const result = await window.amt.list();
    if (!alive.current) return;
    if (result.ok) { setDevices(result.data.devices);setInfo(old=>Object.fromEntries(result.data.devices.map(device=>{const existing=old[device.id],saved=device.lastInspection;return [device.id,(existing?.state==='checking'||(existing?.state==='error'||existing?.state==='online')&&existing.checkedAt===saved?.checkedAt)?existing:saved?{...saved,state:'cached'}:{state:'unknown'}]})));setGroups(result.data.groups||[]);setUser(result.data.user);if(browser)setWorkspace({mode:'team',browser:true,address:location.origin,user:result.data.user}); setEncryptionAvailable(result.data.encryptionAvailable); }
    else setToast(result.error);
    return result.ok ? result.data.devices : undefined;
  }
  useEffect(() => {
    alive.current = true;
    if (!browser) {
      void refreshList();
      return () => { alive.current = false; };
    }
    let timer, stopped = false, running = false, dueAt = Infinity;
    const schedule = () => {
      clearTimeout(timer); dueAt = Infinity;
      if (!stopped && refreshInterval.current > 0) {
        dueAt = Date.now() + refreshInterval.current;
        timer = setTimeout(() => void updateStatus(), refreshInterval.current);
      }
    };
    reschedulePolling.current = () => { if (!running) schedule(); };
    async function updateStatus(initial = false) {
      if (stopped || running || (!initial && document.hidden)) return;
      clearTimeout(timer);
      running = true;
      try {
        if (!checkingBatch.current) {
          // Reload the authorized list so newly added or removed devices are respected.
          const rows = await refreshList();
          if (!stopped && !document.hidden && rows) await checkAll(rows.filter(device => device.kind==='jetkvm' ? device.jetProtocol==='http'||device.fingerprint : device.fingerprint && device.hasPassword));
        }
      } finally {
        running = false;
        if (!stopped) schedule();
      }
    }
    const resume = () => { if (!document.hidden && Date.now() >= dueAt) void updateStatus(); };
    document.addEventListener('visibilitychange', resume);
    void updateStatus(true);
    return () => {
      stopped = true; alive.current = false; clearTimeout(timer);
      reschedulePolling.current = null;
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);
  useEffect(() => {
    refreshInterval.current = refreshSeconds * 1000;
    reschedulePolling.current?.();
  }, [refreshSeconds]);
  useEffect(() => {
    const shortcut = event => { if (page === 'devices' && view!=='rack' && !form && event.key === '/' && !['INPUT','TEXTAREA'].includes(event.target.tagName)) { event.preventDefault(); searchInput.current?.focus(); } };
    window.addEventListener('keydown', shortcut); return () => window.removeEventListener('keydown', shortcut);
  }, [page, form,view]);
  const current = devices.find(d => d.id === selected) || devices[0];
  const currentInfo = info[current?.id] || { state: 'unknown' };
  const visible = devices.filter(d => `${d.name} ${d.host} ${d.group}`.toLowerCase().includes(search.toLowerCase()) && (filter === 'all' || (filter==='favorites'&&favorites.includes(d.id)) || (filter === 'online' && info[d.id]?.state === 'online') || (filter === 'check' && info[d.id]?.state !== 'online'))).sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id)));
  const reachable = devices.filter(d => info[d.id]?.state === 'online').length;
  const log = (text, type = 'info') => setActivity(old => [{ text, type, at: new Date().toISOString(), id: crypto.randomUUID() }, ...old].slice(0, 30));
  async function inspect(device) {
    if (!desktop) { setToast(t("Designvorschau: echte Verbindungen sind in der Desktop-App verfügbar.")); return; }
    if (!alive.current) return;
    if (inspections.current.has(device.id)) return inspections.current.get(device.id);
    const pending = inspectDevice(device).finally(() => inspections.current.delete(device.id));
    inspections.current.set(device.id, pending);
    return pending;
  }
  async function inspectDevice(device) {
    const version=deviceVersions.current.get(device.id);
    setInfo(old => ({ ...old, [device.id]: { ...old[device.id], state: 'checking', error: null } }));
    let result;
    try { result = await window.amt.inspect(device.id); }
    catch (error) { result = {ok:false,error:error.message || t("Geräteprüfung fehlgeschlagen.")}; }
    if (!alive.current||deviceVersions.current.get(device.id)!==version) return;
    if (result.ok) { setInfo(old => ({ ...old, [device.id]: { ...result.data, state: 'online' } })); log(t`${device.name}: Anmeldung erfolgreich`); }
    else { setInfo(old => ({ ...old, [device.id]: { ...old[device.id], state: 'error', error: result.error, code: result.code, pinChanged:result.pinChanged } })); log(`${device.name}: ${result.error}`, 'error'); }
  }
  async function checkAll(targets = devices) {
    if (!alive.current || checkingBatch.current || !targets.length) return;
    checkingBatch.current = true; setCheckingAll(true);
    let next = 0;
    async function worker() {
      while (alive.current && next < targets.length) await inspect(targets[next++]);
    }
    try { await Promise.all([worker(), worker()]); }
    finally { checkingBatch.current = false; if (alive.current) setCheckingAll(false); }
  }
  async function trust(device) {
    if (!desktop) { setToast(t("Zertifikate werden in der Desktop-App geprüft.")); return; }
    setBusy(true); const result = await window.amt.trust(device.id); setBusy(false);
    if (!result.ok) setToast(result.error);
    else if (result.data.trusted) { setDevices(result.data.devices); log(t`${device.name}: Zertifikat bestätigt`); await inspect(device); }
  }
  async function power(device, action) {
    if (!desktop) { setToast(t("Designvorschau: Es wird keine Stromaktion ausgeführt.")); return; }
    setBusy(true); const result = await window.amt.power(device.id, action); setBusy(false);
    if (!result.ok) setToast(result.error);
    else if (!result.data.cancelled) { log(t`${device.name}: Stromaktion von AMT angenommen`); setToast(t("AMT hat den Befehl angenommen. Aktualisiere den Status nach einigen Sekunden.")); }
  }
  function connect(device,protocol='kvm') {
    if(device.kind==='jetkvm'){if(user?.role!=='admin'){setToast(t("Die JetKVM-Konsole ist Administratoren vorbehalten."));return}protocol='jetkvm'}
    if (!desktop) { setToast(t("Designvorschau: Starte die Desktop-App für eine echte KVM-Sitzung.")); return; }
    if(protocol==='sol')setViewCount(1);
    const existing = sessions.find(s => s.device.id === device.id && s.protocol === protocol);
    if (existing) setActiveSession(existing.id);
    else { const session = { id: crypto.randomUUID(), device, protocol, macroKey:personalKey(user,'macros'), pictureKey:personalKey(user,'picture',device.id) }; setSessions(old => [...old, session]); setActiveSession(session.id); log(t`${device.name}: ${protocol.toUpperCase()}-Verbindung wird aufgebaut`); }
    setPage('sessions');
  }
  function closeSession(id) { const rest = sessions.filter(s => s.id !== id); setSessions(rest); if (activeSession === id) setActiveSession(rest[0]?.id || null); }
  async function saveDevice(value) {
    if (!desktop) { const d = { ...value, id: value.id || crypto.randomUUID(), hasPassword: Boolean(value.password) }; delete d.password; setDevices(old => old.filter(x => x.id !== d.id).concat(d)); setForm(null); setToast(t("Gerät in der Vorschau ergänzt. Es wird keine Verbindung aufgebaut.")); return; }
    const result = await window.amt.save(value);
    if (result.ok) { if(value.id){deviceVersions.current.set(value.id,(deviceVersions.current.get(value.id)||0)+1);const remaining=sessions.filter(s=>s.device.id!==value.id);setSessions(remaining);if(!remaining.some(s=>s.id===activeSession))setActiveSession(remaining[0]?.id||null);setInfo(old=>{const next={...old};delete next[value.id];return next});} setDevices(result.data);setSelected(value.id||result.data.at(-1)?.id); await refreshList();setForm(null); setToast(t("Gerät gespeichert.")); }
    else throw new Error(result.error);
  }
  async function removeDevice(device) {
    if (!confirm(t`${device.name} aus dieser Anwendung entfernen? Das Gerät selbst wird nicht verändert.`)) return;
    if (desktop) { const result = await window.amt.remove(device.id); if (!result.ok) { setToast(result.error); return; } setDevices(result.data); }
    else setDevices(old => old.filter(d => d.id !== device.id));
    setSelected(null); log(t`${device.name}: aus der Geräteliste entfernt`);
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Command size={23} /></div><span>amt<span className="brand-light">studio</span><small>REMOTE MANAGEMENT</small></span></div>
      <div className="workspace"><span className="workspace-icon"><Server size={18} /></span><span>{workspace.mode==='team'?t("Team-Workspace"):t("Mein Workspace")}<small>{workspace.mode==='team'?workspace.user?.username:t("Lokale Verwaltung")}</small></span><LockKeyhole size={13} /></div>
      <span className="nav-label">WORKSPACE</span>
      <nav>
        <button className={page==='dashboard'?'active':''} onClick={()=>setPage('dashboard')}><Activity size={18}/>Dashboard</button>
        <button className={page === 'devices' ? 'active' : ''} onClick={() => setPage('devices')}><LayoutGrid size={18} />{t("Geräte")}<span className="nav-count">{devices.length}</span></button>
        <button className={page === 'sessions' ? 'active' : ''} onClick={() => setPage('sessions')}><Monitor size={18} />KVM & SOL{sessions.length > 0 && <span className="nav-count">{sessions.length}</span>}</button>
        {[['groups',t("Gruppen"),Folder],['media',t("Medien"),Disc3],['advanced',t("AMT-Werkzeuge"),TerminalSquare],['users',t("Benutzer"),Users],['team',t("Teamserver"),Server],['audit',t("Protokoll"),ShieldCheck]].map(([id,label,Icon])=><button key={id} className={page===id?'active':''} onClick={()=>setPage(id)}><Icon size={18}/>{label}</button>)}
        <button className={page === 'activity' ? 'active' : ''} onClick={() => setPage('activity')}><Activity size={18} />{t("Aktivität")}</button>
        <button className={page === 'settings' ? 'active' : ''} onClick={() => setPage('settings')}><Settings2 size={18} />{t("Einstellungen")}</button>
      </nav>
      <span className="nav-label groups-label">{t("GERÄTEGRUPPEN")}</span>
      {[...new Set(devices.map(d => d.group))].map(group => <button className="group-link" key={group} onClick={() => { setPage('devices');
        if(view==='rack')pickRack(groups.find(g=>g.name===group)?.id);
        else{setFilter('all');setSearch(group)} }}><Folder size={15} />{group}<span>{devices.filter(d => d.group === group).length}</span></button>)}
      <div className="sidebar-bottom"><div className="local-note"><div className="local-dot" /><div>{workspace.mode==='team'?t("Teamserver"):t("Lokaler Workspace")}<small>{workspace.mode==='team'?t("Gemeinsame Verwaltung"):t("Ohne Cloud-Konto")}</small></div><ShieldCheck size={17} /></div><div className="sidebar-footer"><span>AMT Studio <b>{version}</b></span><AppearanceButton/><IconButton icon={theme === 'dark' ? Sun : Moon} title={theme === 'dark' ? t("Hellen Modus aktivieren") : t("Dunklen Modus aktivieren")} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} /></div></div>
    </aside>
    <main>
      <header className="topbar"><div className="breadcrumb">Workspace <ChevronRight size={14} /><span>{{ dashboard:'Dashboard', devices: t("Geräteübersicht"), sessions: 'KVM & SOL', activity: t("Aktivität"), settings: t("Einstellungen"),groups:t("Gruppen"),media:t("Medien"),advanced:t("AMT-Werkzeuge"),users:t("Benutzer"),team:t("Teamserver"),audit:t("Protokoll") }[page]}</span></div><div className="topbar-right"><button className="quick-launch" title={t('Schnellzugriff')} aria-label={t('Schnellzugriff')} onClick={()=>quick.open({})}><Search size={16}/><kbd>Ctrl K</kbd></button><IconButton icon={RefreshCw} title={t("Workspace aktualisieren")} onClick={refreshList}/>{!desktop && <span className="preview-label">{t("DESIGNVORSCHAU")}</span>}<span className="transport-label"><LockKeyhole size={13} />AMT & JetKVM</span><button className="avatar" onClick={() => setPage('settings')} title={user?.username||"Workspace"}>{(user?.username||"AS").slice(0,2).toUpperCase()}</button></div></header>
      {page==='team'&&browser&&<div className="page-content"><div className="page-heading"><div><div className="eyebrow">{t("GEMEINSAM VERBUNDEN")}</div><h1>{t("Ein Ort für dein Team.")}</h1><p>{t("Dein AMT-Workspace läuft vollständig auf deinem eigenen Server.")}</p></div></div><BrowserAccount user={user}/></div>}
      {['groups','media','advanced','users','team','audit'].includes(page)&&!(page==='team'&&browser)&&<WorkspacePage initialDevice={mediaTarget} key={page} page={page} devices={['advanced','media'].includes(page)?devices.filter(d=>d.kind!=='jetkvm'):devices} groups={groups} user={user} workspace={workspace} onRefresh={refreshList} onWorkspace={refreshWorkspace} onNotice={setToast} onOpenSol={device=>connect(device,'sol')}/>}
      {page==='dashboard'&&<Dashboard devices={devices} info={info} favorites={favorites} toggle={toggle} sessions={sessions} user={user}
        check={()=>void checkAll()} busy={checkingAll} connect={connect} open={(d,group)=>{if(d||view==='rack')changeView('standard');setSelected(d?.id||null);setFilter('all');setSearch(group||'');setPage('devices')}}/>}
      {page === 'devices' && <div className="page-content fleet-page" data-view={view}>
        <div className="page-heading"><div><div className="eyebrow">{design==='orbit'?t("SYSTEMÜBERSICHT / REMOTE KVM"):design==='luma'?t("DEIN TEAM. DEINE SYSTEME."):t("DEINE INFRASTRUKTUR. DEINE KONTROLLE.")}</div><h1>{view==='rack'?t('Virtuelles Rack'):view==='compact'?t('Kompaktansicht'):design==='orbit'?t("Systeme & Verbindungen."):design==='luma'?t("Raum für deine Systeme."):t("Alles im Blick.")}</h1><p>{view!=='standard'?t`${reachable} von ${devices.length} Geräten erreichbar`:t("Deine Geräte verwalten. Auch wenn das Betriebssystem nicht läuft.")}</p></div><Button icon={Plus} variant="primary" onClick={() => setForm({})}>{t("Gerät hinzufügen")}</Button></div>
        <FleetViews view={view} change={changeView}/>
        <CertificateNotice {...{devices,info,details}}/>
        {view==='standard'&&<div className="metrics"><div className="metric"><span>{t("Verwaltete Geräte")}<Server size={18} /></span><strong>{String(devices.length).padStart(2, '0')}</strong><small>{t("In deinem Workspace")}</small></div><div className="metric"><span>{t("Erreichbar")}<Activity size={18} /></span><strong>{String(reachable).padStart(2, '0')}<i className="metric-dot" /></strong><small>{desktop ? t("Durch Anmeldung geprüft") : t("Beispielstatus · Vorschau")}</small></div><div className="metric"><span>KVM & SOL<Monitor size={18} /></span><strong>{String(sessions.length).padStart(2, '0')}</strong><small>{sessions.length ? t("Geöffnete Sitzungstabs") : t("Bereit, wenn du es bist")}</small></div><div className="metric subtle-metric"><span>{t("Verbindungsweg")}<ShieldCheck size={18} /></span><strong className="tls-value">TLS <span>1.2+</span></strong><small>{t("Direkt im Netzwerk oder VPN")}</small></div></div>
        }
        {view==='rack'?<RackView {...{groups,devices,user,info,connect,details,rackId,pickRack}} refresh={refreshList}
          onUpdate={(id,rack)=>setGroups(old=>old.map(g=>g.id===id?{...g,rack}:g))}/>:
        <div className="devices-layout"><section className="device-section"><div className="section-toolbar"><div className="tabs">{[['all', t('Alle Geräte')], ['favorites',t('Favoriten')], ['online', t('Erreichbar')], ['check', t('Zu prüfen')]].map(([f,label]) => <button className={filter === f ? 'selected' : ''} key={f} onClick={() => setFilter(f)}>{label}{f === 'all' && <span>{devices.length}</span>}</button>)}</div><IconButton icon={RefreshCw} title={t("Alle Geräte prüfen")} onClick={() => void checkAll()} disabled={checkingAll || !devices.length} /></div>
          <div className="search-row"><Search size={17} /><input ref={searchInput} aria-label={t("Geräte suchen")} placeholder={t("Name, IP-Adresse oder Gruppe suchen …")} value={search} onChange={e => setSearch(e.target.value)} /><kbd>/</kbd></div>
          {view==='compact'?<CompactList devices={visible} {...{info,favorites,toggle,details,connect,user,Badge}}/>:<>
          <div className="list-head"><span>{t("GERÄT")}</span><span>STATUS</span><span>{t("VERBINDUNG")}</span></div>
          <div className="device-list">{visible.map((device,index)=><DeviceEntry key={device.id} device={device} index={index} selected={current?.id===device.id} info={info[device.id]} design={design} favorite={favorites.includes(device.id)} toggle={toggle} onSelect={()=>setSelected(device.id)} onConnect={()=>connect(device)}/>)}</div>
          </>}
          {!visible.length && <div className="empty-list"><Server size={30} /><h3>{devices.length ? t("Kein passendes Gerät") : t("Dein erstes Gerät wartet.")}</h3><p>{devices.length ? t("Passe die Suche oder den Filter an.") : t("Füge ein Intel-AMT-Gerät oder JetKVM hinzu, um loszulegen.")}</p>{!devices.length && <Button icon={Plus} onClick={() => setForm({})}>{t("Gerät hinzufügen")}</Button>}</div>}
          <div className="list-footer"><span>{t`${visible.length} von ${devices.length} Geräten`}</span><span><span className="tiny-dot" />{checkingAll ? t("Geräte werden geprüft …") : browser ? refreshSeconds ? t`Automatisch alle ${refreshSeconds} Sekunden` : t("Automatik aus · Prüfung bei Anmeldung") : t("Status wird auf Anfrage geprüft")}</span></div>
          {view==='standard'&&<>
          <div className="workflow-note"><div className="note-symbol"><Monitor size={24} /></div><div><h3>{t("Der direkte Weg zu deinem System.")}</h3><p>{t("Bildschirm, Tastatur und Maus über Intel AMT oder JetKVM. Keine Installation auf dem Zielgerät nötig.")}</p></div><ArrowUpRight size={24} /></div>
          <section className="activity-preview"><div className="section-title"><h2>{t("Letzte Aktivität")}</h2><button onClick={() => setPage('activity')}>{t("Alle anzeigen ")}<ChevronRight size={14} /></button></div>{activity.length ? activity.slice(0, 3).map(a => <div className="activity-line" key={a.id}><span className={`event-icon ${a.type}`}>{a.type === 'error' ? <CircleHelp size={14} /> : <Check size={14} />}</span><span>{message(a.text)}</span><time>{prettyTime(a.at)}</time></div>) : <div className="activity-empty"><Activity size={17} /><span>{t("Hier erscheinen deine Verbindungs- und Verwaltungsaktionen.")}</span></div>}</section>
          </>}
        </section>
        {view==='standard'&&<aside className="details">{current?.kind==='jetkvm'?<JetDetails device={current} info={currentInfo} user={user} onEdit={()=>setForm(current)} onRemove={()=>removeDevice(current)} onConnect={()=>connect(current)} onInspect={()=>inspect(current)} onTrust={()=>trust(current)}/>:current ? <><div className="details-top"><span>{t("GERÄTEDETAILS")}</span><div><Button icon={Settings2} className="device-edit-button" aria-label={t("Gerät bearbeiten")} disabled={current.permissions&&!current.permissions.includes('manage')} onClick={() => setForm(current)}>{t("Bearbeiten")}</Button><IconButton icon={Trash2} title={t("Gerät entfernen")} onClick={() => removeDevice(current)} /></div></div><div className="device-illustration"><div className="device-glow" /><div className="tower"><div className="tower-side" /><div className="tower-front"><div className="tower-slots" /><div className="tower-line" /><span>AMT</span><div className="tower-ports"><i /><i /><b /></div></div></div><span className="illustration-chip"><Cpu size={12} />vPro / AMT</span></div><div className="detail-name"><h2>{current.name}</h2><span>{current.host}</span></div><div className="detail-status"><Badge state={currentInfo.state} /><span>{prettySnapshot(currentInfo.checkedAt)}</span></div><Button icon={Monitor} variant="primary wide" onClick={() => connect(current)}>{t("KVM öffnen")}<ArrowUpRight size={16} /></Button><Button icon={TerminalSquare} className="wide sol-open" disabled={current.permissions&&!current.permissions.includes('sol')} onClick={()=>connect(current,'sol')}>{t("SOL-Konsole öffnen")}</Button><div className="detail-actions"><Button icon={RefreshCw} onClick={() => inspect(current)} disabled={currentInfo.state === 'checking'}>{t("Prüfen")}</Button><Button icon={Power} onClick={() => power(current, 'on')} disabled={busy}>{t("Einschalten")}</Button></div>
          <DeviceDiagnosis info={currentInfo} device={current}/>
          {currentInfo.checkedAt&&currentInfo.state!=='online'&&<div className="snapshot-note"><ClockSnapshot/><span>{t("Gespeicherter Stand vom ")}{prettySnapshot(currentInfo.checkedAt)}. {currentInfo.state==='checking'?t("Wird gerade aktualisiert …"):t("Mit „Prüfen“ aktualisieren.")}</span></div>}
          <div className="detail-grid"><span>Hostname</span><strong>{(desktop ? currentInfo.hostName : t(currentInfo.hostName || "")) || t("Noch nicht ermittelt")}</strong><span>Firmware</span><strong>{currentInfo.firmware ? `Intel AMT ${currentInfo.firmware}` : t("Noch nicht ermittelt")}</strong><span>{t("Betriebszustand")}</span><strong>{currentInfo.powerState === '2' ? t("Eingeschaltet") : currentInfo.powerState === '8' ? t("Ausgeschaltet") : t("Unbekannt")}</strong><span>{t("KVM im MEBx")}</span><strong className={currentInfo.kvm?.EnabledByMEBx === 'true' ? 'positive' : ''}>{currentInfo.kvm?.EnabledByMEBx === 'true' ? t("Aktiviert") : currentInfo.kvm?.EnabledByMEBx === 'false' ? t("Deaktiviert") : t("Noch nicht ermittelt")}</strong><span>{t("Benutzer")}</span><strong>{current.username}</strong></div>
          <div className="certificate-card"><ShieldCheck size={19} /><div><strong>{current.fingerprint ? t("Zertifikat gespeichert") : t("Zertifikat prüfen")}</strong><span>{current.fingerprint ? t("SHA-256-Fingerabdruck hinterlegt") : t("Identität vor der Verbindung bestätigen")}</span></div><button onClick={() => trust(current)} disabled={busy} title={t("Zertifikat prüfen")}><ChevronRight size={18} /></button></div><div className="power-actions"><button onClick={() => power(current, 'restart')} disabled={busy}>{t("Neu starten")}</button><span>·</span><button onClick={() => power(current, 'off')} disabled={busy}>{t("Ausschalten")}</button></div></> : <div className="detail-placeholder"><Monitor size={36} /><p>{t("Deine Gerätedetails erscheinen hier.")}</p></div>}{current&&<CertificateNotice single devices={[current]} info={info}/>}{current&&<DeviceNote key={current.id} device={current} onSaved={note=>setDevices(old=>old.map(d=>d.id===current.id?{...d,note}:d))}/>}{desktop&&current&&(current.kind!=='jetkvm'||user?.role==='admin')&&<DeviceSessions key={current.id} device={current}/>}</aside>}</div>}
      </div>}
      <div className="session-page" style={{ display: page === 'sessions' ? 'flex' : 'none' }}><div className="session-heading"><div><div className="eyebrow">{t("KVM & SERIELLE KONSOLE")}</div><h1>{t("Direkt am Gerät.")}</h1></div> {sessions.some(s=>s.protocol!=='sol')&&<ViewMode count={viewCount} change={n=>{
        if(n>1&&sessions.find(s=>s.id===activeSession)?.protocol==='sol')setActiveSession(sessions.find(s=>s.protocol!=='sol').id);
        setViewCount(n);
      }}/>}{viewCount===1&&<span className="session-hint"><Keyboard size={16} />{t("Strg + Alt + Umschalt löst die Eingabe")}</span>}{viewCount>1&&<span className="session-hint">{t("Übersicht · Nur ansehen")}</span>}</div>{sessions.length ? <><div className="session-tabs">{sessions.map(s => <div key={s.id} className={activeSession === s.id ? 'active' : ''}><button onClick={() => {setActiveSession(s.id);if(s.protocol==='sol')setViewCount(1)}}>{s.protocol==='sol'?<TerminalSquare size={14}/>:<Monitor size={14}/ >}{s.device.name} · {s.protocol.toUpperCase()}</button><IconButton icon={X} title={t`Sitzung ${s.device.name} schließen`} onClick={() => closeSession(s.id)} /></div>)}</div><SessionGrid sessions={sessions} selected={activeSession} visible={page==='sessions'} count={viewCount} close={closeSession}
        focus={id=>{setViewCount(1);setActiveSession(id)}} devices={devices} user={user} connect={connect}/></> : <div className="session-empty"><div className="empty-monitor"><Monitor size={52} /></div><h2>{t("Ein Klick bis zur Konsole.")}</h2><p>{t("Öffne KVM oder SOL aus deiner Geräteübersicht.")}<br />{t("Jedes Gerät erhält einen eigenen Sitzungstab.")}</p><Button icon={LayoutGrid} variant="primary" onClick={() => setPage('devices')}>{t("Zu deinen Geräten")}</Button></div>}</div>
      {page === 'activity' && <div className="page-content"><div className="page-heading"><div><div className="eyebrow">{t("DIESE APP-SITZUNG")}</div><h1>{t("Nachvollziehbar.")}</h1><p>{t("Verbindungen und Aktionen, ohne Kennwörter oder Bildschirminhalte zu protokollieren.")}</p></div></div><div className="activity-panel">{activity.length ? activity.map(a => <div className="activity-line" key={a.id}><span className={`event-icon ${a.type}`}><Activity size={15} /></span><span>{message(a.text)}</span><time>{prettyTime(a.at)}</time></div>) : <div className="empty-list"><Activity size={32} /><h3>{t("Noch keine Aktionen")}</h3><p>{t("Prüfe ein Gerät oder öffne eine KVM-Sitzung.")}</p></div>}</div></div>}
      {page === 'settings' && <div className="page-content settings-page"><div className="page-heading"><div><div className="eyebrow">{t("DEIN WORKSPACE")}</div><h1>{t("So, wie du arbeitest.")}</h1><p>{t("Gestaltung und Verbindungen für deine AMT-Konsole.")}</p></div></div><section className="settings-card appearance-settings"><AppearancePanel/></section><DisplaySettings/><ConnectionSettings/><RecoverySetting/><LanguageSettings/>{browser&&<UpdateSettings/>}{browser&&user?.role==='admin'&&<BackupSettings/>}<section className="settings-card legacy-theme-options" hidden><h2>{t("Darstellung")}</h2><p>{t("Wähle das Erscheinungsbild deiner Anwendung.")}</p><div className="theme-options"><button className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}><div className="theme-swatch dark-swatch"><span /><span /><span /></div><Moon size={17} />{t("Dunkel")}{theme === 'dark' && <Check size={17} />}</button><button className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}><div className="theme-swatch light-swatch"><span /><span /><span /></div><Sun size={17} />{t("Hell")}{theme === 'light' && <Check size={17} />}</button></div></section><section className="settings-card"><h2>{t("Zugangsdaten & Verbindung")}</h2><div className="setting-row"><ShieldCheck size={21} /><div><strong>{browser?t("Kennworttresor auf dem Server"):t("Lokaler Kennwortspeicher")}</strong><p>{browser?t("Gerätekennwörter werden verschlüsselt auf deinem Server gespeichert. Sie werden nicht an den Browser zurückgegeben."):!desktop ? t("In der Desktop-App verfügbar.") : encryptionAvailable ? t("Verschlüsselung über den Schlüsselspeicher deines Betriebssystems ist verfügbar.") : t("Kein sicherer Schlüsselspeicher verfügbar. Neue Kennwörter bleiben nur für diese Sitzung im Arbeitsspeicher.")}</p></div></div><div className="setting-row"><Globe2 size={21} /><div><strong>{t("Direkte AMT-Verbindungen")}</strong><p>{t("TLS 1.2 oder höher über die Ports 16993 und 16995. Für entfernte Standorte nutzt du dein VPN.")}</p></div></div><div className="setting-row"><Cpu size={21} /><div><strong>{t("Kompatibilität")}</strong><p>{t("KVM, Serial over LAN, virtuelle Medien und einmalige Startoptionen. Die verfügbaren Funktionen hängen von Firmware und MEBx-Einstellungen ab. CIRA und Kerberos werden noch nicht unterstützt.")}</p></div></div></section><p className="version-note">AMT Studio {version}{t(" · Docker + Browser · KVM-Decoder: Device Management Toolkit (Apache-2.0)")}</p></div>}
      <footer className="statusbar"><span><span className="tiny-dot" />{desktop ? workspace.mode==='team'?t("Mit Teamserver verbunden"):t("Lokale Desktop-Anwendung") : t("Oberflächenvorschau · Keine Geräteverbindung")}</span><span>Intel Active Management Technology<span className="footer-separator">/</span>AMT STUDIO</span></footer>
    </main>
    {quick.dialog&&<QuickAccess dialog={quick.dialog} close={()=>quick.open(null)} {...{devices,user,connect,details,inspect,power,busy}} media={openMedia}/>}
    {form && <DeviceForm groups={groups} team={workspace.mode==='team'} initial={form} onClose={() => setForm(null)} onSave={saveDevice} encryptionAvailable={encryptionAvailable} />}
    {toast && <div className="toast" role="status"><CircleHelp size={18} /><span>{message(toast)}</span><IconButton icon={X} title={t("Hinweis schließen")} onClick={() => setToast(null)} /></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<AppearanceProvider><PreferencesProvider><BrowserGate><App/></BrowserGate><ConfirmationHost/></PreferencesProvider></AppearanceProvider>);
