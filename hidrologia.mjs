const base = 'https://www.meteorologia.gov.py/nivel-rio/'
const general = base + 'indexconvencional.php'
const automatic = base + 'indexautomatica.php'
export const stations = [
  ['Asunción', 'Paraguay', '2000086218'],
  ['Concepción', 'Paraguay', '2000086134'],
  ['Encarnación', 'Paraná', '2000086297'],
  ['Alberdi', 'Paraguay', '2000086254']
]
export const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Asuncion' })

function dateOf(value) {
  const match = /^(\d\d)-(\d\d)-(\d{4})$/.exec(value)
  if (!match) return null
  const iso = match[3] + '-' + match[2] + '-' + match[1]
  const date = new Date(iso)
  if (isNaN(date) || date.toISOString().slice(0,10) !== iso) return null
  return iso <= calendar.format(new Date()) ? iso : null
}

function numberWithUnit(value, unit) {
  const match = /^([+-]?\d+(?:[.,]\d+)?)\s*(m|cm)$/.exec(value)
  return match?.[2] === unit ? Number(match[1].replace(',', '.')) : null
}

function observation(day, level) {
  const date = dateOf(day)
  const meters = numberWithUnit(level, 'm')
  return date && meters !== null ? { date, meters } : null
}

import { get } from 'node:https'

function download(url) {
  return new Promise((resolve,reject) => {
    const req = get(url, {signal: AbortSignal.timeout(9500)}, response => {
      if (response.statusCode !== 200) {
        response.resume()
        reject(Error(String(response.statusCode)))
        return
      }
      let html = ''
      response.setEncoding('utf8')
      response.on('data', chunk => {
        html += chunk
        if (html.length>2500000) response.destroy(Error('Tabla demasiado grande'))
      })
      response.on('error', reject)
      response.on('end', () => resolve(html))
    })
    req.on('error', reject)
  })
}

async function rows(url) {
  try {
    return parseRows(await download(url))
  } catch (error) {
    console.error(url, error.message)
    return null
  }
}

export function parseRows(html) {
  let maximumColumn = false
  const records = Array.from(html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), row => {
    const headers = Array.from(row[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi),
      item => item[1].replace(/<[^>]+>/g,'').trim())
    if (headers.length) maximumColumn = headers[5] === 'Máximo Histórico - Fecha'
    return {
      cells: Array.from(row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),
        cell => cell[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g,' ').trim()),
      hasMaximum: maximumColumn,
      code: row[1].match(/vermas_convencional\.php\?code=(\d+)/)?.[1]
    }
  })
  if (!records.some(row => row.cells.length)) throw Error('Tabla ausente')
  return records
}

export async function load(read=rows) {
  const urls = stations.map(([, , code]) => base + 'vermas_convencional.php?code=' + code)
  // La tabla general aporta los máximos. Se prioriza sobre los historiales de apoyo.
  const [first, sensors] = await Promise.all([read(general),read(automatic)])
  const [summary,...tables] = await Promise.all([first || read(general),...urls.map(read)])
  
  const data = stations.map(([city, river, code], index) => {
    const entry = summary?.find(r => r.code === code && r.cells[0] === city)
    const row = entry?.cells
    const daily = row && observation(row[1], row[2])
    const [level, day] = (entry?.hasMaximum ? row[5] : null)?.split(/\s*-->\s*/) ?? []
    // Solo la columna «Máximo Histórico - Fecha» de la DMH respalda el récord.
    const maximum = observation(day, level)
    const history = (tables[index] ?? []).map(({cells}) => observation(...cells)).filter(Boolean)
    if (daily) history.push(daily)
    const series = [...new Map(history.map(item => [item.date,item])).values()]
      .sort((a,b) => a.date.localeCompare(b.date)).slice(-15)
    const latest = series.at(-1)
    const previous = series.at(-2)
    const change = daily && daily.date === latest.date ? numberWithUnit(row[3], 'cm') :
      previous && Date.parse(latest.date) - Date.parse(previous.date) === 86400000
        ? Math.round((latest.meters - previous.meters) * 100) : null
    const sensor = city === 'Alberdi' && sensors?.find(r => r.cells[0] === city)?.cells
    const key = latest ? [code, latest.date, latest.meters.toFixed(2)].join('/') : null
    return {key,city, river, url: urls[index], series, change, maximum, sensor: sensor ? observation(sensor[1],sensor[2]) : null, sensorDate: sensor?.[1] || null}
  })
  return {data, general, automatic, checked: new Date(), failed: !summary && !sensors && tables.every(t => !t)}
}

let cache, pending
export async function report(force=false) {
  if (cache && Date.now() - cache.checked < (force?30000:60000)) return cache
  pending ??= load().finally(() => { pending = null })
  cache = await pending
  return cache
}

