import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {lstatSync} from 'node:fs'
import {isAbsolute,resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'

// Ejecutar sobre una base local aislada restaurada a partir de una copia confiable.
// Solo se informa éxito o error, nunca filas, alias, votos, sesiones o derivados.
export function inspect(db){
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  for(const table of ['users','sessions','votes','sources','readings']){
    db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get()
  }
  const grouped=db.prepare(`SELECT COUNT(*) AS mismatches FROM (
    SELECT r.id FROM readings r LEFT JOIN votes v ON v.reading=r.id
    GROUP BY r.id HAVING r.yes_count<>COUNT(*) FILTER(WHERE v.vote='yes')
      OR r.no_count<>COUNT(*) FILTER(WHERE v.vote='no')
  )`).get()
  assert.equal(grouped.mismatches,0,'Totales inconsistentes')
  assert.equal(db.prepare(`SELECT count(*) AS invalid FROM sources s LEFT JOIN readings r
    ON r.id=json_extract(s.payload,'$.key') WHERE s.feed='daily' AND s.payload IS NOT NULL
    AND (r.id IS NULL OR r.day<>s.observed OR r.station<>s.station
     OR r.centimeters<>round(json_extract(s.payload,'$.point.meters')*100))`).get().invalid,0,'Lecturas inconsistentes')
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE type='trigger' AND name IN ('count_insert','count_delete','immutable_key','count_update')").get().n,4,'Disparadores incompletos')
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const path=process.argv[2]
  if(!path || !isAbsolute(path) || !lstatSync(path).isFile() ||
    !/^\.\.(?:[\\/]|$)/.test(relative(fileURLToPath(new URL('../',import.meta.url)),path))){
    throw Error('Indicá una copia SQLite aislada, de ruta absoluta fuera de cloudflare/')
  }
  const db=new DatabaseSync(path,{readOnly:true,allowExtension:false})
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON')
    inspect(db)
    console.log('Verificación local de integridad y contadores correcta. Verificá aparte las fechas y cobertura.')
  }finally{db.close()}
}