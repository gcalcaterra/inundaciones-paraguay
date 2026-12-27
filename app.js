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
  const seen = p && (p.date === report.today ? 'Lectura DMH de hoy' : 'Dato anterior')
  const votes = d.counts
  return `<article id="city-${d.city}">
    <div class="row"><h2>${d.city}</h2><span class="river">Río ${d.river}</span></div>
    ${p ? `<div class="reading">
      <div><div class="level">${level(p.meters)} <span>m</span></div>
        <span class="delta ${delta < 0 ? 'down' : ''}">${trend}</span> <small>diaria</small>
      </div>
      <button class="graph" data-history="${d.city}">${chart(d.series)}<span>Ver registros ›</span></button>
    </div>
    <div class="stamp"><span class="${p.date === report.today ? '' : 'old'}">${seen}</span> · ${date(p.date)} · DMH sin hora publicada</div>` : '<p>Lectura no disponible en la DMH.</p>'}
    <div class="record"><span>Máximo histórico · ${link(source,'DMH')}</span><div>${stamp(d.maximum)}</div></div>
    ${d.city === 'Alberdi' ? '<div class="sensor">'+link(auto,'Automática · cada 10 min según DMH')+' · '+(d.sensor ? stamp(d.sensor)+' · Hora y huso sin publicar. Antigüedad incierta.' :
      /^\d{2}-\d{2}-\d{4}$/.test(d.sensorDate||'') ? 'Sin lectura validada. Fecha de la tabla: '+d.sensorDate+'. Fecha inválida o posterior al día local. Hora y huso sin publicar.' : 'Sin lectura validada. Sin hora ni huso publicados.')+'</div>' : ''}
    <div class="community"><div>Opinión comunitaria <small>· Lectura diaria</small></div>
    ${votes ? ['yes','no'].map(v=>`<button data-vote="${v}" data-city="${d.city}" aria-pressed="${votes.mine===v}">${v==='yes'?'✓ Correcta':'× Incorrecta'} <b>${votes[v]}</b></button>`).join('') : 'Sin lectura para votar'}</div>
  </article>`
}

