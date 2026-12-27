import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { promisify } from 'node:util'
import { storage, production, origin } from './almacen.mjs'

const derive = promisify(scrypt)
const random = () => randomBytes(32).toString('hex')
const sessions = new Map()
// Límites en memoria por cliente y globales. El proxy local sobrescribe X-Forwarded-For.
const windows = new Map()
function limited(key,limit,ms) {
  const now=Date.now()
  if(windows.size>3000){
    for(const [id,entry] of windows) if(entry.end<=now) windows.delete(id)
    if(windows.size>3000 && !windows.has(key)) return true
  }
  let entry=windows.get(key)
  if(!entry || now>=entry.end){
    entry={end:now+ms,total:0}
    windows.set(key,entry)
  }
  return ++entry.total>limit
}
const cookieName=production?'__Host-sesion':'sesion'
let active = 0
const cookie = '; HttpOnly; SameSite=Strict; Path=/' + (production?'; Secure':'')
function identity(req) {
  const token = req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return {}
  const session = sessions.get(token)
  return {token,user: session && session.until > Date.now() ? storage.find(session.name) : null}
}

export function account(req) {
  return identity(req).user?.name ?? null
}

export function opinions(req,key) {
  return storage.counts(identity(req).user?.name,key)
}

export async function action(req,res,readings) {
  function respond(status,message) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify({message}))
  }
  if (req.headers.origin !== origin ||
      req.headers['content-type'] !== 'application/json') return respond(403,'Origen inválido.')
  const client=production ? req.headers['x-forwarded-for'] : req.socket.remoteAddress
  if (!client || !isIP(client)) return respond(403,'Cliente inválido.')
  if (limited('post/'+client,90,60000)) return respond(429,'Esperá un minuto para reintentar.')
  let body = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    body += chunk
    if (Buffer.byteLength(body)>2048) return respond(413,'Solicitud demasiado grande.')
  }
  let input
  try { input = JSON.parse(body) } catch { return respond(400,'Formato inválido.') }
  const {name,password,key,vote} = input ?? {}
  const {user,token} = identity(req)
  if (req.url === '/salir') {
    sessions.delete(token)
    res.setHeader('Set-Cookie',cookieName+'=; Max-Age=0' + cookie)
    return respond(200,'Sesión cerrada.')
  }
  if (req.url === '/opinar') {
    if (!user) return respond(401,'Iniciá sesión para opinar.')
    if (!key || !readings.has(key) || !['yes','no'].includes(vote))
      return respond(409,'Actualizá la lectura antes de opinar.')
    storage.vote(user.name,key,vote)
    return respond(200,'Opinión guardada.')
  }
  if (typeof name !== 'string' || !/^[a-zA-Z0-9_-]{3,30}$/.test(name) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128)
    return respond(400,'Revisá tu usuario y contraseña.')
  const now = Date.now()
  if (active >= 2 || limited('ip/'+client,12,60000) || limited('total',120,60000) ||
      limited('user/'+name,8,60000) || (req.url==='/crear' && limited('signup/'+client,4,3600000))) {
    res.setHeader('Retry-After','60')
    return respond(429,'Demasiados intentos. Probá más tarde.')
  }
  for (const [id,session] of sessions) if (session.until <= now) sessions.delete(id)
  if (!sessions.has(token) && sessions.size+active>=10000) return respond(503,'Reintentá más tarde.')
  const existing = storage.find(name)
  const salt = existing?.salt ?? random()
  active++
  let hash
  try {
    hash = await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
  } finally { active-- }
  if (req.url === '/crear') {
    if (storage.find(name)) return respond(409,'Elegí otro nombre de usuario.')
    storage.create({name,salt,hash:hash.toString('hex')})
  } else if (!existing || !timingSafeEqual(hash,Buffer.from(existing.hash,'hex'))) {
    return respond(401,'Usuario o contraseña incorrectos.')
  }
  sessions.delete(token)
  const id = random()
  sessions.set(id,{name,until:now+28800000})
  res.setHeader('Set-Cookie',cookieName+'=' + id + cookie + '; Max-Age=28800')
  respond(200,'Sesión iniciada.')
}
