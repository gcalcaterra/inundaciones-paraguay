const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const base = 'https://www.meteorologia.gov.py/nivel-rio/'
const source = base + 'indexconvencional.php'
const auto = base + 'indexautomatica.php'
const link = (url,label) => '<a target="_blank" rel="noopener" href="'+url+'">'+label+' ↗</a>'
const date = iso => iso.split('-').reverse().join('/')
const level = n => n.toFixed(2).replace('.',',')
const time = new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
let report, river = 'Todos', loading = false

function chart(points) {
  if (points.length < 2) return '<small>Serie insuficiente</small>'
  const values = points.map(p=>p.meters)
  const min = Math.min(...values), range = Math.max(...values)-min
  const start = Date.parse(points[0].date)
  const duration = Date.parse(points.at(-1).date)-start
  const coords = points.map(p=>[
    5+190*(Date.parse(p.date)-start)/duration,
    range ? 60-51*(p.meters-min)/range : 34
  ])
  const line = coords.join(' ')
  return '<svg viewBox="0 0 200 78" class="chart" aria-hidden="true">'+
    '<path d="M5 60H195M5 35H195M5 10H195" stroke="#dce6f0" stroke-dasharray="3 4"/>'+
    '<polygon points="5,77 '+line+' 195,77" fill="currentColor" opacity=".1"/>'+
    '<polyline points="'+line+'" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>'+
    '<circle cx="195" cy="'+coords.at(-1)[1]+'" r="4.5" fill="currentColor" stroke="white" stroke-width="2"/></svg>'
}

function stamp(point) {
  return point ? '<strong>'+level(point.meters)+' m</strong> · '+date(point.date) : 'No disponible'
}

function card(d) {
  const p = d.series.at(-1)
  const delta = d.change
  const trend = delta === null ? 'Sin variación disponible' : delta > 0 ? '↗ +'+delta+' cm' : delta < 0 ? '↘ '+delta+' cm' : '→ 0 cm'
  const seen = states[d.condition]
  const votes = d.counts
  return `<article id="city-${d.city}">
    <div class="row"><h2>${d.city}</h2><span class="river">Río ${d.river}</span></div>
    ${p ? `<div class="reading">
      <div><div class="level">${level(p.meters)} <span>m</span></div>
        <span class="delta ${delta < 0 ? 'down' : ''}">${trend}</span> <small>diaria</small>
      </div>
      <button class="graph" data-history="${d.city}">${chart(d.series)}<span>Ver registros ›</span></button>
    </div>
    <div class="stamp"><span class="${p.date === report.today ? '' : 'old'}">${seen}</span> · ${date(p.date)} · DMH sin hora publicada</div>` : '<p>No se pudo obtener la lectura. Consultá la DMH.</p>'}
    ${provenance(d)}
    <small>Tabla convencional · ${sourceState(d.dailyInfo)} · Historial · ${sourceState(d.historyInfo)}</small>
    <div class="record"><span>Máximo histórico · ${link(source,'DMH')}</span><div>${stamp(d.maximum)}</div></div>
    ${d.sensorInfo?'<div class="sensor">'+link(auto,'Automática · Alberdi')+' · '+stamp(d.sensor)+(d.sensor && d.sensor.date!==report.today?' · Fecha anterior':'')+' · '+sourceState(d.sensorInfo)+
      '<br>Sin hora ni huso. Antigüedad de la medición incierta. Última validación · '+localStamp(d.sensorInfo.valid)+
      ' · Intento '+localStamp(d.sensorInfo.attempt)+'</div>':''}
    <div class="community"><div>Opinión comunitaria · Solo consulta</div>
      ${votes?'Correcta '+votes.yes+' · Incorrecta '+votes.no:'Sin conteos disponibles'}
    </div>
  </article>`
}
function render() {
  zones(report.today,river)
  updateAtlas()

  $('#cards').innerHTML = report.data.filter(d=>river==='Todos'||river==='Río '+d.river).map(card).join('')
  $('#time').textContent = 'Consulta del panel · '+localStamp(report.issued)
  $('#warning').textContent = report.incomplete?advisory():''
  $('#safetyText').textContent = advisory()
}

// Consulta pública. El reloj de vigencia parte del servidor, no de la configuración del teléfono.
let reference=0, receivedAt=0, wallTime=0
const dayFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Asuncion'})
function clockNow(){
  if(!reference || Date.now()<wallTime-2000) return null
  const age=Math.max(performance.now()-receivedAt,Date.now()-wallTime)
  return age<12*60000 ? reference+age : null
}
function serverDay(){
  const ms=clockNow()
  return ms===null ? '' : dayFormatter.format(new Date(ms))
}
const localStamp = ms => ms ? date(dayFormatter.format(new Date(ms)))+' '+time.format(new Date(ms)) : 'sin consulta válida'
const states={empty:'Sin lectura disponible', conflict:'Diferencia entre tablas. Verificá con la DMH.',
  unverified:'Última lectura guardada · consulta fallida o vencida',previous:'Dato de una fecha anterior',
  daily:'Fecha de lectura DMH'}
