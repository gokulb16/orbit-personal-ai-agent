'use strict';
const $=s=>document.querySelector(s);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const value=id=>$('#'+id).value;
let state={google:{},whatsapp:{},connectors:[],activity:[],model:''},csrf='',online=false,history=[],lastResult=null,pendingInstall=null,chatBusy=false,generation=0;
const definitions={
 'gmail.search':{title:'Gmail · Search inbox',fields:[['query','Gmail search query','text','is:unread',false]]},
 'gmail.read':{title:'Gmail · Read email',fields:[['id','Message ID','text','',true]]},
 'gmail.send':{title:'Gmail · Send email',fields:[['to','Recipient email','email','',true],['subject','Subject','text','',true],['body','Message','textarea','',true]]},
 'calendar.list':{title:'Calendar · View upcoming events',fields:[['days','Number of days','number','7',true]]},
 'calendar.create':{title:'Calendar · Create event',fields:[['title','Event title','text','',true],['start','Start (local time)','datetime-local','',true],['end','End (local time)','datetime-local','',true],['description','Description','textarea','',false],['location','Location','text','',false]]},
 'calendar.update':{title:'Calendar · Update event',fields:[['id','Event ID','text','',true],['title','New title','text','',true],['start','Start (local time)','datetime-local','',true],['end','End (local time)','datetime-local','',true],['description','Description','textarea','',false],['location','Location','text','',false]]},
 'calendar.delete':{title:'Calendar · Delete event',fields:[['id','Event ID','text','',true]]},
 'tasks.lists':{title:'Google Tasks · View task lists',fields:[['page_token','Page token (optional)','text','',false]]},
 'tasks.list':{title:'Google Tasks · View reminders',fields:[['list_id','Task list ID (default if blank)','text','',false],['include_completed','Include completed? (yes or no)','text','no',false],['page_token','Page token (optional)','text','',false]]},
 'tasks.create':{title:'Google Tasks · Create reminder',fields:[['title','Reminder title','text','',true],['due','Due date (optional)','date','',false],['notes','Notes','textarea','',false],['list_id','Task list ID (default if blank)','text','',false]]},
 'tasks.complete':{title:'Google Tasks · Complete reminder',fields:[['list_id','Task list ID (default if blank)','text','',false],['id','Task ID','text','',true]]},
 'tasks.reopen':{title:'Google Tasks · Reopen reminder',fields:[['list_id','Task list ID (default if blank)','text','',false],['id','Task ID','text','',true]]},
 'calendar.reminder':{title:'Calendar · Create timed reminder',fields:[['title','Reminder title','text','',true],['at','Alert date and time (local)','datetime-local','',true],['description','Notes','textarea','',false]]},
 'whatsapp.open':{title:'WhatsApp · Prepare personal message',fields:[['to','International number (with country code)','tel','',true],['body','Message text','textarea','',true]]},
 'whatsapp.send':{title:'WhatsApp Business · Send message',fields:[['to','International number (with country code)','tel','',true],['body','Message text','textarea','',true]]}
};
function alertBox(text,ok=false){const a=$('#alert');a.textContent=text;a.className=ok?'alert ok':'alert';a.hidden=false;a.scrollIntoView({block:'nearest'});}
function clearAlert(){$('#alert').hidden=true}
async function api(path,data){return OrbitBrowser.api(path,data||{})}
function badge(id,text,good){const b=$('#'+id);b.textContent=text;b.classList.toggle('good',good)}
async function refresh(silent=false){
 state=OrbitBrowser.status();online=true;
 $('#server-state').innerHTML='<i></i> Browser workspace ready';
 renderState();if(!silent)clearAlert();return true
}
function renderState(){
 const g=state.google.connected,w=state.whatsapp.configured;
 for(const [id,granted] of [['gmail-badge',state.google.gmail],['cal-badge',state.google.calendar],['tasks-badge',state.google.tasks],['tasks-connect-badge',state.google.tasks],['google-connect-badge',g]])badge(id,granted?'Authorized':state.google.configured?'Sign-in needed':'Not connected',granted);
 badge('wa-badge',w?'Business configured':'Manual send',w);
 $('#model-indicator').textContent=state.model?'Local model · '+state.model:'Local AI model not selected';
 $('#google-auth').disabled=!state.google.configured;
 $('#google-disconnect').hidden=!state.google.configured;
 $('#wa-disconnect').hidden=!w;
 if(w){$('#wa-id').value=state.whatsapp.phone_id;$('#wa-version').value=state.whatsapp.version}
 renderConnectors();renderActivity();renderActionOptions();
}
function show(view){
 for(const n of document.querySelectorAll('.view'))n.hidden=n.id!==view;
 for(const n of document.querySelectorAll('.nav')){n.classList.toggle('active',n.dataset.view===view);n.setAttribute('aria-current',n.dataset.view===view?'page':'false')}
 $('#page-title').textContent=view[0].toUpperCase()+view.slice(1);clearAlert();window.scrollTo(0,0)
}
function renderConnectors(){
 const list=$('#custom-list');list.replaceChildren();
 if(!state.connectors.length){list.append(el('p','No custom connections yet.','fine'));return}
 for(const c of state.connectors){
  const row=el('div',undefined,'connector-entry'),info=el('div');
  info.append(el('strong',c.name),el('small',c.method+' · '+c.url));
  const rm=el('button','Remove','text-btn danger');rm.onclick=async()=>{if(!confirm('Remove '+c.name+' from Orbit?'))return;try{await api('connectors/remove',{id:c.id});await refresh();alertBox('Connection removed.',true)}catch(e){alertBox(e.message)}};
  row.append(info,rm);list.append(row)
 }
}
function renderActivity(){
 const list=$('#activity-list');list.replaceChildren();
 if(!state.activity.length){list.append(el('p','No approved actions yet.','empty'));return}
 for(const a of state.activity){
  const row=el('div',undefined,'activity-entry'),info=el('div');info.append(el('strong',definitions[a.action]?.title||a.action),el('small',new Date(a.time).toLocaleString()));
  row.append(info,el('span',a.ok?'Completed':'Failed','badge'+(a.ok?' good':'')));list.append(row)
 }
}
function renderActionOptions(){
 const sel=$('#action-select'),old=sel.value;sel.replaceChildren();
 for(const [k,v] of Object.entries(definitions)){const o=el('option',v.title);o.value=k;sel.append(o)}
 for(const c of state.connectors){const o=el('option','Connected app · '+c.name);o.value='custom:'+c.id;sel.append(o)}
 if([...sel.options].some(o=>o.value===old))sel.value=old;
 // Preserve in-progress form when refreshing status.
 if($('#action-fields').dataset.action!==sel.value)renderFields()
}
function renderFields(prefill={}){
 const key=value('action-select'),box=$('#action-fields');box.replaceChildren();box.dataset.action=key;
 let fields=definitions[key]?.fields;
 if(key.startsWith('custom:')){
  const c=state.connectors.find(c=>c.id===key.slice(7));if(!c)return;
  box.append(el('p',c.description||c.url,'fine'));fields=[['data','JSON object (allowed keys: '+(c.fields.join(', ')||'none')+')','textarea',JSON.stringify(Object.fromEntries(c.fields.map(k=>[k,''])),null,2),true]]
 }
 for(const [name,label,type,def,required] of fields||[]){
  const l=el('label',label),f=el(type==='textarea'?'textarea':name==='include_completed'?'select':'input');f.name=name;if(f.tagName==='SELECT'){for(const [opt,label] of [['no','Open reminders only'],['yes','Include completed reminders']]){const o=el('option',label);o.value=opt;f.append(o)}}else if(type!=='textarea')f.type=type;
  f.required=required;f.value=prefill[name]??def;f.autocomplete='off';
  if(type==='number'){f.min=1;f.max=30;f.step=1}
  l.append(f);box.append(l)
 }
 if(key==='tasks.create')box.append(el('p','Google Tasks saves a due date, not an exact alert time. Use Calendar · Create timed reminder for an exact-time notification.','fine'));
 if(key==='calendar.reminder')box.append(el('p','Creates a 5-minute transparent event with a Calendar notification at its start. Enable Calendar notifications on your device.','fine'));
}
function setAction(key,prefill={}){
 show('actions');$('#action-select').value=key;renderFields(prefill);$('#manual-preview').replaceChildren();$('#action-hint').hidden=false;$('#results').hidden=true;
 $('#action-form').scrollIntoView({block:'nearest'});
}
function formatLocal(v){const d=new Date(v);if(!Number.isFinite(d.valueOf()))throw new Error('Enter a valid date and time.');const offset=-d.getTimezoneOffset(),sign=offset>=0?'+':'-',n=Math.abs(offset),pad=x=>String(x).padStart(2,'0');return v+':00'+sign+pad(Math.floor(n/60))+':'+pad(n%60)}
function getAction(){
 const key=value('action-select'),p={};
 for(const f of $('#action-fields').querySelectorAll('input,textarea,select')){
  p[f.name]=f.type==='datetime-local'?formatLocal(f.value):f.type==='number'?Number(f.value):f.value
 }
 if(key.startsWith('custom:')){let data;try{data=JSON.parse(p.data)}catch(e){throw new Error('Enter a valid JSON object.')}return {action:'custom.run',params:{connector_id:key.slice(7),data}}}
 return {action:key,params:p}
}
function renderPreview(p,target){
 const box=$(target);box.replaceChildren();const card=el('article',undefined,'preview');
 card.append(el('span',p.write?'REVIEW REQUIRED':'READ REQUEST','badge'),el('h3',p.title));
 const dl=el('dl');
 for(const [k,v] of Object.entries({...p.context,...p.params})){if(k==='revision')continue;dl.append(el('dt',k.replaceAll('_',' ')),el('dd',typeof v==='object'?JSON.stringify(v,null,2):String(v)))}
 card.append(dl,el('p',p.action==='whatsapp.open'?'This opens a draft link; you send it manually in WhatsApp.':p.write?'Review these details. Approval runs this action once.':'Review the requested data before retrieving it.','fine'));
 const controls=el('div',undefined,'preview-actions'),approve=el('button',p.write?'Approve action':'Retrieve data','primary'),cancel=el('button','Cancel','secondary');
 controls.append(approve,cancel);card.append(controls);box.append(card);
 approve.onclick=async()=>{
  approve.disabled=true;cancel.disabled=true;approve.textContent='Working…';
  try{const result=await api('execute',{id:p.id});box.replaceChildren();lastResult=result;
   if(target==='#chat-preview'){addMessage('assistant','Action completed. Review the result below.',false);const output=el('div',undefined,'panel');renderResult(result,output);$('#messages').append(output);scrollChat();}
   else {$('#results').hidden=false;$('#action-hint').hidden=true;renderResult(result,$('#result-content'))}
   await refresh(true);alertBox(p.action==='whatsapp.open'?'Draft prepared; nothing sent yet.':'Action completed.',true);
  }catch(e){box.replaceChildren();alertBox(e.message)}
 };
 cancel.onclick=async()=>{cancel.disabled=true;approve.disabled=true;try{await api('cancel',{id:p.id})}catch(e){}box.replaceChildren();alertBox('Action cancelled.',true)};
}
function renderResult(result,target){
 target.replaceChildren();
 if(result.open_url){
  let u;try{u=new URL(result.open_url)}catch(e){return}
  if(u.origin==='https://wa.me'){target.append(el('p',result.notice));const a=el('a','Open draft in WhatsApp ↗','action-url');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';target.append(a)}
 }else if(Array.isArray(result.emails)){
  if(!result.emails.length)target.append(el('p','No matching messages.','empty'));
  for(const m of result.emails){const row=el('div',undefined,'result-row');row.append(el('h3',m.subject||'(No subject)'),el('p',m.from+' · '+m.date),el('p',m.snippet||''),el('code','ID: '+m.id));const b=el('button','Read email →','text-btn');b.onclick=()=>setAction('gmail.read',{id:m.id});const controls=el('div');controls.append(b);row.append(controls);target.append(row)}
 }else if(Array.isArray(result.task_lists)){
  if(!result.task_lists.length)target.append(el('p','No task lists found.','empty'));
  for(const l of result.task_lists){const row=el('div',undefined,'result-row');row.append(el('h3',l.title));const b=el('button','View reminders →','text-btn'),c=el('button','Add reminder →','text-btn');b.onclick=()=>setAction('tasks.list',{list_id:l.id});c.onclick=()=>setAction('tasks.create',{list_id:l.id});const controls=el('div',undefined,'event-actions');controls.append(b,c);row.append(controls);target.append(row)}
  if(result.next_page_token){const b=el('button','Next task lists →','secondary');b.onclick=()=>setAction('tasks.lists',{page_token:result.next_page_token});target.append(b)}
 }else if(Array.isArray(result.tasks)||result.task){
  const items=result.tasks||[result.task];
  if(!items.length)target.append(el('p','No reminders in this list.','empty'));
  for(const t of items){const row=el('div',undefined,'result-row');row.append(el('h3',t.title),el('p',(t.status==='completed'?'Completed':'Open')+' · '+(t.due?'Due '+t.due:'No due date')),el('p',t.notes||''));
   const b=el('button',t.status==='completed'?'Reopen reminder →':'Mark complete →','text-btn');b.onclick=()=>setAction(t.status==='completed'?'tasks.reopen':'tasks.complete',{list_id:result.list_id,id:t.id});row.append(b);target.append(row)}
  if(result.next_page_token){const b=el('button','Next reminders →','secondary');b.onclick=()=>setAction('tasks.list',{list_id:result.list_id,include_completed:result.include_completed?'yes':'no',page_token:result.next_page_token});target.append(b)}
  if(result.task){const b=el('button','View reminders →','secondary');b.onclick=()=>setAction('tasks.list',{list_id:result.list_id,include_completed:'yes'});target.append(b)}
 }else if(Array.isArray(result.events)){
  if(!result.events.length)target.append(el('p','No events in this period.','empty'));
  for(const e of result.events){const row=el('div',undefined,'result-row');const start=e.start?.dateTime||e.start?.date||'';const end=e.end?.dateTime||e.end?.date||'';
   row.append(el('h3',e.title),el('p',start+' → '+end),el('p',e.location||''),el('code','ID: '+e.id));
   const b=el('button','Prepare deletion →','text-btn danger');b.onclick=()=>setAction('calendar.delete',{id:e.id});row.append(el('div',undefined,'event-actions'));row.lastChild.append(b);target.append(row)
  }
 }else{
  const pre=el('pre',JSON.stringify(result,null,2));target.append(pre)
 }
}
function scrollChat(){$('#messages').scrollTop=$('#messages').scrollHeight}
function addMessage(role,content,remember=true){const list=$('#messages');list.querySelector('.welcome')?.remove();const msg=el('div',undefined,'message '+role);msg.append(el('span',role==='user'?'You':'Orbit','who'),el('span',content));list.append(msg);if(remember)history.push({role,content});scrollChat()}
async function ask(message){
 if(chatBusy||!message.trim())return;
 show('assistant');chatBusy=true;const gen=generation;const past=history.slice(-8);addMessage('user',message);$('#chat-input').value='';$('#send').disabled=true;$('#send').textContent='Thinking…';$('#chat-preview').replaceChildren();
 try{const r=await api('chat',{message,history:past,context:lastResult});if(gen!==generation)return;addMessage('assistant',r.reply||'Review the action below.');if(r.proposal)renderPreview(r.proposal,'#chat-preview');}
 catch(e){if(gen===generation)addMessage('assistant',e.message,false)}
 finally{chatBusy=false;$('#send').disabled=false;$('#send').textContent='Send ↑'}
}
function safeRun(fn){return async e=>{e?.preventDefault();clearAlert();const b=e?.submitter||e?.currentTarget;if(b&&b.tagName==='BUTTON')b.disabled=true;try{await fn(e)}catch(err){alertBox(err.message)}finally{if(b&&b.tagName==='BUTTON')b.disabled=false}}}
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 if(t.dataset.view)show(t.dataset.view);
 if(t.dataset.go)show(t.dataset.go);
 if(t.dataset.act)setAction(t.dataset.act);
 if(t.dataset.prompt){show('assistant');$('#chat-input').value=t.dataset.prompt;$('#chat-input').focus()}
});
$('#action-select').addEventListener('change',()=>renderFields());
$('#action-form').addEventListener('submit',safeRun(async()=>{const p=await api('propose',getAction());$('#results').hidden=true;$('#action-hint').hidden=true;renderPreview(p,'#manual-preview')}));
$('#chat-form').addEventListener('submit',e=>{e.preventDefault();ask(value('chat-input'))});
$('#chat-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ask(value('chat-input'))}});
$('#clear-chat').onclick=()=>{generation++;history=[];lastResult=null;$('#messages').replaceChildren(el('div','Start a new conversation below.','empty'));$('#chat-preview').replaceChildren()};
$('#summarize').onclick=()=>{show('assistant');$('#chat-input').value='Summarize my latest action result and explain what I should do next.';$('#chat-input').focus()};
$('#refresh').onclick=()=>refresh();
$('#scan-models').onclick=safeRun(async()=>{const r=await api('models');const sel=$('#model-select');sel.replaceChildren();for(const name of r.models){const o=el('option',name);o.value=name;sel.append(o)}if(r.models.includes(state.model))sel.value=state.model;if(!r.models.length){sel.append(el('option','No installed models'));alertBox('Ollama is running but no models found. Install one using ollama pull qwen2.5:3b.')}else alertBox(r.models.length+' local model(s) detected.',true)});
$('#model-form').addEventListener('submit',safeRun(async()=>{await api('model',{model:value('model-select')});await refresh();alertBox('Local model selected.',true)}));
$('#google-form').addEventListener('submit',safeRun(async()=>{await api('google/configure',{client_id:value('client-id')});$('#google-form').reset();await refresh();alertBox('Client ID saved. Start Google sign-in.',true)}));
$('#google-auth').onclick=safeRun(async()=>{const r=await api('google/auth');await refresh();alertBox(r.complete?'Google authorized for this session.':'Some permissions were not granted. Authorize again for all requested features.',r.complete)});
$('#google-disconnect').onclick=safeRun(async()=>{if(!confirm('Forget the local Google authorization and credentials?'))return;await api('google/disconnect');$('#auth-link').replaceChildren();await refresh();alertBox('Google connection forgotten. Revoke access in Google Account if needed.',true)});
$('#wa-form').addEventListener('submit',safeRun(async()=>{await api('whatsapp/configure',{phone_id:value('wa-id'),version:value('wa-version'),token:value('wa-token')});$('#wa-token').value='';await refresh();alertBox('Business credentials kept for this browser session. Test with an opted-in recipient in an allowed conversation window.',true)}));
$('#wa-disconnect').onclick=safeRun(async()=>{if(!confirm('Forget WhatsApp Business token locally?'))return;await api('whatsapp/disconnect');$('#wa-form').reset();await refresh();alertBox('Business connection removed.',true)});
$('#connector-form').addEventListener('submit',safeRun(async()=>{await api('connectors/add',{name:value('c-name'),description:value('c-desc'),url:value('c-url'),method:value('c-method'),fields:value('c-fields'),token:value('c-token')});$('#connector-form').reset();await refresh();alertBox('New connector added for this session. Use it in Actions or ask the assistant.',true)}));
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();pendingInstall=e;$('#install').hidden=false});
$('#install').onclick=async()=>{if(!pendingInstall){alertBox('In Chrome or Edge, open the browser menu and choose Install app / Apps → Install this site as an app. If already installed, open it from your Start menu.',true);return;}await pendingInstall.prompt();await pendingInstall.userChoice;pendingInstall=null;$('#install').hidden=true};
window.addEventListener('appinstalled',()=>{$('#install').hidden=true;pendingInstall=null;alertBox('Orbit installed on your device.',true)});
window.addEventListener('focus',()=>refresh(true));
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
$('#site-origin').textContent=location.origin;$('#google-origin').textContent=location.origin;renderActionOptions();refresh();
