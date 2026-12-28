function previewAdapter({sample,identity,readPlan,persist,team,reset,storageKey,logout}){
 function read(plan=readPlan()){
   if(!plan)return null
   const {users,weddings,wedding_members,guests,event_attendance,tasks,events,expenses}=plan
   const members=wedding_members.filter(m=>m.status==='active').map(m=>({_id:m._id,name:pick(users,m.user_id).name,role:m.role}))
   const viewer=sample?members[0]._id:plan.wedding_members.find(m=>m.previewKey===identity&&m.status==='active'&&m.role==='admin')?._id
   if(!viewer)return null
   return {viewer,wedding:weddings[0],members,guests,event_attendance,tasks,events,expenses}
 }
 function command(c){
   const plan=readPlan()
   const data=read(plan)
   if(!data)throw Error('Sign in to continue.')
   const {tasks,guests,events,event_attendance,expenses}=data
   const author=pick(plan.wedding_members,data.viewer).user_id
   const fresh=()=>({_id:uuid(),wedding_id:data.wedding._id,created_at:time(),updated_at:time()})
   const stale=()=>{throw Object.assign(Error('This item has changed.'),{status:409})}
   const payment=amount_paise=>({payment_id:c.payment_id,amount_paise,paid_by:author,paid_at:time()})
   const task=pick(tasks,c.id)
   switch(c.kind){
    case 'complete':task.status=c.done?'completed':'todo';break
    case 'task':{
      const t=task||{...fresh(),priority:'medium',created_by:author}
      Object.assign(t,{title:c.title,due_date:new Date(c.due+'T18:00:00+05:30').toISOString(),assigned_to:c.assigned_to,status:c.status,event_id:c.event_id||null})
      if(!task)tasks.push(t);break
    }
    case 'event':events.push({...fresh(),name:c.name,event_type:'custom',date:c.date,venue:{name:c.place},status:'active',created_by:author});break
    case 'family':{
      if(guests.some(g=>g.name.toLowerCase()===c.name.toLowerCase()))throw Error('This family is already on the guest list.')
      const g={...fresh(),name:c.name,adults:c.adults,children:c.children,side:'both',status:'active'}
      guests.unshift(g);event_attendance.unshift({...fresh(),guest_id:g._id,event_id:c.event_id,adults:0,children:0,invited_count:c.adults+c.children,rsvp_status:'pending',version:1,status:'active'});break
    }
    case 'reply':{
      const a=pick(event_attendance,c.id),g=pick(guests,a.guest_id)
      if(a.rsvp_status===c.rsvp_status&&a.adults===c.adults&&a.children===c.children)break
      if(c.version!==a.version)stale()
      if(c.adults+c.children>a.invited_count||c.adults>g.adults||c.children>g.children)throw Error('Check the invitation limit.')
      Object.assign(a,{adults:c.adults,children:c.children,rsvp_status:c.rsvp_status,version:a.version+1,responded_at:time()});break
    }
    case 'share':{
      const total=event_attendance.filter(a=>a.event_id===c.id&&a.rsvp_status==='accepted').reduce((n,a)=>n+a.adults+a.children,0)
      if(total!==c.count)stale()
      pick(events,c.id).last_shared_count=c.count;break
    }
    case 'expense':{
      if(c.meal&&expenses.some(b=>b.kind==='meal_bill'&&b.event_id===c.meal))stale()
      expenses.push({...fresh(),name:c.name,amount_paise:c.amount_paise,status:'active',expense_date:time(),currency:'INR',kind:c.meal?'meal_bill':'standard',category:c.meal?'catering':'other',event_id:c.meal||null,version:1,payments:c.paid_paise?[payment(c.paid_paise)]:[]})
      break
    }
    case 'payment':{
      const b=pick(expenses,c.id)
      if(b.payments.some(p=>p.payment_id===c.payment_id))break
      if(b.version!==c.version)stale()
      if(b.payments.length>=20||b.payments.reduce((n,p)=>n+p.amount_paise,0)+c.amount_paise>b.amount_paise)throw Error('Check the remaining balance or payment limit.')
      b.payments.push(payment(c.amount_paise));b.version++;break
    }
    default:throw Error('Unknown action.')
   }
   persist(plan)
   return read()
 }

 return {mark:'assets/mark.svg',read,command,sample,team,reset,storageKey,logout,home:()=>location.assign('Home.html'),renew:()=>location.reload()}
}