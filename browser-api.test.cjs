const {readFileSync}=require('node:fs');const {webcrypto}=require('node:crypto');const vm=require('node:vm');const assert=require('node:assert/strict');
let store={},requests=[],googleConsent=0;
const scopes=['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/gmail.send','https://www.googleapis.com/auth/calendar.events','https://www.googleapis.com/auth/tasks'];
let grantedScopes=scopes,aiAction='calendar.list';
const make=(payload,status=200)=>({ok:status>=200&&status<300,status,text:async()=>JSON.stringify(payload)});
const context={
 localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},crypto:webcrypto,URL,URLSearchParams,Date,Intl,TextEncoder,TextDecoder,Uint8Array,btoa,atob,AbortSignal,setTimeout,clearTimeout,console,
 fetch:async (u,o)=>{requests.push({url:u,options:o});if(u.includes('/api/tags'))return make({models:[{name:'local:3b',size:42},{name:'foo:cloud',size:2},{name:'remote',size:1,remote_host:'other'}]});if(u.includes('/api/chat'))return make({message:{content:JSON.stringify({reply:'Review this request.',action:aiAction,params:aiAction==='calendar.list'?{days:7}:{title:'Study',due:'2027-01-10'}})}});if(u.includes('gmail.googleapis.com')&&u.includes('/send'))return make({id:'sent'});if(u.includes('tasks.googleapis.com')){if(u.includes('/users/@me/lists'))return make({items:[{id:'study/list',title:'Study'}],nextPageToken:'list-next'});if(o.method==='POST'){const b=JSON.parse(o.body);return make({id:'task/id',...b,status:'needsAction'})}if(o.method==='PATCH')return make({id:'task/id',title:'Study',status:JSON.parse(o.body).status});return make({items:[{id:'task/id',title:'Study',due:'2027-01-10T00:00:00.000Z',status:'needsAction'}],nextPageToken:'task-next'});}if(u.includes('calendar/v3'))return make({id:'evt',summary:'Meeting',items:[{id:'evt',summary:'Meeting'}]});if(u.includes('api.example.com'))return make({ok:true});return make({messages:[]})},
 google:{accounts:{oauth2:{initTokenClient:config=>({requestAccessToken:()=>{googleConsent++;config.callback({access_token:'fake-oauth-secret',scope:grantedScopes.join(' '),expires_in:3600})}})}}}
};
context.window=context;vm.createContext(context);vm.runInContext(readFileSync('browser-api.js','utf8'),context);
const {api,status}=context.OrbitBrowser;
(async()=>{
 assert.equal(status().google.configured,false);
 await api('google/configure',{client_id:'test.apps.googleusercontent.com'});assert.equal(status().google.configured,true);
 await api('google/auth');assert.equal(googleConsent,1);assert.equal(status().google.connected,true);
 let p=await api('propose',{action:'gmail.send',params:{to:'person@example.com',subject:'Hi',body:'Hello'}});
 assert.equal(requests.length,0);assert.equal(p.write,true);let out=await api('execute',{id:p.id});assert.equal(out.sent,true);
 assert.equal(requests[0].options.headers.Authorization,'Bearer fake-oauth-secret');assert.equal(requests[0].options.redirect,'error');
 await assert.rejects(api('execute',{id:p.id}));
 let w=await api('propose',{action:'whatsapp.open',params:{to:'+(91) 90000-00000',body:'Hi & thanks'}});
 let result=await api('execute',{id:w.id});assert.match(result.open_url,/^https:\/\/wa.me\/919000000000\?text=Hi%20%26%20thanks$/);
 await assert.rejects(api('propose',{action:'calendar.create',params:{title:'Meeting',start:'2027-01-01T11:30+05:30',end:'2027-01-01T10:30+05:30'}}));
 await api('connectors/add',{name:'Example',url:'https://api.example.com/tasks',method:'POST',fields:'title',token:'fake-custom-secret'});
 let c=status().connectors[0];assert.equal(c.token,undefined);assert.rejects(api('propose',{action:'custom.run',params:{connector_id:c.id,data:{unexpected:'x'}}}));
 let cPreview=await api('propose',{action:'custom.run',params:{connector_id:c.id,data:{title:'Task'}}});assert.equal((await api('execute',{id:cPreview.id})).result.ok,true);
 assert.equal((await api('models')).models.length,1);await api('model',{model:'local:3b'});const chat=await api('chat',{message:'Show calendar'});assert.equal(chat.proposal.action,'calendar.list');
 assert(!JSON.stringify(store).includes('fake-oauth-secret'));assert(!JSON.stringify(store).includes('fake-custom-secret'));
 assert.equal(status().google.tasks,true);
 const run=async(action,params)=>{const p=await api('propose',{action,params});return api('execute',{id:p.id})};
 const lists=await run('tasks.lists',{});assert.equal(lists.task_lists[0].id,'study/list');assert.equal(lists.next_page_token,'list-next');
 const tasks=await run('tasks.list',{list_id:'study/list',include_completed:'yes',page_token:'a+b'});assert.equal(tasks.tasks[0].due,'2027-01-10');assert.equal(tasks.next_page_token,'task-next');assert.match(requests.at(-1).url,/study%2Flist/);assert.equal(new URL(requests.at(-1).url).searchParams.get('pageToken'),'a+b');assert.equal(new URL(requests.at(-1).url).searchParams.get('showHidden'),'true');
 const before=requests.length;const taskProposal=await api('propose',{action:'tasks.create',params:{title:'Study',due:'2027-01-10',notes:'Calculus'}});assert.equal(requests.length,before);assert.equal(taskProposal.write,true);
 const created=await api('execute',{id:taskProposal.id});assert.equal(created.task.id,'task/id');assert.equal(created.list_id,'@default');assert.equal(JSON.parse(requests.at(-1).options.body).due,'2027-01-10T00:00:00.000Z');await assert.rejects(api('execute',{id:taskProposal.id}));
 assert.equal((await run('tasks.complete',{list_id:'study/list',id:'task/id'})).task.status,'completed');assert.match(requests.at(-1).url,/study%2Flist\/tasks\/task%2Fid$/);assert.equal(requests.at(-1).options.method,'PATCH');
 assert.equal((await run('tasks.reopen',{id:'task/id'})).task.status,'needsAction');assert.equal(JSON.parse(requests.at(-1).options.body).completed,null);
 await assert.rejects(api('propose',{action:'tasks.create',params:{title:'Impossible',due:'2027-02-30'}}));await assert.rejects(api('propose',{action:'tasks.create',params:{title:'Time',due:'2027-01-01T10:00:00Z'}}));
 const at=new Date(Date.now()+3600000).toISOString();await run('calendar.reminder',{title:'Timed alert',at});const cal=JSON.parse(requests.at(-1).options.body);assert.equal(cal.reminders.useDefault,false);assert.equal(cal.reminders.overrides[0].method,'popup');assert.equal(cal.reminders.overrides[0].minutes,0);assert.equal(Date.parse(cal.end.dateTime)-Date.parse(cal.start.dateTime),300000);assert.equal(cal.transparency,'transparent');
 await assert.rejects(api('propose',{action:'calendar.reminder',params:{title:'Past',at:'2000-01-01T08:00:00Z'}}));
 aiAction='tasks.create';assert.equal((await api('chat',{message:'Remind me to study on January 10'})).proposal.action,'tasks.create');
 grantedScopes=scopes.slice(0,3);await api('google/auth');assert.equal(status().google.tasks,false);assert.equal(status().google.gmail,true);assert.equal(status().google.calendar,true);const denied=requests.length;await assert.rejects(run('tasks.list',{}),/permission/);assert.equal(requests.length,denied);
 await api('google/disconnect');assert.equal(status().google.connected,false);
 await assert.rejects(api('execute',{id:chat.proposal.id}));
 console.log('All browser-backend checks passed: existing connections plus Google Tasks list/pagination/create/complete/reopen, dates, confirmed timed Calendar alerts, AI proposal, and partial OAuth grants');
})().catch(e=>{console.error(e);process.exitCode=1});
