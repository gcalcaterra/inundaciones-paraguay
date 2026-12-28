# Producción en Cloudflare Pages

[Inundaciones Paraguay](https://riospy.pages.dev/) usa Pages en modo avanzado, un Worker y la base D1 de producción vinculada con el nombre DB. La carga es directa desde el código. Un commit en GitHub por sí solo no despliega una versión nueva.

## Reproducir el paquete

1. Desde la carpeta cloudflare, con Node 24, ejecutá `node --test`, `node scripts/publicos.mjs` y `node scripts/pages.mjs`. El último comando escribe en `../migracion-d1/pages/`. Requiere una carpeta vacía o una salida anterior revisada. No agrega dependencias.
2. Comprimí solo el contenido de esa subcarpeta. La raíz del ZIP tiene que contener exactamente los ocho recursos del mapa y `_worker.js`. Los encabezados de seguridad se incorporan al Worker. No incluyas SQL, credenciales ni archivos de usuario.
3. En Pages → riospy, elegí Create deployment → Production y subí ese ZIP. Mantené el enlace D1 llamado DB. Los cambios de enlace requieren un despliegue posterior. En una base nueva aplicá las cuatro migraciones por número, una vez, antes de usar la aplicación. En una base existente verificá primero el esquema y prepará una copia recuperable.
4. Comprobá `/datos`, `/salud`, la fecha por ciudad, las fuentes y el botón Actualizar niveles. Controlá que `/_worker.js` devuelva 404 y `/sesion` devuelva 403. Si falla la publicación, usá la reversión de despliegues de Pages. La base tiene su propia recuperación en D1.

## Funcionamiento

Pages no utiliza el cron de la plantilla independiente de Workers. Una visita a `/datos` devuelve lo guardado y solicita en segundo plano una consulta compartida cada diez minutos como máximo. El botón usa POST con verificación de origen y tiene una espera mínima de un minuto entre intentos. Una actualización puede tardar hasta 23 segundos por fuente y las consultas transcurren en paralelo. Las horas de consulta y de medición son independientes.

El flujo [.github/workflows/lecturas-dmh.yml](../.github/workflows/lecturas-dmh.yml) solicita la misma dirección pública a los minutos 7, 22, 37 y 52 UTC, incluso sin visitantes. No necesita token de Cloudflare, acceso de escritura, secretos ni descargar el repositorio. GitHub puede demorar las ejecuciones o suspenderlas tras 60 días de inactividad en repositorios públicos. Para retirar la automatización deshabilitá ese flujo antes de abandonar la dirección. Verificá la hora efectiva de intento en `/datos` y las ejecuciones de Actions. Un resultado correcto de la tarea indica que respondió el panel. La vigencia de cada lectura figura por separado.

Ante un informe anterior o una descarga fallida, consultá los estados de cada fuente. El panel conserva las fechas originales. La migración 0004 incorpora límites de solicitudes y se aplica antes de activar el acceso. Las reglas de consumo y los pasos del cron nativo de Workers en OPERACION.md corresponden a la alternativa Wrangler.

## Cuentas y opiniones en producción

Elegí Ingresar → Crear cuenta. El servidor genera una clave exclusiva de 32 bytes aleatorios. Guardá el alias y la clave en un gestor de contraseñas. No hay correo de recuperación. Iniciar sesión reemplaza la sesión anterior. El vencimiento es de ocho horas. Mi cuenta permite cerrar la sesión o borrar la cuenta junto con sus opiniones y sesiones. La eliminación actúa sobre la base activa. Tras una restauración, invalidá las sesiones y reconciliá las bajas con las políticas de respaldo antes de reabrir.

La versión de Pages no admite contraseñas elegidas por usuarios ni importa identificadores de la instalación local. En D1 quedan un verificador SHA-256 de la clave aleatoria ligado al alias y resúmenes de sesiones, separados por propósito. La cookie __Host-rios usa Secure, HttpOnly, Path=/ y SameSite=Strict. La salida pública no lleva alias, claves ni decisiones individuales. El campo readOnly de /datos indica que esa respuesta es de consulta pública. /sesion es privada. Se rechazan orígenes distintos y formularios sin el encabezado de la aplicación. El origen de producción está fijado en src/community.mjs. Antes de cambiar de dominio hay que revisarlo. Los dominios de vista previa tienen bloqueada la parte comunitaria.

Las ventanas de uso en D1 admiten 4 altas por hora, 12 intentos de acceso o confirmación de borrado por minuto y 40 solicitudes de opinión por minuto por dirección de origen. Los navegadores de una misma red pueden compartir el límite. Los identificadores temporales de esos límites se derivan de la dirección y de la ventana con SHA-256. La aplicación no guarda la dirección en texto plano. La limpieza se hace por lotes al crear o ingresar. No registres cuerpos de solicitud, cookies ni cabeceras de autorización en las trazas.

Los votos son opiniones. La clave incluye estación, fecha y altura. Solo se admite la lectura convencional del día paraguayo, dentro de la vigencia de consulta y con sesión activa. Una corrección de altura genera otra lectura. Un cambio de opinión reemplaza la anterior y los disparadores D1 conservan ambos contadores. Las cuentas son seudónimas y no acreditan identidades únicas.
