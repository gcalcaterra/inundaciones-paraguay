import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {openDB,day,iso,start,populate,response,dailyTable,historySample,sensorSample,simulatedSource} from './soporte.mjs'
import {ingest,publicReport,readSQL} from '../src/estado.mjs'
import worker from '../src/worker.mjs'
import {calendar,plan,stations,validFor,downloadTable,timeout,interval,extract} from '../src/dmh.mjs'

test('Reloj local, seis descargas fijas, sin depender de visitas',async()=>{
  assert.equal(calendar.format(new Date('2026-12-27T02:43:52Z')),'2026-12-26')
  assert.equal(calendar.format(new Date('2026-12-27T03:00:00Z')),'2026-12-27')
  const db=openDB()
  let runs=0
  for(let i=0;i<10;i++) await ingest(db,start+i*60000,async url=>{
    runs++
    assert(url.startsWith('https://www.meteorologia.gov.py/nivel-rio/'))
    return simulatedSource(url)
  })
  assert.equal(runs,6)
  assert.equal(db.sql.prepare('SELECT count(*) AS n FROM sources').get().n,9)
  const result=await publicReport(db,start+6*60000)
  assert.equal(result.incomplete,false)
  for(const d of result.data){
    assert.deepEqual(d.maximum,{date:'1992-02-04',meters:7.45})
    assert.equal(d.change,50)
    assert.equal(d.series.length,2)
    assert.equal(d.condition,'daily')
    assert.equal(d.series.at(-1).meters,3)
    assert.equal(d.dailyInfo.ageMinutes,6)
    assert(d.readingURL.startsWith('https:'))
  }
  assert.equal(result.data.at(-1).sensor.meters,3.05)
  assert.deepEqual(await publicReport(db,start+6*60000),result)
  db.sql.close()
})

test('Ausencia de tabla histórica, cabecera modificada, fecha imposible, futura o ambigua',async()=>{
  const db=openDB()
  await ingest(db,start,simulatedSource)
  let d=(await publicReport(db,start)).data[0]
  assert.equal(d.maximum.meters,7.45)
  assert.equal(d.series.length,1)
  for(const o of [{heading:'Máximo mensual'},{maxDate:'31-02-1992'},{maxDate:'01-01-2099'}]){
    assert.equal(extract(plan(start),dailyTable(o),iso)[0].maximum,null)
  }
  for(const date of ['31-02-2021','22-01-2025','01/01/2025','<b>1</b>']){
    assert.equal(extract(plan(start+60000),sensorSample(date),iso)[0],null)
  }
  for(const level of ['NaN m','31 cm','4.3m basura','0.012 m','<img src=x>']){
    assert.equal(extract(plan(start),dailyTable({level}),iso)[0],null)
  }
  for(const history of [historySample('Puerto incorrecto'),'<html>Sin tabla</html>']){
    assert.equal(extract(plan(start+120000),history,iso)[0],null)
  }
  db.sql.close()
})

test('La falla no cambia la fecha de la última validación. Caducidad y fuentes independientes',async()=>{
  const db=openDB()
  const state=async ms=>(await publicReport(db,ms)).data[0]
  assert.equal((await state(start)).condition,'empty')
  await ingest(db,start,simulatedSource)
  await ingest(db,start+interval,()=>response(dailyTable({skip:stations[0][0]})))
  let first=await state(start+interval)
  assert.equal(first.condition,'unverified')
  assert.equal(first.lastSuccess,start)
  assert.equal(first.lastAttempt,start+interval)
  assert.equal(first.maximum,null)
  assert.equal(first.series.at(-1).meters,3)
  assert.equal((await publicReport(db,start+interval)).data[1].condition,'daily')
  await ingest(db,start+2*interval,()=>response(dailyTable({date:'20-01-2025'})))
  first=await state(start+2*interval)
  assert.equal(first.dailyInfo.reason,'older')
  assert.equal(first.series.at(-1).date,iso)
  await ingest(db,start+interval,()=>response(dailyTable({level:'1.00m'})))
  assert.equal((await state(start+2*interval)).series.at(-1).meters,3)
  await ingest(db,start+3*interval,()=>{throw Error('alcance agotado')})
  assert.equal((await state(start+3*interval)).lastSuccess,start)
  await ingest(db,start+4*interval,simulatedSource)
  assert.equal((await state(start+4*interval)).condition,'daily')
  const late=await state(start+4*interval+validFor+1)
  assert.equal(late.condition,'unverified')
  assert.equal(late.maximum,null)
  await ingest(db,start+5*interval,()=>response('<h1>Falla</h1>'))
  assert.equal((await state(start+5*interval)).dailyInfo.reason,'invalid')
  db.sql.close()
})

test('Los máximos no se deducen. Corrección y discrepancia entre fuentes',async()=>{
  const db=openDB()
  await ingest(db,start+120000,simulatedSource)
  const d=(await publicReport(db,start+120000)).data[0]
  assert.equal(d.maximum,null)
  assert.equal(d.counts,null)
  await ingest(db,start+interval,()=>response(dailyTable({level:'3.11 m'})))
  const mismatch=(await publicReport(db,start+interval)).data[0]
  assert.equal(mismatch.condition,'conflict')
  assert.equal(mismatch.change,null)
  db.sql.close()
})

test('Descarga acotada: errores, tipo incorrecto, redirección, tamaño declarado y tamaño real',async()=>{
  assert(timeout>0 && timeout<26000, 'La descarga debe terminar antes de que venza la consulta manual')
  for (const res of [new Response('fallo',{status:503}),new Response('JSON'),new Response(null,{status:302}),
    new Response('x',{headers:{'Content-Type':'text/html','Content-Length':'3000000'}}),
    response('a'.repeat(2500001)),response(Uint8Array.of(0xff))]) {
    await assert.rejects(downloadTable('https://test.invalid/',async (url,opt)=>{
      assert.equal(opt.redirect,'error')
      assert(opt.signal)
      return res
    }))
  }
})
