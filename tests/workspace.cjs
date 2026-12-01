// Isolated Electron harness for built extension UI and actual background bundle.
// Chrome APIs, publisher pages and DOI/Scholar network responses are simulated.
const {app,BrowserWindow}=require('electron');
const {createServer}=require('node:http');
const {mkdtempSync,readFileSync,writeFileSync}=require('node:fs');
const path=require('node:path');const os=require('node:os');const assert=require('node:assert/strict');
const artifacts=mkdtempSync(path.join(os.tmpdir(),'hightex-research-workspace-'));app.setPath('userData',artifacts);app.disableHardwareAcceleration();
let server,origin,background,win,scholarWin,storage={},sent=[],messages=[],menus=[],sourceMode='publisher';
let desktopOnline=true,deferDesktop=false,releaseDesktop;const desktopReceipts=new Map(),desktopPosts=[];
const desktopWorkspace={id:'fixture',name:'My Research'};
const errors=[];let exitCode=0;let failLibraryWrites=false;let deferLibraryWrite=false;let releaseLibraryWrite;
const root=path.resolve(__dirname,'..');
const publisher='<html lang="en"><head><meta name="citation_title" content="Designing connected research systems"><meta name="citation_author" content="Doe, Jane"><meta name="citation_journal_title" content="Journal of Research &amp; Design"><meta name="citation_publication_date" content="2026/04/05"><meta name="citation_volume" content="12"><meta name="citation_issue" content="3"><meta name="citation_firstpage" content="10"><meta name="citation_lastpage" content="24"><meta name="citation_doi" content="10.1234/research"><meta name="citation_publisher" content="Research Press"></head><body></body></html>';
const fallbackPages={plain:'<html><head><title>Page title fallback</title><meta name="citation_author" content="Writer"><meta name="citation_publication_date" content="2026"><meta name="citation_title" content=" "/></head><body><h1>Secondary heading</h1></body></html>',heading:'<html><head><title> </title></head><body><h1>Heading-only source</h1></body></html>',empty:'<html><head></head><body></body></html>'};
fallbackPages.ieee='<html><head><title>IEEE tab</title></head><body><div class="document-title"><span>IEEE rendered fallback</span></div></body></html>';
fallbackPages.sciencedirect='<html><head><title>ScienceDirect source</title></head><body><div class="author-group"><a class="author"><span class="given-name">Jane</span><span class="surname">Doe</span></a></div></body></html>';
const sourceUrl=()=>sourceMode==='ieee'?'https://ieeexplore.ieee.org/document/123456':sourceMode==='sciencedirect'?'https://www.sciencedirect.com/science/article/pii/example':sourceMode==='publisher'?'https://publisher.example/research':sourceMode==='scholar'?'https://scholar.google.com/scholar?q=research':'https://fallback.example/'+sourceMode;
const scholarHtml='<div id="gs_res_ccl_mid">'+[1,2].map(i=>`<div class="gs_r gs_or" data-cid="source${i}"><h3 class="gs_rt"><a href="https://publisher.example/paper${i}">Scholar research paper ${i}</a></h3><div class="gs_a">J Doe, A Smith - Research Journal, 202${i} - Publisher</div><div class="gs_fl"><a href="/scholar?cites=${i}">Cited by ${i*12}</a><a href="/scholar?cluster=${i}">All versions</a></div></div>`).join('')+'</div><div id="gs_cit"><a class="gs_citi" href="https://scholar.googleusercontent.com/scholar.bib?test=1">BibTeX</a><a class="gs_citi" href="https://www.refworks.com">RefWorks</a></div>';
const networkBib='@article{fetched,title={Publisher-complete Scholar export},author={Doe, Jane and Smith, Alice},date={2024-06-10},journal={Publisher Journal},volume={8},number={2},pages={31--40},doi={10.1234/fetched}}';
const deadline=setTimeout(()=>{console.error('Workspace fixture deadline');app.exit(1)},90000);deadline.unref();
const exec=(code,target=win)=>target.webContents.executeJavaScript(`(async()=>await eval(${JSON.stringify(code)}))()`,true);
async function until(code,target=win){const end=Date.now()+12000;while(!await exec(`Boolean(${code})`,target)){if(Date.now()>end)throw Error('Timed out: '+code);await new Promise(resolve=>setTimeout(resolve,35))}}
const click=(selector,target=win)=>exec(`document.querySelector(${JSON.stringify(selector)}).click()`,target);
async function input(selector,value,target=win){await exec(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});const prototype=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`,target)}
async function screenshot(name,target=win){await exec('Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))).then(()=>new Promise(r=>requestAnimationFrame(()=>r())))',target);writeFileSync(path.join(artifacts,name),(await target.webContents.capturePage()).toPNG())}
function shim(role){return `<script>
const listeners=new Set();window.sent=[];window.copied=[];window.downloads=[];
const rpc=async(path,data)=>{const r=await fetch(path,{method:'POST',body:JSON.stringify(data)});const result=await r.json();if(result.error)throw Error(result.error);return result.data};
window.__storageChanged=changes=>listeners.forEach(fn=>fn(changes,'local'));
const sender=${JSON.stringify(role==='scholar'?{id:'fixture',url:'https://scholar.google.com/scholar?q=research',tab:{id:7}}:{id:'fixture',url:'chrome-extension://fixture/index.html'})};
window.chrome={runtime:{id:'fixture',getURL:path=>path.startsWith('icons/')?location.origin+'/'+path:'chrome-extension://fixture/'+path,sendMessage:message=>rpc('/message',{message,sender}),onInstalled:{addListener:fn=>window.install=fn},onStartup:{addListener:()=>{}},onMessage:{addListener:fn=>(window.handlers??=[]).push(fn)}},
alarms:{onAlarm:{addListener:fn=>window.alarm=fn},create:async()=>{},clear:async()=>true},
contextMenus:{removeAll:fn=>fn(),create:value=>rpc('/menu',value),onClicked:{addListener:fn=>window.contextMenu=fn}},
action:{openPopup:async()=>{}},tabs:{query:async()=>[await rpc('/tab',{})],get:async()=>await rpc('/tab',{}),create:async properties=>{window.sent.push(properties.url);await rpc('/tab-create',properties);return{id:8,url:properties.url}}},
scripting:{executeScript:async({files,func})=>{if(files){for(const file of files)(0,eval)(await(await fetch('/'+file)).text());return[{}]}const source=await rpc('/source',{});const doc=new DOMParser().parseFromString(source.html,'text/html');return[{result:await func(doc,source.url)}]}},
storage:{local:{get:keys=>rpc('/storage-get',keys),set:patch=>rpc('/storage-set',patch),remove:keys=>rpc('/storage-remove',keys)},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}};
Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>copied.push(value)}});
const create=URL.createObjectURL;URL.createObjectURL=blob=>{blob.text().then(text=>downloads.push(text));return create(blob)};
${role==='background'?`const nativeFetch=window.fetch;window.fetch=(url,options)=>{const href=typeof url==='string'?url:url instanceof URL?url.href:url.url;if(href.startsWith('http://127.0.0.1:23120/'))return rpc('/desktop-request',{href,options}).then(result=>new Response(JSON.stringify(result.body),{status:result.status}));if(href.startsWith('https://ieeexplore.ieee.org/rest/search/citation/format'))return Promise.resolve(new Response(JSON.stringify({data:'@article{ieee,title={Native IEEE registry capture},author={Doe, Jane},year={2025},volume={12}}'}),{status:200}));if(href.startsWith('https://scholar.')||href.startsWith('https://api.crossref.org/'))return Promise.resolve(new Response(${JSON.stringify(networkBib)},{status:200}));return nativeFetch(url,options)};`:''}
</script>`}
async function broadcast(changes){for(const target of[win,background,scholarWin])if(target&&!target.isDestroyed())await exec(`window.__storageChanged?.(${JSON.stringify(changes)})`,target)}
app.whenReady().then(async()=>{
 server=createServer(async(req,res)=>{try{
  if(req.method==='POST'){
   let raw='';for await(const chunk of req)raw+=chunk;const data=JSON.parse(raw||'null');let result;
   if(req.url==='/storage-get'){const keys=data===null?Object.keys(storage):Array.isArray(data)?data:[data];result=Object.fromEntries(keys.filter(key=>key in storage).map(key=>[key,storage[key]]))}
   else if(req.url==='/storage-set'){if(data['connector.library.v1']&&failLibraryWrites)throw Error('Fixture library write failed');if(data['connector.library.v1']&&deferLibraryWrite)await new Promise(resolve=>{releaseLibraryWrite=resolve});const changes={};for(const[key,value]of Object.entries(data)){changes[key]={oldValue:storage[key],newValue:value};storage[key]=value}setTimeout(()=>void broadcast(changes),0);result={}}
   else if(req.url==='/storage-remove'){const changes={};for(const key of Array.isArray(data)?data:[data]){changes[key]={oldValue:storage[key]};delete storage[key]}setTimeout(()=>void broadcast(changes),0);result={}}
   else if(req.url==='/message'){messages.push(data);result=await exec(`new Promise(resolve=>{let accepted=false;for(const handler of window.handlers||[]){const result=handler(${JSON.stringify(data.message)},${JSON.stringify(data.sender)},resolve);if(result===true){accepted=true;break}}if(!accepted)resolve({ok:false,error:'No handler'})})`,background)}
   else if(req.url==='/source'){if(sourceMode==='blocked')throw Error('Cannot access page');result={html:sourceMode==='publisher'?publisher:sourceMode==='scholar'?`<html lang="en"><head><title>Google Scholar</title></head><body>${scholarHtml}</body></html>`:fallbackPages[sourceMode],url:sourceUrl()}}
   else if(req.url==='/tab')result={id:7,title:'Research source',url:sourceUrl()};
   else if(req.url==='/tab-create'){sent.push(data.url);if(data.url==='hightex://reference/connect')desktopOnline=true;result={}}
   else if(req.url==='/desktop-request'){if(!desktopOnline)throw Error('HighTex is closed');if(data.href.endsWith('/status'))result={status:200,body:{app:'hightex',version:1,state:'ready',workspace:desktopWorkspace,token:'a'.repeat(64)}};else{assert.equal(data.options.headers.Authorization,'Bearer '+'a'.repeat(64));const request=JSON.parse(data.options.body);desktopPosts.push(request);assert.equal(request.workspaceId,desktopWorkspace.id);if(!desktopReceipts.has(request.id))desktopReceipts.set(request.id,{state:'saved',id:request.id,workspaceId:desktopWorkspace.id,workspaceName:desktopWorkspace.name,key:'desktop-'+desktopReceipts.size,savedAt:Date.now()});if(deferDesktop)await new Promise(resolve=>{releaseDesktop=resolve});result={status:200,body:desktopReceipts.get(request.id)}}}
   else if(req.url==='/menu'){menus.push(data);result={}}
   else throw Error('Unknown fixture RPC '+req.url);
   res.setHeader('content-type','application/json');res.end(JSON.stringify({data:result}));return;
  }
  if(req.url==='/background'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<html><head><meta charset="UTF-8">'+shim('background')+'</head><body><script src="/background.js"></script></body></html>');return}
  if(req.url==='/scholar'){res.setHeader('content-type','text/html; charset=utf-8');res.end('<html lang="en"><head><meta charset="UTF-8">'+shim('scholar')+'</head><body>'+scholarHtml+'<script src="/scholar.js"></script></body></html>');return}
  if(req.url==='/'||req.url?.startsWith('/?')){res.setHeader('content-type','text/html; charset=utf-8');res.end(readFileSync(path.join(root,'dist/index.html'),'utf8').replace('<head>','<head>'+shim('popup')));return}
  const file=path.join(root,'dist',new URL(req.url,'http://fixture').pathname.replace(/^\//,''));res.setHeader('content-type',file.endsWith('.css')?'text/css; charset=utf-8':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.woff2')?'font/woff2':file.endsWith('.png')?'image/png':'text/javascript; charset=utf-8');res.end(readFileSync(file));
 }catch(error){res.setHeader('content-type','application/json');res.statusCode=500;res.end(JSON.stringify({error:error.message}))}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
 background=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,backgroundThrottling:false}});background.webContents.on('console-message',event=>{if(event.level==='error'){errors.push(event.message);console.error('Background:',event.message)}});await background.loadURL(origin+'/background');await until('window.handlers?.length',background);
 await exec('install();void 0',background);await new Promise(r=>setTimeout(r,50));assert.equal(menus.length,2);
 win=new BrowserWindow({show:false,width:420,height:600,useContentSize:true,webPreferences:{contextIsolation:true,backgroundThrottling:false}});
 win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message)});
 win.webContents.session.on('will-download',(_event,item)=>item.cancel());
 await win.loadURL(origin+'/');await until('document.querySelector("[name=title]")?.value.includes("connected research")');
 await until('document.querySelector(".save-state")?.textContent.includes("My Research")');
 assert.equal(storage['connector.library.v1']?.length||0,0);assert.equal(desktopPosts.length,0);
 assert.equal(await exec('!!document.querySelector("[data-save-library]")'),false);
 assert(await exec('document.querySelectorAll("[data-metadata-editor] input,[data-metadata-editor] select,[data-metadata-editor] textarea").length>=22'));
 await screenshot('capture-popup.png');assert(await exec('document.querySelector("[data-send-desktop]").getBoundingClientRect().bottom<=innerHeight'));
 await click('[data-send-desktop]');await until('document.querySelector("[role=status]")?.textContent.includes("Tersimpan di HighTex")');
 assert.equal(desktopPosts.length,1);assert.equal(storage['connector.library.v1'][0].delivery,'saved');assert.equal(storage['connector.library.v1'][0].workspaceName,'My Research');
 await click('.segmented button:nth-child(3)');await until('document.querySelector(".preview-panel")');await screenshot('preview-popup.png');await click('.segmented button:first-child');
 await input('[name=publisherPlace]','Jakarta');failLibraryWrites=true;await click('[data-send-desktop]');await until('document.querySelector("[role=alert]")?.textContent.includes("Fixture library write failed")');
 assert.equal(desktopPosts.length,1);failLibraryWrites=false;await click('[data-send-desktop]');await until('document.querySelector("[role=status]")?.textContent.includes("Tersimpan di HighTex")');
 await input('[name=title]','Saving before acknowledgement');deferDesktop=true;await click('[data-send-desktop]');
 for(let index=0;!releaseDesktop&&index<100;index++)await new Promise(resolve=>setTimeout(resolve,20));assert(releaseDesktop);assert.equal(storage['connector.library.v1'][0].delivery,'queued');
 assert.equal(await exec('!!document.querySelector("[role=status]")'),false);
 await input('[name=title]','Newer draft while saving');deferDesktop=false;releaseDesktop();releaseDesktop=null;
 await until('!document.querySelector("[data-send-desktop]").disabled');assert(await exec('!!document.querySelector(".save-state.unsaved")'));
 assert(await exec('document.querySelector("[role=status]").textContent.includes("Perubahan terbaru belum dikirim")'));assert.equal(storage['connector.editor.v2'].fields.title,'Newer draft while saving');assert(storage['connector.library.v1'][0].bibtex.includes('Saving before acknowledgement'));
 await click('[data-send-desktop]');await until('!document.querySelector(".save-state.unsaved")');
 await input('[name=publishedDate]','2026-04-');await win.reload();await until('document.querySelector("[name=publishedDate]")?.value==="2026-04-"');await input('[name=publishedDate]','2026-04-05');
 await click('[data-send-desktop]');await until('!document.querySelector("[data-send-desktop]").disabled');
 await click('[aria-label="Riwayat"]');await until('document.querySelector("[data-library-id]")');assert(await exec('document.querySelector(".delivery-label").textContent.includes("Tersimpan di HighTex")'));await screenshot('history-popup.png');
 await input('[aria-label="Cari riwayat"]','missing research');await until('document.querySelector(".empty-state")');await input('[aria-label="Cari riwayat"]','Newer');await until('document.querySelector("[data-library-id]")');await input('[aria-label="Cari riwayat"]','');
 await click('[aria-label="Tambah favorit"]');await until('document.querySelector(".starred")');
 await click('[aria-label="Impor & DOI"]');await input('[aria-label="BibTeX untuk diimpor"]','@book{one,title={Imported source one},author={Writer},year={2025}}\n@book{two,title={Imported source two},author={Editor},year={2024}}');
 await click('.import-bottom button');await until('document.querySelectorAll("[data-library-id]").length===3');assert(storage['connector.library.v1'].every(record=>record.delivery==='saved'));
 await click('[aria-label="Pilih semua referensi"]');await click('.history-tools summary');await click('.library-filters button:last-child');await until('downloads.length===1');assert((await exec('downloads[0]')).includes('Imported source two'));
 await click('[aria-label="Impor & DOI"]');await input('[aria-label="DOI untuk dicari"]','10.1234/fetched');await click('.doi-input button');await until('document.querySelector("[name=title]")?.value.includes("Publisher-complete")');await until('!document.querySelector(".doi-input button")');
 assert.equal(storage['connector.library.v1'].length,4);
 const doiRecordId=storage['connector.library.v1'].find(record=>record.bibtex.includes('Publisher-complete')).id;await input('[name=publisherPlace]','Bandung');await click('[data-send-desktop]');await until('!document.querySelector("[data-send-desktop]").disabled');assert.equal(storage['connector.library.v1'].length,4);assert(storage['connector.library.v1'].find(record=>record.id===doiRecordId).bibtex.includes('Bandung'));
 sourceMode='scholar';await win.reload();await until('document.querySelector("[name=title]")?.value==="Google Scholar"');assert.equal(storage['connector.library.v1'].length,4);
 await click('[aria-label="Google Scholar"]');await click('.scholar-hero .primary');await until('document.querySelectorAll(".scholar-card").length===2');
 await click('[aria-label="Pilih semua hasil Scholar"]');await click('.selection-bar .primary');await until('document.querySelector("[role=status]")?.textContent.includes("2 referensi tersimpan")');assert.equal(storage['connector.library.v1'].length,6);await screenshot('scholar-popup.png');
 scholarWin=new BrowserWindow({show:false,width:1050,height:760,webPreferences:{contextIsolation:true,backgroundThrottling:false}});await scholarWin.loadURL(origin+'/scholar');await until('document.querySelectorAll("[data-hightex-result]").length===2',scholarWin);
 await click('[data-hightex-export]',scholarWin);await until('document.querySelector("[data-hightex-export]").textContent.includes("Tersimpan")',scholarWin);assert.equal(storage['connector.library.v1'].length,6);
 await exec('document.querySelector(".gs_rt a").textContent="Updated Scholar title";void 0',scholarWin);await new Promise(resolve=>setTimeout(resolve,100));await click('[data-hightex-result="source1"] .htx-button',scholarWin);
 await until('document.querySelector("[data-hightex-result=source1] .htx-button").textContent.includes("Tersimpan")',scholarWin);assert.equal(storage['connector.library.v1'].length,7);
 assert.equal(await exec('document.querySelectorAll("[data-hightex-toolbar]").length',scholarWin),1);await screenshot('scholar-page-actions.png',scholarWin);
 await win.loadURL(origin+'/?workspace=1');win.setSize(1400,920);await until('document.querySelector(".expanded")');await click('[aria-label="Riwayat"]');await until('document.querySelectorAll("[data-library-id]").length===7');await screenshot('workspace-history.png');
 await click('[aria-label="Ganti tema"]');await until('document.documentElement.dataset.theme==="dark"');await screenshot('history-dark.png');
 sourceMode='plain';desktopOnline=false;await win.loadURL(origin+'/');win.setContentSize(420,600);await until('document.querySelector("[name=title]")?.value==="Page title fallback"');
 await click('[data-send-desktop]');await until('document.querySelector("[role=status]")?.textContent.includes("Tersimpan di HighTex")');assert(sent.includes('hightex://reference/connect'));assert.equal(storage['connector.library.v1'].length,8);assert(storage['connector.library.v1'].every(record=>record.delivery==='saved'));
 sourceMode='blocked';await win.reload();await until('document.querySelector("[name=title]")?.value==="Research source"');assert.equal(await exec('!!document.querySelector("[role=alert]")'),false);await screenshot('blocked-page-fallback.png');
 sourceMode='empty';await win.reload();await until('document.querySelector("[name=title]")?.value==="https://fallback.example/empty"');assert.equal(storage['connector.library.v1'].length,8);
 sourceMode='ieee';await win.reload();await until('document.querySelector("[name=title]")?.value==="Native IEEE registry capture"');assert.equal(await exec('document.querySelector("[name=volume]").value'),'12');
 sourceMode='sciencedirect';await win.reload();await until('document.querySelector("[name=title]")?.value==="ScienceDirect source"');assert.equal(await exec('document.querySelector(".name-pair input").value'),'Jane');
 const blocked=await exec(`new Promise(resolve=>handlers[0]({action:'connector:desktop:save',ids:['x']},{id:'untrusted',url:'https://attacker.example'},resolve))`,background);assert.equal(blocked.ok,false);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({result:'PASS',artifacts,scope:'one save action, automatic Desktop detection/open/retry via simulated Chrome/network, no fake saved state before acknowledgement, newer edits during pending delivery, persistent drafts, history receipts, batch import/DOI/Scholar saves, translator bundle/registry/fallback, export/theme/full tab and sender guard; actual Desktop persistence is checked in the separate main IPC/IndexedDB fixture'}));
}).catch(error=>{exitCode=1;console.error(error);console.error(JSON.stringify({artifacts,errors}));}).finally(async()=>{clearTimeout(deadline);scholarWin?.destroy();win?.destroy();background?.destroy();server?.close();app.exit(exitCode)});
