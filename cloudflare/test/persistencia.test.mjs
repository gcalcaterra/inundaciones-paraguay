import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openDB,populate,start,day,dailyTable,response} from './soporte.mjs'
import {ingest,publicReport,readSQL} from '../src/estado.mjs'
import {recordVote} from '../src/votos.mjs'
import {interval,validFor} from '../src/dmh.mjs'
import {DatabaseSync} from 'node:sqlite'

test('Migraciones con seguimiento, claves foráneas y reversión del lote',async()=>{
  const db=openDB()
  await db.batch([])
  assert.equal(db.sql.prepare('SELECT count(*) n FROM applied').get().n,3)
  assert.equal(db.sql.prepare('SELECT count(*) n FROM sync_lock').get().n,0)
  assert.equal(db.sql.prepare('SELECT count(*) n FROM users').get().n,0)
  await populate(db)
  const id=db.sql.prepare('SELECT id FROM readings LIMIT 1').get().id
  assert.throws(()=>db.sql.prepare('INSERT INTO votes VALUES(?,?,?)').run(id,'!','yes'),/FOREIGN KEY/)
  db.sql.exec("CREATE TRIGGER simulate_failure BEFORE INSERT ON readings BEGIN SELECT RAISE(ABORT,'error de ensayo'); END;")
  await assert.rejects(ingest(db,start+interval,()=>response(dailyTable({level:'8 m'}))),/error de ensayo/)
  for(const d of (await publicReport(db,start+interval)).data){
    assert.equal(d.series.at(-1).meters,3)
    assert.equal(d.lastSuccess,start)
  }
  db.sql.close()
})

test('Contadores en tiempo constante por lectura: cambio, repetición y baja',async()=>{
  const db=openDB()
  await populate(db)
  const sql=db.sql
  const key=sql.prepare('SELECT id FROM readings ORDER BY id LIMIT 1').get().id
  const station=key.split('/')[0]
  const reportFor=async ms=>(await publicReport(db,ms)).data.find(s=>s.city===city)
  const {stations}=await import('../src/dmh.mjs')
  const city=stations.find(s=>s[2]===station)[0]
  const totals=()=>({...sql.prepare('SELECT yes_count,no_count FROM readings WHERE id=?').get(key)})
  const queryPlan=sql.prepare('EXPLAIN QUERY PLAN '+readSQL).all(...stations.map(s=>s[2])).map(r=>r.detail).join(' ')
  assert.match(queryPlan,/SEARCH r .*INDEX/i)
  assert.doesNotMatch(queryPlan,/SCAN votes|SCAN r\b/i)
  console.log('SQL de lectura:',queryPlan)
  // Solo en :memory:. No hay cuentas ni secretos: una vista temporal simula la decisión
  // del autenticador con dos identificadores no válidos para ingreso. La FK real se prueba arriba.
  sql.exec(`PRAGMA foreign_keys=OFF;
    CREATE TEMP VIEW sessions AS SELECT lower(hex(zeroblob(32))) AS digest, '!' AS name,
      `+(start+3600000)+` AS expires;`)
  const invalid='f'.repeat(64)
  const placeholder='0'.repeat(64)
  const write=(vote,ms=start,digest=placeholder)=>recordVote(db,digest,key,vote,ms)
  assert.equal(await write('yes',start,invalid),false)
  assert.equal(await write('yes',start-1),false)
  assert.equal(await write('yes',start+validFor+1),false)
  await assert.rejects(write('admin'))
  await assert.rejects(write('yes',start,'inválido'))
  await Promise.all(Array.from({length:12},()=>write('yes')))
  assert.deepEqual(totals(),{yes_count:1,no_count:0})
  await write('no')
  assert.deepEqual(totals(),{yes_count:0,no_count:1})
  assert.equal((await reportFor(start)).counts.no,1)
  sql.prepare('INSERT INTO votes VALUES(?,?,?)').run(key,'!2','yes')
  assert.deepEqual(totals(),{yes_count:1,no_count:1})
  assert.throws(()=>sql.exec("UPDATE votes SET name='!3'"),/inmutable/)
  sql.prepare('DELETE FROM votes WHERE name=?').run('!2')
  assert.deepEqual(totals(),{yes_count:0,no_count:1})
  const scan=sql.prepare("SELECT count(*) n FROM votes WHERE reading=? AND vote='no'").get(key)
  assert.equal(scan.n,1)
  await ingest(db,start+interval,()=>response(dailyTable({level:'3.21 m'})))
  assert.equal(await write('yes',start+interval),false)
  assert.deepEqual((await reportFor(start+interval)).counts,{yes:0,no:0})
  sql.close()
})

test('Lectura y digest vencidos, reversión de voto si falla el contador',async()=>{
  const db=openDB()
  await populate(db)
  const sql=db.sql
  const {id}=sql.prepare('SELECT id FROM readings LIMIT 1').get()
  sql.exec(`PRAGMA foreign_keys=OFF;
    CREATE TEMP VIEW sessions AS SELECT lower(hex(zeroblob(32))) AS digest,'!' AS name,`+start+` AS expires;
    CREATE TRIGGER test_failure BEFORE UPDATE OF yes_count ON readings BEGIN SELECT RAISE(ABORT,'rollback'); END;`)
  assert.equal(await recordVote(db,'0'.repeat(64),id,'yes',start),false)
  assert.throws(()=>sql.prepare("INSERT INTO votes VALUES(?, '!', 'yes')").run(id),/rollback/)
  assert.equal(sql.prepare('SELECT count(*) n FROM votes').get().n,0)
  sql.close()
})

test('Reapertura y restauración SQL en archivo distinto con integridad, referencias y totales',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'rios-cf-test-'))
  const path=join(folder,'origen.sqlite')
  const dest=join(folder,'recuperado.sqlite')
  try{
    let db=openDB(path)
    await populate(db)
    const original=await publicReport(db,start+interval)
    db.sql.close()
    db=openDB(path)
    assert.deepEqual(await publicReport(db,start+interval),original)
    const dump=db.sql.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END").all().map(s=>s.sql+';').join('\n')
    const recovered=new DatabaseSync(dest)
    recovered.exec('PRAGMA foreign_keys=ON;'+dump)
    for (const table of ['applied','sources','readings']){
      for (const row of db.sql.prepare('SELECT * FROM '+table).all()){
        const args=Object.values(row)
        recovered.prepare('INSERT INTO '+table+' VALUES('+args.map(()=>'?').join(',')+')').run(...args)
      }
    }
    assert.equal(recovered.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(recovered.prepare('PRAGMA foreign_key_check').all(),[])
    assert.equal(recovered.prepare('SELECT count(*) n FROM users').get().n,0)
    recovered.close()
    db.sql.close()
    const restored=openDB(dest)
    assert.deepEqual(await publicReport(restored,start+interval),original)
    restored.sql.close()
  } finally {rmSync(folder,{recursive:true,force:true})}
})
