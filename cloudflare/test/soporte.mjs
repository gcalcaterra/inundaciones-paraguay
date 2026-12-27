// Adaptador de ensayo local de la parte de D1 que usa la aplicación. Ninguna conexión saliente.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { general,automatic,stations,historyURL,calendar } from '../src/dmh.mjs'
import { ingest } from '../src/estado.mjs'

const migrations=new URL('../migrations/',import.meta.url)
export const migrationFiles=readdirSync(migrations).sort()
export function openDB(filename=':memory:'){
  const sql=new DatabaseSync(filename)
  sql.exec('PRAGMA foreign_keys=ON;CREATE TABLE IF NOT EXISTS applied (file TEXT PRIMARY KEY)')
  for(const file of migrationFiles){
    if(sql.prepare('SELECT 1 FROM applied WHERE file=?').get(file)) continue
    sql.exec('BEGIN')
    try{
      sql.exec(readFileSync(new URL(file,migrations),'utf8'))
      sql.prepare('INSERT INTO applied VALUES(?)').run(file)
      sql.exec('COMMIT')
    }catch(e){sql.exec('ROLLBACK');throw e}
  }
  const db={
    sql,
    prepare(query){
      const q=sql.prepare(query)
      return {bind(...values){
        const args=query.includes('?1') ? [Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))] : values
        return {
          run(){return {success:true,meta:q.run(...args)}},
          all(){return {success:true,results:q.all(...args)}}
        }
      }}
    },
    async batch(statements) {
      sql.exec('BEGIN')
      try{
        const results=statements.map(s=>s.run())
        sql.exec('COMMIT')
        return results
      }catch(e){sql.exec('ROLLBACK');throw e}
    }
  }
  return db
}

export const start=Date.UTC(2025,0,21,12,0)
export const day='21-01-2025'
export const iso='2025-01-21'
const header='Máximo Histórico - Fecha'
export const response=html=>new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}})
export const historySample=city=>'<h2>Localidad: '+city+'</h2><table><tr><td>'+day+'</td><td>3.00m</td></tr><tr><td>20-01-2025</td><td>2.50 m</td></tr></table>'
export const sensorSample=(s=day)=>'<tr><td>Alberdi</td><td>'+s+'</td><td>3.05 m</td></tr>'
export function dailyTable({date=day,level='3.00 m',heading=header,skip='',maxDate='04-02-1992',extra=''}={}){
  const rows=stations.map(([city,,code])=>city===skip?'':'<tr><td>'+city+'</td><td>'+date+'</td><td>'+level+
    '</td><td>50 cm</td><td></td><td>7.45m --> '+maxDate+'</td><td><a href="'+historyURL(code)+'">Detalle</a></td></tr>')
  return '<table><tr>'+'<th></th>'.repeat(5)+'<th>'+heading+'</th></tr>'+rows.join('')+extra+'</table>'
}
export async function simulatedSource(url) {
  if(url===general) return response(dailyTable())
  if(url===automatic) return response(sensorSample())
  const station=stations.find(s=>historyURL(s[2])===url)
  if(!station) throw Error('URL inesperada')
  return response(historySample(station[0]))
}
export async function populate(db){
  for (let slot=0;slot<6;slot++) await ingest(db,start+slot*60000,simulatedSource)
}
