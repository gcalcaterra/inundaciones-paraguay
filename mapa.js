// Puntos de referencia WGS84. No representan ubicaciones de sensores ni polígonos afectados.
const cityLocations = [
  {city:'Asunción',river:'Paraguay',pos:[-57.625834,-25.290671]},
  {city:'Concepción',river:'Paraguay',pos:[-57.434412,-23.406389]},
  {city:'Encarnación',river:'Paraná',pos:[-55.873919,-27.347185]},
  {city:'Alberdi',river:'Paraguay',pos:[-58.14349,-26.18593,'https://www.geonames.org/3439448/alberdi.html']}
]
const zonePoints = new Map([
  ['Alberdi',cityLocations[3].pos],
  ['Nanawa',points.get(0)],
  ['Chaco’i',[-57.64735,-25.24751,'https://mapcarta.com/es/19223918']],
  ['Asunción · Tacumbú',[-57.6607,-25.3061,'https://mapcarta.com/es/36051706']],
  ['Asunción · Sajonia',[-57.66198,-25.29236,'https://mapcarta.com/es/35692256']]
])
const mapIcons = {
  water:'<path d="M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13Z"/><path d="M8.5 15q0 3 3 3"/>',
  bridge:'<path d="M2 15h20M5 19V5m14 14V5M2 10l3-4q7 10 14 0l3 4M9 10v5m6-5v5"/>',
  zone:'<path d="m3 10 9-7 9 7M6 9v11h12V9m-8 11v-7h4v7"/>'
}
const icon = kind => '<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none" aria-hidden="true">'+mapIcons[kind]+'</svg>'
const layers = {water:'Niveles',bridge:'Puentes',zone:'Zonas'}
const viewport = document.querySelector('#viewport')
const markers = document.querySelector('#markers')
const mapPanel = document.querySelector('#mapPanel')
const layersBar = document.querySelector('#layers')
const paraguayDay = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Asuncion'}).format(new Date())
const category = {flood:'Inundación',evacuation:'Evacuación'}
let layer = 'water'
let activePoint = 0
let mapDay = ''
let scale = 1
let center
let drag
let pinList = []

function zoneType(z,today) {
  if(current(z.flood,today)) return 'inundated'
  if(current(z.evacuation,today)) return 'preventive'
  return 'unknown'
}

function entriesFor(today) {
  if(layer==='water') return cityLocations.map(({city,river,pos},i)=>{
    const d=report?.data.find(item=>item.city===city)
    const value=d?.series.at(-1)
    const reading=value ? level(value.meters)+' m' : report?'Sin lectura':'Consultando…'
    return {name:city,pos,extra:'Río '+river,reading,d,state:'water',summary:reading+(value?' · '+date(value.date):'')}
  })
  if(layer==='bridge') return bridges.map((row,i)=>{
    const state=bridgeState(row,today)
    return {name:row[0],extra:row[1],state,summary:labels[state],pos:points.get(i)}
  })
  return locations.map(z=>({
    name:z.place,extra:z.area||'Río '+z.river,pos:zonePoints.get(z.place),state:zoneType(z,today),
    summary:Object.entries(category).map(([key,title])=>title+' · '+(current(z[key],today)?z[key].label:'Sin información')).join(' / ')
  }))
}

function mapDetail(item) {
  const pos=item.pos
  const coords=pos ? '<p class="geoRef">'+link(pos[2]||'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/','Ubicación')+' · '+pos[1]+', '+pos[0]+'</p>' :
    '<p>Solo en la lista. Coordenadas sin confirmar.</p>'
  if(layer==='water') {
    const station=item.d
    const p=station?.series.at(-1)
    return `<h3>${item.name}</h3><span class="river">${item.extra}</span>
      <div class="bigValue">${item.reading}</div>
      <small>${p?'Fecha DMH · '+date(p.date)+' · '+(p.date===mapDay?'Lectura del día':'Dato anterior')+' · Hora sin publicar':'Sin fecha de medición'}</small>
      <p>Máximo histórico<br>${stamp(station?.maximum)}</p>
      <p>${link(station?.url||source,'DMH · Lecturas diarias')} · ${link(source,'Máximos')}</p>
      ${report ? '<small>'+ (report.failed?'Intento':'Consulta')+' · '+date(report.checkedDay)+' '+time.format(new Date(report.checked))+'</small>':''}
      ${coords}
      <small>Ubicación de la ciudad. Cada escala tiene su propia referencia.</small>
      ${station?'<button class="jump">Ver registros y opiniones →</button>':''}`
  }
  if(layer==='bridge') {
    const [, , ,note,origin,url,day]=bridges[activePoint]
    return `<h3>${item.name}</h3><p>${item.extra}</p>
      <strong class="tone ${item.state}">${item.summary}</strong>
      <p>${item.state==='unknown' && day?'Antecedente vencido · '+date(day)+'. ':''}${note}</p>
      <p>${day?date(day):'Sin parte fechado'} · ${link(url,origin)}</p>
      ${activePoint===0?link(dnit,'DNIT · Comunicado de cierre'):''}
      ${coords}<a href="#crossings">Todos los cruces ↓</a>`
  }
  const z=locations[activePoint]
  return `<h3>${item.name}</h3>
    ${z.area?'<p>'+z.area+'</p>':''}
    ${Object.entries(category).map(([key,title])=>'<section class="fact"><b>'+title+'</b>'+situation(z[key],key,mapDay)+'</section>').join('')}
    ${coords}<small>${item.name==='Nanawa'?'El punto identifica la pasarela.':'Punto de referencia de la localidad o barrio.'} Extensión sin delimitar.</small>
    <a href="#zones">Todos los reportes ↓</a>`
}

