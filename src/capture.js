'use strict';
// Local frame sampling and manual timing. Media objects are discarded before replay.
function createCapture({complete,back,alertUser,bar,notify}) {
  const $=id=>document.getElementById(id);
  const feed=$('feed'),pad=$('pad');
  let mode=null,stream=null,objectURL=null,isClip=false,ready=false,running=false;
  let generation=0,animation=null,videoFrame=null,safetyTimer=null;
  let scanned=0;
  let pulses=[],down=null,pressedPointer=null,autoEnd=null,origin=null;
  let px=.5,py=.5,samples=[],startAt=0;
  const side=40, canvas=document.createElement('canvas');
  canvas.width=canvas.height=side;
  const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:false});
  const msText=ms=>(ms/1000).toFixed(2)+' s';
  const setStatus=text=>{$('statusLine').textContent=text;};
  function button(text,symbol='record',disabled=false){
    $('record').innerHTML=icon(symbol)+'<span>'+text+'</span>';
    $('record').disabled=disabled;
  }
  function cancelFrame(){
    cancelAnimationFrame(animation);clearTimeout(safetyTimer);
    if(videoFrame!==null && feed.cancelVideoFrameCallback)feed.cancelVideoFrameCallback(videoFrame);
    videoFrame=null;feed.onseeked=null;
    $('sensor').classList.remove('scanning');
  }
  function releaseMedia(){
    generation++;cancelFrame();running=false;ready=false;
    feed.onended=feed.onerror=feed.onloadeddata=feed.onloadedmetadata=null;
    feed.pause();
    if(stream){stream.getTracks().forEach(track=>track.stop());stream=null;}
    feed.srcObject=null;
    if(feed.hasAttribute('src')){feed.removeAttribute('src');feed.load();}
    if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
    $('file').value='';feed.hidden=true;
    $('scrubBox').hidden=$('target').hidden=$('captureTime').hidden=true;
    $('radius').disabled=false; $('get').hidden=false;
    $('choose').disabled=false; $('useClip').disabled=false;
    $('clearInput').hidden=true;
    canvas.width=side;
    samples=[];
  }
  function resetPad(){
    clearTimeout(autoEnd);
    pulses=[];down=null;origin=null;pressedPointer=null;pad.classList.remove('down');
    pad.querySelector('span').textContent='Hold while lit';
  }
  function stop(){
    releaseMedia();resetPad();mode=null;
  }
  function start(source){
    stop();mode=source;isClip=false;px=py=.5;alertUser();
    const manual=mode==='tap',cam=mode==='camera';
    $('phase').textContent='Ready';
    $('sensorSize').hidden=manual;$('tapStats').hidden=!manual;
    $('setupTitle').textContent=manual?'Tap the pattern':cam?'Camera setup':'Video setup';
    const steps=manual?[
      'Press when the light switches on. Release when it goes off.',
      'Repeat for two or three cycles. The gaps between presses are recorded too.',
      'Finish to review, share or export your timing.'
    ]:[
      cam?'Enable the camera and keep the device still.':'Choose a saved clip or try the test video.',
      cam?'Tap the light and adjust the target size.':'Find a bright frame, then tap the LED to position the target.',
      cam?'Record at least two cycles. Capture stops at 30 seconds.':'Analyse up to 30 seconds from the beginning. Keep this tab visible.'
    ];
    $('instructions').innerHTML=steps.map((s,i)=>'<p><b>'+String(i+1)+'.</b><span>'+s+'</span></p>').join('');
    if(manual){
      padStatus();pad.focus({preventScroll:true});return;
    }
    $('radius').value='4';size();
    $('inputIcon').innerHTML=icon(cam?'camera':'film');
    $('inputTitle').textContent=cam?'Point at one LED':'Open a video';
    $('inputDesc').textContent=cam?'Camera only. No audio or video is saved.':'Your clip stays on this device.';
    $('choose').textContent=cam?'Enable camera':'Choose video';
    $('useClip').hidden=cam;
    setStatus(cam?'Camera is off':'No video loaded');
    button(cam?'Start recording':'Analyse video','record',true);
  }
  function fail(message) {
    const which=mode;
    if(!which)return;
    start(which);alertUser(message);
    $('phase').textContent='Try again';
  }
  function box(){
    const w=feed.videoWidth,h=feed.videoHeight;
    if(!w||!h)return null;
    const k=Math.min(feed.clientWidth/w,feed.clientHeight/h);
    return {w:w*k,h:h*k,left:(feed.clientWidth-w*k)/2,top:(feed.clientHeight-h*k)/2};
  }
  function size(){
    bar($('radius'));$('rValue').textContent=$('radius').value+'%';
    const b=box();if(!b||!ready)return;
    const target=$('target'),r=Number($('radius').value)/100*Math.min(b.w,b.h);
    px=Signal.clamp(px,2*r/b.w,1-2*r/b.w);py=Signal.clamp(py,2*r/b.h,1-2*r/b.h);
    target.style.width=target.style.height=(4*r)+'px';
    target.style.left=(b.left+px*b.w)+'px';target.style.top=(b.top+py*b.h)+'px';
  }
  feed.onclick=e=>{
    if(!ready || running)return;
    const b=box(),r=feed.getBoundingClientRect();if(!b)return;
    const x=(e.clientX-r.left-b.left)/b.w,y=(e.clientY-r.top-b.top)/b.h;
    if(x<0||x>1||y<0||y>1)return;
    px=x;py=y;size();alertUser();
  };
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(size).observe($('sensor'));
  window.addEventListener('resize',size);
  $('radius').oninput=size;
  function prepared(){
    if(!feed.videoWidth||!feed.videoHeight || ready)return;
    ready=true;feed.hidden=false;$('get').hidden=true;
    $('clearInput').hidden=$('target').hidden=false;
    $('phase').textContent='Aim';
    size();
    if(mode==='video'){
      setStatus('');
      $('scrubBox').hidden=false;
      $('videoScrub').max=Number.isFinite(feed.duration)?Math.max(.04,Math.min(30,feed.duration)-.04):30;
      $('videoScrub').value=0;bar($('videoScrub'));$('offset').textContent='0.00 s';
      button('Analyse video','play');
    } else {
      setStatus('Camera on · Tap the LED to aim');
      button('Start recording');
    }
  }
  async function camera(){
    if(!navigator.mediaDevices?.getUserMedia)return fail('The camera needs a supported browser and HTTPS. You can use a video or tap along instead.');
    releaseMedia();const token=generation;
    $('choose').disabled=true;setStatus('Waiting for camera permission…');
    try {
      const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
      if(token!==generation || document.hidden){s.getTracks().forEach(t=>t.stop());return;}
      stream=s;feed.hidden=false;feed.srcObject=stream;
      stream.getVideoTracks()[0].onended=()=>{if(s===stream)fail('Camera stopped. Enable it again or use Tap.');};
      await feed.play();
      if(token===generation) prepared();
    } catch(e) {
      if(token!==generation)return;
      fail(e.name==='NotAllowedError'?'Camera access was declined. Choose a video or use Tap.':'Camera unavailable. Check that it is not in use, or try Video or Tap.');
    }
  }
  function video(file){
    releaseMedia();alertUser();isClip=!file;
    const token=generation;
    if(file && file.type && !file.type.startsWith('video/'))return fail('Choose a video file that your browser can play.');
    feed.hidden=false;
    $('choose').disabled=true;$('useClip').disabled=true;
    feed.onerror=()=>{if(token===generation)fail('Could not play this clip. Try an MP4 that plays on this device, or use Tap.');};
    feed.onloadeddata=()=>{if(token===generation)prepared();};
    setStatus('Opening video…');
    if(file)objectURL=URL.createObjectURL(file);
    feed.src=objectURL||clipURL;
    feed.load();
  }
  $('choose').onclick=()=>{if(mode==='camera')camera();else $('file').click();};
  $('file').onchange=e=>{const f=e.target.files[0];if(f)video(f);};
  $('useClip').onclick=()=>video(null);
  $('videoScrub').oninput=()=>{
    if(!ready||running)return;
    const n=Number($('videoScrub').value);bar($('videoScrub'));
    feed.currentTime=n;$('offset').textContent=n.toFixed(2)+' s';
  };
  function collect(t){
    if(!running || feed.readyState<2 || t<0 || t>Signal.MAX_TIME || !Number.isFinite(t))return;
    if(samples.length && t<=samples.at(-1).t+.5)return;
    const w=feed.videoWidth,h=feed.videoHeight,r=Math.min(w,h)*Number($('radius').value)/100;
    ctx.drawImage(feed,w*px-2*r,h*py-2*r,4*r,4*r,0,0,side,side);
    const v=Signal.contrast(ctx.getImageData(0,0,side,side).data,side);
    samples.push({t,v});
    $('captureTime').textContent=msText(t);
  }
  function recordFrame(){
    if(!running || mode!=='camera')return;
    const t=performance.now()-startAt;
    try{collect(t);}
    catch{fail('Could not read the camera frame. Try the tap pad.');return;}
    if(t>=Signal.MAX_TIME)return finishVideo();
    requestFrame();
  }
  function requestFrame(){
    if(feed.requestVideoFrameCallback)videoFrame=feed.requestVideoFrameCallback(recordFrame);
    else animation=requestAnimationFrame(recordFrame);
  }

  // Timed seeks give the decoder as much wall time as it needs. Real-time
  // playback drops frames when a phone is busy or a browser is throttled.
  function scanVideo(token){
    const interval=40;
    const end=Math.min(Math.round(feed.duration*1000),Signal.MAX_TIME);
    if(!Number.isFinite(end) || end<350) {
      fail('Choose a seekable clip at least one second long.');return;
    }
    scanned=0;
    feed.pause();$('sensor').classList.add('scanning');
    function next(){
      if(token!==generation || !running || mode!=='video')return;
      if(scanned>=end){finishVideo();return;}
      const right=Math.min(end,scanned+interval);
      const target=(scanned+right)/2;
      feed.onseeked=()=>{
        if(token!==generation || !running || feed.seeking)return;
        feed.onseeked=null;
        clearTimeout(safetyTimer);
        try{collect(target);}
        catch{fail('Could not read this frame. Try a different video.');return;}
        scanned=right;
        if(samples.length%5===0) setStatus('Analysing video · '+Math.round(100*scanned/end)+'%');
        next();
      };
      safetyTimer=setTimeout(()=>{if(token===generation && running)fail('Video seeking stalled. Try a shorter local MP4.');},8000);
      try{feed.currentTime=target/1000;}
      catch{fail('Cannot seek in this clip. Try a local MP4.');}
    }
    next();
  }
  function runVideo(){
    if(!ready||running)return;
    const token=generation;
    feed.onerror=()=>{if(token===generation)fail('Video decoding stopped. Try a different video.');};
    samples=[];alertUser();running=true;
    $('scrubBox').hidden=true;$('captureTime').hidden=false;
    $('radius').disabled=true;
    $('phase').textContent=mode==='camera'?'Recording':'Analysing';
    setStatus(mode==='camera'?'Keeping timing only':'Reading the brightness at the target');
    button('Stop and review','stop');
    $('captureTime').textContent='0.00 s';
    if(mode==='video'){scanVideo(token);return;}
    try{
      startAt=performance.now();
      collect(0);requestFrame();
      safetyTimer=setTimeout(()=>{if(token===generation && running)finishVideo();},Signal.MAX_TIME);
    } catch{if(token===generation)fail('Could not begin capture. Try Video or Tap.');}
  }
  function finishVideo(){
    if(!running)return;
    running=false;cancelFrame();
    const from=mode==='camera'?'camera':isClip?'clip':'video';
    if(mode==='video')feed.pause();
    let span=mode==='camera'?performance.now()-startAt:scanned;
    span=Math.min(Signal.MAX_TIME,Math.max(span,samples.at(-1)?.t||0));
    try {
      const q=Signal.analyse(samples,span);
      if(from!=='camera') q.text=(q.uncertain?'Check for missed flashes. ':'')+q.frames+' samples · 40 ms spacing';
      complete(q.data,from,q);
    } catch(e) {
      if(mode==='camera'){fail(e.message);return;}
      ready=false;prepared();$('captureTime').hidden=true;$('radius').disabled=false;
      $('phase').textContent='Re-aim';alertUser(e.message);
      feed.currentTime=0;samples=[];
    }
  }
  function padStatus(){
    $('taps').textContent=pulses.length;
    $('phase').textContent=down!==null?'On':pulses.length?'Recording':'Ready';
    $('undo').disabled=!pulses.length || down!==null;
    $('clearInput').hidden=!pulses.length && down===null;
    button('Finish pattern','stop',!pulses.length||down!==null);
    setStatus(down!==null?'LED on':pulses.length?'Last release at '+msText(pulses.at(-1)[1]-pulses[0][0]):'Press to start');
  }
  function press(){
    if(mode!=='tap'||down!==null)return;
    const now=Math.round(performance.now());
    if(pulses.length>=150){finishTap();return;}
    if(pulses.length && now-pulses.at(-1)[1]<40)return;
    if(origin===null){origin=now;autoEnd=setTimeout(finishTap,Signal.MAX_TIME);}
    if(now-origin>=Signal.MAX_TIME){finishTap();return;}
    down=now;alertUser();pad.classList.add('down');pad.querySelector('span').textContent='Release when off';padStatus();
  }
  function release(){
    if(down===null)return;
    const end=Math.min(origin+Signal.MAX_TIME,Math.max(down+1,Math.round(performance.now())));
    pulses.push([down,end]);down=null;pressedPointer=null;
    pad.classList.remove('down');pad.querySelector('span').textContent='Hold while lit';padStatus();
  }
  pad.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();pad.focus({preventScroll:true});pad.setPointerCapture(e.pointerId);pressedPointer=e.pointerId;press();
  };
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(e.pointerId===pressedPointer)release();};
  pad.oncontextmenu=e=>e.preventDefault();
  function key(e){
    return mode==='tap' && !document.querySelector('dialog[open]') &&
      (e.code==='Space'||e.code==='Enter') && (e.target===pad || e.target===document.body);
  }
  document.addEventListener('keydown',e=>{if(key(e)){e.preventDefault();if(!e.repeat)press();}});
  document.addEventListener('keyup',e=>{if(key(e)){e.preventDefault();release();}});
  pad.addEventListener('blur',()=>{if(pressedPointer===null)release();});
  window.addEventListener('blur',release);
  $('undo').onclick=()=>{pulses.pop();if(!pulses.length)resetPad();padStatus();pad.focus({preventScroll:true});};
  function finishTap(){
    if(mode!=='tap')return;
    release();
    if(!pulses.length)return;
    try {
      const t=Signal.manual(pulses);
      complete(t,'tap',{text:'Manual timing · Last release ends the take.'});
    }catch(err){alertUser(err.message);}
  }
  $('record').onclick=()=>mode==='tap'?finishTap():running?finishVideo():runVideo();
  $('clearInput').onclick=()=>start(mode);
  $('back').onclick=back;
  function suspend(){
    if(mode==='tap'){release();return;}
    if(mode==='camera'||running)fail('Capture stopped when the tab was hidden. Keep it open while recording.');
  }
  return {start,stop,suspend};
}
