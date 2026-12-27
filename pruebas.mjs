// Pruebas aisladas. Los números de las tablas HTML son casos de ensayo, nunca datos de la interfaz.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawn, spawnSync } from 'node:child_process'
import { request } from 'node:http'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { load, parseRows, stations } from './hidrologia.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const scratch=mkdtempSync(join(tmpdir(),'rios-test-'))
const testPort=32197
const local='http://127.0.0.1:'+testPort
const fakeHost='prueba.example'
const prod={...process.env, NODE_ENV:'production', PORT:String(testPort), PUBLIC_ORIGIN:'https://'+fakeHost, DATA_DIR:scratch}

function sample(mode,day='01-03-2021'){
  return load(async url=>{
    if(mode==='all' || mode==='hist' && url.includes('?') || mode==='summary' && !url.includes('?')) return null
    if(url.includes('automatica')) return parseRows('<tr><td>Alberdi</td><td>'+day+'</td><td>1.23 m</td></tr>')
    if(url.includes('?')) return parseRows('<tr><td>01-01-2020</td><td>2.00m</td></tr>')
    const urlsuffix=new URL(url).pathname.replace(/.*\//,'').replace('index','vermas_')+'?code='
    const general='<tr>'+'<th></th>'.repeat(5)+'<th>'+
      (mode==='header'?'Máximo mensual':'Máximo Histórico - Fecha')+'</th></tr>'+
      stations.map(([city,,code])=>'<tr><td>'+city+'</td><td>02-01-2020</td><td>3.00 m</td><td>1 cm</td><td></td><td>7.00m --> 01-01-1990</td><td><a href="'+urlsuffix+code+'">link</a></td></tr>').join('')
    return parseRows(general)
  })
}

async function hydrology(){
  for(const mode of ['normal','hist','summary','header','all']){
    const result=await sample(mode)
    assert.equal(result.data.length,4)
    for(const d of result.data){
      const official=['normal','hist'].includes(mode)
      assert.equal(d.maximum?.meters??null,official?7:null)
      assert.equal(d.maximum?.date??null,official?'1990-01-01':null)
      assert.equal(d.series.length,mode==='all'?0:['header','normal'].includes(mode)?2:1)
    }
  }
  for(const day of ['01-03-2021','31-02-2021','01-01-2099']){
    const item=(await sample('normal',day)).data.at(-1)
    assert.equal(item.sensor?.meters??null,day==='01-03-2021'?1.23:null)
  }
  assert.throws(()=>parseRows('<div>sin registros</div>'))
  console.log('OK DMH: máximos oficiales, fallas totales/parciales, fechas y lecturas automáticas')
}

function http(path,method='GET',headers={},body=''){
  return new Promise((ok,fail)=>{
    const req=request(local+path,{method,headers:{host:fakeHost,origin:prod.PUBLIC_ORIGIN,
      'x-forwarded-proto':'https','x-forwarded-for':'127.0.0.1','content-type':'application/json',...headers}},res=>{
      let raw=''
      res.on('data',chunk=>raw+=chunk)
      res.on('end',()=>ok({status:res.statusCode,headers:res.headers,raw}))
    })
    req.on('error',fail)
    req.end(body)
  })
}

async function withServer(check){
  const child=spawn(process.execPath,['servidor.mjs'],{cwd:root,env:prod,stdio:['ignore','pipe','inherit']})
  const exit=once(child,'exit')
  try{
    await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw Error('El proceso de prueba no inició')})])
    await check()
  } finally {
    if(child.exitCode===null) child.kill()
    await exit
  }
}

