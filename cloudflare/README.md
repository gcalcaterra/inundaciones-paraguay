# Ríos de Paraguay · Piloto independiente para Workers + D1 Free

**Variante de consulta.** La configuración de Wrangler de esta carpeta es una plantilla. Requiere definir DB y el dominio antes de usarla. Las cuentas y la escritura de votos están bloqueadas. El botón «Actualizar niveles» consulta las fuentes oficiales con una espera compartida de un minuto entre intentos. El servidor de revisión de la raíz se ejecuta de manera independiente.

- [Guía de operación, límites y validación de seguridad](OPERACION.md)
- [Respaldo y recuperación](RECUPERACION.md)

## Cómo probar con lo disponible

Usar la terminal en esta carpeta, con la versión actualizada de Node 24 y el SQLite incluido en Node. No hace falta instalar módulos, crear una cuenta ni tener acceso a la red.

~~~sh
node scripts/publicos.mjs
node --test test/fuentes.test.mjs test/persistencia.test.mjs test/privacidad.test.mjs test/operacion.test.mjs test/resiliencia.test.mjs
node test/medir.mjs
~~~

Las pruebas usan documentos hidrométricos sintéticos de fecha fija en test/soporte.mjs, llamadas simuladas y un adaptador de la interfaz de D1 sobre SQLite local. Los valores de ensayo no se incluyen en los archivos públicos, las migraciones ni la base local de revisión. La única escritura fuera de esta carpeta durante el ensayo de recuperación ocurre en un directorio temporal exclusivo del sistema que se limpia al finalizar. Las pruebas no requieren acceso a los datos del proyecto padre.

La prueba opcional de navegador está en test/interfaz.mjs. Se ejecutó con Chrome y la herramienta de automatización ya disponibles en el entorno. Si el entorno ya resuelve Playwright, se puede repetir así:

~~~sh
node --input-type=module -e "import {chromium} from 'playwright'; import {checkBrowser} from './test/interfaz.mjs'; await checkBrowser(chromium)"
~~~

El navegador de ensayo intercepta todas las solicitudes y usa documentos simulados. Las fechas sirven para comprobar caducidad. No usar sus capturas o sus niveles para tomar decisiones. No se incluye el navegador en la aplicación. Los ensayos de CPU local miden tiempo de pared de Node, no tiempo de CPU facturado por Cloudflare.

## Qué hay en cada carpeta

| Ruta | Alcance |
| --- | --- |
| public/ | Interfaz, cartografía, trazados, reportes manuales y reglas de cabeceras. Única carpeta que puede servir archivos. |
| src/worker.mjs | GET /datos, GET /salud, cierre de las operaciones privadas y evento programado. |
| src/dmh.mjs | Fuentes fijas, red, límites, calendario y análisis de las tablas. |
| src/estado.mjs | Una instantánea por estación y origen, filtrado, antigüedad, clave y consulta pública indexada. |
| migrations/0001_lecturas.sql | Estado de consultas y lecturas con totales por lectura. |
| migrations/0002_comunidad.sql | Esquema reservado de usuarios, sesiones, votos, restricciones y disparadores de conteo. |
| src/votos.mjs | Sentencia privada preparada para la futura revisión. Ningún manejador de red la importa. |
| scripts/ | Inventario de archivos estáticos y verificación de una copia SQLite restaurada. |
| test/ | Ensayos únicamente locales. |
| wrangler.example.jsonc | Configuración de ejemplo. Solo existe este modelo, sin rutas, cuenta, identificador válido o secreto. |

La carpeta pública contiene el título y el mapa de la revisión anterior. Tiene 4 ciudades, 7 cruces con puntos y 16 en la lista, 5 zonas con puntos y 7 en la lista. Mantiene el detalle de fuentes, registros recientes, máximos y la lectura automática de Alberdi por separado. Las posiciones urbanas no identifican una escala exacta. Los informes locales describen solo el sector citado. El trazado del río no delimita una inundación.

Puentes y zonas siguen bajo revisión humana. La fecha de la última revisión está en la interfaz. Verificá que una restricción continúe y si hubo nuevas disposiciones, antes de editar los archivos de esta variante. Los colores se calculan con el día de Paraguay que devuelve el servidor y caducan al superar el día anterior. No se asigna una zona segura por falta de información. Una lectura hidrométrica, un cierre, una inundación y un operativo de traslado son hechos diferentes. Las opiniones de la comunidad no acreditan ninguno de esos estados.

## Resultado local y límites de la prueba

Los ensayos verifican el código del Worker mediante llamadas a fetch con Request y Response en Node y eventos de reloj simulado. El adaptador usa la implementación local de SQLite, traduce prepare/bind/all/run/batch y aplica las migraciones en orden. El navegador usa las cabeceras de seguridad estáticas y respuestas simuladas para probar las caídas.

Se comprobó que cambiar un voto modifica el total correcto, que las correcciones de altura identifican otra lectura, que una falla revierte el voto y que el plan de lectura usa el índice de la lectura. Se bloquean intentos de iniciar, cerrar o consultar sesiones y votar por HTTP, incluso con cookies. El ensayo de votos usa una vista anónima transitoria y referencias de prueba imposibles de usar para iniciar sesión. La prueba de integridad referencial se ejecuta aparte con la clave foránea activada. No se crean usuarios ni contraseñas.

En el navegador se probaron los selectores, cada punto, el historial y las ampliaciones en escritorio y móvil. También se comprobó la respuesta frente a cuota simulada, desconexión, caché antigua, caducidad de la vista y recuperación. No se llamó a la DMH desde esas pruebas. Un cambio de HTML, codificación, zona horaria o disponibilidad en producción requiere verificación contra las tablas de la institución.

**Limitación del piloto.** No acepta contraseñas, no emite sesiones y no recibe votos. D1 comienza sin datos comunitarios. Un cero en ambos conteos corresponde a una lectura con registro y sin opiniones acumuladas. Una ausencia de registro no equivale a cero. No se importa el contenido de cuentas locales para publicar. El siguiente paso es revisar el piloto y decidir si se autoriza una prueba real. No se presupone contratación.
