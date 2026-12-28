const text=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const inr=p=>'₹'+(p/100).toLocaleString('en-IN',{maximumFractionDigits:2})
const sum=(arr,f)=>arr.reduce((n,x)=>n+f(x),0)
const sortBy=k=>(a,b)=>a[k].localeCompare(b[k])
const paid=b=>sum(b.payments,p=>p.amount_paise)
const left=b=>b.amount_paise-paid(b)
const find=(items,id)=>items.find(t=>t._id===id)
const avatar=m=>`<span class="avatar tone${m.index}" aria-hidden="true">${text(m.name[0])}</span>`
const btn=(act,title,cls='',id='',more='')=>`<button type="button" class="${cls}" data-do="${act}" data-id="${text(id)}" ${more}>${title}</button>`
const field=(label,name,type='text',more='maxlength="60"')=>`<label>${label}<input type="${type}" name="${name}" required ${more}></label>`
const choose=(label,name,pairs,value='')=>`<label>${label}<select name="${name}">${pairs.map(([k,v])=>`<option value="${text(k)}" ${value===k?'selected':''}>${text(v)}</option>`).join('')}</select></label>`
const cell=(a,b)=>`<span class="mainCell"><b>${a}</b><small>${b}</small></span>`
const empty=t=>`<p class="empty">${t}</p>`
const card=(title,body,act='')=>`<section class="card"><div class="cap"><h3>${title}</h3>${act}</div>${body}</section>`
const line=(s,v)=>`<div class="line"><span>${s}</span><b>${v}</b></div>`
const meter=(v,m)=>`<span class="barMeter"><i style="width:${Math.min(100,100*v/(m||1))}%"></i></span>`
const names=['Overview','Events','Guests','Tasks','Budget'],icons=['home','calendar','guests','tasks','wallet']
const all=i=>btn('tab','View all '+icon('right'),'link',i)
const paise=s=>Math.round(Number(s)*100)
function mountPlanner(root,api){
 let data,tab=0,menu='',filter='open',query='',eventFilter='',busy=false,disposed=false,timer,saveForm,info
 const $=s=>root.querySelector(s)
 const ctrl=new AbortController()
 const on=(el,kind,cb)=>el.addEventListener(kind,cb,{signal:ctrl.signal})
 const brand=()=>btn('home',`<img src="${api.mark}" alt="">Make My Marriage`,'brand')
 const clock=(v,opts,locale='en-GB')=>new Intl.DateTimeFormat(locale,{timeZone:data.wedding.timezone,...opts}).format(new Date(v))
 const date=(v,year=false)=>clock(v,{day:'numeric',month:year?'long':'short',...(year?{year:'numeric'}:{})})
 const time=v=>clock(v,{hour:'numeric',minute:'2-digit',hour12:true}).toUpperCase()
 const dayKey=v=>clock(v,{year:'numeric',month:'2-digit',day:'2-digit'},'sv-SE')
 const days=v=>Math.round((Date.parse(dayKey(v))-Date.parse(dayKey(new Date())))/86400000)
 const owner=t=>find(data.members,t?.assigned_to)
 const event=t=>find(data.events,t.event_id)
 const count=e=>sum(data.event_attendance,a=>a.event_id===e._id&&a.rsvp_status==='accepted'?a.adults+a.children:0)
 const pending=e=>data.event_attendance.filter(a=>a.event_id===e._id&&a.rsvp_status==='pending').length
 const due=t=>days(t.due_date)<0?'Overdue · '+date(t.due_date):days(t.due_date)===0?'Today':days(t.due_date)===1?'Tomorrow':date(t.due_date)
 function calculate(){
   data.members.forEach((m,i)=>m.index=i%4)
   const events=data.events.slice().sort(sortBy('date')),next=events.filter(e=>Date.parse(e.date)>=Date.now())
   const tasks=data.tasks.slice().sort(sortBy('due_date'))
   const open=tasks.filter(t=>t.status!=='completed').sort((a,b)=>Number(!!owner(a))-Number(!!owner(b)))
   const wedding=events.find(e=>e.event_type==='wedding')
   const alerts=events.filter(e=>data.headcount_alerts?data.headcount_alerts.includes(e._id):e.meal_rate_paise&&count(e)!==e.last_shared_count)
   const estimates=events.filter(e=>e.meal_rate_paise&&!data.expenses.some(b=>b.event_id===e._id&&b.kind==='meal_bill'))
   const committed=sum(data.expenses,b=>b.amount_paise),deposits=sum(data.expenses,paid)
   const forecast=sum(estimates,e=>count(e)*e.meal_rate_paise)
   const needs=open.filter(t=>!owner(t)||days(t.due_date)<=0)
   const unpaid=data.expenses.filter(b=>left(b)>0)
   return {events,next,tasks,open,needs,wedding,alerts,estimates,forecast,unpaid,budget:data.wedding.budget_paise,committed,deposits,due:committed-deposits,viewer:find(data.members,data.viewer)}
 }
 function message(s){
   const el=$('#status');if(!el)return
   clearTimeout(timer);el.textContent=s;el.hidden=false
   timer=setTimeout(()=>{el.hidden=true},3200)
 }
 function layout(markup){
   root.innerHTML=markup+'<dialog aria-labelledby="dialogTitle"></dialog><div id="status" role="status" hidden></div>'
 }
 function fail(e){
   if(disposed)return
   const box=$('dialog[open] .error')||$('#loginError')
   if(box)box.textContent=e.message;else message(e.message)
 }
 function eventRows(events){
   return events.map(e=>btn('event',`<span class="dateTile"><b>${clock(e.date,{day:'2-digit'})}</b><small>${clock(e.date,{month:'short'})}</small></span>${cell(text(e.name),time(e.date)+'<i>·</i>'+text(e.venue.name))}<span class="headcount">${icon('guests')}${count(e)}</span>${icon('next')}`,'eventRow row',e._id)).join('')||empty('No upcoming events.')
 }
 function taskRows(tasks){
   return tasks.map(t=>{
     const done=t.status==='completed',what=done?'Reopen':'Complete'
     return `<div class="taskRow row ${done?'done':''}">${btn('complete',done?icon('tick'):'','check',t._id,`aria-label="${what} ${text(t.title)}"`)}
      ${btn('task',cell(text(t.title),text(owner(t)?.name||'Unassigned')+'<i>·</i>'+text(event(t)?.name||'Whole wedding'))+`<span class="due ${!done&&days(t.due_date)<0?'late':''}">${done?'Done':due(t)}</span>`,'taskDetails',t._id)}</div>`
   }).join('')||empty('No tasks in this view.')
 }
 function handoff(e){
   const who=owner(find(data.tasks,e.catering_task_id))
   return `<div class="notice"><div><b>${text(e.name)} headcount changed to ${count(e)}</b><p>${e.last_shared_count==null?'No count shared yet.':text(who?.name||'The team')+' last shared '+e.last_shared_count+' with the caterer.'} Update the caterer before confirming.</p></div>${btn('share','Mark as shared','outline',e._id)}</div>`
 }
 function budgetSummary(){
   const {budget,committed,due,deposits,forecast}=info
   return `<div class="budgetTop"><strong>${inr(committed)}</strong> committed of ${inr(budget)}</div>`+meter(committed,budget)+line('Paid',inr(deposits))+line('Still due',inr(due))+line(budget>=committed?'Uncommitted':'Over budget',inr(Math.abs(budget-committed)))+line('Estimated meals',inr(forecast))+line('Projected spend',inr(forecast+committed))
 }
 function overview(){
   const {events,next,open,tasks,wedding,due,deposits,alerts}=info
   const complete=tasks.length-open.length,pendingCount=pending(wedding)
   const metrics=[
    ['Upcoming events',next.length,next.length?'Next · '+text(next[0].name)+' on '+date(next[0].date):'View all events'],
    ['Wedding guests',count(wedding),pendingCount?pendingCount+' households pending':data.event_attendance.filter(a=>a.event_id===wedding._id).length+' households'],
    ['Tasks completed',complete+`<small> / ${tasks.length}</small>`,meter(complete,tasks.length)],
    ['Still due',inr(due),inr(deposits)+' paid']
   ]
   return alerts.map(handoff).join('')+`<div class="stats">${metrics.map(([label,value,note],i)=>btn('tab',`<span class="statLabel"><span class="statIcon tone${i}">${icon(icons[i+1])}</span>${label}</span><strong>${value}</strong><span class="statNote">${note}</span>`,'stat',i+1)).join('')}</div>
   <div class="columns">${card('Upcoming events',eventRows(next.slice(0,3)),all(1))}${card('Open tasks',taskRows(open.slice(0,3)),all(3))}
    ${card('Guest replies',events.map(e=>btn('byEvent',cell(text(e.name),pending(e)+' households pending')+count(e)+' confirmed'+icon('next'),'row replyItem',e._id)).join(''),all(2))}
    ${card('Wedding budget',budgetSummary(),all(4))}</div>`
 }
 function budgetView(){
   const booked=data.expenses.map(b=>btn('bill',cell(text(b.name),inr(paid(b))+' paid of '+inr(b.amount_paise))+(left(b)?inr(left(b))+' due':'Paid')+icon('next'),'row bill',b._id)).join('')
   const meals=info.estimates.map(e=>line(text(e.name)+' · '+count(e)+' × '+inr(e.meal_rate_paise),inr(count(e)*e.meal_rate_paise))).join('')
   return `<div class="columns">${card('Budget breakdown',budgetSummary())}${card('Booked expenses',booked||empty('No expenses yet.'))}${card('Meal estimates',meals+'<p class="muted">A catering bill replaces the estimate for that event. Estimates only affect projected spend.</p>')}</div>`
 }
 const options=()=>info.events.map(e=>[e._id,e.name])
 function guestList(){
   const e=find(data.events,eventFilter)||info.wedding
   const rows=data.event_attendance.filter(a=>a.event_id===e._id)
   const visible=rows.map(a=>[a,find(data.guests,a.guest_id)]).filter(([,g])=>g.name.toLowerCase().includes(query.trim().toLowerCase()))
   const families=visible.map(([a,g])=>btn('reply',cell(text(g.name),a.rsvp_status==='accepted'?a.adults+(a.adults===1?' adult':' adults')+' · '+a.children+(a.children===1?' child':' children'):a.rsvp_status==='pending'?'Awaiting reply':'Declined')+(a.adults+a.children)+' of '+a.invited_count+icon('next'),'row replyItem',a._id)).join('')
   const summary=line('People confirmed',count(e))+line('Households pending',pending(e))+line('Households declined',rows.filter(a=>a.rsvp_status==='declined').length)+(e.meal_rate_paise?line('Meal estimate',inr(count(e)*e.meal_rate_paise))+line('Last shared with caterer',e.last_shared_count??'Not shared'):'')+(info.alerts.includes(e)?handoff(e):'')
   return `<div class="columns guestCols">${card(text(e.name)+' guests',families||empty(query?'No matching households.':'No households invited to this event.'),'<small>'+rows.length+' households</small>')}<div>${card('Attendance',summary)}</div></div>`
 }
 function section(){
   switch(tab){
    case 0:return overview()
    case 1:return info.alerts.map(handoff).join('')+card('Celebrations',eventRows(info.events),`<small>${info.events.length} events · India time</small>`)
    case 2:return `<div class="guestTools">${choose('Event','eventFilter',options(),eventFilter||info.wedding._id)}<label>Search households<input type="search" name="search" placeholder="Family name" value="${text(query)}"></label></div><div id="families">${guestList()}</div>`
    case 3:return card('Family tasks',taskRows(info.tasks.filter(t=>filter==='all'||(filter==='mine'?t.assigned_to===data.viewer:filter==='done'?t.status==='completed':t.status!=='completed'))),choose('Show','filter',[['open','Open'],['mine','My tasks'],['done','Completed'],['all','All tasks']],filter))
    case 4:return budgetView()
   }
 }


 function popover(){
   let items=''
   if(menu==='account'){
     items=api.sample?'<b>Sample wedding</b><small>Fictional data for design review</small>'+btn('home',icon('home')+'Homepage')+btn('logout',icon('user')+'Sign in')+btn('reset',icon('refresh')+'Reset sample'):
       '<b>'+text(info.viewer.name)+'</b><small>Wedding admin</small>'+btn('team',icon('guests')+'Planning team')+btn('home',icon('home')+'Homepage')+btn('logout',icon('exit')+'Sign out')
   }else if(menu==='add'){
     items=(api.sample?'':btn('team',icon('guests')+'Invite planner'))+btn('newTask',icon('tasks')+'Add task')+btn('newEvent',icon('calendar')+'Add event')+btn('newFamily',icon('guests')+'Add household')+btn('newBill',icon('wallet')+'Add expense')
   }else{
     items='<b>Reminders</b>'+info.alerts.map(e=>btn('byEvent',icon('guests')+text(e.name)+' count changed to '+count(e),'',e._id)).join('')+
      info.needs.map(t=>btn('task',icon('tasks')+text(t.title)+' · '+(!owner(t)?'Unassigned':due(t)),'',t._id)).join('')+
      info.unpaid.map(b=>btn('bill',icon('wallet')+text(b.name)+' · '+inr(left(b))+' due','',b._id)).join('')+
      (info.alerts.length+info.needs.length+info.unpaid.length?'':empty('You’re all caught up.'))
   }
   return `<div class="popover ${menu}" role="group" aria-label="${menu}">${items}</div>`
 }
 function render(top=false){
   info=calculate()
   const w=data.wedding,{viewer,wedding,alerts,needs,unpaid}=info,n=days(w.wedding_date)
   const countdown=n>0?n+' day'+(n===1?'':'s')+' to go':n===0?'Wedding day':'Married'
   const title=['Wedding overview',...names.slice(1)][tab],loc=wedding.venue.address||wedding.venue.name
   const prev=$('.scrollPane')?.scrollTop||0
   layout(`<div class="dashboard"><header class="appBar"><div class="barIn">${brand()}
    <nav aria-label="Wedding planner">${names.map((n,i)=>btn('tab',icon(icons[i])+n,'navLink',i,tab===i?'aria-current="page"':'')).join('')}</nav>
    <div class="tools">
    ${btn('bell',icon('bell')+(alerts.length+needs.length+unpaid.length?'<i></i>':''),'bell tool','','aria-label="Reminders" aria-expanded="'+(menu==='bell')+'"')}
    <span class="separator"></span>
    ${btn('account',(api.sample?icon('user')+'Sample':avatar(viewer)+`<span>${text(viewer.name)}</span>`)+icon('down'),'profile tool','','aria-label="'+(api.sample?'Sample wedding menu':'Account for '+text(viewer.name))+'" aria-expanded="'+(menu==='account')+'"')}
    ${menu&&menu!=='add'?popover():''}</div></div></header>
    <div class="banner"><div><h1 class="${(w.couple.partner1_name+w.couple.partner2_name).length>27?'longer':(w.couple.partner1_name+w.couple.partner2_name).length>16?'long':''}">${text(w.couple.partner1_name)} <em>and</em> ${text(w.couple.partner2_name)}</h1>
     <div class="subline"><span>${icon('calendar')}${date(w.wedding_date,true)}</span><span>${icon('pin')}${text(loc)}</span><span>${icon('heart')}${countdown}</span></div></div>
    </div>
    <main class="scrollPane" tabindex="0" aria-label="${title}"><div class="content">
     <div class="viewTitle"><h2>${title}</h2><div class="addWrap">
     ${btn(['add','newEvent','newFamily','newTask','newBill'][tab],icon('plus')+['Add new','Add event','Add household','Add task','Add expense'][tab],'primary small','',tab===0?'aria-expanded="'+(menu==='add')+'"':'')}
     ${menu==='add'?popover():''}</div></div>${section()}</div></main></div>`)
   $('.scrollPane').scrollTop=top?0:prev
 }
 function modal(title,body,action='',save=null){
   const d=$('dialog');saveForm=save
   d.innerHTML=`<div class="dialogHead"><h2 id="dialogTitle">${title}</h2>${btn('close',icon('x'),'dismiss','','aria-label="Close"')}</div>
    <form>${body}<p class="error" role="alert"></p>${action?`<button class="primary submit" type="submit">${action}</button>`:''}</form>`
   if(!d.open)d.showModal()
   d.scrollTop=0
 }
 async function commit(cmd,success,after){
   if(busy)return
   busy=true
   const submit=$('dialog .submit')
   if(submit)submit.disabled=true
   try{
    data=await api.command(cmd)
    if(disposed)return
    if(!data)return api.renew()
    if(after)after()
    menu='';render(!!after);message(success)
   }catch(e){
     if(e.status===401){await start();return}
     if(e.status===409){const latest=await api.read();if(latest){data=latest;render();message(e.message+' The latest plan is now visible.');return}}
     fail(e)
   }finally{busy=false;if(submit)submit.disabled=false}
 }
 function editTask(t){
   modal(t?'Task details':'Add a task',field('Task','title','text',`maxlength="90" value="${text(t?.title)}"`)+
    choose('Event','event_id',[['','Whole wedding'],...options()],t?.event_id)+choose('Owner','assigned_to',data.members.map(m=>[m._id,m.name]),t?.assigned_to||data.viewer)+
    field('Due date','due','date',`value="${dayKey(t?.due_date||data.wedding.wedding_date)}"`)+
    choose('Status','status',[['todo','To do'],['in_progress','In progress'],['completed','Completed']],t?.status),
    'Save task',v=>commit({kind:'task',id:t?._id||'',...v},'Task saved',t?null:()=>{tab=3;filter='all'}))
 }
 function editReply(a){
   const g=find(data.guests,a.guest_id),e=event(a)
   modal(text(g.name),`<p class="dialogCopy">${text(e.name)} · Up to ${a.invited_count} people. This reply changes only this event.</p>`+
    choose('Reply','rsvp_status',[['accepted','Attending'],['declined','Declined'],['pending','Pending']],a.rsvp_status)+
    `<div class="pair">${field('Adults','adults','number',`min="0" max="${g.adults}" value="${a.adults}"`)}${field('Children','children','number',`min="0" max="${g.children}" value="${a.children}"`)}</div>`,
    'Save reply',v=>{
      const coming=v.rsvp_status==='accepted',adults=coming?+v.adults:0,children=coming?+v.children:0
      if(coming&&(adults+children<1||adults+children>a.invited_count))throw Error('Choose between 1 and '+a.invited_count+' people for this event.')
      return commit({kind:'reply',id:a._id,adults,children,rsvp_status:v.rsvp_status,version:a.version},'Reply updated for '+e.name)
    })
 }
 function eventDetails(e){
   modal(text(e.name),`<p class="dialogCopy">${date(e.date,true)} · ${time(e.date)} IST</p>`+
    line('Venue',text(e.venue.name))+line('Confirmed guests',count(e))+line('Pending households',pending(e))+
    (e.meal_rate_paise?line('Meal forecast',inr(count(e)*e.meal_rate_paise)):'')+
    (info.alerts.includes(e)?handoff(e):'')+btn('byEvent','View guest list '+icon('right'),'link block',e._id)+
    '<h3 class="subheading">Event tasks</h3>'+taskRows(info.tasks.filter(t=>t.event_id===e._id)))
 }
 function billDetails(b){
   const key=crypto.randomUUID(),balance=left(b)
   modal(text(b.name),line('Agreed cost',inr(b.amount_paise))+line('Still due',inr(balance))+
   '<h3 class="subheading">Payment history</h3>'+(b.payments.map(p=>line(date(p.paid_at,true),inr(p.amount_paise))).join('')||empty('No payments recorded.'))+
   (balance?field('Record payment (₹)','amount','number',`min="0.01" step="0.01" max="${balance/100}"`)+'<p class="muted">Record a payment you already made. No money is transferred.</p>':''),
   balance?'Record payment':'',v=>commit({kind:'payment',id:b._id,version:b.version,payment_id:key,amount_paise:paise(v.amount)},'Payment recorded'))
 }
 function move(i,event=''){
   tab=i;menu='';query='';eventFilter=event;filter='open';render(true)
   $('.scrollPane').focus({preventScroll:true})
 }
 function click(el){
   const {do:act,id}=el.dataset
   if(busy)return
   if(['account','bell','add'].includes(act)){
     menu=menu===act?'':act;render()
     $(menu?'.popover button':'[data-do="'+act+'"]')?.focus({preventScroll:true});return
   }
   if(menu)closeMenu()
   switch(act){
    case 'home':api.home();break
    case 'logout':return signOut()
    case 'reset':api.reset();return
    case 'tab':move(+id);break
    case 'byEvent':move(2,id);break
    case 'close':$('dialog').close();break
    case 'team':api.team();break
    case 'complete':{
     const t=find(info.tasks,id)
     return commit({kind:'complete',id,done:t.status!=='completed'},t.status==='completed'?'Task reopened':'Task completed')
    }
    case 'task':editTask(find(info.tasks,id));break
    case 'newTask':editTask();break
    case 'event':eventDetails(find(info.events,id));break
    case 'share':return commit({kind:'share',id,count:count(find(info.events,id))},'Catering headcount recorded')
    case 'reply':editReply(find(data.event_attendance,id));break
    case 'bill':billDetails(find(data.expenses,id));break
    case 'newEvent':modal('Add an event',field('Event name','name')+field('Venue','place')+
     `<div class="pair">${field('Date','day','date',`value="${dayKey(data.wedding.wedding_date)}"`)}${field('Time (IST)','time','time','')}</div>`,
     'Add event',v=>commit({kind:'event',name:v.name,place:v.place,date:new Date(v.day+'T'+v.time+':00+05:30').toISOString()},'Event added',()=>tab=1));break
    case 'newFamily':modal('Add a household',field('Family name','name')+choose('Invited event','event_id',options(),eventFilter||info.wedding._id)+
     `<div class="pair">${field('Adults','adults','number','min="0" max="100" value="2"')}${field('Children','children','number','min="0" max="100" value="0"')}</div><p class="muted">The household starts with a pending reply. No invitation is sent.</p>`,'Add household',v=>{
       if(+v.adults + +v.children<1)throw Error('Add at least one person.')
       return commit({kind:'family',...v,adults:+v.adults,children:+v.children},'Household added',()=>{tab=2;query='';eventFilter=v.event_id})
     });break
    case 'newBill':modal('Add an expense',field('Expense name','name')+
     choose('Expense type','meal',[['','Standard expense'],...info.estimates.map(e=>[e._id,e.name+' catering bill'])])+
     field('Agreed cost (₹)','amount','number','min="0.01" step="0.01" max="99999999"')+field('Already paid (₹)','paid','number','min="0" step="0.01" value="0"'),
     'Save expense',v=>{
       if(+v.paid>+v.amount)throw Error('The payment exceeds the agreed cost.')
       return commit({kind:'expense',name:v.name,meal:v.meal,amount_paise:paise(v.amount),paid_paise:paise(v.paid),payment_id:crypto.randomUUID()},'Expense saved',()=>tab=4)
     });break
   }
 }


 function closeMenu(){
   const act=menu
   menu='';$('.popover')?.remove()
   const ref=$('[data-do="'+act+'"]')
   ref?.setAttribute('aria-expanded','false')
   ref?.focus({preventScroll:true})
 }
 async function signOut(){api.logout()}
 function start(){
   try{data=api.read();if(data)render(true);else api.renew()}
   catch(err){layout('<div class="loading">Could not open this plan. <a class="link" href="Login.html">Sign in again</a></div>')}
 }
 on(root,'click',e=>{
   if(e.target===$('dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();return}
   const el=e.target.closest('[data-do]')
   if(el)Promise.resolve().then(()=>el.dataset.do==='retry'?start():click(el)).catch(fail)
   else if(menu&&!e.target.closest('.popover'))closeMenu()
 })
 on(root,'submit',e=>{
   e.preventDefault()
   if(busy||!saveForm)return
   const values=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v.trim()]))
   if(e.target.querySelector('input[type=text]')&&[...e.target.querySelectorAll('input[type=text]')].some(i=>!i.value.trim()))return fail(Error('Enter a name for each required field.'))
   Promise.resolve().then(()=>saveForm(values)).catch(fail)
 })
 on(root,'input',e=>{if(e.target.name==='search'){query=e.target.value;$('#families').innerHTML=guestList()}})
 on(root,'change',e=>{
   if(e.target.name==='eventFilter'){eventFilter=e.target.value;query='';render(true)}
   if(e.target.name==='filter'){filter=e.target.value;render(true)}
 })
 on(window,'keydown',e=>{if(e.key==='Escape'&&menu)closeMenu()})
 on(window,'wheel',e=>{
   const pane=$('.scrollPane')
   if(!pane||e.ctrlKey||e.defaultPrevented||$('dialog[open]')||e.target.closest('.scrollPane,.popover,select,input'))return
   pane.scrollBy(0,e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?pane.clientHeight:1))
 },{passive:true})
 on(window,'storage',async e=>{
   if(!data||e.key!==api.storageKey||busy)return
   try{
     const latest=await api.read()
     if(!latest)return api.renew();if(latest&&!disposed){if($('dialog[open]'))return message('The plan changed in another tab. Reopen this item to refresh it.');data=latest;render()}
   }catch(e){fail(e)}
 })
 on(root,'keydown',e=>{
   if(!data||$('dialog[open]')||e.target.matches('select,input'))return
   if(['PageDown','PageUp','Home','End'].includes(e.key)){
     const pane=$('.scrollPane');e.preventDefault()
     if(e.key==='Home'||e.key==='End')pane.scrollTop=e.key==='Home'?0:pane.scrollHeight
     else pane.scrollBy(0,pane.clientHeight*.85*(e.key==='PageDown'?1:-1))
   }
 })
 on(window,'focus',async()=>{
   if(!data||busy||disposed||$('dialog[open]')||api.storageKey||menu||$('input:focus'))return
   try{const fresh=await api.read();if(busy||disposed||!data||$('dialog[open]'))return;if(!fresh)return start();data=fresh;render()}catch(e){fail(e)}
 })
 start()
 return ()=>{disposed=true;ctrl.abort();clearTimeout(timer);root.innerHTML=''}
}

