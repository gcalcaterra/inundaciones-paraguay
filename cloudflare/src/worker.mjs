import {ingest, publicReport, renew} from './estado.mjs'
import {general,automatic} from './dmh.mjs'

import {access,headers} from './community.mjs'

const assets=new Set(['/','/index.html','/app.js','/estilo.css','/mapa.js','/geografia.js','/zonas.js','/puentes.js','/rio.svg'])
const accountRoutes=new Set(['/borrar','/crear','/entrar','/salir','/opinar','/sesion','/mis-votos'])
function json(body,status=200){
  return new Response(JSON.stringify(body),{status,headers})
}

export default {
  async fetch(request,env){
    const url=new URL(request.url)
    const {pathname}=url
    if(url.protocol!=='https:') return json({message:'HTTPS requerido.'},403)
    if(accountRoutes.has(pathname)){
      try {return await access(request,env,url)}
      catch {return json({message:'La cuenta no está disponible. Intentá de nuevo.'},503)}
    }
    const immediate=pathname==='/actualizar' && request.method==='POST'
    if(immediate && (request.headers.get('origin')!==url.origin || request.headers.get('X-Panel')!=='niveles' || (request.body && !(await request.body.getReader().read()).done)))
      return json({message:'Solicitud inválida.'},403)
    if(!immediate && !['GET','HEAD'].includes(request.method)) return json({message:'Método inválido.'},405)
    if(assets.has(pathname)) {
      const clean=new Headers(request.headers)
      clean.delete('cookie')
      clean.delete('authorization')
      return env.ASSETS.fetch(new Request(request,{headers:clean}))
    }
    if(!immediate && !['/datos','/salud'].includes(pathname)) return json({message:'Ruta desconocida.'},404)
    if (request.method==='HEAD') return new Response(null,{headers})
    try{
      const requestedAt=Date.now()
      let result='stored'
      if(immediate){
        try {result=await renew(env,requestedAt,fetch,true)?'requested':'cooldown'}
        catch {result='error'}
      }
      const snapshot=await publicReport(env.DB)
      if(result==='error') snapshot.incomplete=true
      const readings=snapshot.data.filter(s=>s.series.length).length
      if(pathname==='/salud') {
        const verified=snapshot.data.filter(s=>s.condition==='daily').length
        return json({available:readings,verified,checked:snapshot.checked,partial:snapshot.incomplete},
                    readings && verified ? 200 : 503)
      }
      return json({...snapshot,refreshState:result,readOnly:true},readings?200:503)
    } catch {
      return json({failed:true,message:'Consulta no disponible. Verificá los informes oficiales.',general,automatic},503)
    }
  },
  async scheduled(event,env){
    // La consulta programada funciona sin visitas al panel.
    await ingest(env.DB,event.scheduledTime)
  }
}
