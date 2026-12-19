/* BlinkParcel signal model. Times are integer milliseconds from the start of a take.
   Runs alternate in state, with the first state recorded explicitly. */
const Signal = (() => {
  'use strict';
  const MAX_TIME = 30000, MAX_RUNS = 320;
  const sum = xs => xs.reduce((n,x) => n + x,0);
  const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
  const fixed = ms => (ms/1000).toFixed(2) + ' s';
  function median(xs) {
    if (!xs.length) return 0;
    const a = xs.slice().sort((x,y) => x-y);
    return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)])/2;
  }
  function trace(on,ms) {
    if (typeof on !== 'boolean' || !Array.isArray(ms) || !ms.length ||
        ms.length > MAX_RUNS || ms.some(d=>!Number.isSafeInteger(d) || d<1) ||
        sum(ms)>MAX_TIME || (!on && ms.length===1)) {
      throw Error('Invalid recording. Use a pattern with at least one flash, up to 30 seconds.');
    }
    return {on,ms:ms.slice()};
  }
  function runs(t) {
    let start=0;
    return t.ms.map((length,i) => {
      const on = (i%2===0) === t.on;
      const item = {start, end:start+length, length, on};
      start+=length;
      return item;
    });
  }
  function stateAt(t,time) {
    let end=0;
    for(let i=0;i<t.ms.length;i++) {
      end+=t.ms[i];
      if(time<end) return (i%2===0)===t.on;
    }
    return false;
  }
  function manual(pulses) {
    if (!pulses.length) throw Error('Hold the pad for each flash before finishing.');
    const ms=[];
    pulses.forEach(([start,end],i)=>{
      if (i) ms.push(start-pulses[i-1][1]);
      ms.push(end-start);
    });
    return trace(true,ms);
  }

  // A peak-colour measure works for red, green and blue LEDs as well as white.
  // Use the brightest 12% inside the target, minus a ring of surrounding pixels.
  function contrast(rgba,side) {
    if (side<10 || rgba.length!==side*side*4) throw Error('Invalid sample window.');
    const bins = new Uint16Array(256);
    let inner=0, ring=0, count=0;
    for (let y=0;y<side;y++) {
      for(let x=0;x<side;x++) {
        const r2=((x+.5)/side-.5)**2+((y+.5)/side-.5)**2;
        if(r2>.24 || (r2>.059 && r2<.132)) continue;
        const i=(y*side+x)*4;
        const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
        const lum=Math.round(.65*Math.max(r,g,b)+.35*(r+g+b)/3);
        if(r2<=.059) {bins[lum]++;inner++;}
        else {ring+=lum;count++;}
      }
    }
    const n=Math.ceil(inner*.12);
    let needed=n,peak=0;
    for(let k=255;k>=0 && needed;k--) {
      const take=Math.min(needed,bins[k]);
      peak+=take*k;needed-=take;
    }
    return peak/n-ring/count;
  }

  // Detect edges using two thresholds, then merge brief glitches.
  // Never infer samples between frames: transition times use adjacent midpoints.
  function analyse(samples,duration,minimum=75) {
    if (!Array.isArray(samples) || samples.length<8 || duration<350) {
      throw Error('Too few frames. Capture at least one second with the whole pattern visible.');
    }
    if (samples.some(({t,v},i)=>!Number.isFinite(t) || !Number.isFinite(v) ||
        t<0 || t>duration+1 || (i && samples[i-1].t>=t))) throw Error('The frame clock changed. Please record again.');
    const values=samples.map(s=>s.v).sort((a,b)=>a-b);
    const steps=samples.slice(1).map((s,i)=>s.t-samples[i].t);
    const gap=median(steps);
    const k=Math.min(Math.max(1,Math.floor(values.length*.012)),Math.max(1,Math.floor(95/gap)));
    const dark=median(values.slice(0,k)), bright=median(values.slice(-k));
    const range=bright-dark;
    if(range<12) throw Error('No clear light change. Tap directly on the LED, steady the phone and try again.');
    let on=samples[0].v>dark+range*.5;
    const changes=[{t:0,on}];
    for(let i=1;i<samples.length;i++) {
      const next=on ? samples[i].v>dark+range*.37 : samples[i].v>dark+range*.63;
      if (next!==on) {
        const edge=Math.round((samples[i-1].t+samples[i].t)/2);
        if(edge>changes.at(-1).t && edge<duration) changes.push({t:edge,on:next});
        on=next;
      }
    }
    const end=Math.round(duration);
    // Removing an interior glitch restores the earlier state. At a boundary
    // the first or last run may just be a partial pulse, so trim only tiny runs.
    let corrected=0;
    for(let i=1;i<changes.length-1;) {
      if(changes[i+1].t-changes[i].t<minimum) {
        changes.splice(i,2);corrected++;
        i=Math.max(1,i-1);
      } else i++;
    }
    if(changes.length>1 && changes[1].t<minimum*.45) {
      changes.shift();changes[0].t=0;
    }
    if(changes.length>1 && end-changes.at(-1).t<minimum*.45) changes.pop();
    if(changes.length<2 || !changes.some(c=>c.on)) throw Error('No distinct flashes detected. Include both on and off states or try the tap pad.');
    if(changes.length>MAX_RUNS) throw Error('Too many transitions. Try a shorter take and hold the camera steady.');
    const ms=changes.map((s,i)=>(changes[i+1]?.t??end)-s.t);
    const data=trace(changes[0].on,ms);
    const maxGap=Math.max(...steps,samples[0].t,duration-samples.at(-1).t);
    return {data,range:Math.round(range),frames:samples.length,interval:Math.round(gap),
      maxGap:Math.round(maxGap),corrected,
      uncertain:maxGap>Math.max(170,gap*3.8) || Math.min(...ms)<gap*2.2 || gap>95 || range<25 || corrected>ms.length};
  }

  function close(a,b) {return Math.abs(a-b)<=Math.max(65,.22*Math.min(a,b));}
  // Find the shortest repeated sequence that explains both the pulse lengths
  // and the intervening dark intervals. Require at least two complete groups.
  function repeat(p) {
    if (p.length < 3) return null;
    for (let k=1;k<=Math.floor(p.length/2);k++) {
      const gaps=p.slice(1).map((x,i)=>x.start-p[i].end);
      const periods=[];
      let accepted=true;
      for(let i=k;i<p.length;i++) {
        if (!close(p[i].length,p[i-k].length) ||
           (i<gaps.length && !close(gaps[i],gaps[i-k]))) {accepted=false;break;}
        periods.push(p[i].start-p[i-k].start);
      }
      if(!accepted) continue;
      const period=Math.round(median(periods));
      if(periods.every(p=>close(p,period))) {
        return {size:k,period,count:Math.floor(p.length/k),partial:p.length%k};
      }
    }
    return null;
  }
  function describe(widths) {
    const n=widths.length;
    if(n===1)return 'Single flash';
    const sorted=widths.slice().sort((a,b)=>a-b);
    let split=0,ratio=1.65;
    for(let i=1;i<n;i++) {
      const v=sorted[i]/sorted[i-1];
      if(v>=ratio && sorted[i]-sorted[i-1]>=90) {
        ratio=v;split=(sorted[i]+sorted[i-1])/2;
      }
    }
    if(!split)return n+' flashes';
    const sections=[];
    for(const w of widths) {
      const key=w>=split?'long':'short';
      if(sections.at(-1)?.kind===key) sections.at(-1).count++;
      else sections.push({kind:key,count:1});
    }
    return sections.length>3 ? n+' mixed flashes' : sections.map(g=>g.count+' '+g.kind).join(', ');
  }
  function summary(data) {
    const all=runs(data), pulses=all.filter(r=>r.on), total=sum(data.ms);
    const widths=pulses.map(p=>p.length), onTime=sum(widths);
    const cycle=repeat(pulses);
    const label=cycle?.size===1?'Steady pulse':describe(widths.slice(0,cycle?.size??widths.length));
    return {all,pulses,total,onTime,cycle,label,duty:onTime/total*100,
      shortest:Math.min(...widths), longest:Math.max(...widths)};
  }
  function encode(t) {
    const a=trace(t.on,t.ms);
    return '#bp1.'+(a.on?'1':'0')+'.'+a.ms.map(n=>n.toString(36)).join('.');
  }
  function decode(hash) {
    if(typeof hash!=='string' || hash.length>1400 ||
      !/^#bp1\.[01](?:\.[0-9a-z]{1,3}){1,320}$/.test(hash)) throw Error('This replay link is incomplete or unsupported.');
    const [,on,...vals]=hash.split('.');
    const t=trace(on==='1',vals.map(v=>parseInt(v,36)));
    if(encode(t)!==hash) throw Error('Invalid replay link.');
    return t;
  }
  function report(t) {
    const s=summary(t);
    return [
      'BlinkParcel LED timing report',
      s.label+(s.cycle?' · estimated cycle '+fixed(s.cycle.period):' · no clear repeat'),
      s.pulses.length+' flash'+(s.pulses.length===1?'':'es')+' in '+fixed(s.total)+' · '+s.duty.toFixed(1)+'% on',
      'Durations (ms, in order)',
      s.all.map(r=>(r.on?'ON ':'OFF ')+r.length).join(' / '),
      'Estimated timings only. Check the specific device manual for fault meanings.'
    ].join('\n');
  }
  function csv(t) {
    return 'index,state,start_ms,end_ms,duration_ms\r\n'+runs(t).map((r,i)=>
      [i+1,r.on?'ON':'OFF',r.start,r.end,r.length].join(',')).join('\r\n')+'\r\n';
  }
  function sketch(t) {
    const a=trace(t.on,t.ms);
    return [
      '// BlinkParcel: play this capture once on an Arduino with LED_BUILTIN.',
      '// Send r over Serial (9600 baud) to replay. Use LOW below for an active-low LED.',
      '#include <Arduino.h>',
      'const uint8_t ON_LEVEL = HIGH;',
      'const uint8_t OFF_LEVEL = (ON_LEVEL == HIGH) ? LOW : HIGH;',
      'const bool startsOn = '+String(a.on)+';',
      'const uint16_t intervals[] = { '+a.ms.join(', ')+' };',
      'const uint16_t count = sizeof(intervals) / sizeof(intervals[0]);',
      'uint16_t pos = 0;',
      'unsigned long edge = 0;',
      '',
      'void showSegment() {',
      '  bool lit = pos < count && ((pos % 2 == 0) == startsOn);',
      '  digitalWrite(LED_BUILTIN, lit ? ON_LEVEL : OFF_LEVEL);',
      '}',
      '',
      'void restart() {',
      '  pos = 0;',
      '  edge = millis();',
      '  showSegment();',
      '}',
      '',
      'void setup() {',
      '  pinMode(LED_BUILTIN, OUTPUT);',
      '  Serial.begin(9600);',
      '  restart();',
      '}',
      '',
      'void loop() {',
      "  if (Serial.available() && Serial.read() == 'r') restart();",
      '  unsigned long now = millis();',
      '  while (pos < count && now - edge >= intervals[pos]) {',
      '    edge += intervals[pos++];',
      '    showSegment();',
      '  }',
      '}',''
    ].join('\n');
  }
  return {MAX_TIME,MAX_RUNS,sum,clamp,fixed,trace,runs,stateAt,manual,contrast,analyse,summary,encode,decode,report,csv,sketch};
})();
if(typeof module!=='undefined' && module.exports)module.exports=Signal;
