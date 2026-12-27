import { mkdirSync, readFileSync, writeFileSync, renameSync, chmodSync, lstatSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { resolve, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.',import.meta.url))
if (process.env.NODE_ENV && !['development','test','production'].includes(process.env.NODE_ENV))
  throw Error('NODE_ENV inválido')
export const production = process.env.NODE_ENV === 'production'
export const port = Number(process.env.PORT || 3000)
export const origin = process.env.PUBLIC_ORIGIN || 'http://127.0.0.1:'+port
const url = new URL(origin)
export const host = url.host
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Puerto inválido')
if (production) {
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Producción requiere Node 24 LTS o posterior compatible')
  if (origin!==url.origin || url.protocol!=='https:' || url.hostname.endsWith('.invalid') || !url.hostname.includes('.'))
    throw Error('Definí PUBLIC_ORIGIN con el origen HTTPS exacto, sin barra final')
  if (!process.env.DATA_DIR || !isAbsolute(process.env.DATA_DIR)) throw Error('Falta DATA_DIR absoluto')
} else if (origin!=='http://127.0.0.1:'+port) throw Error('El modo local solo acepta loopback')

const folder = resolve(process.env.DATA_DIR || join(root,'.local'))
if (production && !/^\.\.(?:[\\/]|$)/.test(relative(root,folder))) throw Error('Guardá los datos fuera de la aplicación')
if (production && process.platform==='linux') process.umask(0o077)

function prepareDirectory(){
  mkdirSync(folder,{recursive:true,mode:0o700})
  const stat=lstatSync(folder)
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Directorio de datos inválido')
  if (production && process.platform==='linux' && (stat.uid!==process.getuid() || (stat.mode & 0o077)))
    throw Error('DATA_DIR debe ser privado y pertenecer al servicio')
}

// Se respeta el formato local previo. Solo se usa con el servidor de desarrollo.
function localStore(){
  const path=join(folder,'cuentas.json')
  const records=new Map()
  try {
    for (const row of JSON.parse(readFileSync(path,'utf8'))) records.set(row.name,row)
  } catch (error) {
    if (error.code!=='ENOENT') throw error
  }
  function save(row) {
    prepareDirectory()
    const temp=path+'.'+randomUUID()+'.tmp'
    const next=new Map(records).set(row.name,row)
    writeFileSync(temp, JSON.stringify([...next.values()]),{mode:0o600,flag:'wx'})
    renameSync(temp,path)
    records.set(row.name,row)
  }
  return {
    find:name=>records.get(name),
    create:row=>save({...row,votes:{}}),
    vote(name,key,value){
      const row=records.get(name)
      save({...row,votes:{...row.votes,[key]:value}})
    },
    counts(name,key){
      const counts={yes:0,no:0,mine:records.get(name)?.votes[key]}
      for (const row of records.values()){
        const vote=row.votes[key]
        if (vote==='yes'||vote==='no') counts[vote]++
      }
      return counts
    }
  }
}

// Un volumen persistente local. Una única sentencia confirma cada alta o cambio de voto.
export async function sqliteStore(path){
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(path,{allowExtension:false})
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=4000;
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    PRAGMA trusted_schema=OFF;
    CREATE TABLE IF NOT EXISTS users(
      name TEXT PRIMARY KEY NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS votes(
      reading TEXT NOT NULL,
      name TEXT NOT NULL REFERENCES users(name) ON DELETE CASCADE,
      vote TEXT NOT NULL CHECK(vote IN ('yes','no')),
      PRIMARY KEY(reading,name)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS by_user ON votes(name);
  `)
  const find=db.prepare('SELECT name,salt,hash FROM users WHERE name=?')
  const insert=db.prepare('INSERT INTO users(name,salt,hash) VALUES(?,?,?)')
  const upsert=db.prepare(`INSERT INTO votes(reading,name,vote) VALUES(?,?,?)
    ON CONFLICT(reading,name) DO UPDATE SET vote=excluded.vote`)
  const count=db.prepare(`SELECT count(*) FILTER(WHERE vote='yes') AS yes,
    count(*) FILTER(WHERE vote='no') AS no, max(CASE WHEN name=? THEN vote END) AS mine
    FROM votes WHERE reading=?`)
  return {
    find:name=>find.get(name),
    create:row=>insert.run(row.name,row.salt,row.hash),
    vote:(name,key,value)=>upsert.run(key,name,value),
    counts(name,key) {
      const {yes,no,mine}=count.get(name??null,key)
      return {yes,no,mine:mine??undefined}
    },
    close:()=>db.close()
  }
}

async function persistentStore(){
  prepareDirectory()
  const path=join(folder,'rios.sqlite')
  try {
    const meta=lstatSync(path)
    if (!meta.isFile() || meta.isSymbolicLink()) throw Error('Base de datos inválida')
  } catch(err) {
    if(err.code!=='ENOENT') throw err
  }
  const db=await sqliteStore(path)
  if(process.platform==='linux') chmodSync(path,0o600)
  return db
}
export const storage = production ? await persistentStore() : localStore()