function keyText() {
  if(layer==='water') return '<b>'+icon('water')+' Nivel diario en metros</b><span>Referencia urbana · Sin hora de medición</span>'
  if(layer==='bridge') return '<b>'+icon('bridge')+' Cruce</b>'+Object.entries(labels).map(([k,v])=>'<span><i class="'+k+'"></i>'+v+'</span>').join('')
  return '<b>'+icon('zone')+' Reporte local</b><span><i class="inundated"></i>Inundación puntual</span><span><i class="preventive"></i>Operativo preventivo</span><span><i class="unknown"></i>Sin información</span>'
}

function showInfo() {
  const item=pinList[activePoint]
  const list=layer==='water' ? '<div class="cities">'+pinList.map((p,i)=>
    '<button data-item="'+i+'" aria-pressed="'+(i===activePoint)+'"><span>'+p.name+'</span><strong>'+p.reading+'</strong></button>').join('')+'</div>' :
    '<label for="locationList">'+(layer==='zone'?'Ciudad o barrio':'Puente o paso')+'</label><select id="locationList">'+
    pinList.map((p,i)=>'<option value="'+i+'" '+(activePoint===i?'selected':'')+'>'+p.name+(p.pos?'':' · Solo lista')+'</option>').join('')+'</select>'
  mapPanel.innerHTML='<div class="panelTop">'+list+'</div><div class="placeInfo" aria-live="polite">'+mapDetail(item)+'</div>'
  if(layer==='water'){
    const jump=mapPanel.querySelector('.jump')
    if(jump) jump.onclick=()=>{
      document.querySelector('#filters button').click()
      document.getElementById('city-'+item.name).scrollIntoView({block:'center'})
    }
  }else{
    mapPanel.querySelector('select').onchange=e=>{
      selectPoint(Number(e.target.value),true)
      mapPanel.querySelector('select').focus({preventScroll:true})
    }
  }
  document.querySelector('#mapKey').innerHTML=keyText()+
    '<small>'+(layer==='water'?'La altura no determina el estado de una zona.':
    'Revisión manual · 26/12/2026. Vigencia de hoy y ayer. '+(layer==='bridge'?'Confirmá antes de viajar.':'Cada hecho se informa por separado.'))+'</small>'
}

function selectPoint(i,fromList=false) {
  activePoint=i
  if(layer==='bridge'){
    selected=i
    bridgeList()
  }
  if(fromList && pinList[i].pos) {
    if(scale>1) center=pinList[i].pos
    else center=null
  }
  showInfo()
  paint()
}
function selectCrossing(i) {
  layer='bridge'
  updateAtlas(i)
  if(scale>1 && points.has(i)){center=points.get(i);paint()}
}
function updateAtlas(i=activePoint) {
  if(!mapDay) return
  mapDay=paraguayDay()
  const focus=document.activeElement
  const focused=focus?.dataset.item
  const fromMap=markers.contains(focus)
  const onList=focus?.id==='locationList'
  const onBridge=focus?.id==='choose'
  pinList=entriesFor(mapDay)
  for(const b of layersBar.children) b.setAttribute('aria-pressed',b.dataset.layer===layer)
  selectPoint(i)
  if(layer!=='bridge') bridgeList()
  if(focused!==undefined) (fromMap?markers:mapPanel).querySelector('[data-item="'+focused+'"]')?.focus({preventScroll:true})
  if(onList) mapPanel.querySelector('select')?.focus({preventScroll:true})
  if(onBridge) panel.querySelector('select').focus({preventScroll:true})
}

