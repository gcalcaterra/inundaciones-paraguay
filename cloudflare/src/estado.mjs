import {plan,calendar,stations,downloadTable,extract,historyURL,general,automatic,validFor} from './dmh.mjs'

const keep = `INSERT INTO sources(station,feed,attempted_at,accepted_at,status,observed,payload)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(station,feed) DO UPDATE SET
    attempted_at=excluded.attempted_at,
    status=CASE WHEN excluded.observed<sources.observed THEN 'older' ELSE excluded.status END,
    observed=CASE WHEN excluded.observed<sources.observed THEN sources.observed ELSE coalesce(excluded.observed,sources.observed) END,
    accepted_at=CASE WHEN excluded.observed<sources.observed THEN sources.accepted_at ELSE coalesce(excluded.accepted_at,sources.accepted_at) END,
    payload=CASE WHEN excluded.observed<sources.observed THEN sources.payload ELSE coalesce(excluded.payload,sources.payload) END
  WHERE excluded.attempted_at > sources.attempted_at`
const ensureReading = `INSERT INTO readings(id,station,day,centimeters)
  SELECT ?,station,observed,? FROM sources
  WHERE station=? AND feed='daily' AND status='ok' AND accepted_at=?
  ON CONFLICT(id) DO NOTHING`
export const readSQL = `SELECT s.station,s.feed,s.status,s.attempted_at,s.accepted_at,s.observed,s.payload,
  r.yes_count,r.no_count FROM sources s
  LEFT JOIN readings r ON s.feed='daily' AND r.id=json_extract(s.payload,'$.key')
  WHERE s.station IN (?,?,?,?)`

function saveJobs(db,job,samples,ms,failure) {
  const statements=[]
  for(const [i,[,,code]] of job.targets.entries()){
    const item=samples[i]
    const point=item?.point || item?.series?.at(-1)
    const status=point?'ok':failure
    if(job.feed==='daily' && point){
      item.key=[code,point.date,point.meters.toFixed(2)].join('/')
    }
    statements.push(db.prepare(keep).bind(code,job.feed,ms,point?ms:null,status,
      point?.date??null,point?JSON.stringify(item):null))
    if(item?.key) statements.push(db.prepare(ensureReading).bind(item.key,Math.round(point.meters*100),code,ms))
  }
  return statements
}

export async function ingest(db,ms,fetcher=fetch,job=plan(ms)) {
  if(!job) return
  let records=[],failure='error'
  try {
    const html=await downloadTable(job.url,fetcher)
    failure='invalid'
    records=extract(job,html,calendar.format(new Date(ms)))
  } catch {
    console.warn('DMH',job.feed,failure)
  }
  // La fecha programada ordena ejecuciones: un reintento anterior no pisa un informe posterior.
  const result=await db.batch(saveJobs(db,job,records,ms,failure))
  if(result.some(r=>!r.success)) throw Error('No se pudo confirmar el lote')
  if(job.targets.some((_,i)=>!records[i])) console.warn('Fuente incompleta',job.feed)
}

function feedInfo(row,now) {
  const age=row?.accepted_at==null ? null : now-row.accepted_at
  const recent=age!==null && age>=0 && age<=validFor
  const ok=recent && row.status==='ok'
  return {ok,reason:!row?'empty':row.status!=='ok'?row.status:recent?'ok':'late',
    attempt:row?.attempted_at??null,valid:row?.accepted_at??null,
    ageMinutes:age===null?null:Math.floor(age/60000)}
}

// Una copia inválida debe fallar cerrada. Solo pasan al cliente días y niveles tipados.
function saved(row,today){
  if(!row?.payload) return null
  function verified(p){
    if(!p || !Number.isFinite(p.meters) || Math.abs(p.meters)>=1000 ||
       typeof p.date!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) ||
       p.date>today || new Date(p.date).toISOString().slice(0,10)!==p.date)
      throw Error('Registro corrupto')
    return {meters:p.meters,date:p.date}
  }
  const raw=JSON.parse(row.payload)
  if(row.feed==='history'){
    if(!Array.isArray(raw.series) || raw.series.length<1 || raw.series.length>15) throw Error('Historial corrupto')
    const series=raw.series.map(verified)
    if(series.at(-1).date!==row.observed || series.some((p,i)=>i>0 && series[i-1].date>=p.date))
      throw Error('Fechas de historial inconsistentes')
    return {series}
  }
  const point=verified(raw.point)
  if(row.observed!==point.date) throw Error('Fecha inconsistente')
  return {point,maximum:raw.maximum ? verified(raw.maximum):null,
    change:Number.isSafeInteger(raw.change) ? raw.change:null}
}