function sourceState(meta){
  if(meta?.reason==='backup') return 'Copia de la DMH · sin confirmar'
  if(!meta?.valid) return 'Sin lectura verificada'
  if(meta.reason==='late') return 'Consulta vencida'
  if(meta.reason==='older') return 'La fuente retrocedió de fecha'
  if(!meta.ok) return 'Último intento fallido o fecha inválida'
  return 'Consulta válida'
}
function provenance(d){
  const now=clockNow()
  const p=d.series.at(-1)
  const days=p ? (Date.parse(report.today)-Date.parse(p.date))/86400000 : null
  const observationAge=days===null ? 'Sin fecha de lectura' : days===0 ? 'Fecha de hoy, sin hora de medición' :
    days===1 ? 'Lectura de ayer, sin hora de medición' : 'Fecha de medición de hace '+days+' días'
  const minutes=d.lastSuccess && now ? Math.max(0,Math.floor((now-d.lastSuccess)/60000)) : null
  return '<div class="origin">'+link(d.readingURL,'DMH · Fuente de lectura')+'<br>'+observationAge+
    '<br>Última lectura validada en la fuente · '+localStamp(d.lastSuccess)+
    (minutes===null?'':' (hace '+minutes+' min, tiempo desde la consulta)')+
    '<br>Último intento de consulta · '+localStamp(d.lastAttempt)+'</div>'
}
function advisory(){
  if(!report) return 'Consulta indisponible. Revisá los enlaces oficiales. La falta de datos no indica que una zona sea segura.'
  if(report.data.some(d=>d.dailyInfo.reason==='backup')) return 'Falló la consulta a la DMH. Mostramos registros guardados con su fecha. Verificá los niveles en la fuente oficial.'
  if(report.data.every(d=>!d.series.length)) return 'No hay lecturas verificables. Consultá directamente a la DMH.'
  if(report.incomplete) return 'Datos incompletos, anteriores o sin confirmar. Las lecturas no prueban que el lugar sea seguro.'
  return 'Niveles diarios, sin hora publicada. Para alertas, consultá a las autoridades.'
}

function levelsMessage(pressed=false,previous=null){
  const list=report?.data??[]
  const dated=list.map(d=>d.series.at(-1)?.date).filter(Boolean).sort()
  const last=dated.at(-1)
  const first=dated[0]
  const range=last ? first===last ? date(last) : date(last)+' · Hay ciudades con datos anteriores' : 'sin lectura validada'
  const unavailable=list.filter(d=>!d.series.length).length
  const unchanged=previous && list.every((d,i)=>{
    const before=previous.data[i]?.series.at(-1)
    const now=d.series.at(-1)
    return before?.date===now?.date && before?.meters===now?.meters
  })
  const warning=lagging()?' · Verificá la antigüedad de los datos':''
  const status=pressed && last && previous && !report.failed && !report.data.some(d=>['conflict','unverified','empty'].includes(d.condition)) && report.refreshState==='requested' ? (unchanged?'Sin cambios en los niveles. ':'Hay cambios en los niveles. ') : ''
  const summary=report?.refreshState==='cooldown'?'Consulta reciente o en curso. ':report?.refreshState==='error'?'Falló la actualización. ':''
  $('#sourceDay').textContent=summary+status+'Última fecha de lectura de la DMH · '+range+(unavailable?' · Faltan '+unavailable+' lecturas':'')+warning
  $('#refreshMessage').textContent=report ? 'Consulta del panel · '+date(report.today)+' '+time.format(new Date(report.issued))+' · Hora de Paraguay' : 'Consulta sin confirmar'
  for (const b of document.querySelectorAll('#refresh,#refreshLevels')) {
    b.disabled=false
    b.setAttribute('aria-busy','false')
  }
}
function lagging(){
  return !report || (report.incomplete && report.data.some(d=>d.condition!=='daily') || report.data.some(d=>!d.series.length || d.series.at(-1).date!==report.today))
}
function busyLevels(){
  for(const b of document.querySelectorAll('#refresh,#refreshLevels')){
    b.disabled=true
    b.setAttribute('aria-busy','true')
  }
  $('#refreshMessage').textContent='Buscando lecturas…'
}

