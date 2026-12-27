const mopc = 'https://mopc.gov.py/'
const preparation = mopc+'mopc-prepara-la-habilitacion-de-tres-conexiones-viales-afectadas-por-el-temporal/'
const border = 'https://migraciones.gov.py/puestos-de-control-migratorio/'
const clorinda = 'https://www.nandestream.com/nota/cierran-tambien-el-paso-nanawa-clorinda-por-donde-se-puede-cruzar-a-la-argentina'
const dnit = 'https://www.dnit.gov.py/documents/d/global/comunicado-cierre-temporal-del-paso-internacional-nanawa-clorinda-1?download=true'
const day26 = '2026-12-26'
const bridges = [
  ['Pasarela La Fraternidad','Nanawa – Clorinda · Peatonal','Argentina',
    'Cierre temporal total por crecida desde las 00:00 del 25/12, hasta nuevo aviso. El agua impide acceder de forma segura a los puestos de control.',
    'Ñande Stream',clorinda,day26,'closed'],
  ['San Ignacio de Loyola','Puerto Falcón – Clorinda · Vehicular','Argentina',
    'El reporte del 26 confirma que el cruce seguía cerrado por inundación desde el 21/12.',
    'Ñande Stream',clorinda,day26,'closed'],
  ['San Roque González de Santa Cruz','Encarnación – Posadas','Argentina',
    'El medio informó paso de particulares las 24 h. Camiones de 7 a 19 h, con filas en el acceso de Posadas. Confirmá las condiciones para tu sentido de viaje.',
    'La Frontera Misiones','https://lafronteramisiones.com.ar/contenido/3194/paraguay-21-pasos-afectados-por-donde-cruzar-misiones',day26,'restricted'],
  ['Yacyretá · Coronamiento','Ayolas – Ituzaingó · Represa','Argentina',
    'El reporte menciona autos y combis de hasta 24 pasajeros. Excluye motos, tráileres y peatones. Hay diferencias entre fuentes sobre el horario.',
    'Ñande Stream',clorinda,day26,'restricted'],
  ['Puente de la Amistad','Ciudad del Este – Foz do Iguaçu','Brasil',
    'Se informó circulación entre Foz y Ciudad del Este. El artículo no detalla permisos por tipo de carga ni por sentido.',
    'La Frontera Misiones','https://lafronteramisiones.com.ar/contenido/3194/paraguay-21-pasos-afectados-por-donde-cruzar-misiones',day26,'open'],
  ['Puente de la Integración','Presidente Franco – Foz do Iguaçu','Brasil',
    'Directorio de puestos. Sin parte específico vigente para el puente.','Migraciones',border],
  ['Puente de la Bioceánica','Carmelo Peralta – Porto Murtinho','Brasil',
    'Referencia sobre las obras de acceso. No confirma habilitación.','MOPC',mopc+'arrancan-las-obras-de-acceso-al-puente-de-la-bioceanica-que-conecta-carmelo-peralta-py-puerto-murtinho-br/'],
  ['Infante Rivarola','PY09 · Frontera terrestre con Bolivia','Bolivia',
    'Puesto terrestre. Sin reporte vigente de transitabilidad del corredor.','Migraciones',border],
  ['Puente Remanso','PY09 · Mariano Roque Alonso – Chaco','Interior',
    'Sin parte de tránsito reciente para el puente.','MOPC',mopc],
  ['Héroes del Chaco','Asunción – Chaco’i','Interior',
    'Sin parte de tránsito reciente para el puente.','MOPC',mopc],
  ['Puente Nanawa','Concepción – Chaco · Río Paraguay','Interior',
    'El MOPC anunció un cierre parcial para evaluación el 11/12. Es un puente distinto del paso peatonal de Clorinda.',
    'MOPC',mopc+'mopc-dispone-cierre-parcial-y-temporal-del-puente-nanawa-para-evaluacion-estructural/','2026-12-11'],
  ['Jejuí · PY08','Liberación – General Resquín','Interior',
    'El MOPC confirmó la rehabilitación del paso vehicular tras reparar los accesos. Alcance exclusivo de la PY08.',
    'MOPC',mopc+'mopc-restablece-el-paso-vehicular-sobre-el-rio-jejui-en-la-ruta-py08/','2026-12-23'],
  ['Jejuí · Maracaná','San Vicente Pancholo – Maracaná','Interior',
    'El informe del 22 registró clausura total por asentamiento y riesgo de colapso.','MOPC',preparation,'2026-12-22'],
  ['Jejuí · PY22','San Pablo – Yacaré Ñe’ẽ','Interior',
    'El MOPC informó clausura y estudios para otro cruce al 22/12.','MOPC',preparation,'2026-12-22'],
  ['Mbói · D032','Liberación – Choré','Interior',
    'Se informó la habilitación del paso auxiliar. El comunicado se refiere al auxiliar únicamente.',
    'MOPC',mopc+'habilitado-el-paso-auxiliar-sobre-el-arroyo-mboi-en-la-ruta-d032-liberacion-chore/','2026-12-22'],
  ['Tebicuary · PY01','Villa Florida – San Miguel','Interior',
    'Referencia geográfica del municipio. Sin reporte vial vigente.','Municipalidad de Villa Florida','https://www.municipios.gov.py/villaflorida/']
]
const labels = {open:'Paso habilitado según reporte',restricted:'Con restricciones',closed:'Cierre reportado',unknown:'Sin información'}
let selected = 0
const panel = document.querySelector('#crossings')
function bridgeState(row,today) {
  const [, , , , , , day, state] = row
  return state && current({day},today) ? state : 'unknown'
}