async function security(){
  for(const override of [{PUBLIC_ORIGIN:local},{DATA_DIR:root},{DATA_DIR:''}]){
    const result=spawnSync(process.execPath,['almacen.mjs'],{cwd:root,env:{...prod,...override}})
    assert.notEqual(result.status,0)
  }
  await withServer(async()=>{
    for(const path of ['/','/mapa.js','/geografia.js','/estilo.css','/app.js','/salud']){
      const res=await http(path)
      assert.equal(res.status,200,path)
      assert.equal(res.headers['cache-control'],'no-store')
      assert.match(res.headers['content-security-policy'],/frame-ancestors 'none'/)
      if(path==='/') assert(res.raw.indexOf('id="atlas"')<res.raw.indexOf('id="cards"'))
    }
    for(const path of ['/.local/cuentas.json','/rios.sqlite','/almacen.mjs','/.git/config','/../cuentas.mjs','/servidor.mjs','/geografia.js?etc']){
      assert.equal((await http(path)).status,404,path)
    }
    assert.equal((await http('/', 'GET',{host:'localhost'})).status,403)
    assert.equal((await http('/', 'GET',{'x-forwarded-proto':'http'})).status,403)
    const vote='/opinar'
    for(const [headers,body,expected] of [[{},'{}',401],[{origin:'https://otro.example'},'{}',403],
      [{'content-type':'text/plain'},'{}',403],[{},'{',400],[{},' '.repeat(2200),413]]){
      assert.equal((await http(vote,'POST',headers,body)).status,expected)
    }
    assert.equal((await http('/crear','POST',{},'{}')).status,400)
    const logout=await http('/salir','POST',{},'{}')
    assert.equal(logout.status,200)
    const cookie=logout.headers['set-cookie'][0]
    for(const flag of ['__Host-sesion=','HttpOnly','SameSite=Strict','Secure','Max-Age=0']) assert(cookie.includes(flag))
  })
  await withServer(async()=>assert.equal((await http('/salud')).status,200))
  console.log('OK modo público simulado: inicio seguro, reinicio, rutas, origen, cookies y validación')
}
// No se crea ninguna cuenta ni se usa una clave. Se prueban nombres de lectura
// en una tabla aislada que solo modela votos, sin permitir iniciar sesión.
async function persistence(){
  process.env.NODE_ENV='test'
  process.env.DATA_DIR=scratch
  const {sqliteStore}=await import('./almacen.mjs')
  const {DatabaseSync}=await import('node:sqlite')
  const file=join(scratch,'sin-identidades.sqlite')
  const sampleDb=new DatabaseSync(file)
  sampleDb.exec(`CREATE TABLE votes(reading TEXT NOT NULL,name TEXT NOT NULL,vote TEXT NOT NULL CHECK(vote IN ('yes','no')),PRIMARY KEY(reading,name)) STRICT`)
  sampleDb.close()
  const path=join(scratch,'rios.sqlite')
  let live=await sqliteStore(path)
  assert.throws(()=>live.vote('!','r','yes'),/FOREIGN KEY/)
  live.close()
  let db=await sqliteStore(file)
  const ref='!1'
  db.vote(ref,'r1','yes')
  db.vote(ref,'r1','yes')
  assert.equal(db.counts(null,'r1').yes,1)
  db.vote(ref,'r1','no')
  db.vote('!2','r1','yes')
  assert.throws(()=>db.vote(ref,'r1','x'),/CHECK/)
  db.close()
  db=await sqliteStore(file)
  assert.deepEqual(db.counts(ref,'r1'),{yes:1,no:1,mine:'no'})
  assert.deepEqual(db.counts(null,'r1'),{yes:1,no:1,mine:undefined})
  assert.deepEqual(db.counts(ref,'r2'),{yes:0,no:0,mine:undefined})
  db.close()
  console.log('OK SQLite: referencia inválida, unicidad, sustitución, aislamiento y reapertura')
}

try{
  await hydrology()
  if (Number(process.versions.node.split('.')[0])>=24) {
    await security()
    await persistence()
  }else{
    console.log('Solo hidrología. Para la prueba completa de producción se necesita Node 24 LTS.')
  }
} finally {
  rmSync(scratch,{recursive:true,force:true})
}

