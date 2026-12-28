import fs from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { verify } from './publicos.mjs'
verify()
const cloud=fileURLToPath(new URL('../',import.meta.url))
const input=p=>fs.readFileSync(cloud+p,'utf8').replaceAll('\r','')

const source=fs.readdirSync(cloud+'src').filter(n=>n.endsWith('.mjs'))
const modules=['dmh.mjs','estado.mjs','votos.mjs','community.mjs','worker.mjs']
assert(source.length===5&&modules.every(n=>source.includes(n)))
let worker=modules.map(n=>input('src/'+n).replace(/^import .*$/gm,'').replace(/^export (?!default )/gm,'')).join('\n')
const files={}
const types={'.html':'text/html','.js':'text/javascript','.svg':'image/svg+xml','.css':'text/css'}
const list=[...worker.match(/const assets=new Set\(\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]).filter(x=>x!=='/')
assert.equal(list.length,8)
for (const path of list){
 const ext=path.slice(path.lastIndexOf('.'))
 assert(types[ext]&&/^\/[a-z0-9_-]+\.[a-z]+$/.test(path))
 files[path]=[types[ext],input('public'+path)]
}
const extras=Object.fromEntries(input('public/_headers').split('\n').filter(x=>x.startsWith('  ')&&x.includes(':')).map(x=>[x.trim().split(':')[0],x.slice(x.indexOf(':')+1).trim()]))
assert(extras['Content-Security-Policy'])

// Pages Advanced Mode: los recursos pasan por la lista del servidor.
worker=worker.replace("redirect:'error'","redirect:'manual'")
 .replace('const timeout = 9500','const timeout = 23000')
 .replace('|| request.body))','|| (request.body && !(await request.body.getReader().read()).done)))')
 .replace('async fetch(request,env){','async fetch(request,env,ctx){')
 .replace('const snapshot=await publicReport(env.DB)',`// Las lecturas están guardadas en D1. El visitante no espera a las seis tablas.
      if (!immediate && pathname==='/datos') {
        ctx.waitUntil(renew(env,requestedAt,fetch,false).catch(()=>console.warn('DMH: consulta incompleta')))
      }
      const snapshot=await publicReport(env.DB)`)
 .replace(/,\s*async scheduled\(event,env\)\{[\s\S]+$/, '\n}\n')
 .replace("return env.ASSETS.fetch(new Request(request,{headers:clean}))",`
      const asset=await env.ASSETS.fetch(new Request(request,{headers:clean}))
      const h=new Headers(asset.headers)
      for(const [name,value] of Object.entries(publicHeaders)) h.set(name,value)
      return new Response(asset.body,{status:asset.status,headers:h})`)
worker='const publicHeaders='+JSON.stringify(extras)+'\n'+worker
assert(worker.includes('ctx.waitUntil(renew(')&&worker.includes('env.ASSETS')&&!worker.includes('async scheduled('))
assert(!worker.includes('chatgpt.site'))
const entry=fileURLToPath(new URL('../../migracion-d1/pages/',import.meta.url))
fs.mkdirSync(entry,{recursive:true})
assert(!fs.lstatSync(entry).isSymbolicLink())
const allowed=new Set(['_worker.js',...list.map(name=>name.slice(1))])
for(const f of fs.readdirSync(entry)) {
  const stat=fs.lstatSync(entry+f)
  assert(allowed.has(f)&&stat.isFile()&&stat.nlink===1,'Salida inesperada: '+f)
}
for (const p of list) {
  let content=files[p][1]
  if(p==='/app.js')content=content.replace(/Hay una actualizaci[^.]+diez minutos\./,'El panel consulta cada diez minutos mientras está abierto. Al actualizar, se respeta un intervalo mínimo de un minuto entre consultas a la fuente.')
  fs.writeFileSync(entry+p.slice(1),content)
}
fs.writeFileSync(entry+'_worker.js',worker)
assert.equal(fs.readdirSync(entry).length,9)
console.log('Pages: ocho archivos públicos y un Worker listos en migracion-d1/pages/')
