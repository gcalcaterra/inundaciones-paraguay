export const headers={
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'private, no-store, max-age=0',
  'CDN-Cache-Control':'no-store',
  'Vary':'Cookie, Authorization, Origin',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Cross-Origin-Resource-Policy':'same-origin'
}

// La cuenta usa una clave generada de 256 bits. Nunca se aceptan contraseñas elegidas.
import {recordVote} from './votos.mjs'

const panelOrigin='https://riospy.pages.dev'
const sessionCookie='__Host-rios'
const lifetime=8*3600000
const codePattern=/^[A-Za-z0-9_-]{43}$/
const randomCode=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+','-').replaceAll('/','_').slice(0,43)
async function fingerprint(scope,secret){
  const bytes=new TextEncoder().encode(scope+':'+secret)
  const data=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('')
}
function accessResponse(payload,status=200,cookie=null){
  const h=new Headers(headers)
  if(cookie!==null) h.set('Set-Cookie',sessionCookie+'='+cookie+'; Path=/; Max-Age='+(cookie?lifetime/1000:0)+'; Secure; HttpOnly; SameSite=Strict')
  return new Response(JSON.stringify(payload),{headers:h,status})
}
function readSession(request){
  const cookies=(request.headers.get('cookie')||'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(sessionCookie+'='))
  if(cookies.length!==1)return ''
  const value=cookies[0].slice(sessionCookie.length+1)
  return codePattern.test(value)?value:''
}
async function readInput(request){
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||!request.body)return null
  const reader=request.body.getReader()
  try{
    const decoder=new TextDecoder('utf-8',{fatal:true})
    let size=0,body=''
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>512){await reader.cancel();return null}
      body+=decoder.decode(value,{stream:true})
    }
    const input=JSON.parse(body+decoder.decode())
    return input && typeof input==='object' && !Array.isArray(input)?input:null
  }catch{return null}
}
async function allowRequest(db,ip,action,now){
  // Ventanas globales en D1, compartidas entre regiones. No se guarda la dirección.
  const signup=action==='/crear'
  const interval=signup?3600000:60000
  const limit=signup?4:action==='/entrar'?12:40
  const until=(Math.floor(now/interval)+1)*interval
  const bucket=await fingerprint('rate:'+action+':'+until,ip)
  const result=await db.prepare(`INSERT INTO rate_limits(bucket,expires,hits) VALUES(?1,?2,1)
    ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<?3`).bind(bucket,until,limit).run()
  return result.success && result.meta.changes===1
}
export async function access(request,env,url){
  const path=url.pathname
  const deny=(message,status=403)=>accessResponse({message},status)
  if(url.origin!==panelOrigin||url.search||request.headers.get('X-Panel')!=='niveles'||
    (request.headers.get('Sec-Fetch-Site')||'same-origin')!=='same-origin')return deny('Solicitud inválida.')
  const db=env.DB
  const now=Date.now()
  const raw=readSession(request)
  const digest=raw?await fingerprint('session',raw):''
  if(path==='/sesion'||path==='/mis-votos'){
    if(request.method!=='GET')return deny('Método inválido.',405)
    if(!raw)return accessResponse({alias:null,opinions:[]})
    const found=await db.prepare(`SELECT s.name,v.reading,v.vote FROM sessions s
      LEFT JOIN votes v ON v.name=s.name AND v.reading IN
        (SELECT json_extract(payload,'$.key') FROM sources WHERE feed='daily' AND payload IS NOT NULL)
      WHERE s.digest=?1 AND s.expires>?2 LIMIT 5`).bind(digest,now).all()
    if(!found.success)throw Error('D1')
    if(!found.results.length)return accessResponse({alias:null,opinions:[]},200,'')
    return accessResponse({alias:found.results[0].name,opinions:found.results.filter(r=>r.reading).map(r=>[r.reading,r.vote])})
  }
  if(request.method!=='POST'||request.headers.get('origin')!==panelOrigin)return deny('Solicitud inválida.')
  const input=await readInput(request)
  if(!input)return deny('Formato inválido.',400)
  if(path==='/salir'){
    if(raw)await db.prepare('DELETE FROM sessions WHERE digest=?1').bind(digest).run()
    return accessResponse({ok:true},200,'')
  }
  const ip=request.headers.get('CF-Connecting-IP')||'shared'
  if(path==='/opinar'){
    if(!raw)return deny('Volvé a iniciar sesión.',401)
    if(typeof input.key!=='string'||!/^\d{10}\/\d{4}-\d{2}-\d{2}\/-?\d{1,3}\.\d{2}$/.test(input.key)||
       !['yes','no'].includes(input.vote))return deny('Lectura u opinión inválida.',400)
    if(!await allowRequest(db,ip,path,now))return deny('Esperá un minuto para volver a votar.',429)
    if(!await recordVote(db,digest,input.key,input.vote,Date.now()))return deny('La lectura cambió o venció la sesión. Actualizá el panel.',409)
    return accessResponse({ok:true})
  }
  if(path==='/borrar' && !raw)return deny('Sesión vencida.',401)
  const name=typeof input.alias==='string'?input.alias.trim().toLowerCase():''
  if(!/^[a-z0-9_]{3,24}$/.test(name))return deny('Usá de 3 a 24 letras sin tildes, números o guion bajo.',400)
  if(!await allowRequest(db,ip,path==='/crear'?path:'/entrar',now))return deny('Demasiados intentos. Probá más tarde.',429)
  const create=path==='/crear'
  const key=create?randomCode():input.code
  if(typeof key!=='string'||!codePattern.test(key))return deny('Alias o clave inválidos.',401)
  const proof=await fingerprint('access-v1:'+name,key)
  if(path==='/borrar'){
    const result=await db.prepare(`DELETE FROM users WHERE name=?1 AND hash=?2 AND salt='access-v1'
      AND EXISTS(SELECT 1 FROM sessions WHERE digest=?3 AND name=?1 AND expires>?4)`).bind(name,proof,digest,now).run()
    if(!result.meta.changes)return deny('Revisá tu clave o sesión.',401)
    return accessResponse({ok:true},200,'')
  }
  const token=randomCode()
  const id=await fingerprint('session',token)
  const stmts=[
    db.prepare('DELETE FROM sessions WHERE digest IN (SELECT digest FROM sessions WHERE expires<=?1 LIMIT 64)').bind(now),
    db.prepare('DELETE FROM rate_limits WHERE bucket IN (SELECT bucket FROM rate_limits WHERE expires<=?1 LIMIT 64)').bind(now)
  ]
  if(create)stmts.push(db.prepare("INSERT INTO users(name,salt,hash) VALUES(?1,'access-v1',?2) ON CONFLICT(name) DO NOTHING").bind(name,proof))
  stmts.push(db.prepare(`INSERT INTO sessions(digest,name,expires)
    SELECT ?1,name,?2 FROM users WHERE name=?3 AND hash=?4 AND salt='access-v1'`).bind(id,now+lifetime,name,proof))
  // Una nueva sesión válida reemplaza las previas. Un intento fallido no las toca.
  stmts.push(db.prepare('DELETE FROM sessions WHERE name=?1 AND digest<>?2 AND EXISTS(SELECT 1 FROM sessions WHERE digest=?2)').bind(name,id))
  const batch=await db.batch(stmts)
  if(!batch.at(-2).meta.changes)return create?deny('Alias no disponible. Probá con otro.',409):deny('Alias o clave inválidos.',401)
  return accessResponse(create?{alias:name,code:key}:{alias:name},create?201:200,token)
}