function cityReport(rows,station,now,today){
  const [city,river,code]=station
  const daily=rows.find(r=>r.feed==='daily')
  const history=rows.find(r=>r.feed==='history')
  const sensor=rows.find(r=>r.feed==='sensor')
  const dailyInfo=feedInfo(daily,now)
  const historyInfo=feedInfo(history,now)
  const sensorInfo=feedInfo(sensor,now)
  const main=saved(daily,today)
  const table=saved(history,today)
  const gauge=saved(sensor,today)
  const values=new Map((table?.series||[]).map(x=>[x.date,x]))
  const conflict=main && values.has(main.point.date) && main.point.meters!==values.get(main.point.date).meters
  if(main) values.set(main.point.date,main.point)
  const series=[...values.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-15)
  const p=series.at(-1)
  const fromDaily=Boolean(main && main.point.date===p.date)
  const provenance=fromDaily?dailyInfo:historyInfo
  const mismatch=Boolean((conflict && fromDaily) || (p && dailyInfo.ok && main?.maximum && p.meters>main.maximum.meters))
  const fresh=!!p && p.date===today && provenance.ok && !mismatch && dailyInfo.ok
  const maximum=dailyInfo.ok ? main?.maximum??null : null
  const counts=fromDaily && [daily?.yes_count,daily?.no_count].every(n=>Number.isSafeInteger(n)&&n>=0) ? {yes:daily.yes_count,no:daily.no_count} : null
  return {
    city,river,series,maximum,counts,
    readingId:fresh && fromDaily && counts ? [code,p.date,p.meters.toFixed(2)].join('/') : null,
    change:fresh && fromDaily?main.change:null,
    sensor:gauge?.point??null,
    url:historyURL(code),readingURL:fromDaily?general:historyURL(code),
    lastSuccess:provenance.valid,lastAttempt:provenance.attempt,
    dailyInfo,historyInfo,sensorInfo:city==='Alberdi'?sensorInfo:null,
    condition:!p?'empty':mismatch?'conflict':!provenance.ok||!dailyInfo.ok?'unverified':!fresh?'previous':'daily'
  }
}

export async function publicReport(db,now=Date.now()){
  const {results,success}=await db.prepare(readSQL).bind(...stations.map(s=>s[2])).all()
  if(!success || !Array.isArray(results) || results.length>9) throw Error('D1 sin respuesta')
  for(const r of results){
    if(!Number.isSafeInteger(r.attempted_at) || (r.accepted_at!=null && !Number.isSafeInteger(r.accepted_at))) throw Error('Metadatos incorrectos')
  }
  const today=calendar.format(new Date(now))
  const data=stations.map(station=>cityReport(results.filter(r=>r.station===station[2]),station,now,today))
  return {today,general,automatic,data,issued:now,
    checked:Math.max(...results.map(r=>r.attempted_at),0)||null,
    incomplete:data.some(d=>d.condition!=='daily'||!d.maximum||!d.historyInfo.ok||d.sensorInfo&&!d.sensorInfo.ok)}
}

// Todo acceso se limita a las tablas públicas predeterminadas. La exclusión se comparte entre visitantes.
export async function renew(env,now=Date.now(),fetcher=fetch,manual=false){
  const cutoff=now-(manual?60000:600000)
  const lease=await env.DB.prepare(`INSERT INTO sync_lock(id,started) VALUES(1,?)
    ON CONFLICT(id) DO UPDATE SET started=excluded.started WHERE sync_lock.started<=?`).bind(now,cutoff).run()
  if(!lease.success) throw Error('Sin confirmación de actualización')
  if(!lease.meta.changes) return false
  const slot=Math.floor(now/600000)*600000
  // La agenda normal se mantiene independiente en la plantilla de Workers.
  // Las consultas interactivas reciben la hora real del intento, no la del turno del cron.
  const result=await Promise.allSettled([0,1,2,3,4,5].map(offset=>ingest(env.DB,now,fetcher,plan(slot+offset*60000))))
  if(result.some(i=>i.status==='rejected')) throw Error('Actualización parcial')
  return true
}
