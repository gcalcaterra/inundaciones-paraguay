import test from 'node:test'
import assert from 'node:assert/strict'
import {openDB,populate,start,dailyTable,response,simulatedSource,sensorSample,historySample} from './soporte.mjs'
import {ingest,publicReport} from '../src/estado.mjs'
import {stations,interval} from '../src/dmh.mjs'
import worker from '../src/worker.mjs'

test('El DTO comprueba filtros de salida y datos dañados antes de presentarlos como oficiales',async()=>{
  const db=openDB()
  await populate(db)
  const read=(now=start)=>publicReport(db,now)
  const code=stations[0][2]
  db.sql.prepare("UPDATE sources SET payload=json_set(payload,'$.point.alias','privado','$.point.link','interno') WHERE station=? AND feed='daily'").run(code)
  assert.doesNotMatch(JSON.stringify(await read()),/privado|interno/)
  db.sql.prepare("UPDATE sources SET payload=json_set(payload,'$.point.date',?) WHERE station=? AND feed='daily'").run('<script>alert(1)</script>',code)
  await assert.rejects(read())
  const reply=await worker.fetch(new Request('https://ejemplo.invalid/datos'),{DB:db})
  assert.equal(reply.status,503)
  assert.doesNotMatch(await reply.text(),/script|payload|alias/)
  db.sql.close()
})

test('Error del sensor o fecha futura no renueva la muestra anterior ni reemplaza la lectura diaria',async()=>{
  const db=openDB()
  await populate(db)
  for(const [i,html] of [sensorSample('30-02-2025'),sensorSample('22-01-2025')].entries()){
    const now=start+(i+1)*interval
    await ingest(db,now,simulatedSource)
    await ingest(db,now+60000,()=>response(html))
    const report=await publicReport(db,now+60000)
    const city=report.data.at(-1)
    assert.equal(city.sensor.meters,3.05)
    assert.equal(city.sensorInfo.valid,start+60000)
    assert.equal(city.sensorInfo.ok,false)
    assert.equal(city.series.at(-1).meters,3)
    assert(report.incomplete)
  }
  db.sql.close()
})

test('Omisión de máximo oficial no convierte el nivel ni el historial en máximo',async()=>{
  const db=openDB()
  await populate(db)
  await ingest(db,start+interval,()=>response(dailyTable({heading:'Otro período'})))
  const data=(await publicReport(db,start+interval)).data
  assert(data.every(x=>!x.maximum && x.series.length===2))
  db.sql.close()
})

test('Una tabla de otra estación, unidad o fecha se rechaza sin invalidar las demás',async()=>{
  const db=openDB()
  await populate(db)
  await ingest(db,start+interval+120000,()=>response(historySample(stations[1][0])))
  const report=await publicReport(db,start+interval+120000)
  assert(!report.data[0].historyInfo.ok)
  assert(report.data[1].historyInfo.ok)
  assert.equal(report.data[0].series.length,2)
  assert.equal(report.data[0].historyInfo.valid,start+120000)
  db.sql.close()
})

test('HTTPS exigido y reenvío estático sin cookies ni Authorization',async()=>{
  const url='https://sitio.invalid/'
  const req=new Request(url,{headers:{cookie:'sin-sesion',authorization:'invalid'}})
  const res=await worker.fetch(req,{ASSETS:{fetch(request){
    assert.equal(request.headers.has('cookie'),false)
    assert.equal(request.headers.has('authorization'),false)
    return new Response('')
  }}})
  assert.equal(res.status,200)
  assert.equal((await worker.fetch(new Request('http://sitio.invalid/datos'),{})).status,403)
  assert.equal((await worker.fetch(new Request(url+'datos',{method:'HEAD'}),{})).body,null)
})