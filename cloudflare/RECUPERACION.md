# Respaldo y recuperación · Workers y D1

Esta carpeta no contiene copias, alias de personas ni credenciales. Los pasos de Cloudflare son un plan para la etapa autorizada. El ensayo local no crea recursos remotos.

## Qué se protege

Conservar la versión exacta del Worker, public/, las migraciones, los reportes manuales y una copia consistente de D1. Los registros en sources indican la última lectura aceptada y el último intento por tabla y puerto. readings identifica las lecturas de la comunidad. Las sesiones son revocables. Una recuperación de base puede recuperar también sesiones vencidas o eliminadas. La variante mantiene inactivos los accesos privados.

Separar quien administra publicación, quien puede leer copias y quien aprueba una restauración. Las copias, incluso vacías, quedan fuera del repositorio y la carpeta pública. No enviar exportaciones, contraseñas, hashes ni datos de usuarios al chat. Exigir cifrado antes del traslado externo y un registro de custodia con fecha UTC, versión de migración, huella de la copia, nombre lógico, recuentos por tabla, fecha de las lecturas más recientes y fecha de ensayo.

## Dos vías de recuperación

1. D1 Time Travel permite volver a un minuto de los últimos siete días en Free. Comprobar compatibilidad y obtener un marcador antes de migrar. Un marcador no prolonga la retención. Registrar el instante exacto UTC y distinguir entre hora de aceptación y fecha hidrométrica.
2. Planificar exportación SQL completa cifrada a una ubicación controlada por el titular, independiente del proveedor. El código no exporta automáticamente ni incluye tokens. Una exportación en curso bloquea otras consultas. Programar fuera de picos, evitar los minutos de actualización y preservar acceso a las fuentes en el HTML estático. Revisar cobertura, protección y costo del destino. Propuesta a aprobar: una diaria, siete diarias y cuatro semanales, prueba mensual. La copia diaria admite hasta 24 horas de pérdidas de cambios sin otra fuente. Definir el tiempo de recuperación que se acepta antes de abrir.

Después de autorización, con el destino comprobado y herramientas oficiales disponibles, un operador puede consultar un bookmark y realizar una exportación a un archivo nuevo en una carpeta privada fuera del código. Ejemplos, pendientes de ejecutar:

~~~sh
wrangler d1 time-travel info rios
wrangler d1 export rios --remote --output /DIRECTORIO_PRIVADO/fecha-version.sql
~~~

Registrar la huella antes del cifrado y comprobarla al recuperar. Cifrar con el procedimiento de la organización. Ensayar la descodificación. No almacenar la clave de cifrado junto al respaldo.

## Restauración ensayada localmente

Las pruebas de test/persistencia.test.mjs y test/operacion.test.mjs usan SQLite de Node contra directorios temporales y memoria. Comprueban reinicio, reconstrucción de esquema y datos de ensayo, integridad, conteos y comparación con el informe en origen. Una discrepancia de contadores falla. La lectura temporal no tiene identidades operativas. El ensayo usa un volcado generado por SQLite local, no el archivo emitido por la API D1.

Para una copia de confianza ya recuperada con formato de base SQLite, en una carpeta privada fuera de cloudflare/, se admite la siguiente comprobación de solo lectura:

~~~sh
node scripts/verificar.mjs /ruta/absoluta/fuera-del-proyecto/restaurada.sqlite
~~~

El verificador rechaza archivos privados dentro de la variante y rutas relativas. Controla integridad básica, referencias, disparadores de votos, coherencia del registro de lectura y totales calculados. Revisá por separado la versión de esquema, el manifiesto de filas y las fechas. El programa no necesita conectarse a una cuenta. No abre directamente un volcado .sql. No ejecutar SQL sin comprobar origen, huella y contenido. La verificación de totales sí recorre votos y corresponde a una copia aislada, fuera del tráfico de visitantes.

## Ensayo pendiente y procedimiento ante una pérdida

- Aislar el servicio y suspender cron y escrituras en una ventana autorizada. Preservar el estado actual, logs útiles sin información privada, versión del código y bookmark anterior al cambio. Señalar indisponibilidad y mantener visibles las fuentes oficiales. No permitir nuevos registros ni transferir las cuentas de Windows.
- Probar primero la importación a una base de ensayo nueva y vacía, sin otras tablas. Un volcado completo contiene esquema e índices. No mezclarlo con migraciones ya ejecutadas. Verificar el orden de tablas, claves y disparadores. Si los disparadores de votos ya están activos durante la carga, insertar votos después de importar totales puede contarlos dos veces. Restaurar con disparadores de conteo después de los registros o recomponer totales en la copia. Validar el resultado y el registro de migraciones antes de cambiar el destino.
- Si el incidente cabe en la ventana, seleccionar el instante de Time Travel anterior al daño en UTC y revisar el plan de reversión con el titular. La restauración remota modifica la base elegida. Hacerla solo después de autorización y de confirmar que se puede deshacer. Anotar los cambios de usuarios y lecturas que se perderían.
- Invalidar sesiones restauradas antes de permitir usuarios. Revisar cualquier cuenta revocada o borrada después de la copia. Comprobar PRAGMA foreign_key_check, disparadores, número de filas por tabla, vínculo de los conteos y variaciones de lectura entre versiones. No revelar nombres ni identificadores en informes públicos.
- En el entorno aislado comprobar /datos, /salud, fuentes, valores, fecha y máximo de las cuatro estaciones. Verificar que un reporte antiguo se muestre como vencido. Conservar la antigüedad original de cada lectura al restaurar. Una copia antigua no autoriza el tránsito ni acredita ausencia de agua.
- Reactivar únicamente después de confirmar el origen, el destino, los controles y la versión anterior a la que se puede regresar. Medir el tiempo real de recuperación y registrar las pérdidas. Si una comprobación falla, mantener la vista degradada, no habilitar escrituras y solicitar revisión.

Documentación oficial: [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [importación y exportación](https://developers.cloudflare.com/d1/best-practices/import-export-data/) y [límites D1](https://developers.cloudflare.com/d1/platform/limits/).
