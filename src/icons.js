const shapes={
  pulse:'M2 12h5l3-9 4 18 3-12 2 3h3',
  help:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M9 9a3 3 0 1 1 5 2.3Q12 12.5 12 14m0 3h.01',
  git:'M8.5 20C6 21 5 19 4 18c-.5-.8-1-1-1.5-1.1M9 22v-3c0-1.3.1-1.7.6-2.3-3-.3-6.1-1.3-6.1-6.3 0-1.4.4-2.6 1.4-3.6-.2-.5-.8-2 .1-4 0 0 1.2-.4 4.1 1.5a14 14 0 0 1 6 0c3-1.9 4.1-1.5 4.1-1.5.8 2 .3 3.5.1 4 1 1 1.4 2.2 1.4 3.6 0 5-3.2 6-6.1 6.3.5.6.7 1.2.7 2.3v3',
  download:'M12 3v12M7 10l5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  share:'M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0m12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 10.5l6-4M9 13.5l6 4',
  chip:'M6 5h12q1 0 1 1v12q0 1-1 1H6q-1 0-1-1V6q0-1 1-1ZM9 9h6v6H9ZM2 9h3m-3 6h3M19 9h3m-3 6h3M9 2v3m6-3v3M9 19v3m6-3v3',
  camera:'M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  film:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM10 8.5l5 3.5-5 3.5Z',
  finger:'M8 11V5a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v4q0 7-6 7h-2q-3 0-5-3l-4-6q-.8-2 1.3-2Q5 11 8 14z',
  down:'M6 9l6 6 6-6', play:'M7 4L20 12 7 20Z', pause:'M7 5h3v14H7zm7 0h3v14h-3Z',
  reset:'M3 5v6h6M4 10a8.5 8.5 0 1 1 1 6',loop:'M3 11V9a4 4 0 0 1 4-4h13l-3-3m3 3-3 3m4 5v2a4 4 0 0 1-4 4H4l3 3m-3-3 3-3',
  repeat:'M3 11V9a4 4 0 0 1 4-4h13l-3-3m3 3-3 3m4 5v2a4 4 0 0 1-4 4H4l3 3m-3-3 3-3',
  width:'M3 6v12m18-12v12M6 12h12M9 9l-3 3 3 3m6-6 3 3-3 3',
  pie:'M10 3a9 9 0 1 0 11 11H10ZM14 2v8h8a9 9 0 0 0-8-8Z',
  clock:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20m0 4v6l4 2',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5V4q0-2-2-2H5Q3 2 3 4v9q0 2 2 2',
  record:'M12 4a8 8 0 1 0 .01 0Z',stop:'M5 5h14v14H5Z',
  square:'M2 17h4V7h6v10h6V7h4', list:'M8 6h13M8 12h13M8 18h13M3 6h.2M3 12h.2M3 18h.2',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 4v3',
  file:'M14 2H6Q4 2 4 4v16q0 2 2 2h12q2 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h6',x:'M5 5l14 14M5 19 19 5'
};
function icon(name){
  const fill=['play','pause','record','stop'].includes(name)?'currentColor':'none';
  return '<svg viewBox="0 0 24 24" aria-hidden="true" class="icon" fill="'+fill+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[name]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