async function refresh(manual=false) {
  const pressed=manual===true
  const previous=report
  if(loading) return
  loading=true
  busyLevels()
  try{
    const res = pressed ? await fetch('/actualizar',{method:'POST',headers:{'X-Panel':'niveles'},cache:'no-store',signal:AbortSignal.timeout(26000)}) : await fetch('/datos',{cache:'no-store',signal:AbortSignal.timeout(12000)})
    const snapshot=await res.json()
    const ageHeader=Number(res.headers.get('Age')||0)
    if((!res.ok && !(res.status===503 && snapshot.data?.every(d=>d.condition==='empty'))) || !snapshot.readOnly || !Number.isFinite(ageHeader) || ageHeader>60 || !Number.isSafeInteger(snapshot.issued) || snapshot.data?.length!==4) throw Error()
    reference=snapshot.issued+Math.max(0,ageHeader)*1000
    receivedAt=performance.now()
    wallTime=Date.now()
    if(dayFormatter.format(new Date(snapshot.issued))!==snapshot.today) throw Error('Fecha incompatible')
    if(!snapshot.data.every(d=>Object.hasOwn(states,d.condition))) throw Error('Estado desconocido')
    report=snapshot
    render()
    checkClock()
  } catch {
    unavailable()
  } finally {
    loading=false
    levelsMessage(pressed,previous)
  }
}
function unavailable(){
  report=null
  reference=0
  levelsMessage()
  document.querySelector('#safetyText').textContent=advisory()
  $('#warning').textContent=advisory()
  $('#time').textContent='Datos no disponibles'
  $('#cards').replaceChildren()
  if(dialog.open) dialog.close()
  updateAtlas()
  zones('',river)
}

function checkClock(){
  if(!report) return
  const now=clockNow()
  if(now===null){unavailable();return}
  const today=serverDay()
  if(today!==report.today || report.data.some(d=>[d.dailyInfo,d.historyInfo,d.sensorInfo].some(s=>s?.ok && now-s.valid>25*60000))){
    for(const d of report.data){
      for(const s of [d.dailyInfo,d.historyInfo,d.sensorInfo]){
        if(s?.ok && now-s.valid>25*60000){ s.ok=false;s.reason='late' }
      }
      if(!d.dailyInfo.ok) d.maximum=null
      if(d.condition==='daily' && (today!==report.today||now-d.lastSuccess>25*60000)) {
        d.condition=today!==report.today?'previous':'unverified'
        d.change=null
      }
    }
    report.today=today
    report.incomplete=true
    if(dialog.open) dialog.close()
    render()
  }
}

function show(title,html) {
  $('#details').innerHTML = '<h2 id="heading">'+title+'</h2>'+html+'<p id="error" role="alert"></p>'
  if (!dialog.open) dialog.showModal()
}

$('#info').onclick = () => show('Fuentes y datos',`
  <p>La Dirección de Meteorología e Hidrología (DMH) publica los niveles de la Armada y la ANNP. ${link(source,'Tabla convencional')}</p>
  <p>Las lecturas son diarias, sin hora de medición ni de publicación. El horario de revisión corresponde a Paraguay. Hay una actualización programada por fuente cada diez minutos y una consulta de pantalla cada diez minutos. Una falla no renueva la antigüedad de la lectura.</p>
  <p>La gráfica usa hasta 15 registros disponibles por ciudad. La variación compara con el día anterior. El máximo y su fecha provienen de la columna histórica de la DMH. Si falta ese campo, el máximo queda sin informar. La tabla no detalla la cobertura histórica.</p>
  <p>${link(auto,'Alberdi automática')} se actualiza según la DMH cada 10 minutos. Solo publica la fecha en la tabla. Se muestra aparte y se descartan fechas futuras.</p>
  <p>Cuentas y votos bloqueados durante la evaluación de seguridad. Los conteos son opiniones sin carácter oficial. No recibimos contraseñas en esta variante.</p><p>Los informes territoriales se revisan manualmente. Las fechas de los registros comunitarios y del mapa son independientes. Los gráficos de nivel no son umbrales de alerta. Las referencias geográficas se pueden consultar al pie del mapa.</p>
  <p>Cada escala tiene su propia referencia. Para consultar alertas de inundación, revisá los avisos de la ${link('https://www.meteorologia.gov.py/','DMH')}.</p>`)

$('#cards').onclick = e=>{
  const button = e.target.closest('button')
  if (!button || !report) return
  const d = report.data.find(item=>item.city===(button.dataset.history || button.dataset.city))
  if (button.dataset.history) {
    show(d.city, '<p>Río '+d.river+' · '+link(d.url,'Registros diarios de la DMH')+'</p><p>Máximo histórico · '+stamp(d.maximum)+' · '+link(source,'Fuente')+'</p><table><tr><th>Fecha</th><th>Nivel</th></tr>'+
      d.series.slice().reverse().map(p=>'<tr><td>'+date(p.date)+'</td><td>'+level(p.meters)+' m</td></tr>').join('')+'</table>')
  }
}
$('#filters').onclick = e=>{
  if (!e.target.matches('button')) return
  river = e.target.textContent
  for (const button of $('#filters').children) button.setAttribute('aria-pressed',button===e.target)
  if (report) render()
}
$('#refresh').onclick = $('#refreshLevels').onclick = ()=>refresh(true)
refresh()
setInterval(()=>{if(!document.hidden)refresh()},600000)
setInterval(checkClock,30000)
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){checkClock();if(!report)refresh()}
})
