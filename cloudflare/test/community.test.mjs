import {test} from 'node:test'
import assert from 'node:assert/strict'
import panel from '../src/worker.mjs'
import {openDB,populate,start} from './soporte.mjs'
import {publicReport} from '../src/estado.mjs'

const origin='https://riospy.pages.dev'
const keyHeaders={'Content-Type':'application/json','X-Panel':'niveles',Origin:origin}
const client=(db,ip='192.0.2.1')=>{
  let cookie=''
  async function send(path,body,overrides={}){
    const options={headers:{...keyHeaders,Cookie:cookie,'CF-Connecting-IP':ip,...overrides}}
    if(body!==undefined){options.body=JSON.stringify(body);options.method='POST'}
    const response=await panel.fetch(new Request(origin+path,options),{DB:db})
    const set=response.headers.get('set-cookie')
    if(set){
      assert.match(set,/^__Host-rios=.*; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Strict/)
      cookie=set.split(';')[0]
    }
    assert.match(response.headers.get('cache-control'),/no-store/)
    assert(!response.headers.has('access-control-allow-origin'))
    return {status:response.status,value:await response.json()}
  }
  return {send,session:()=>cookie}
}
test('Cuenta, clave única, reemplazo de sesión, cierre y borrado integral', async t=>{
  const db=openDB()
  t.after(()=>db.sql.close())
  const a=client(db),b=client(db)
  const alias='vecino_18'
  assert.equal((await a.send('/sesion')).value.alias,null)
  const signup=await a.send('/crear',{alias})
  assert.equal(signup.status,201)
  const code=signup.value.code
  assert.equal(code.length,43)
  assert.equal((await b.send('/crear',{alias})).status,409)
  assert.equal((await a.send('/sesion')).value.alias,alias)
  assert.equal((await b.send('/entrar',{alias,code:'A'.repeat(43)})).status,401)
  assert.equal((await a.send('/sesion')).value.alias,alias)
  const secret=a.session().split('=')[1]
  for(const table of ['sessions','users','rate_limits']){
    const data=JSON.stringify(db.sql.prepare('SELECT * FROM '+table).all())
    for(const s of [code,secret,'192.0.2.1'])assert(!data.includes(s))
  }
  const session=await b.send('/entrar',{alias,code})
  assert.equal(session.status,200)
  assert(!session.value.code)
  assert.equal((await a.send('/sesion')).value.alias,null)
  assert.equal((await b.send('/salir',{})).status,200)
  assert.equal((await b.send('/sesion')).value.alias,null)
  assert.equal((await a.send('/entrar',{alias,code})).status,200)
  assert.equal((await a.send('/borrar',{alias,code:'z'.repeat(43)})).status,401)
  assert.equal((await a.send('/borrar',{alias,code})).status,200)
  assert.equal((await b.send('/entrar',{alias,code})).status,401)
  for(const table of ['users','sessions','votes'])assert.equal(db.sql.prepare('SELECT count(*) n FROM '+table).get().n,0)
})
test('Dos usuarios, recuentos por lectura, caducidad y revocación sin datos privados en el panel',async t=>{
  const db=openDB()
  t.after(()=>db.sql.close())
  await populate(db)
  t.mock.method(Date,'now',()=>start+360000)
  const a=client(db),b=client(db)
  const first=await a.send('/crear',{alias:'rio_01'})
  const second=await b.send('/crear',{alias:'rio_02'})
  assert.equal(first.status,201)
  assert.equal(second.status,201)
  const get=async()=> (await a.send('/datos')).value.data
  const data=await get()
  const key=data[0].readingId
  assert(key && !JSON.stringify(data).includes('rio_01'))
  assert.equal((await a.send('/opinar',{key,vote:'yes'})).status,200)
  assert.equal((await a.send('/opinar',{key,vote:'yes'})).status,200)
  assert.equal((await b.send('/opinar',{key,vote:'no'})).status,200)
  assert.deepEqual((await get())[0].counts,{yes:1,no:1})
  assert.deepEqual((await get())[1].counts,{yes:0,no:0})
  assert.equal((await a.send('/opinar',{key,vote:'no'})).status,200)
  assert.deepEqual((await get())[0].counts,{yes:0,no:2})
  assert.deepEqual((await b.send('/sesion')).value.opinions,[[key,'no']])
  assert.equal((await b.send('/opinar',{key:key.slice(0,-1)+'7',vote:'yes'})).status,409)
  assert.equal((await a.send('/borrar',{alias:'rio_01',code:first.value.code})).status,200)
  assert.deepEqual((await get())[0].counts,{yes:0,no:1})
  t.mock.method(Date,'now',()=>start+3600000)
  assert.equal((await b.send('/opinar',{key,vote:'yes'})).status,409)
  assert.equal((await publicReport(db)).data[0].readingId,null)
  t.mock.method(Date,'now',()=>start+86400000)
  assert.equal((await b.send('/sesion')).value.alias,null)
})
test('Límites, restricciones de origen, sin contraseñas libres ni cookies cruzadas',async t=>{
  const db=openDB()
  t.after(()=>db.sql.close())
  const a=client(db)
  for(const extra of [{Origin:'https://example.org'},{'X-Panel':''},{'Sec-Fetch-Site':'cross-site'}]){
    assert.equal((await a.send('/crear',{alias:'prueba'},extra)).status,403)
  }
  assert.equal((await a.send('/crear',{alias:'x'.repeat(800)})).status,400)
  assert.equal((await a.send('/crear',{alias:'<b>'})).status,400)
  assert.equal((await a.send('/crear',{alias:'prueba'},{'Content-Type':'text/plain'})).status,400)
  assert.equal((await a.send('/opinar',{key:'test',vote:'yes'})).status,401)
  for(let i=0;i<12;i++)assert.equal((await a.send('/entrar',{alias:'persona',code:'x'.repeat(43)})).status,401)
  assert.equal((await a.send('/entrar',{alias:'persona',code:'x'.repeat(43)})).status,429)
  assert.equal((await a.send('/crear?debug=true',{alias:'prueba'})).status,403)
  assert.equal(db.sql.prepare('SELECT count(*) n FROM users').get().n,0)
})
