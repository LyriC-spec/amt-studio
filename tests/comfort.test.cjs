const test=require('node:test');
const assert=require('node:assert/strict');
const {certificateStatus}=require('../src/certificates.mjs');
const {findEndpoints,systemsFor}=require('../src/systems.mjs');
const {stroke,sequence}=require('../src/typing.mjs');
const {KvmKeyboard}=require('../src/kvm-keyboard.mjs');
const {jetKeyboard}=require('../src/jetkvm-input.mjs');

const PIN_A = 'A1:B2:C3:D4:E5:F6:A7:B8:C9:D0:E1:F2:A3:B4:C5:D6:E7:F8:A9:B0:C1:D2:E3:F4:A5:B6:C7:D8:E9:F0:A1:B2';
const PIN_B = 'FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00:FF:EE:DD:CC:BB:AA:99:88:77:66:55:44:33:22:11:00';
const NOW = Date.UTC(2026,11,28);
const DAY = 86400000;

const tests = [
  { d: { kind: 'jetkvm', jetProtocol: 'http' }, n: NOW, e: 'none' },
  { d: { fingerprint: '', kind: 'amt' }, n: NOW, e: 'untrusted' },
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_B } }, n: NOW, e: 'changed' },
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_A.toLowerCase().replace(/:/g,'') } }, n: NOW, e: 'unknown' }, // Missing dates
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_A, validFrom: NOW + 1, validTo: NOW + 2 * DAY } }, n: NOW, e: 'future' },
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_A, validFrom: NOW - 1, validTo: NOW } }, n: NOW, e: 'expired' },
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_A, validFrom: NOW - 1, validTo: NOW + 30 * DAY } }, n: NOW, e: 'soon' },
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_A, validFrom: NOW - 1, validTo: NOW + 31 * DAY } }, n: NOW, e: 'valid' },
  { d: { fingerprint: PIN_A, kind: 'amt', certificate: { fingerprint: PIN_A, validFrom: NOW + 1, validTo: NOW - 1 } }, n: NOW, e: 'unknown' },
];

for(const {d,n,e} of tests)test('Certificate state: '+e,()=>{
  const cert=d.certificate;
  if(cert?.validFrom){
    for(const field of ['validFrom','validTo'])cert[field]=new Date(cert[field]).toISOString();
  }
  assert.equal(certificateStatus(d,n),e);
});
test('A matching HTTPS pin may have no colon separators, or invalid dates',()=>{
  const d={kind:'jetkvm',jetProtocol:'https',fingerprint:PIN_A,certificate:{
    fingerprint:PIN_A.toLowerCase().replaceAll(':',''),validFrom:new Date(NOW).toISOString(),validTo:new Date(NOW+DAY*30+1).toISOString()}};
  assert.equal(certificateStatus(d,NOW),'valid');
  d.certificate.validFrom='invalid';assert.equal(certificateStatus(d,NOW),'unknown');
});

test('System identities do not merge on a shared label or host',()=>{
  const rows=[{name:'Atlas',id:'1',host:'192.0.2.1',group:'Lab'},{name:'Atlas',id:'2',kind:'jetkvm',host:'192.0.2.2',group:'Lab'}];
  assert.equal(systemsFor(rows).length,2);
  const systems=systemsFor(rows.map(d=>({...d,systemId:'workstation'})));
  assert.equal(systems.length,1);
  assert.deepEqual(findEndpoints(systems,'lab JET at').map(x=>x.device.id),['2']);
});

test('Typing preflights all characters and produces balanced AMT and JetKVM input',()=>{
  for(const text of ['hello🙂','test\u0000','x'.repeat(4097),''])assert.equal(sequence({kind:'text',text},'de'),null);
  assert.equal(sequence({kind:'text',text:'abc'},'physical'),null);
  assert.equal(sequence({kind:'chord',mods:['ControlLeft','ControlLeft'],code:'F1'},'us'),null);
  const steps=sequence({kind:'text',text:'Zä@\r\n'},'de');
  assert.equal(steps.length,4);
  for(const jet of [true,false]){
    const sent=[];
    const keyboard=jet?jetKeyboard(p=>sent.push([p[1],p[2]])):new KvmKeyboard(p=>sent.push([new DataView(p.buffer).getUint32(4),p[1]]));
    for(const events of steps)stroke(keyboard,events,'de');
    assert.deepEqual(sent.slice(-2),[[jet?40:0xff0d,1],[jet?40:0xff0d,0]]);
    sent.length=0;
    stroke(keyboard,sequence({kind:'chord',code:'F4',mods:['AltLeft']},'de')[0],'de');
    assert.deepEqual(sent,jet?[[226,1],[61,1],[61,0],[226,0]]:[[0xffe9,1],[0xffc1,1],[0xffc1,0],[0xffe9,0]]);
    assert.equal(keyboard.pressed.size,0);
  }
});

test('Shift+Y follows the German layout, preserving Shift',()=>{
  const keys=[],keyboard=jetKeyboard(packet=>keys.push([...packet]));
  stroke(keyboard,sequence({kind:'chord',mods:['ShiftLeft'],code:'KeyY'},'de')[0],'de');
  assert.deepEqual(keys,[[5,225,1],[5,29,1],[5,29,0],[5,225,0]]);
});