// Longitud y latitud en grados. Contorno de Natural Earth, escala WGS84.
const points = new Map([
  [0,[-57.709,-25.286083,'https://es.wikipedia.org/wiki/Pasarela_de_la_Amistad']],
  [1,[-57.724472,-25.264306,'https://es.wikipedia.org/wiki/Puente_Internacional_San_Ignacio_de_Loyola']],
  [2,[-55.86947,-27.37286,'https://mapcarta.com/es/W315098676']],
  [4,[-54.601111,-25.509583,'https://es.wikipedia.org/wiki/Puente_Internacional_de_la_Amistad']],
  [8,[-57.546177,-25.18448,'https://es.wikipedia.org/wiki/Puente_Remanso']],
  [9,[-57.591722,-25.242806,'https://en.wikipedia.org/wiki/H%C3%A9roes_del_Chaco_Bridge']],
  [10,[-57.44633,-23.45593,'https://mapcarta.com/es/W1335716928']]
])
function bridgeList() {
  panel.hidden=false
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Asuncion'}).format(new Date())
  const status = bridgeState(bridges[selected],today)
  const coordinates=points.get(selected)
  const [name,place,country,note,sourceName,url,day] = bridges[selected]

  panel.innerHTML = `
    <h2>Puentes y pasos fronterizos</h2>
    <p>Revisión manual del 26/12/2026. Los reportes vencidos quedan como antecedentes. Confirmá el paso con las autoridades antes de viajar.</p>
      <div class="bridgeBox">
        <label for="choose">Elegí un cruce</label>
        <select id="choose">${bridges.map((b,i)=>`<option value="${i}" ${i===selected?'selected':''}>${i+1}. ${b[0]} · ${b[2]}</option>`).join('')}</select>
        <div aria-live="polite">
          <span class="status ${status}">${labels[status]}</span>
          <h3>${name}</h3>
          <strong>${place}</strong>
          ${coordinates ? '<p>'+link(coordinates[2],'Coordenadas')+' · '+coordinates[1]+', '+coordinates[0]+'</p>' : '<p>Solo en la lista. Falta confirmar el punto exacto.</p>'}
          <p>${status==='unknown' && day ? 'Solo antecedente del '+date(day)+'. ' : ''}${note}</p>
          <p>${day?'Reporte del '+date(day):'Sin parte fechado'} · ${link(url,sourceName)}</p>
          ${selected===0 ? '<p>'+link(dnit,'DNIT · Cierre desde el 25/12/2026')+'</p>':''}
          ${selected===1 ? '<p>'+link('https://www.argentina.gob.ar/seguridad/pasosinternacionales/detalle/ruta/71/Clorinda-Puerto-Jos%C3%A9-Falc%C3%B3n','Ficha oficial argentina')+'</p>':''}
        </div>
      </div>
    <div class="legend">${Object.entries(labels).map(([key,value])=>'<span class="status '+key+'">'+value+'</span>').join('')}</div>`
    panel.querySelector('select').onchange = e=>{
    selectCrossing(Number(e.target.value))
    panel.querySelector('select').focus({preventScroll:true})
  }
}
