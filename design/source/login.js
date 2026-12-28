const $=id=>document.getElementById(id)
document.querySelectorAll('[data-symbol]').forEach(el=>el.innerHTML=icon(el.dataset.symbol))
let code,expiration,attempts=0
function show(id,focus){
 for(const key of ['methods','verify','googleDemo'])$(key).hidden=key!==id
 $('loginError').textContent=''
 document.querySelector('.loginBox').setAttribute('aria-labelledby',$(id).querySelector('h1').id||'welcome')
 $(focus).focus()
}
function issue(){
 const previous=code
 do{code=String(100000+Math.floor(Math.random()*900000))}while(previous===code)
 expiration=Date.now()+600000;attempts=0
 $('target').textContent=$('email').value.trim()
 $('codeDemo').textContent=code
 $('code').value=''
 show('verify','code')
}
async function enter(address){
 try{
   const key=await demoKey(address)
   location.assign('Dashboard.html#preview='+key)
 }catch{$('loginError').textContent='Open the local preview in a current browser or serve the design folder on localhost.'}
}
$('emailForm').onsubmit=e=>{e.preventDefault();issue()}
$('codeForm').onsubmit=e=>{
 e.preventDefault()
 if(Date.now()>expiration||attempts>=5){$('loginError').textContent='Get a new preview code and try again.';return}
 if($('code').value!==code){attempts++;$('loginError').textContent='That code does not match. Try the preview code above.';$('code').select();return}
 code=null
 enter($('email').value)
}
$('resend').onclick=issue
$('different').onclick=$('other').onclick=()=>show('methods','email')
$('google').onclick=()=>show('googleDemo','acceptGoogle')
$('acceptGoogle').onclick=()=>enter('preview-google-identity')
window.addEventListener('pageshow',e=>{if(e.persisted){$('email').value='';show('methods','email')}})
