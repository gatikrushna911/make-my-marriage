// A repeatable, fictional address key for local design review only.
// This is not evidence of identity. The application must authenticate on the server.
async function demoKey(address){
 const input = new TextEncoder().encode("mmm-design-v2/" + address.trim().toLowerCase())
 const bytes = await crypto.subtle.digest("SHA-256",input)
 return Array.from(new Uint8Array(bytes).slice(0,16),v=>v.toString(16).padStart(2,'0')).join('')
}
