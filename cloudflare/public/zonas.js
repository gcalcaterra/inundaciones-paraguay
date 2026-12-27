// Reportes revisados manualmente. La fecha corresponde al día de publicación en Paraguay.
const locations = [
  {place:'Alberdi',river:'Paraguay',evacuation:{
    day:'2026-12-26',label:'Operativo preventivo',
    scope:'Alberdi, Ñeembucú. El Gobierno activó el traslado voluntario por riesgo de aislamiento. Se desconoce cuántas personas ya salieron.',
    source:'Presidencia',url:'https://www.presidencia.gov.py/noticias/gobierno-activa-evacuacion-preventiva-de-alberdi-ante-crecida-del-rio-paraguay-para-proteger-vidas-y-evitar-el-aislamiento/'
  }},
  {place:'Nanawa',river:'Paraguay',flood:{
    day:'2026-12-26',label:'Calzada inundada',scope:'Agua sobre la calzada de la pasarela de la Fraternidad, paso Nanawa–Clorinda.',
    source:'La Pionera de Clorinda',url:'https://lapioneradeclorinda.com/2026/12/26/'
  }},
  {place:'Chaco’i',area:'Nueva Asunción, Presidente Hayes',river:'Paraguay',reference:'https://silpy.congreso.gov.py/web/ley/143477'},
  {place:'Asunción · Tacumbú',river:'Paraguay',flood:{
    day:'2026-12-25',label:'Sector inundado',scope:'Cruce de Ursicino Velazco y Santa Librada.',
    source:'ABC Color',url:'https://www.abc.com.py/policiales/2026/12/25/sube-a-28-cifra-de-fallecidos-por-el-temporal-ingreso-caminando-a-zona-inundada-y-termino-ahogado/'
  }},
  {place:'Asunción · Sajonia',river:'Paraguay'},
  {place:'Concepción · San Antonio',river:'Paraguay'},
  {place:'Encarnación · Los Pinos',river:'Paraná'}
]

function current(item,today) {
  if (!item || !today || !/^\d{4}-\d\d-\d\d$/.test(item.day)) return false
  const age = Date.parse(today)-Date.parse(item.day)
  return age >= 0 && age <= 86400000
}

function situation(item,kind,today) {
  if (!current(item,today)) return '<span class="unknown">Sin información</span>'
  return `<span class="${kind}">${item.label}</span><p>${item.scope}</p>
    <small>${date(item.day)} · ${link(item.url,item.source)}</small>`
}

function zones(today,filter) {
  const items = locations.filter(z=>filter==='Todos'||filter==='Río '+z.river)
  document.querySelector('#zones').innerHTML = `
    <h2>Situación por zona</h2>
    <p>Reportes revisados manualmente del día y del día anterior en Paraguay. Cada informe describe solo el sector indicado. «Sin información» significa que falta un reporte vigente. Consultá a las autoridades locales antes de desplazarte.</p>
    <div class="zone title"><div>Ciudad o barrio</div><div>Inundación</div><div>Evacuación</div></div>
    ${items.map(z=>`<div class="zone">
      <div><strong>${z.place}</strong>${z.reference?'<br><small>'+z.area+' · '+link(z.reference,'Ley 6731')+'</small>':''}</div>
      <div><b>Inundación</b>${situation(z.flood,'flood',today)}</div>
      <div><b>Evacuación</b>${situation(z.evacuation,'evacuation',today)}</div>
    </div>`).join('')}`
}
