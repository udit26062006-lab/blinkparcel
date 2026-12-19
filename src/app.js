(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const examples={
    controller:Signal.trace(true,Array(3).fill([240,240,240,240,720,1520]).flat()),
    pair:Signal.trace(true,Array(4).fill([250,250,250,1250]).flat()),
    heartbeat:Signal.trace(true,Array(8).fill([480,520]).flat()),
    irregular:Signal.trace(false,[340,190,410,780,1150,330,900,510,350,170,2230,880,820])
  };
  let data=examples.controller, report=Signal.summary(data);
  let current='demo',capturing=false,quality=null,position=0,playing=false,lastTick=0,raf=0;
  let toastTimer,selectedRow=-1;
  const modes=[...document.querySelectorAll('[data-mode]')];
  const bar=v=>v.style.setProperty('--progress',(100*(Number(v.value)-Number(v.min))/(Number(v.max)-Number(v.min))||0)+'%');
  function alertUser(message='') {
    $('alert').hidden=!message;$('alert').textContent=message;
  }
  function notify(text) {
    clearTimeout(toastTimer);
    $('toast').textContent=text;$('toast').hidden=false;
    toastTimer=setTimeout(()=>$('toast').hidden=true,2600);
  }
  const capture=createCapture({complete:present,back:()=>present(data,current,quality),
    alertUser,bar,notify});
  function modeUI(mode,editing) {
    capturing=editing;
    modes.forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
    $('virtual').hidden=$('transport').hidden=$('analysis').hidden=editing;
    $('inputbar').hidden=$('setup').hidden=!editing;
    $('sensor').hidden=!editing || mode==='tap';
    $('padBox').hidden=!editing || mode!=='tap';
    $('stage').parentElement.classList.toggle('capture',editing);
    $('export').disabled=$('share').disabled=editing;
    $('timeline').hidden=editing;
    $('share').title=$('export').title=editing?'Finish recording to enable this action':'';
  }
  function openMode(mode) {
    if(mode==='demo') {present(examples[$('preset').value],'demo');return;}
    pause();alertUser();modeUI(mode,true);
    capture.start(mode);
  }
  modes.forEach(b=>b.onclick=()=>openMode(b.dataset.mode));
  $('preset').onchange=()=>openMode('demo');
  const sourceText={shared:'Shared replay',camera:'Camera replay',video:'Video replay',tap:'Tap replay',clip:'Test clip replay'};
  function present(trace,mode,q=null) {
    pause();capture.stop();alertUser();
    current=mode;quality=q;data=trace;report=Signal.summary(trace);
    modeUI(mode==='clip'?'video':mode,false);
    $('samples').hidden=mode!=='demo';
    $('source').hidden=mode==='demo';$('source').textContent=sourceText[mode]||'';
    $('again').hidden=['shared','demo'].includes(mode);
    if(mode==='clip')$('again').onclick=()=>openMode('video');
    else $('again').onclick=()=>openMode(mode);
    const {cycle,pulses,total,shortest,longest,label,duty}=report;
    $('pattern').textContent=label;
    $('detail').textContent=cycle?'Repeats every '+(cycle.period/1000).toFixed(2)+' seconds':
      (pulses.length===1?'One recorded flash':'No consistent repeat detected');
    $('repeat').classList.toggle('neutral',!cycle);
    $('repeat').querySelector('span').textContent=cycle?'Repeating':'Single take';
    $('repeat').querySelector('i').hidden=!cycle;
    $('count').textContent=pulses.length;
    $('width').textContent=shortest+(longest===shortest?'':'–'+longest)+' ms';
    $('duty').textContent=duty.toFixed(1)+'%';
    $('length').textContent=$('duration').textContent=Signal.fixed(total);
    $('seek').max=$('cursor').max=total;
    $('quality').hidden=!q;$('quality').classList.toggle('warn',!!q?.uncertain);
    $('quality').textContent=q?(q.text||((q.uncertain?'Check for missed flashes. ':'')+
      q.frames+' frames · '+q.interval+' ms between frames')):'';
    $('speed').value='1';
    $('loop').setAttribute('aria-pressed','false');
    tableView(false);fillRows();seek(0);
  }
  function seek(ms){
    position=Signal.clamp(ms,0,report.total);
    const on=Signal.stateAt(data,position);
    $('lamp').textContent=on?'ON':'OFF';
    $('lamp').classList.toggle('on',on);
    $('glow').hidden=!on;
    $('elapsed').textContent=(position/1000).toFixed(2);
    $('seek').value=$('cursor').value=Math.round(position);
    bar($('seek'));
    $('needle').style.left=position/report.total*100+'%';
    const i=report.all.findIndex(r=>position<r.end);
    if(i!==selectedRow){
      $('rows').children[selectedRow]?.classList.remove('current');
      $('rows').children[i]?.classList.add('current');selectedRow=i;
    }
  }
  function pause(){
    playing=false;cancelAnimationFrame(raf);$('play').innerHTML=icon('play');
    $('play').title='Play replay';$('play').setAttribute('aria-label','Play replay');
  }
  function advance(now) {
    if(!playing) return;
    const delta=Math.max(0,now-lastTick);
    // Keep the visual indicator slow even with fast or untrusted incoming data.
    const minStep=Math.min(...data.ms);
    const rate=Math.min(Number($('speed').value),minStep/175);
    let next=position+delta*rate;lastTick=now;
    if(next>=report.total){
      if($('loop').getAttribute('aria-pressed')==='true')next%=report.total;
      else {seek(report.total);pause();return;}
    }
    seek(next);raf=requestAnimationFrame(advance);
  }
  $('play').onclick=()=>{
    if(playing){pause();return;}
    if(position>=report.total)seek(0);
    if(Math.min(...data.ms)<175*Number($('speed').value)) notify('Fast pulses replay at a slower speed');
    playing=true;lastTick=performance.now();
    $('play').innerHTML=icon('pause');$('play').title='Pause replay';$('play').setAttribute('aria-label','Pause replay');
    raf=requestAnimationFrame(advance);
  };
  $('reset').onclick=()=>{pause();seek(0);};
  $('loop').onclick=()=>$('loop').setAttribute('aria-pressed',String($('loop').getAttribute('aria-pressed')!=='true'));
  for(const el of [$('seek'),$('cursor')]){
    el.oninput=()=>{seek(Number(el.value));lastTick=performance.now();};
    el.onpointerdown=pause;
    el.onkeydown=e=>{
      if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
        e.preventDefault();pause();seek(position+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?500:50));
      }
    };
  }
  function draw(){
    const small=$('plot').clientWidth<515;
    const n=small?4:8;
    const svg=$('wave'), ticks=$('ticks');
    ticks.replaceChildren();
    let grid='',minor='';
    for(let i=0;i<=n;i++){
      const text=document.createElement('span');
      text.style.left=(i*100/n)+'%';
      text.textContent=Number((report.total*i/n/1000).toFixed(2))+'s';
      ticks.append(text);
      grid+='M'+i*1000/n+' 0V100';
      if(i<n)for(let sub=1;sub<4;sub++)minor+='M'+(i+sub/4)*1000/n+' 0V100';
    }
    let path='M0 86';
    for(const r of report.all)path+='V'+(r.on?14:86)+'H'+(r.end/report.total*1000).toFixed(4);
    path+='V86';
    svg.innerHTML='<defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ff8146" stop-opacity=".31"/><stop offset="1" stop-color="#ff8548" stop-opacity=".06"/></linearGradient></defs>'+
      '<g fill="none" stroke-width="1">'+
      '<path stroke="#26292e" vector-effect="non-scaling-stroke" d="'+minor+'M0 50H1000"/>'+
      '<path stroke="#36383d" vector-effect="non-scaling-stroke" d="'+grid+'M0 14H1000M0 86H1000"/>'+
      '<path vector-effect="non-scaling-stroke" fill="url(#area)" stroke="#ff8956" stroke-width="2.2" stroke-linejoin="round" d="'+path+'"/></g>';
  }
  $('cursor').onpointermove=e=>{
    const rect=$('cursor').getBoundingClientRect();
    const x=Signal.clamp(e.clientX-rect.left,0,rect.width);
    const r=report.all.find(a=>a.end>=x/rect.width*report.total)||report.all.at(-1);
    $('hint').textContent=(r.on?'ON':'OFF')+' · '+r.length+' ms';
    $('hint').hidden=false;
    $('hint').style.left=Signal.clamp(x,62,rect.width-62)+'px';
  };
  $('cursor').onpointerleave=$('cursor').onpointercancel=()=>$('hint').hidden=true;
  function fillRows(){
    selectedRow=-1;$('rows').replaceChildren();
    for(const r of report.all) {
      const tr=document.createElement('tr');
      tr.className=r.on?'hi':'';
      tr.innerHTML='<td><button>'+(r.on?'ON':'OFF')+'</button></td><td>'+r.start+' ms</td><td>'+r.end+' ms</td><td>'+r.length+' ms</td>';
      tr.querySelector('button').setAttribute('aria-label','Seek to '+r.start+' milliseconds');
      tr.onclick=()=>{pause();seek(r.start);};
      $('rows').append(tr);
    }
    $('table').scrollTop=0;
  }
  function tableView(table){
    $('waveTab').setAttribute('aria-pressed',String(!table));
    $('tableTab').setAttribute('aria-pressed',String(table));
    $('chart').hidden=table;$('table').hidden=!table;
    if(!table)draw();
  }
  $('tableTab').onclick=()=>tableView(true);
  $('waveTab').onclick=()=>tableView(false);
  window.addEventListener('resize',()=>{if(!capturing)draw();});
  function modal(id){pause();$(id).showModal();}
  for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
  for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{
    if(e.target!==d)return;
    const r=d.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
  });
  $('help').onclick=()=>modal('guide');
  $('export').onclick=()=>modal('exporting');
  for(const button of document.querySelectorAll('[data-kind]')) button.onclick=()=>{
    const kind=button.dataset.kind;
    const make={csv:Signal.csv,txt:Signal.report,ino:Signal.sketch}[kind];
    const blob=new Blob([make(data)],{type:kind==='csv'?'text/csv;charset=utf-8':'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.download='BlinkParcel.'+kind;a.href=url;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    $('exporting').close();
  };
  $('copy').onclick=async()=>{
    const text=Signal.report(data);
    try{await navigator.clipboard.writeText(text);notify('Summary copied');}
    catch{$('copyArea').value=text;modal('textCopy');$('copyArea').select();}
  };
  $('share').onclick=()=>{
    const base=location.protocol==='file:'?'https://udit26062006-lab.github.io/blinkparcel/':location.origin+location.pathname;
    $('url').value=base+Signal.encode(data);$('native').hidden=typeof navigator.share!=='function';
    $('shareNotice').hidden=true;modal('sharing');
  };
  $('url').onclick=()=>$('url').select();
  $('copyLink').onclick=async()=>{
    $('url').select();
    try{await navigator.clipboard.writeText($('url').value);$('shareNotice').textContent='Replay link copied.';}
    catch{$('shareNotice').textContent='Copy the selected link to share the recording.';}
    $('shareNotice').hidden=false;
  };
  $('native').onclick=async()=>{
    try{await navigator.share({title:'BlinkParcel replay',url:$('url').value});}
    catch(err){if(err.name!=='AbortError'){$('shareNotice').hidden=false;$('shareNotice').textContent='Use Copy link to share this replay.';}}
  };
  function fromAddress(){
    const code=location.hash;
    if(!code) return present(examples.controller,'demo');
    try{present(Signal.decode(code),'shared');}
    catch(err){present(examples.controller,'demo');alertUser('That replay link is invalid. Showing the demo instead.');}
  }
  window.addEventListener('hashchange',fromAddress);
  window.addEventListener('pagehide',()=>{pause();capture.stop();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();if(capturing)capture.suspend();}});
  fromAddress();
})();
