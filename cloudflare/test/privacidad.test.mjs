import assert from 'node:assert/strict'
import test from 'node:test'
import {readdirSync,readFileSync,lstatSync} from 'node:fs'
import worker from '../src/worker.mjs'
import {openDB,start,populate} from './soporte.mjs'
import {general} from '../src/dmh.mjs'

const dir=new URL('../public/',import.meta.url)
const allowed=['index.html','app.js','mapa.js','geografia.js','puentes.js','zonas.js','rio.svg','estilo.css']
const req=(p,init)=>new Request('https://ejemplo.invalid'+p,init)
const privateHeaders=r=>{
  assert.match(r.headers.get('cache-control'),/no-store/)
  assert.match(r.headers.get('cdn-cache-control'),/no-store/)
  assert(!r.headers.has('set-cookie'))
  assert(!r.headers.has('access-control-allow-origin'))
}
test('Solo archivos públicos permitidos y cabeceras de seguridad',async()=>{
  const files=readdirSync(dir).sort()
  assert.deepEqual(files,[...allowed,'_headers'].sort())
  const html=readFileSync(new URL('index.html',dir),'utf8')
  const assetHeaders=readFileSync(new URL('_headers',dir),'utf8')
  assert.match(assetHeaders,/frame-ancestors 'none'/)
  assert.match(assetHeaders,/form-action 'none'/)
  assert.match(assetHeaders,/nosniff/)
  assert.doesNotMatch(html,/type="password"|id="login"/)
  assert.ok(html.includes(general))
  assert.ok(html.indexOf('id="safety"')<html.indexOf('id="atlas"'))
  const calls=[]
  const env={ASSETS:{fetch(request){calls.push(new URL(request.url).pathname);return new Response('asset')}}}
  for(const f of allowed){
    const p=new URL(f,dir)
    assert(lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink())
    const body=readFileSync(p,'utf8')
    assert.doesNotMatch(body,/__Host-|DATA_DIR|\.local\/cuentas|node:sqlite|DB\.prepare|\.password\b|data-vote=/)
    assert.equal((await worker.fetch(req('/'+f),env)).status,200)
  }
  for(const p of ['/.local/cuentas.json','/cuentas.mjs','/../servidor.mjs','/src/worker.mjs','/src/votos.mjs',
    '/migrations/0001_lecturas.sql','/wrangler.example.jsonc','/.dev.vars','/_headers','/.env','/respaldo.sql',
    '/backup.sqlite-wal','/rios.sqlite','/%2elocal%2fcuentas.json','/public/.git/config','/api/scheduled','/cron','/datos/../.local/cuentas.json']){
    const res=await worker.fetch(req(p),env)
    assert.equal(res.status,404,p)
    privateHeaders(res)
  }
  assert.equal(calls.length,allowed.length)
})

test('Sin sesiones ni votos por HTTP, con o sin cookie, sin registrar el cuerpo ni tocar D1',async()=>{
  const env=new Proxy({},{get(){throw Error('No debe consultar bindings')}})
  for(const path of ['/crear','/entrar','/salir','/opinar','/sesion','/mis-votos']){
    for(const method of ['GET','POST','OPTIONS','HEAD']){
      const r=req(path+'?debug=true',{method,headers:{'Cookie':'sesion=invalida',Origin:'https://otro.invalid'},
        body:method==='POST'?'x'.repeat(4096):undefined})
      const response=await worker.fetch(r,env)
      assert.equal(response.status,403)
      assert(!r.bodyUsed)
      privateHeaders(response)
    }
  }
  assert.equal((await worker.fetch(req('/datos',{method:'POST'}),env)).status,405)
})

test('Una consulta indexada sin estado privado, sin fetch a la DMH por visita',async()=>{
  const db=openDB()
  await populate(db)
  let calls=0
  const wrapped={prepare(sql){
    calls++
    assert.doesNotMatch(sql,/\b(votes|sessions|users)\b/i)
    return db.prepare(sql)
  }}
  let before
  for(const cookie of ['', 'sesion=malformada','__Host-sesion=invalida']){
    const res=await worker.fetch(req('/datos',{headers:{cookie}}),{DB:wrapped})
    assert.equal(res.status,200)
    privateHeaders(res)
    const obj=await res.json()
    assert.equal(obj.readOnly,true)
    assert.equal(obj.data.length,4)
    assert.equal(obj.data[0].condition,'unverified')
    for(const row of obj.data){
      assert.deepEqual(Object.keys(row.counts).sort(),['no','yes'])
      assert(!('key' in row))
    }
    assert.doesNotMatch(JSON.stringify(obj),/"(?:user|mine|name|salt|hash|digest|token|cookie|password)"/)
    if(before) assert.deepEqual(before,obj.data)
    before=obj.data
  }
  assert.equal(calls,3)
  const health=await worker.fetch(req('/salud'),{DB:db})
  assert.equal(health.status,503)
  db.sql.close()
})

test('Arranque en frío, cuota D1 agotada y tabla ausente degradan con HTTP 503 y enlaces',async()=>{
  const db=openDB()
  for(const database of [db,undefined,{prepare(){throw Error('quota PRIVATE_STRING')}}]){
    const res=await worker.fetch(req('/datos'),{DB:database})
    privateHeaders(res)
    assert.equal(res.status,503)
    const data=await res.json()
    assert.equal(data.general,general)
    assert(!JSON.stringify(data).includes('PRIVATE_STRING'))
  }
  await worker.scheduled({scheduledTime:start+7*60000},{DB:null})
  db.sql.close()
})
