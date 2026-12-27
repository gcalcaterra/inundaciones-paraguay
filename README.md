# Río Claro · Inundaciones en Paraguay

## Consultar la fecha de cada ciudad

En **Niveles**, pulsá **Actualizar niveles** encima del mapa o en la sección de ciudades. La fecha de lectura procede de la DMH. La hora del panel se expresa en Paraguay. Los puertos pueden tener días de publicación diferentes, por eso la ficha muestra la fecha de la estación seleccionada. Un nuevo intento nunca agrega una hora de medición a un parte que carece de hora.

La versión publicada de consulta usa una ventana compartida de hasta un minuto para evitar muchas descargas simultáneas. Si el intento falla, se muestra la indisponibilidad o la antigüedad de la lectura guardada. Los partes de puentes y barrios conservan su propia revisión manual.


[Panel de revisión en Windows](http://127.0.0.1:3000/) · [Publicación, respaldo, restauración y costos](OPERACION.md)

## Abrir la aplicación

En Windows o Linux, abrí una terminal en esta carpeta y ejecutá `node servidor.mjs`. Abrí **http://127.0.0.1:3000/** con esa dirección exacta. Si ya está abierto, recargá la página. Para finalizar un proceso iniciado en la terminal usá Ctrl+C.

No hace falta npm ni una clave de API. La aplicación usa módulos integrados de Node y archivos del proyecto. Para instalar en el futuro, elegí Node 24 LTS con los parches de seguridad vigentes. El modo de publicación requiere el módulo integrado `node:sqlite`. La revisión local también funciona en Node 16.20.2, ya fuera de soporte. [Versiones de Node](https://nodejs.org/en/about/previous-releases)

El mapa, las fichas y los reportes manuales se sirven desde este equipo. Para leer la DMH se necesita acceso HTTPS desde el servidor. Abrir un enlace de fuente lleva al sitio externo correspondiente.

## Qué se muestra

- **Niveles.** Tocá una gota o el nombre de una ciudad. La ficha indica fecha, nivel, máximo, consulta y fuentes. El punto identifica la ciudad. La tabla no identifica la coordenada exacta de la regla de medición. Los registros diarios, las gráficas y los botones para opinar están debajo del mapa.
- **Puentes.** Los siete cruces con punto documentado se pueden tocar. El selector incluye también nueve cruces sin posición respaldada. Infante Rivarola identifica una frontera terrestre. Los tres Jejuí se distinguen por tramo y ruta. Las restricciones se refieren al cruce, tipo de vehículo y sentido especificados en cada artículo.
- **Zonas.** Se pueden consultar siete zonas. Cinco tienen posición de referencia. San Antonio de Concepción y Los Pinos de Encarnación quedan en la lista hasta verificar sus coordenadas. El marcador de Nanawa corresponde a la pasarela. Los otros señalan una localidad o un barrio. La ficha indica el alcance concreto. Una evacuación preventiva no prueba una evacuación completada. El rojo señala agua reportada en un sector, el ámbar un operativo preventivo y el gris falta de información vigente. Ningún indicador prueba que un lugar sea seguro.
- **Navegación.** Se puede ampliar, arrastrar, volver a la vista nacional o abrir el área de Asunción. Al acercar, se puede desplazar con las flechas cuando el mapa tiene foco. Las líneas de los rótulos desplazados terminan en el punto geográfico de referencia. Los símbolos y los selectores permiten usar el mapa sin distinguir colores. No hay cálculo de rutas.

## Cómo comprobar las fuentes

1. Abrí la [tabla convencional de la DMH](https://www.meteorologia.gov.py/nivel-rio/indexconvencional.php). Compará localidad, fecha y cota. El horario de consulta es el de Paraguay. La fuente da día, sin hora de medición. El panel consulta cada diez minutos mientras está abierto y la respuesta se reutiliza hasta sesenta segundos. Un día anterior lleva su fecha. No es telemetría continua.
2. El máximo solo se toma de la sexta celda si el encabezado dice exactamente **Máximo Histórico - Fecha** y hay nivel y fecha válidos. Se conserva la fecha publicada incluso si se repite el valor. El gráfico de hasta 15 filas no se usa para calcularlo. La cobertura completa de la serie no consta en esa tabla.
3. La [automática de Alberdi](https://www.meteorologia.gov.py/nivel-rio/indexautomatica.php) queda separada. La DMH informa intervalos de diez minutos pero la tabla no indica la hora ni el huso. Se descartan fechas imposibles y posteriores al día de Paraguay. La aplicación no rellena lecturas ausentes ni aplica umbrales de emergencia a partir de los metros.
4. Los reportes de puentes y barrios son **manuales**. Abrí el enlace del punto para ver fecha y alcance. Se toman partes de hoy o ayer en Paraguay. Un parte vencido no acredita condiciones actuales. Si se necesita una decisión de evacuación o viaje, consultá avisos de las autoridades. Las opiniones de la comunidad solo se refieren a una lectura concreta.
5. Revisá [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) para los vectores generalizados de dominio público. En `geografia.js` se incluye un recorte de ne_10m_admin_0_countries y ne_10m_rivers_lake_centerlines en grados WGS84. El tramo que desemboca desde el norte en la confluencia con el Paraná se identifica como Paraguay. Son ejes de referencia, sin límites de inundación. Asunción, Concepción y Encarnación provienen de [Natural Earth, lugares poblados](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/). Alberdi usa [GeoNames](https://www.geonames.org/3439448/alberdi.html) bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Las demás fichas enlazan su referencia, entre ellas Mapcarta y Wikipedia. Se reconoce a [OpenStreetMap y sus colaboradores](https://www.openstreetmap.org/copyright). Antes de publicar, revisar atribuciones y permisos de uso de cada fuente, incluida la consulta automatizada de tablas.

## Pruebas

Con Node 24 ejecutá `node pruebas.mjs` en esta carpeta con el puerto local 32197 libre. No se consulta la DMH en estas pruebas. Solo se crean archivos temporales aislados. La prueba de los votos usa una tabla de ensayo sin identidades, más una comprobación aparte de que la base real rechaza una referencia sin cuenta. Las cuentas de revisión y la información del usuario quedan fuera de las pruebas. En Node antiguo solo se ejecuta la parte de hidrología.

Antes de cada versión comprobá también en el navegador los tres selectores del mapa, el zoom en Asunción, el historial, los filtros, las dos columnas de situación y los enlaces. Verificá las cuatro filas contra la DMH. Si se cambia el formato de la fuente, revisá `hidrologia.mjs` y los casos de `pruebas.mjs`.

## Mantener los reportes

La fecha de revisión actual es el 26/12/2026. Para actualizar, verificá comunicados oficiales, reaperturas, levantamientos de restricciones y alcance local. Guardá solo hechos concretos con fecha, enlace y responsable en `zonas.js` o `puentes.js`. Revisá la fecha de edición visible en el mapa y la lista. Mantené los índices de los cruces estables en `points` y revisá sus referencias al agregar o reordenar filas. Confirmá una coordenada antes de incluirla en `mapa.js` o `puentes.js`. Una lectura o un voto comunitario no modifica estos partes.


## Colaborar

Antes de enviar cambios leé [CONTRIBUIR.md](CONTRIBUIR.md). Para actualizar un reporte, incluí el enlace directo, la fecha de publicación, el tramo o sector afectado y el alcance preciso. Para contribuir al código, trabajá en una rama y abrí un pull request. Las pruebas de hidrología y seguridad están en `pruebas.mjs` y en `cloudflare/test/`.

No subas cuentas locales, cookies, credenciales, archivos de entorno, bases o respaldos. Para informar un problema de seguridad, contactá primero al responsable del proyecto por un medio privado.

[Operación en Linux](OPERACION.md) · [Consulta en Workers y D1](cloudflare/README.md)
