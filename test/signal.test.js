const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const os = require('node:os');
const S = require('../src/signal.js');

const group = [240,240,240,240,720,1520];
const expected = S.trace(false,[400,...group,...group,...group]);
const file = name=>path.resolve(__dirname,'..',name);

test('sample clip carries three equal cycles and a 400 ms dark lead-in',()=>{
  const r=S.summary(expected);
  assert.equal(r.total,10000);
  assert.equal(r.onTime,3600);
  assert.equal(r.duty,36);
  assert.equal(r.pulses.length,9);
  assert.equal(r.label,'2 short, 1 long');
  assert.deepEqual(r.cycle,{size:3,period:3200,count:3,partial:0});
});
test('transition boundaries belong to the next state',()=>{
  for(const r of S.runs(expected)){
    assert.equal(S.stateAt(expected,r.start),r.on);
    assert.equal(S.stateAt(expected,r.end-1),r.on);
  }
  assert.equal(S.stateAt(expected,10000),false);
});
test('timing links preserve leading and trailing states',()=>{
  for(const data of [expected,S.trace(true,[127]),S.trace(false,[1,29999]),S.trace(true,[200,310,270])]){
    assert.deepEqual(S.decode(S.encode(data)),data);
  }
  assert.equal(S.encode(expected),'#bp1.0.b4.6o.6o.6o.6o.k0.168.6o.6o.6o.6o.k0.168.6o.6o.6o.6o.k0.168');
});
test('invalid, oversized and unsupported replays fail before playback',()=>{
  for(const str of ['#bp1.0.0','#bp2.0.1.1','#bp1.1.0001','#bp1.1.3.-1','#bp1.1.zzz',
    '#bp1.0.5','#bp1.1.'+'9'.repeat(2000),'#bp1.1'+'.1'.repeat(321),'#bp1.1.15.<script>'])
    assert.throws(()=>S.decode(str));
  assert.throws(()=>S.trace(true,[12000,19000]));
});
test('manual recording retains real gaps and omits trailing time',()=>{
  const result=S.manual([[50,290],[550,790],[1030,1750]]);
  assert.deepEqual(result,S.trace(true,[240,260,240,240,720]));
  assert.equal(S.summary(result).label,'2 short, 1 long');
  assert.equal(S.summary(result).cycle,null);
  assert.throws(()=>S.manual([]));
});
test('period estimate tolerates jitter but rejects inconsistent gaps',()=>{
  const jitter=S.trace(true,[250,225,235,250,725,1550,...group,...group]);
  assert.equal(S.summary(jitter).cycle.size,3);
  assert.equal(S.summary(S.trace(true,[232,220,240,1420,230,920,245])).cycle,null);
  assert.equal(S.summary(S.trace(true,[100,300,100,300,100])).cycle.period,400);
  assert.equal(S.summary(S.trace(true,[250,400,250])).cycle,null);
});
test('common background brightness cancels while coloured light changes remain',()=>{
  function sensor(bg,colour){
    const b=new Uint8ClampedArray(40*40*4);
    for(let y=0;y<40;y++)for(let x=0;x<40;x++){
      const i=4*(40*y+x), lit=Math.hypot(x-20,y-20)<6;
      for(let c=0;c<3;c++)b[i+c]=bg+(lit?colour[c]:0);
      b[i+3]=255;
    }
    return S.contrast(b,40);
  }
  for(let n=0;n<3;n++){
    const led=[0,0,0];led[n]=180;
    assert.ok(sensor(10,led)>120);
    assert.ok(Math.abs(sensor(10,led)-sensor(60,led))<2);
  }
  assert.equal(sensor(85,[0,0,0]),0);
});
function series(noisy=false) {
  return Array.from({length:250},(_,i)=>{
    const t=i*40+20;
    let v=S.stateAt(expected,t)?120:4;
    if(noisy)v+=3*Math.sin(i*.42);
    return {t,v};
  });
}
test('hysteresis and duration filtering suppress an isolated bright frame',()=>{
  const frames=series(true);frames[68].v=121;
  const read=S.analyse(frames,10000);
  assert.equal(read.corrected,1);assert.deepEqual(read.data,expected);
});
test('rejects flat, non-monotonic or insufficient captures',()=>{
  assert.throws(()=>S.analyse([],0));
  assert.throws(()=>S.analyse(series().map(f=>({...f,v:15})),10000),/No clear/);
  const a=series();a[3].t=2;
  assert.throws(()=>S.analyse(a,10000),/clock/);
});
test('a gap in a camera feed is flagged even when it falls in an off interval',()=>{
  const partial=series().filter(({t})=>t<2400 || t>3100);
  assert.equal(S.analyse(partial,10000).uncertain,true);
});
test('CSV preserves every interval and the text report omits media metadata',()=>{
  const lines=S.csv(expected).trim().split('\r\n');
  assert.equal(fs.readFileSync(file('examples/intervals.csv'),'utf8').replace(/\r/g,''),S.csv(expected).replace(/\r/g,''));
  assert.equal(fs.readFileSync(file('examples/BlinkParcel/BlinkParcel.ino'),'utf8'),S.sketch(expected));
  assert.equal(lines.length,20);
  assert.equal(lines[1],'1,OFF,0,400,400');
  assert.equal(lines.at(-1),'19,OFF,8480,10000,1520');
  assert.match(S.report(expected),/9 flashes in 10.00 s/);
  assert.doesNotMatch(S.report(expected),/mp4|webm|data:|blob:/);
});
test('published app matches the source bundle',()=>{
  const template=fs.readFileSync(file('src/app.html'),'utf8');
  const built=template.replace(/@@([\w.-]+)@@/g,(_,name)=>{
    const b=fs.readFileSync(file('src/'+name));
    if(name.endsWith('.svg'))return 'data:image/svg+xml;base64,'+b.toString('base64');
    if(name.endsWith('.mp4'))return 'data:video/mp4;base64,'+b.toString('base64');
    return b.toString();
  });
  assert.ok(built===fs.readFileSync(file('index.html'),'utf8'));
  assert.match(built,/connect-src 'none'/);
});
test('decode the actual compressed MP4 and analyse its pixels',t=>{
  const args=['-v','error','-i',file('src/demo.mp4'),'-vf','crop=48:48:296:128','-pix_fmt','rgba','-f','rawvideo','-'];
  const p=cp.spawnSync('ffmpeg',args,{maxBuffer:12*1024*1024});
  if(p.error?.code==='ENOENT')return t.skip('Optional ffmpeg is not installed');
  assert.equal(p.status,0,p.stderr.toString());
  const bytes=48*48*4;assert.equal(p.stdout.length,250*bytes);
  const values=Array.from({length:250},(_,i)=>({
    t:i*40+20,v:S.contrast(p.stdout.subarray(i*bytes,(i+1)*bytes),48)
  }));
  assert.deepEqual(S.analyse(values,10000).data,expected);
});
test('compile the sketch and verify every millisecond against an independent model',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'blinkparcel-'));
  try{
    fs.writeFileSync(path.join(dir,'BlinkParcel.ino'),S.sketch(expected));
    const bin=path.join(dir,'replay');
    const c=cp.spawnSync('g++',['-std=c++11','-I',file('test/mock'),'-I',dir,file('test/mock/replay.cpp'),'-o',bin]);
    if(c.error?.code==='ENOENT')return t.skip('Optional g++ is not installed');
    assert.equal(c.status,0,c.stderr.toString());
    assert.match(cp.execFileSync(bin,{encoding:'utf8'}),/21002 state checks passed/);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
