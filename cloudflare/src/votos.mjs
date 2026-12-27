// Operación interna reservada para después de una auditoría de autenticación.
// No se importa desde el manejador HTTP. El digest y el reloj deben venir del autenticador.
import { validFor, calendar } from './dmh.mjs'

const apply = `INSERT INTO votes(reading,name,vote)
  SELECT r.id, t.name, ?1
  FROM sessions AS t JOIN readings AS r ON r.id=?2
    JOIN sources AS s ON s.station=r.station AND s.feed='daily'
  WHERE t.digest=?3 AND t.expires>?4 AND r.day=?5
    AND s.status='ok' AND s.accepted_at BETWEEN ?6 AND ?4
    AND json_extract(s.payload,'$.key')=r.id
    AND NOT EXISTS (
      SELECT 1 FROM sources AS h WHERE h.station=r.station AND h.feed='history'
      AND (h.observed>r.day OR (h.observed=r.day AND
        round(json_extract(h.payload,'$.series[#-1].meters')*100)<>r.centimeters))
    )
  ON CONFLICT(reading,name) DO UPDATE SET vote=excluded.vote`

export async function recordVote(db,digest,key,vote,now){
  if(!/^[a-f0-9]{64}$/.test(digest)||typeof key!=='string'||key.length>100||
     !['yes','no'].includes(vote)||!Number.isSafeInteger(now)) throw Error('Parámetros inválidos')
  const outcome=await db.prepare(apply).bind(vote,key,digest,now,calendar.format(new Date(now)),now-validFor).run()
  return outcome.success && outcome.meta.changes>0
}