function render() {
  zones(report.today,river)
  updateAtlas()
  $('#login').textContent = report.user || 'Ingresar'
  $('#cards').innerHTML = report.data.filter(d=>river==='Todos'||river==='Río '+d.river).map(card).join('')
  $('#time').textContent = (report.failed?'Intento':'Consulta')+' · '+date(report.checkedDay)+' '+time.format(new Date(report.checked))
  $('#warning').textContent = report.failed ? 'Falló la consulta a la DMH. Revisá tu conexión y volvé a actualizar.' :
    report.data.some(d=>!d.maximum || !d.series.length) ? 'Faltan datos de la DMH. Consultá Fuentes y datos para revisar las tablas oficiales.' : ''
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
  const status=pressed && last && previous && !report.failed && !report.data.some(d=>['conflict','unverified','empty'].includes(d.condition))  ? (unchanged?'Sin cambios en los niveles. ':'Hay cambios en los niveles. ') : ''
  $('#sourceDay').textContent=status+'Última fecha de lectura de la DMH · '+range+(unavailable?' · Faltan '+unavailable+' lecturas':'')+warning
  $('#refreshMessage').textContent=report ? 'Consulta del panel · '+date(report.today)+' '+time.format(new Date(report.checked))+' · Hora de Paraguay' : 'Consulta sin confirmar'
  for (const b of document.querySelectorAll('#refresh,#refreshLevels')) {
    b.disabled=false
    b.setAttribute('aria-busy','false')
  }
}
function lagging(){
  return !report || (report.failed || report.data.some(d=>!d.series.length || d.series.at(-1).date!==report.today))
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
  if (loading) { await loading; return refresh(manual) }
  let finish
  loading = new Promise(resolve=>{finish=resolve})
  busyLevels()
  $('#time').textContent = 'Consultando…'
  try {
    const res = pressed ? await fetch('/datos?actualizar=1',{cache:'no-store',signal:AbortSignal.timeout(25000)}) : await fetch('/datos',{signal:AbortSignal.timeout(25000)})
    if (!res.ok) throw Error()
    report = await res.json()
    render()
  } catch {
    $('#warning').textContent = 'Sin conexión al servidor. Volvé a intentar.'
    $('#time').textContent = 'Consulta fallida'
    $('#cards').replaceChildren()
    report = null
    updateAtlas()
    $('#login').textContent = 'Ingresar'
    zones(new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Asuncion'}).format(new Date()),river)
  } finally {
    finish()
    loading = false
    levelsMessage(pressed,previous)
  }
}

function show(title,html) {
  $('#details').innerHTML = '<h2 id="heading">'+title+'</h2>'+html+'<p id="error" role="alert"></p>'
  if (!dialog.open) dialog.showModal()
}

$('#info').onclick = () => show('Fuentes y datos',`
  <p>La Dirección de Meteorología e Hidrología (DMH) publica los niveles de la Armada y la ANNP. ${link(source,'Tabla convencional')}</p>
  <p>Las lecturas son diarias, sin hora de medición ni de publicación. La hora de consulta corresponde al servidor local en horario de Paraguay. El panel consulta cada 10 minutos y reutiliza la respuesta durante un minuto. Actualizar niveles consulta las fuentes y respeta el intervalo de protección de la DMH.</p>
  <p>La gráfica usa hasta 15 registros disponibles por ciudad. La variación compara con el día anterior. El máximo y su fecha provienen de la columna histórica de la DMH. Si falta ese campo, el máximo queda sin informar. La tabla no detalla la cobertura histórica.</p>
  <p>${link(auto,'Alberdi automática')} se actualiza según la DMH cada 10 minutos. Solo publica la fecha en la tabla. Se muestra aparte y se descartan fechas futuras.</p>
  <p>Las opiniones corresponden a las cuentas de esta aplicación. Cada cuenta aporta un voto por estación, fecha y nivel convencional. Los conteos expresan opiniones, sin carácter oficial.</p><p>Privacidad: se conserva el alias asociado a cada voto y un derivado de tu contraseña. El navegador conserva una cookie de sesión durante un máximo de 8 horas. Los intentos se limitan en memoria por dirección IP. Cerrar sesión invalida la sesión. No escribas datos personales en el alias.</p>
  <p>Los informes territoriales se revisan manualmente. Las fechas de los registros comunitarios y del mapa son independientes. Los gráficos de nivel no son umbrales de alerta. Las referencias geográficas se pueden consultar al pie del mapa.</p>
  <p>Cada escala tiene su propia referencia. Para consultar alertas de inundación, revisá los avisos de la ${link('https://www.meteorologia.gov.py/','DMH')}.</p>`)

async function post(path,body) {
  const res = await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if (!res.ok) {
    const result=await res.json().catch(()=>null)
    throw Error(result?.message || 'No se pudo completar la operación.')
  }
}

function login(create=false) {
  show(create?'Crear cuenta':'Iniciar sesión',`
    <p>Elegí un alias sin datos personales. Guardamos el alias, una clave derivada de la contraseña con sal individual y tu opinión por lectura. Solo se muestran los totales y tu voto. La sesión dura hasta 8 horas.</p>
    <p>Usá una contraseña única. No hay recuperación por correo.</p>
    <form id="auth">
      <label>Usuario<input name="name" required pattern="[a-zA-Z0-9_\\-]{3,30}" autocomplete="username" placeholder="3 a 30 letras sin tildes, números, - o _"></label>
      <label>Contraseña<input type="password" name="password" required minlength="12" maxlength="128" autocomplete="${create?'new':'current'}-password" placeholder="Mínimo 12 caracteres"></label>
      <button class="primary">${create?'Crear cuenta':'Ingresar'}</button>
      <button type="button" id="switch">${create?'Ya tengo cuenta':'Crear cuenta'}</button>
    </form>`)
  $('#switch').onclick = ()=>login(!create)
  $('#auth').onsubmit = async e=>{
    e.preventDefault()
    try {
      await post(create?'/crear':'/entrar',Object.fromEntries(new FormData(e.target)))
      dialog.close()
      $('#details').replaceChildren()
      await refresh()
    } catch(err) { $('#error').textContent = err.message }
  }
}

$('#login').onclick = ()=>{
  if (!report?.user) return login()
  show('Mi cuenta','<p>'+report.user+'</p><button id="logout">Cerrar sesión</button>')
  $('#logout').onclick = async ()=>{
    try { await post('/salir',{}); dialog.close(); await refresh() }
    catch { $('#error').textContent='No se pudo cerrar la sesión.' }
  }
}

$('#cards').onclick = async e=>{
  const button = e.target.closest('button')
  if (!button) return
  const d = report.data.find(item=>item.city===(button.dataset.history || button.dataset.city))
  if (button.dataset.history) {
    show(d.city, '<p>Río '+d.river+' · '+link(d.url,'Registros diarios de la DMH')+'</p><p>Máximo histórico · '+stamp(d.maximum)+' · '+link(source,'Fuente')+'</p><table><tr><th>Fecha</th><th>Nivel</th></tr>'+
      d.series.slice().reverse().map(p=>'<tr><td>'+date(p.date)+'</td><td>'+level(p.meters)+' m</td></tr>').join('')+'</table>')
  } else if (!report.user) login()
  else {
    try { await post('/opinar',{key:d.key,vote:button.dataset.vote}); await refresh() }
    catch(err) { $('#warning').textContent = err.message }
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
setInterval(()=>refresh(),600000)
setInterval(()=>{
  if (!report) return
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Asuncion'}).format(new Date())
  if (today !== report.today) {
    report.today = today
    render()
    refresh()
  }
},30000)