// Proyección equirectangular con paralelo de referencia 24° S.
const longitudeScale = Math.cos(24*Math.PI/180)
const extent = terrain.outline.reduce((b,[x,y])=>[
  Math.min(x,b[0]),Math.min(y,b[1]),Math.max(x,b[2]),Math.max(y,b[3])
],[180,90,-180,-90])
const originPoint=[(extent[0]+extent[2])/2,(extent[1]+extent[3])/2]
function frame() {
  const w=viewport.clientWidth,h=viewport.clientHeight
  const unit=Math.min((w-55)/((extent[2]-extent[0])*longitudeScale),(h-64)/(extent[3]-extent[1]))*scale
  const [x0,y0]=center||originPoint
  const xy=([lon,lat])=>[w/2+(lon-x0)*unit*longitudeScale,h/2+(y0-lat)*unit]
  return {w,h,unit,xy}
}

function mapBackground({w,h,xy}) {
  const svg=document.querySelector('#terrain')
  const path=pts=>'M'+pts.map(p=>xy(p).map(n=>n.toFixed(1)).join(',')).join(' ')
  let html='<path fill="#fffef9" stroke="#9eb8af" stroke-width="1.5" d="'+path(terrain.outline)+'Z"/>'
  for(const r of terrain.rivers){
    const width=['Paraguay','Paraná'].includes(r.name)?3.5:r.name==='Pilcomayo'?2.3:1.4
    html+='<path fill="none" stroke="#57a9d8" stroke-width="'+width+'" d="'+path(r.path)+'"/>'
  }
  if(scale===1){
    for (const [label,x,y] of [['BOLIVIA',.125,.14],['BRASIL',.84,.19],['ARGENTINA',.18,.85],['CHACO',.376,.325]]){
      html+='<text class="regionLabel" x="'+w*x+'" y="'+h*y+'">'+label+'</text>'
    }
  }
  for (const [name,lon,lat,tilt] of [
    ['Paraguay',-57.75,-21.85,-73],['Paraná',-54.53,-26.14,-58],['Pilcomayo',-60.55,-23.95,35],['Jejuí Guazú',-56.12,-24.26,3],['Verde',-59.92,-22.51,16]
  ]){
    const [x,y]=xy([lon,lat])
    if(scale>1 || (name==='Jejuí Guazú' && w<560)) continue
    html+='<text transform="translate('+x+' '+y+') rotate('+tilt+')" class="riverLabel">Río '+name+'</text>'
  }
  // En la ampliación se rotula el cauce sobre un vértice real del trazado.
  if(scale>2){
    const section=terrain.rivers.find(r=>r.name==='Paraguay').path.map(xy).filter(([x,y])=>x>55&&x<w-55&&y>35&&y<h-35)
    if(section.length>2){
      const [x,y]=section[Math.floor(section.length/3)]
      html+='<text x="'+(x+8)+'" y="'+y+'" class="riverLabel">Río Paraguay</text>'
    }
  }
  svg.innerHTML=html
}

function overlaps(a,b) {
  return a.x < b.x+b.w+3 && b.x < a.x+a.w+3 && a.y < b.y+b.h+3 && b.y < a.y+a.h+3
}

