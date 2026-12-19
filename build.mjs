// Bundle into one HTML file so the recorder also works without network access.
import {readFileSync, writeFileSync} from 'node:fs';
const source = name=>readFileSync(new URL('src/'+name,import.meta.url));
const page=source('app.html').toString().replace(/@@([\w.-]+)@@/g,(_,name)=>{
  const bytes=source(name);
  if (name.endsWith('.svg')) return 'data:image/svg+xml;base64,'+bytes.toString('base64');
  if (name.endsWith('.mp4')) return 'data:video/mp4;base64,'+bytes.toString('base64');
  return bytes.toString();
});
writeFileSync(new URL('index.html',import.meta.url),page);
