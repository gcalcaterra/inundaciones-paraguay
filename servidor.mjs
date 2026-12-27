import { createServer } from 'node:http'
import { production, port, host, storage } from './almacen.mjs'
import { readFile } from 'node:fs/promises'

import {calendar,report} from './hidrologia.mjs'
const files = {'/mapa.js':'text/javascript','/geografia.js':'text/javascript','/puentes.js':'text/javascript','/zonas.js':'text/javascript','/':'text/html','/app.js':'text/javascript','/estilo.css':'text/css','/rio.svg':'image/svg+xml'}
import { action, account, opinions } from './cuentas.mjs'

let last
const server = createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  res.setHeader('X-Content-Type-Options','nosniff')
  if (req.headers.host !== host || (production && req.headers['x-forwarded-proto'] !== 'https')) return res.writeHead(403).end()
  try {
    if (req.method === 'POST' && ['/crear','/entrar','/salir','/opinar'].includes(req.url)) {
      if (Number(req.headers['content-length'])>2048) {
        res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'})
        return res.end(JSON.stringify({message:'Solicitud demasiado grande.'}))
      }
      const snapshot = req.url === '/opinar' && account(req) ? await report() : null
      const keys = new Set(snapshot?.data.map(d => d.key).filter(Boolean))
      return await action(req,res,keys)
    }
    if (req.method !== 'GET') return res.writeHead(405).end()
    if (req.url === '/salud') {
      // El estado de la fuente se informa aparte de la disponibilidad del proceso.
      storage.counts(null,'healthcheck')
      res.setHeader('Content-Type','application/json; charset=utf-8')
      const count=last?.data.filter(d=>d.series.length).length ?? 0
      return res.end(JSON.stringify({ok:true,readings:count,checked:last?.checked??null}))
    }
    if (req.url === '/datos' || req.url === '/datos?actualizar=1') {
      const result = await report(req.url==='/datos?actualizar=1')
      last=result
      const data = result.data.map(d => ({...d, counts:d.key ? opinions(req,d.key) : null}))
      res.setHeader('Content-Type','application/json; charset=utf-8')
      res.end(JSON.stringify({...result, data, user:account(req), today:calendar.format(new Date()), checkedDay:calendar.format(result.checked)}))
    } else if (Object.hasOwn(files,req.url)) {
      res.setHeader('Content-Type',files[req.url] + '; charset=utf-8')
      res.end(await readFile(new URL(req.url === '/' ? 'index.html' : req.url.slice(1), import.meta.url)))
    } else res.writeHead(404).end()
  } catch (error) {
    console.error('Error de solicitud:',error.code || error.name)
    if (!res.headersSent) res.writeHead(500,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify({message:'No se pudo completar la operación.'}))
  }
})
server.requestTimeout=15000
server.headersTimeout=10000
server.keepAliveTimeout=5000
server.setTimeout(30000, socket=>socket.destroy())
server.listen(port,'127.0.0.1',()=>console.log('Servidor local en http://127.0.0.1:'+port))
process.once('SIGTERM',()=>{
  server.close(()=>{storage.close?.();process.exit(0)})
  server.closeIdleConnections?.()
})

