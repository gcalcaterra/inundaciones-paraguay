// Solo fuentes DMH fijadas en el servidor.
export const base = 'https://www.meteorologia.gov.py/nivel-rio/'
export const general = base + 'indexconvencional.php'
export const automatic = base + 'indexautomatica.php'
export const stations = [
  ['Asunción', 'Paraguay', '2000086218'],
  ['Concepción', 'Paraguay', '2000086134'],
  ['Encarnación', 'Paraná', '2000086297'],
  ['Alberdi', 'Paraguay', '2000086254']
]
export const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Asuncion' })

export const historyURL = code => base + "vermas_convencional.php?code=" + code
export function parseRows(html) {
  let maximumColumn = false
  const records = Array.from(html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), row => {
    if (!row[1].includes('<th') && !row[1].includes('<TH') &&
        !stations.some(s=>row[1].includes(s[0]))) return {cells:[]}
    const headers = Array.from(row[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi),
      item => item[1].replace(/<[^>]+>/g,'').trim())
    if (headers.length) maximumColumn = headers[5] === 'Máximo Histórico - Fecha'
    return {
      cells: Array.from(row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),
        cell => cell[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g,' ').trim()),
      hasMaximum: maximumColumn,
      code: row[1].match(/vermas_convencional\.php\?code=(\d+)/)?.[1]
    }
  })
  if (!records.some(row => row.cells.length)) throw Error('Tabla ausente')
  return records
}


export const interval = 600000
export const timeout = 23000
export const validFor = 25*60000
export const byteLimit = 2500000
const absLevel = 1000  // Control de formato y desborde, no umbral de alerta.
const tidy = html => html.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim()

function measurement(day, level, today) {
  const match=/^(\d{2})-(\d{2})-(\d{4})$/.exec(day)
  if (!match || Number(match[3])<1000) return null
  const iso=[match[3],match[2],match[1]].join('-')
  const when=new Date(iso)
  const reading=/^([+-]?\d{1,4}(?:[.,]\d{1,2})?)\s*m$/.exec(level)
  if (!reading || isNaN(when) || when.toISOString().slice(0,10)!==iso || iso>today) return null
  const meters=Number(reading[1].replace(',','.'))
  return Math.abs(meters)<absLevel ? {date:iso,meters} : null
}

export function plan(ms) {
  // Un origen por ejecución. Intervalos en minutos UTC dentro de cada ciclo de diez.
  const slot=Math.floor(ms/60000)%10
  if (!Number.isSafeInteger(ms) || ms<0) throw Error('Reloj inválido')
  if (slot===0) return {feed:'daily',url:general,targets:stations}
  if (slot===1) return {feed:'sensor',url:automatic,targets:stations.slice(-1)}
  if (slot<6) {
    const station=stations[slot-2]
    return {feed:'history',url:historyURL(station[2]),targets:[station]}
  }
  return null
}

export async function downloadTable(url, fetcher) {
  const response=await fetcher(url,{
    redirect:'error',signal:AbortSignal.timeout(timeout),
    headers:{Accept:'text/html','Cache-Control':'no-cache'}
  })
  if(response.status!==200 || !/^text\/html\b/i.test(response.headers.get('Content-Type')||'') ||
      Number(response.headers.get('Content-Length'))>byteLimit || !response.body){
    await response.body?.cancel()
    throw Error('Respuesta inesperada')
  }
  const reader=response.body.getReader()
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let total=0,html=''
  try {
    while(true){
      const {done,value}=await reader.read()
      if(done) break
      total+=value.byteLength
      if(total>byteLimit) throw Error('Respuesta demasiado grande')
      html+=decoder.decode(value,{stream:true})
    }
    return html+decoder.decode()
  } finally {
    await reader.cancel().catch(()=>{})
  }
}

function historyOf(html,city,today) {
  // Si cambia la cabecera, no se atribuye una tabla cualquiera a la estación consultada.
  const title=Array.from(html.matchAll(/<h[123]\b[^>]*>([\s\S]*?)<\/h[123]>/gi),h=>tidy(h[1]))
  if(!title.some(h=>h==='Localidad: '+city || h==='Nivel del Río de '+city)) return null
  const points=[]
  for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=Array.from(row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),c=>tidy(c[1]))
    if(cells.length!==2) continue
    const point=measurement(...cells,today)
    if(!point || points.some(x=>x.date===point.date)) return null
    points.push(point)
    if(points.length===15) break
  }
  return points.length ? {series:points.sort((a,b)=>a.date.localeCompare(b.date))} : null
}

export function extract(job,html,today){
  if(job.feed==='history') return [historyOf(html,job.targets[0][0],today)]
  const records=parseRows(html)
  return job.targets.map(([city,,code])=>{
    const rows=records.filter(row=>row.cells[0]===city && (job.feed==='sensor'||row.code===code))
    if(rows.length!==1) return null
    const {cells,hasMaximum}=rows[0]
    const point=measurement(cells[1],cells[2],today)
    if(!point) return null
    if(job.feed==='sensor') return {point}
    const [value,day]=(hasMaximum?cells[5]:null)?.split(/\s*-->\s*/)??[]
    const maximum=measurement(day,value,today)
    const delta=/^([+-]?\d{1,5})\s*cm$/.exec(cells[3])
    return {point,maximum,change:delta?Number(delta[1]):null}
  })
}
