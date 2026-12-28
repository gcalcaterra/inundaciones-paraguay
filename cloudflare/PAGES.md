# Producción en Cloudflare Pages

[Inundaciones Paraguay](https://riospy.pages.dev/) usa Pages en modo avanzado, un Worker y la base D1 de producción vinculada con el nombre DB. La carga es directa desde el código. Un commit en GitHub por sí solo no despliega una versión nueva.

## Reproducir el paquete

1. Desde la carpeta cloudflare, con Node 24, ejecutá `node --test`, `node scripts/publicos.mjs` y `node scripts/pages.mjs`. El último comando escribe en `../migracion-d1/pages/`. Requiere una carpeta vacía o una salida anterior revisada. No agrega dependencias.
2. Comprimí solo el contenido de esa subcarpeta. La raíz del ZIP tiene que contener exactamente los ocho recursos del mapa y `_worker.js`. Los encabezados de seguridad se incorporan al Worker. No incluyas SQL, credenciales ni archivos de usuario.
3. En Pages → riospy, elegí Create deployment → Production y subí ese ZIP. Mantené el enlace D1 llamado DB. Los cambios de enlace requieren un despliegue posterior. En una base nueva aplicá las tres migraciones por número, una vez, antes de usar la aplicación. En una base existente verificá primero el esquema y prepará una copia recuperable.
4. Comprobá `/datos`, `/salud`, la fecha por ciudad, las fuentes y el botón Actualizar niveles. Controlá que `/_worker.js` devuelva 404 y `/sesion` devuelva 403. Si falla la publicación, usá la reversión de despliegues de Pages. La base tiene su propia recuperación en D1.

## Funcionamiento

Pages no utiliza el cron de la plantilla independiente de Workers. Una visita a `/datos` devuelve lo guardado y solicita en segundo plano una consulta compartida cada diez minutos como máximo. El botón usa POST con verificación de origen y tiene una espera mínima de un minuto entre intentos. Una actualización puede tardar hasta 23 segundos por fuente y las consultas transcurren en paralelo. Las horas de consulta y de medición son independientes.

El flujo [.github/workflows/lecturas-dmh.yml](../.github/workflows/lecturas-dmh.yml) solicita la misma dirección pública a los minutos 7, 22, 37 y 52 UTC, incluso sin visitantes. No necesita token de Cloudflare, acceso de escritura, secretos ni descargar el repositorio. GitHub puede demorar las ejecuciones o suspenderlas tras 60 días de inactividad en repositorios públicos. Para retirar la automatización deshabilitá ese flujo antes de abandonar la dirección. Verificá la hora efectiva de intento en `/datos` y las ejecuciones de Actions. Un resultado correcto de la tarea indica que respondió el panel. La vigencia de cada lectura figura por separado.

Ante un informe anterior o una descarga fallida, consultá los estados de cada fuente. El panel conserva las fechas originales. Las cuentas y los votos están bloqueados y se excluyen los datos locales. Las reglas de consumo y los pasos del cron nativo de Workers en OPERACION.md corresponden a la alternativa Wrangler.
