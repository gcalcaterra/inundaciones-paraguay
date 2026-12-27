# Cómo colaborar con Río Claro

Gracias por colaborar. El mapa sirve para consultar reportes. Ante una emergencia, contactá a las autoridades. Un issue en GitHub puede demorar en revisarse.

## Corregir un nivel, puente o zona

Podés abrir una incidencia desde **Issues** sin tener que editar el código. Incluí lo siguiente:

- Ciudad, barrio, estación o tramo exacto. Si se repite el nombre del río, agregá ruta y localidades de ambos extremos.
- Enlace público directo al reporte, autor institucional o medio y fecha de publicación. Si existe hora, indicá el huso que publica la fuente.
- Qué se verificó, qué falta confirmar y qué debería cambiar en el panel. Para un cierre o reapertura indicá el sentido, tipo de vehículos y horario afectados.
- Para una posición nueva, adjuntá la referencia geográfica pública y su atribución. Usá puntos de referencia verificables y mantené «Sin información» cuando falte evidencia vigente.

Evitá datos de personas afectadas, direcciones particulares, listas de evacuados y capturas que muestren cuentas o credenciales. Un aviso preventivo y una evacuación realizada se documentan por separado.

## Enviar código

1. Hacé un fork, clonalo y abrí una rama corta para el cambio.
2. Ejecutá `node servidor.mjs` desde la raíz con Node 24 y abrí http://127.0.0.1:3000/.
3. Repetí `node pruebas.mjs`. Para la variante de consulta, desde `cloudflare/` ejecutá `node scripts/publicos.mjs` y `node --test test/*.test.mjs`. Si tu consola no expande el asterisco, usá la lista explícita del README de esa carpeta.
4. Para cambios en el mapa o los reportes, contrastá la vista del servidor de revisión y la copia en `cloudflare/public/`. La interfaz pública bloquea las cuentas y la escritura de opiniones. Conservá el control de caducidad y revisá el diseño con una pantalla angosta.
5. Revisá los archivos individuales preparados para Git. Nunca incluyas datos de producción, archivos de estado local, claves, credenciales, directorios de alojamiento ni copias SQL de personas.
6. Abrí un pull request a `main` y explicá el problema, la fuente, lo que cambió, las pruebas y cualquier limitación. Para permisos, licencias del proyecto o datos sensibles, consultá al responsable antes de incluir material de terceros.