// El círculo geográfico permanece fijo. Si los rótulos se solapan, se unen al punto con una línea.
function paint() {
  viewport.classList.toggle('enlarged',scale>1)
  const view=frame()
  const {w,h,xy}=view
  if(!w || !h) return
  mapBackground(view)
  const occupied=[{x:w-55,y:0,w:55,h:151},{x:0,y:h-52,w:151,h:52}]
  const pins=[]
  const leaders=[]
  const parts=document.createDocumentFragment()
  for(const [i,item] of pinList.entries()){
    if(!item.pos) continue
    const [x,y]=xy(item.pos)
    if(x<0||x>w||y<0||y>h) continue
    const b=document.createElement('button')
    b.className='geoButton '+item.state
    b.dataset.item=i
    b.setAttribute('aria-pressed',i===activePoint)
    b.setAttribute('aria-label',item.name+' · '+item.summary)
    b.title=item.name+' · '+item.summary
    const name=layer==='water' ? item.name : layer==='zone'?item.name.split(' · ').at(-1):String(i+1)
    b.innerHTML='<span class="pointIcon">'+icon(layer)+'</span><span>'+name+
      (layer==='water'?'<b>'+item.reading+'</b>':'')+'</span>'
    parts.append(b)
    pins.push({b,x,y,i})
  }
  markers.replaceChildren(parts)
  for(const pin of pins){
    pin.width=pin.b.offsetWidth
    pin.height=pin.b.offsetHeight
  }
  const crowded=pins.filter(a=>pins.some(b=>a!==b && Math.hypot(a.x-b.x,a.y-b.y)<56))
  for (const {x,y} of crowded) occupied.push({x:x-6,y:y-6,w:12,h:12})
  const ranks=new Map([...crowded].sort((a,b)=>a.y-b.y).map((p,j)=>[p.i,j]))
  for(const {b,x,y,i,width,height} of pins){
    let best,score=Infinity
    for(let dy=-168;dy<=168;dy+=8){
      const sides=ranks.has(i)?[2,-2]:[1,-1]
      for(const direction of sides){
        const left=direction===1 ? x-18 : direction===-1 ? x-width+18 :
          direction===2 ? x+19 : x-width-19
        const box={
          x:Math.max(5,Math.min(left,w-width-5)),
          y:Math.max(5,Math.min(y-height/2+dy,h-height-5)),w:width,h:height
        }
        const cx=box.x+(direction>0?18:width-18),cy=box.y+height/2
        const distance=Math.hypot(cx-x,cy-y)
        const sidePenalty=ranks.has(i) && (ranks.get(i)%2===0)!==(direction>0) ? 26 : 0
        const cost=distance+sidePenalty+(direction<0?2:0)+occupied.filter(other=>overlaps(box,other)).length*900
        if(cost<score){score=cost;best={box,cx,cy,direction,distance}}
      }
    }
    const {box,cx,cy,direction,distance}=best
    occupied.push(box)
    b.style.left=box.x+'px'
    b.style.top=box.y+'px'
    if(direction<0) b.classList.add('flip')
    if(distance>4) {
      leaders.push('<line x1="'+x+'" y1="'+y+'" x2="'+cx+'" y2="'+cy+'" stroke="#425d78" stroke-width="1.25"/>')
      leaders.push('<circle cx="'+x+'" cy="'+y+'" r="3.5" fill="#153555" stroke="white"/>')
    }
    b.onclick=()=>{
      selectPoint(i)
      if(window.innerWidth<=760) mapPanel.scrollIntoView({block:'nearest'})
      markers.querySelector('[data-item="'+i+'"]')?.focus({preventScroll:true})
    }
  }
  document.querySelector('#terrain').insertAdjacentHTML('beforeend',leaders.join(''))
  document.querySelector('[data-scale="2"]').disabled=scale>=48
  document.querySelector('[data-scale="0.5"]').disabled=scale<=1
  if(!pins.length) markers.innerHTML='<span class="emptyMap">Sin puntos de esta capa en la vista.</span>'
}

function focusView(zoom,position) {
  scale=Math.max(1,Math.min(48,zoom))
  center=scale===1 ? null : position
  paint()
}

function pan(dx,dy) {
  const unit=frame().unit
  const [x,y]=center||originPoint
  focusView(scale,[Math.min(extent[2],Math.max(extent[0],x-dx/unit/longitudeScale)),
    Math.min(extent[3],Math.max(extent[1],y+dy/unit))])
}

function startAtlas() {
  mapDay=paraguayDay()
  layersBar.innerHTML=Object.entries(layers).map(([key,value])=>'<button data-layer="'+key+'">'+icon(key)+value+'</button>').join('')
  layersBar.onclick=e=>{
    const button=e.target.closest('[data-layer]')
    if(!button) return
    layer=button.dataset.layer
    center=null
    scale=1
    updateAtlas(layer==='bridge'?selected:0)
  }
  mapPanel.onclick=e=>{
    const button=e.target.closest('[data-item]')
    if(!button) return
    selectPoint(Number(button.dataset.item),true)
    mapPanel.querySelector('[data-item="'+activePoint+'"]').focus({preventScroll:true})
  }
  viewport.querySelectorAll('[data-scale]').forEach(button=>{
    button.onclick=()=>focusView(scale*Number(button.dataset.scale),center||pinList[activePoint].pos||originPoint)
  })
  document.querySelector('#resetView').onclick=()=>focusView(1)
  document.querySelector('#metro').onclick=()=>focusView(21,cityLocations[0].pos)
  viewport.onpointerdown=e=>{
    if(e.target.closest('button') || scale===1 || e.button!==0) return
    drag=[e.clientX,e.clientY]
    viewport.setPointerCapture(e.pointerId)
  }
  viewport.onpointermove=e=>{
    if(!drag || !viewport.hasPointerCapture(e.pointerId)) return
    pan(e.clientX-drag[0],e.clientY-drag[1])
    drag=[e.clientX,e.clientY]
  }
  viewport.onlostpointercapture=()=>{drag=null}
  viewport.onkeydown=e=>{
    const move={ArrowRight:[-50,0],ArrowLeft:[50,0],ArrowDown:[0,-50],ArrowUp:[0,50]}[e.key]
    if(move && scale>1){e.preventDefault();pan(...move)}
  }
  updateAtlas()
  new ResizeObserver(paint).observe(viewport)
  setInterval(()=>{
    if(mapDay!==paraguayDay()) updateAtlas()
  },30000)
}
window.addEventListener('DOMContentLoaded',startAtlas)

