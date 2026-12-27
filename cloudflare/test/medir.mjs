// Ensayo orientativo de CPU de Node. No es una medición de workerd.
import {performance} from 'node:perf_hooks'
import {dailyTable,iso,start} from './soporte.mjs'
import {plan,extract} from '../src/dmh.mjs'
const row='<tr><td>Otra</td><td>21-01-2025</td><td>3.00m</td><td>1 cm</td></tr>'
for(const size of [30,300,1500]){
  const html=dailyTable({extra:row.repeat(size)})
  const elapsed=[]
  for(let n=0;n<51;n++){
    const t=performance.now()
    const parsed=extract(plan(start),html,iso)
    if(!parsed.every(item=>item?.point)) throw Error('Tabla de ensayo inválida')
    if(n) elapsed.push(performance.now()-t)
  }
  elapsed.sort((a,b)=>a-b)
  console.log('Filas extra',size,'bytes',Buffer.byteLength(html),'ms de pared local p50/p95',elapsed[24].toFixed(3),elapsed[47].toFixed(3))
}