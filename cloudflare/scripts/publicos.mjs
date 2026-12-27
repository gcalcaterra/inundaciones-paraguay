import {readFileSync,readdirSync,lstatSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

// Lista positiva independiente del enrutador. Los archivos estáticos pueden servirse antes del Worker.
export const manifest=['_headers','index.html','app.js','estilo.css','geografia.js','mapa.js','puentes.js','zonas.js','rio.svg']
export function verify(folder=new URL('../public/',import.meta.url)){
  const names=readdirSync(folder)
  assert.deepEqual(names.sort(),[...manifest].sort(),'Contenido público distinto del aprobado')
  assert(lstatSync(folder).isDirectory())
  for(const name of names){
    const file=new URL(name,folder)
    const stat=lstatSync(file)
    assert(stat.isFile() && stat.nlink===1 && stat.size<25000000,name+' no es un archivo independiente admitido')
    const content=readFileSync(file,'utf8')
    assert(!/-----BEGIN .*PRIVATE KEY|\.local[\\/]|\.sqlite\b|node:sqlite|(?:DB|ASSETS)\.prepare\(|__Host-sesion|api_token\s*=/i.test(content),name+' contiene una referencia privada')
    if(name.endsWith('.js')) assert(!/\b(?:eval|importScripts)\s*\(/.test(content))
  }
  return names.length
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  console.log('Archivos permitidos en public/ (incluido _headers):',verify())
}