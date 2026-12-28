// Isolated, browser-only UX simulation. Never ship this storage or authentication path.
const host=document.getElementById('app')
const sheet=document.getElementById('teamPanel')
const keyName='mmm.review.v2.identity'
const storageKey='mmm.review.v2.plans'
const sampleKey='mmm.review.v2.public'
const time=()=>new Date().toISOString()
const uuid=()=>crypto.randomUUID().replaceAll('-','').slice(0,24)
const pick=(items,id)=>items.find(i=>i._id===id)
const htmlError=e=>'<p class="error" role="alert">'+text(e)+'</p>'
const readStore=(name,otherwise)=>JSON.parse(localStorage.getItem(name)||'null')??otherwise
const storeData=(name,data)=>localStorage.setItem(name,JSON.stringify(data))
const getPlans=()=>readStore(storageKey,[])
const active=(plan,key)=>plan.wedding_members.find(m=>m.previewKey===key&&m.status==='active')
const activePlan=key=>getPlans().find(p=>active(p,key))
const titleOf=p=>[p.weddings[0].couple.partner1_name,p.weddings[0].couple.partner2_name].map(text).join(' and ')
const asRole=role=>({admin:'Partner',manager:'Organizer',member:'Helper'})[role]
const homeLink=`<a class="brand" href="Home.html"><img src="assets/mark.svg" alt="">Make My Marriage</a>`
const signoutLink=btn('signout',icon('exit')+'Sign out','back')
let identity='',sample=false,planId,leave
const readPlan=()=>sample?readStore(sampleKey,example):getPlans().find(p=>p.weddings[0]._id===planId)
function persist(plan){
 if(sample)return storeData(sampleKey,plan)
 const list=getPlans(),at=list.findIndex(p=>p.weddings[0]._id===plan.weddings[0]._id)
 if(at<0)throw Error('Reopen the plan to continue.')
 list[at]=plan;storeData(storageKey,list)
}
function logout(){
 sessionStorage.removeItem(keyName)
 host.replaceChildren()
 location.replace('Login.html')
}
function editor(html,kind=''){
 host.innerHTML=`<main class="setup"><header class="loginBar">${homeLink}${signoutLink}</header>
 <section class="choicePanel ${kind}">${html}<div id="feedback" role="alert"></div></section></main>`
}
function available(){
 const matches=[]
 for(const plan of getPlans())for(const i of plan.invites)
   if(i.for===identity&&i.status==='pending'&&i.expires>Date.now())matches.push({plan,i})
 return matches
}
function startHere(){
 const offers=available()
 editor(`<h1>Let’s get <em>planning.</em></h1><p>You’re signed in. Start a new wedding or join the people who invited you.</p>
 ${btn('create',`<span class="statIcon tone0">${icon('calendar')}</span>`+cell('Create a wedding','Set the date and choose your events.')+icon('next'),'optionCard')}
 ${btn('join',`<span class="statIcon tone1">${icon('guests')}</span>`+cell('Join a wedding',offers.length?offers.length+' invitation'+(offers.length===1?'':'s')+' waiting for you.':'Check for invitations to this account.')+icon('next'),'optionCard')}
 <a class="link" href="Dashboard.html#sample">Explore a sample dashboard ${icon('right')}</a>`)
}
function createForm(){
 editor(`<div class="welcomeBox"><h1>Your <em>wedding.</em></h1><p>Choose the celebrations you want to plan. You can invite your partner from the dashboard.</p>
 <form id="createPlan">
 <div class="pair">${field('Your name','name','text','maxlength="20"')+field('Partner’s name','partner','text','maxlength="20"')}</div>
 <div class="pair">${field('Wedding date','day','date','min="2000-01-01" max="2100-12-31"')+field('City','city','text','maxlength="24"')}</div>
 ${field('Wedding budget (₹)','budget','number','min="0" max="99999999" step="1" value="0"')}
 <fieldset class="checkEvents"><legend>Events</legend><div>${['Haldi','Mehndi','Sangeet','Wedding','Reception'].map((n,i)=>`<label><input type="checkbox" name="events" value="${i}" checked ${i===3?'disabled':''}>${n}</label>`).join('')}</div></fieldset>
 <button class="primary submit">Create wedding ${icon('right')}</button>
 </form>${btn('back','Back','link')}</div>`,'formPanel')
}
function createPlan(form){
 if(activePlan(identity))return location.reload()
 const values=new FormData(form)
 const name=values.get('name').trim(),partner=values.get('partner').trim(),city=values.get('city').trim()
 if(!name||!partner||!city)throw Error('Enter both names and your city.')
 const wid=uuid(),uid=uuid(),day=values.get('day')
 const chosen=values.getAll('events').map(Number)
 const events=['Haldi','Mehndi','Sangeet','Wedding','Reception'].map((name,i)=>{
   const d=new Date(day+'T'+['10:00','15:30','19:00','19:00','18:00'][i]+':00+05:30')
   d.setUTCDate(d.getUTCDate()+[-2,-2,-1,0,1][i])
   return {_id:uuid(),wedding_id:wid,name,event_type:name.toLowerCase(),venue:{name:city,address:city},date:d.toISOString(),status:'active',created_by:uid}
 }).filter((e,i)=>i===3||chosen.includes(i))
 const plan={users:[{_id:uid,name}],weddings:[{_id:wid,created_by:uid,wedding_date:events.find(e=>e.event_type==='wedding').date,
 couple:{partner1_name:name,partner2_name:partner},budget_paise:Number(values.get('budget'))*100,currency:'INR',timezone:'Asia/Kolkata',status:'active'}],
 wedding_members:[{_id:uuid(),previewKey:identity,user_id:uid,wedding_id:wid,role:'admin',status:'active'}],
 invites:[],guests:[],tasks:[],event_attendance:[],expenses:[],events}
 storeData(storageKey,[...getPlans(),plan])
 location.reload()
}
function join(){
 const matches=available()
 editor(`<h1>Your <em>invitations.</em></h1>
 ${!matches.length?`<div class="welcomeBox"><h2>No invitations yet</h2><p>Ask the couple to invite the email address you used here. If they invited another address, sign out and use that one.</p>${btn('join','Check again','outline')}</div>`:`<p>Choose one active wedding to join.</p>`+matches.map(({plan,i})=>`<div class="welcomeBox"><h2>${titleOf(plan)}</h2><p>Join as ${text(i.name)} · ${asRole(i.role)}</p>${btn('accept','Accept invitation','primary',i.id)}${btn('decline','Decline','link',i.id)}</div>`).join('')}
 ${btn('back','Back','link')}`)
}
function respond(id,accept){
 const match=available().find(entry=>entry.i.id===id)
 if(!match||activePlan(identity))throw Error('This invitation is no longer available. Check the account or ask for a new invitation.')
 const {plan,i}=match
 if(!accept){i.status='declined';persist(plan);return join()}
 if(i.role==='admin'&&plan.wedding_members.filter(m=>m.status==='active'&&m.role==='admin').length>=2)throw Error('Both partner accounts are already linked.')
 let m=plan.wedding_members.find(m=>m.previewKey===identity)
 if(!m){
   const uid=uuid()
   plan.users.push({_id:uid,name:i.name})
   m={_id:uuid(),user_id:uid,wedding_id:plan.weddings[0]._id,previewKey:identity}
   plan.wedding_members.push(m)
 }
 Object.assign(m,{role:i.role,status:'active'})
 i.status='accepted';persist(plan);location.reload()
}
function team(){
 const p=readPlan(),me=active(p,identity)
 if(!me||me.role!=='admin')return location.reload()
 const creator=p.weddings[0].created_by===me.user_id
 const members=p.wedding_members.filter(m=>m.status==='active')
 const waiting=p.invites.filter(i=>i.status==='pending'&&i.expires>Date.now())
 const roles=[['manager','Organizer'],['member','Helper']]
 if(creator&&!members.some(m=>m.role==='admin'&&m!==me)&&!waiting.some(i=>i.role==='admin'))roles.unshift(['admin','Partner'])
 sheet.innerHTML=`<div class="dialogHead"><h2 id="teamTitle">Planning team</h2>${btn('dismiss',icon('x'),'dismiss','','aria-label="Close"')}</div>
 ${members.map(m=>`<div class="row team"><b>${text(pick(p.users,m.user_id).name)}</b><small>${asRole(m.role)}${m===me?' · You':''}</small>${m.role==='admin'?'':btn('remove','Remove','link danger',m._id)}</div>`).join('')}
 ${waiting.map(i=>`<div class="inviteItem">${cell(text(i.name),asRole(i.role)+' · Pending')+btn('revoke','Revoke','link',i.id)}</div>`).join('')}
 <form id="invite"><h3>Invite a planner</h3><p class="inviteText">For this preview, use a fictional email. Sign in with that address in the same browser to accept. No email is sent.</p>
 <div class="pair">${field('Name','name','text','maxlength="20"')+choose('Role','role',roles)}</div>
 ${field('Email address','email','email','maxlength="200" pattern=".+@.+\\..+" placeholder="name@example.com"')}
 <div id="teamError" role="alert"></div><button class="primary submit">Create invitation</button></form>`
 if(!sheet.open)sheet.showModal()
}
sheet.onsubmit=async event=>{
 event.preventDefault()
 const v=new FormData(event.target),name=v.get('name').trim(),role=v.get('role')
 const problem=s=>document.getElementById('teamError').innerHTML=htmlError(s)
 try{
   const who=await demoKey(v.get('email'))
   const p=readPlan(),me=active(p,identity)
   if(me?.role!=='admin')return location.reload()
   if(!name)return problem('Enter a name.')
   const pending=p.invites.filter(i=>i.status==='pending'&&i.expires>Date.now())
   if(activePlan(who)||pending.some(i=>i.for===who))return problem('Use a different fictional account or check the pending invitations.')
   if(role==='admin'&&(p.weddings[0].created_by!==me.user_id||pending.some(i=>i.role==='admin')||p.wedding_members.filter(m=>m.role==='admin'&&m.status==='active').length>1))return problem('A second partner has already been added or invited.')
   p.invites.push({id:uuid(),for:who,name,role,status:'pending',expires:Date.now()+7*86400000})
   persist(p);team()
   document.getElementById('teamError').textContent='Invitation ready for this browser.'
 }catch{problem('Unable to save this preview. Check browser storage.')}
}
sheet.onclick=event=>{
 const button=event.target.closest('[data-do]')
 if(!button)return
 const {do:act,id}=button.dataset
 if(act==='dismiss')return sheet.close()
 const p=readPlan()
 if(active(p,identity)?.role!=='admin')return location.reload()
 if(act==='revoke'){const i=p.invites.find(i=>i.id===id);if(i)i.status='revoked'}
 if(act==='remove'){
   const m=pick(p.wedding_members,id)
   if(!m||m.role==='admin'||!confirm('Remove access and return open tasks for reassignment?'))return
   m.status='removed'
   p.tasks.filter(t=>t.assigned_to===id&&t.status!=='completed').forEach(t=>t.assigned_to=null)
 }
 persist(p);if(act==='remove')location.reload();else team()
}
function scopedDashboard(){
 const p=readPlan(),me=active(p,identity)
 if(!me)return location.reload()
 const mine=p.tasks.filter(t=>t.assigned_to===me._id&&t.status!=='cancelled')
 const assigned=p.events.filter(e=>mine.some(t=>t.event_id===e._id))
 const isManager=me.role==='manager'
 const eventRows=assigned.map(e=>{
   const total=p.event_attendance.filter(a=>a.event_id===e._id&&a.rsvp_status==='accepted').reduce((n,a)=>n+a.adults+a.children,0)
   const badge=isManager?`<span>${total} confirmed</span>`:''
   return `<div class="row">${cell(text(e.name),new Date(e.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' · '+text(e.venue.name))}${badge}</div>`+
    (isManager&&e.meal_rate_paise&&e.last_shared_count!==total?`<div class="notice"><b>Update the caterer for ${total} people</b>${btn('confirmCount','Mark as shared','outline',e._id,'data-count="'+total+'"')}</div>`:'')
 }).join('')||empty('Event details will appear when a task is assigned to you.')
 const rows=mine.map(t=>`<div class="row">${cell(text(t.title),new Date(t.due_date).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'})+' · '+text(pick(p.events,t.event_id)?.name||'Whole wedding'))}${btn('toggleTask',t.status==='completed'?'Reopen':'Complete','link',t._id)}</div>`).join('')||empty('You have no assigned tasks yet.')
 host.innerHTML=`<div class="dashboard helper"><header class="appBar"><div class="barIn">${homeLink}${signoutLink}</div></header>
 <div class="banner"><div><h1 class="long">${titleOf(p)}</h1><div class="subline"><span>${asRole(me.role)}</span><span>${text(pick(p.users,me.user_id).name)}</span></div></div></div>
 <main class="scrollPane"><div class="content"><div class="viewTitle"><h2>My work</h2></div><div class="columns">${card('My tasks',rows)}${card('Assigned events',eventRows)}</div></div></main></div>`
}
host.addEventListener('submit',e=>{
 if(e.target.id!=='createPlan')return
 e.preventDefault()
 try{createPlan(e.target)}catch(err){document.getElementById('feedback').innerHTML=htmlError(err.message)}
})
host.addEventListener('click',e=>{
 const button=e.target.closest('[data-do]')
 if(!button)return
 const {do:act,id}=button.dataset
 try{
   if(act==='signout')return logout()
   if(act==='create')return createForm()
   if(act==='join')return join()
   if(act==='back')return startHere()
   if(act==='accept'||act==='decline')return respond(id,act==='accept')
   if(act==='toggleTask'||act==='confirmCount'){
      const p=readPlan(),me=active(p,identity)
      if(!me)return location.reload()
      if(act==='toggleTask'){
       const t=p.tasks.find(t=>t._id===id&&t.assigned_to===me._id)
       if(!t)return scopedDashboard()
       t.status=t.status==='completed'?'todo':'completed'
      }else{
       if(me.role!=='manager'||!p.tasks.some(t=>t.event_id===id&&t.assigned_to===me._id))return
       const total=p.event_attendance.filter(a=>a.event_id===id&&a.rsvp_status==='accepted').reduce((n,a)=>n+a.adults+a.children,0)
       if(total!==Number(button.dataset.count))return scopedDashboard()
       pick(p.events,id).last_shared_count=total
      }
      persist(p);scopedDashboard()
   }
 }catch(err){const feedback=document.getElementById('feedback');if(feedback)feedback.innerHTML=htmlError(err.message)}
})
function launch(){
 const entry=/^#preview=([a-f0-9]{32})$/.exec(location.hash)
 if(entry){
   sessionStorage.setItem(keyName,entry[1])
   history.replaceState(null,'',location.href.split('#')[0])
 }
 identity=sessionStorage.getItem(keyName)||''
 sample=location.hash==='#sample'||!identity
 const p=sample?example:activePlan(identity)
 if(!p)return available().length?join():startHere()
 planId=p.weddings[0]._id
 if(!sample&&active(p,identity).role!=='admin'){
    window.addEventListener('storage',e=>{if(e.key===storageKey)location.reload()})
    return scopedDashboard()
 }
 const reset=()=>{localStorage.removeItem(sampleKey);location.reload()}
 const adapter=previewAdapter({sample,identity,readPlan,persist,team,reset,storageKey:sample?sampleKey:storageKey,logout, 
   mark:'assets/mark.svg'})
 leave=mountPlanner(host,adapter)
}
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
window.addEventListener('hashchange',()=>location.reload())
try{launch()}catch(e){
 host.innerHTML='<p class="loading">Allow local browser storage or open this design via localhost to continue.</p>'
 console.error(e)
}
