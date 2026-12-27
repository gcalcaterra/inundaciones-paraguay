import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {publicReport,ingest} from '../src/estado.mjs'
import {interval,calendar,stations,plan} from '../src/dmh.mjs'
import {openDB,populate,start,response,dailyTable,simulatedSource} from './soporte.mjs'
import {verify,manifest} from '../scripts/publicos.mjs'
import {inspect} from '../scripts/verificar.mjs'

test('La raíz de assets es cerrada incluso si el servidor estático omite el Worker',()=>{
  assert.equal(verify(),manifest.length)
  const temp=mkdtempSync(join(tmpdir(),'cf-safe-'))
  try{
    const dir=pathToFileURL(temp+'/')
    for(const name of manifest) writeFileSync(new URL(name,dir),'public')
    assert.equal(verify(dir),manifest.length)
    writeFileSync(new URL('base.sqlite',dir),'')
    assert.throws(()=>verify(dir),/aprobado/)
  }finally{rmSync(temp,{force:true,recursive:true})}
})

test('Carga diaria acotada y consulta con cantidad fija de filas sin importar cuántas visitas haya',async()=>{
  let downloads=0,visits=0,writes=0
  const db=openDB()
  const reader=async url=>{downloads++;return simulatedSource(url)}
  const binding={
    prepare:db.prepare,
    async batch(jobs){writes+=jobs.length;return db.batch(jobs)}
  }
  for(let i=0;i<1440;i++){
    const ms=start+i*60000
    if(plan(ms)) await ingest(binding,ms,reader)
  }
  assert.equal(downloads,864)
  assert.equal(writes,1872)
  const remote={prepare(query){
    const prepared=db.prepare(query)
    return {bind(...args){
      const stmt=prepared.bind(...args)
      return {all(){visits++;const output=stmt.all();assert.equal(output.results.length,9);return output}}
    }}
  }}
  await Promise.all(Array.from({length:100},()=>publicReport(remote,start+86400000)))
  assert.equal(visits,100)
  assert.equal(downloads,864)
  assert.equal(db.sql.prepare('SELECT count(*) AS n FROM readings').get().n,4)
  inspect(db.sql)
  db.sql.exec('UPDATE readings SET yes_count=1')
  assert.throws(()=>inspect(db.sql),/Totales inconsistentes/)
  db.sql.close()
})

test('Una falla D1 no confirma el intento. Repetir el cron anterior no duplica ni renueva la hora',async()=>{
  const db=openDB()
  await populate(db)
  const snapshot=await publicReport(db,start+interval)
  await ingest(db,start,()=>response(dailyTable({level:'6.00 m'})))
  assert.deepEqual(await publicReport(db,start+interval),snapshot)
  await assert.rejects(ingest({prepare:db.prepare,batch:()=>Promise.reject(Error('límite'))},start+interval,simulatedSource),/límite/)
  assert.deepEqual(await publicReport(db,start+interval),snapshot)
  const old=(await publicReport(db,start+86400000)).data
  assert(old.every(r=>r.condition==='unverified'&&!r.maximum))
  db.sql.close()
})

test('Sin datos privados por caché, lecturas anteriores y horarios incorrectos',async()=>{
  const db=openDB()
  await populate(db)
  const d=(await publicReport(db,start-1)).data[0]
  assert(!d.dailyInfo.ok)
  assert.notEqual(d.condition,'daily')
  const db2=openDB()
  await ingest(db2,start,()=>response(dailyTable({date:'20-01-2025'})))
  const yesterday=(await publicReport(db2,start)).data[0]
  assert.equal(yesterday.condition,'previous')
  assert.equal(yesterday.change,null)
  db.sql.close()
  db2.sql.close()
})