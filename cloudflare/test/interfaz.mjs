// Ensayo opcional. Inyectar `chromium` de Playwright ya disponible, sin instalarlo en el proyecto.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openDB,populate,start} from './soporte.mjs'
import {publicReport} from '../src/estado.mjs'

export async function checkBrowser(chromium) {
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
const db=openDB()
try{
  await populate(db)
  const snapshot={...await publicReport(db,start+360000),readOnly:true}
  const page=await browser.newPage({serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)})
  page.setDefaultTimeout(3400)
  const publicDir=new URL('../public/',import.meta.url)
  const paths=['index.html','estilo.css','geografia.js','app.js','mapa.js','puentes.js','zonas.js','rio.svg']
  const csp=readFileSync(new URL('_headers',publicDir),'utf8').match(/Content-Security-Policy: (.+)/)[1]
  let mode='ok'
  const unexpected=[]
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://127.0.0.1:3037'){unexpected.push(url.origin);return route.abort()}
    if(url.pathname==='/datos' || url.pathname==='/actualizar'){
      if(url.pathname==='/actualizar'){
        assert.equal(route.request().method(),'POST')
        assert.equal(route.request().headers()['x-panel'],'niveles')
      }
      if(mode==='quota') return route.fulfill({status:429,body:'Límite de prueba'})
      if(mode==='offline') return route.abort()
      if(mode==='stale') return route.fulfill({headers:{Age:'800'},json:snapshot})
      return route.fulfill({json:{...snapshot,refreshState:'requested'}})
    }
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
    if(!paths.includes(file)) return route.fulfill({status:404,body:''})
    return route.fulfill({body:readFileSync(new URL(file,publicDir)),headers:{'content-security-policy':csp},
      contentType:file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':file.endsWith('svg')?'image/svg+xml':'text/html'})
  })
  await page.goto('http://127.0.0.1:3037')
await page.waitForSelector('.geoButton')
await page.waitForSelector('#cards article')
await page.locator('#refreshLevels').click()
await page.waitForFunction(()=>document.querySelector('#sourceDay').innerText.includes('Sin cambios'))
assert.match(await page.locator('#sourceDay').innerText(),/21.01.2025/)
assert.match(await page.locator('#refreshMessage').innerText(),/Paraguay/)
assert.match(await page.locator('#mapPanel').innerText(),/21.01.2025/)
console.log('OK botón y fecha de la fuente')
const go=async kind=>page.locator('[data-layer='+kind+']').click()
for(const [width,height] of [[1280,840],[360,770]]){
 await page.setViewportSize({width,height})
 for(const [kind,count] of [['water',4],['bridge',7],['zone',5]]){
  await go(kind)
  await page.waitForTimeout(150)
  assert.equal(await page.locator('.geoButton').count(),count)
  const ids=await page.locator('.geoButton').evaluateAll(bs=>bs.map(b=>b.dataset.item))
  for(const id of ids){
    await page.locator('.geoButton[data-item="'+id+'"]').click()
    assert(await page.evaluate(id=>document.querySelector('#mapPanel h3').textContent===pinList[Number(id)].name,id))
  }
  console.log(width,kind,ids.join(','),await page.evaluate(()=>[document.body.scrollWidth,document.querySelectorAll('#terrain circle').length]))
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(kind!=='water'){
    const n=await page.locator('#locationList option').count()
    for(let i=0;i<n;i++){
      await page.selectOption('#locationList',String(i))
      assert(await page.evaluate(i=>document.querySelector('#mapPanel h3').textContent===pinList[i].name,i))
    }
    console.log('OK lista',n)
  }
 }
 await page.locator('#metro').click()
 console.log('Detalle',await page.locator('.geoButton').allTextContents())
 await page.click('#resetView')
}
  await go('bridge')
await page.selectOption('#locationList','12')
assert.equal(await page.locator('#choose').inputValue(),'12')
await page.selectOption('#choose','13')
assert.equal(await page.locator('#locationList').inputValue(),'13')
await go('water')
await page.waitForSelector('#cards article',{timeout:18000})
await page.locator('#filters button').last().click()
await page.locator('.geoButton[data-item="0"]').click()
await page.locator('button.jump').click()
assert.equal(await page.locator('#cards article').count(),4)
console.log('Respaldo',await page.evaluate(()=>report.data.map(d=>[d.city,d.series.length,!!d.maximum])))
await page.locator('[data-history]').first().click()
assert(await page.locator('dialog').isVisible())
assert.deepEqual(errors,[])
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('input[type=password], [data-vote],#login').count(),0)
  assert(await page.locator('#cards').innerText().then(s=>s.includes('7,45 m')))
  await page.evaluate(()=>{
    wallTime-=13*60000
    checkClock()
  })
  assert.equal(await page.locator('#cards article').count(),0)
  await go('zone')
  assert(await page.evaluate(()=>pinList.every(p=>p.state==='unknown')))
  await go('bridge')
  assert(await page.evaluate(()=>pinList.every(p=>p.state==='unknown')))
  for (const next of ['ok','quota','offline','stale','ok']) {
    mode=next
    await page.evaluate(()=>refresh())
    assert.equal(await page.locator('#cards article').count(),next==='ok'?4:0)
    assert.equal(await page.locator('#safety a').count(),3)
    if(next!=='ok') assert.match(await page.locator('#safetyText').innerText(),/indisponible|no disponible/)
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(unexpected,[])
  console.log('OK navegador, reportes vencidos, caída de API, reintento y fuentes')
} finally {db.sql.close();await browser.close()}
}
