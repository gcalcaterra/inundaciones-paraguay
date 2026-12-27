// Uso manual bajo la misma identidad del servicio. Nunca sobrescribe otra copia.
import {DatabaseSync, backup} from 'node:sqlite'
import {chmodSync, existsSync, lstatSync} from 'node:fs'
import {join, isAbsolute, resolve, relative} from 'node:path'
import {fileURLToPath} from 'node:url'

const [mode,filename]=process.argv.slice(2)
if (!filename || !isAbsolute(filename) || !['copiar','verificar'].includes(mode))
  throw Error('Uso: node respaldo.mjs copiar|verificar /ruta/absoluta/copia.sqlite')
const target=resolve(filename)
const root=fileURLToPath(new URL('.',import.meta.url))
if (!/^\.\.(?:[\\/]|$)/.test(relative(root,target))) throw Error('La copia debe estar fuera del código')
if (process.platform!=='win32') process.umask(0o077)

if(mode==='copiar'){
  const folder=process.env.DATA_DIR
  if (!folder || !isAbsolute(folder)) throw Error('Definí DATA_DIR absoluto')
  if (existsSync(target)) throw Error('Ese destino ya existe')
  const db=new DatabaseSync(join(folder,'rios.sqlite'),{readOnly:true})
  try {await backup(db,target)} finally {db.close()}
  if(process.platform!=='win32') chmodSync(target,0o600)
}
if(!lstatSync(target).isFile()) throw Error('Se requiere un archivo regular')
const check=new DatabaseSync(target,{readOnly:true})
try {
  const rows=check.prepare('PRAGMA integrity_check').all()
  if(rows.length!==1||rows[0].integrity_check!=='ok'||check.prepare('PRAGMA foreign_key_check').all().length)
    throw Error('La base no superó los controles')
  for (const table of ['users','votes']) {
    check.prepare('SELECT 1 FROM '+table+' LIMIT 1').get()
  }
  console.log('Integridad y referencias válidas. Guardá la copia cifrada y probá la restauración.')
} finally {check.close()}
