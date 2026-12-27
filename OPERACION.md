# Operación de la primera versión pública

**Estado de revisión.** El proceso activo en Windows sirve solo HTTP sobre 127.0.0.1. Ningún ejemplo se aplicó al sistema. Las acciones de esta guía corresponden al momento en que se autoricen publicación y alojamiento. El ejemplo usa una máquina Linux con una instancia de Node, Caddy en esa misma máquina y disco persistente. No incluye rutas de viaje, un servicio de alertas ni alta disponibilidad.

## Decisiones pendientes antes de abrir al público

- Elegir proveedor y ubicación, dominio y titular, presupuesto mensual, almacenamiento cifrado y operador con acceso a las copias. Para este diseño hace falta un volumen local persistente, con permisos POSIX y bloqueo de archivos, en la misma máquina que Node. Evitar discos efímeros, NFS y despliegues de varias réplicas con bases independientes.
- Acordar con la DMH las condiciones de reutilización, el formato y la frecuencia. Se leen páginas HTML públicas mediante HTTPS. No hay contrato de disponibilidad. Verificar las condiciones de reproducción de cada medio, la atribución cartográfica y el uso de la información de puentes y barrios. Conservar enlaces directos y resúmenes propios.
- Designar responsable de revisar al menos a diario los partes de inundación, evacuación y tránsito. Definir contacto visible de corrección, reglas de retención de alias, votos y copias, atención de solicitudes de baja, responsable de seguridad y aviso de privacidad aplicable. Definir qué hacer ante abuso y ante un cambio de URL o columnas de la DMH. No se ofrece correo de recuperación, identificación de personas únicas ni moderación automática.
- La revisión local guarda datos en `.local/cuentas.json`. Producción arranca en una base independiente. No subir ni importar automáticamente identidades locales. Si se decide llevar datos reales, exigir autorización y un procedimiento de migración con control de recuentos y respaldo previo. Cada cambio de modalidad utiliza un almacén distinto.

## Dependencias y presupuesto orientativo

Para el servidor usá Linux soportado, Node 24 LTS actualizado con `node:sqlite`, ICU con la zona America/Asuncion, un proxy HTTPS como Caddy 2 actualizado, systemd si se usa la plantilla y almacenamiento persistente. El cliente necesita un navegador moderno. No se usa npm, servidor de teselas, registro de usuarios externo ni base de datos administrada. La aplicación necesita salida HTTPS a www.meteorologia.gov.py. El proxy necesita resolver DNS, renovar certificados y recibir solicitudes en 80/443. Mantener SSH limitado al acceso de administración y el puerto 3000 en loopback. Git se usa para versionar, no durante la ejecución.

Presupuesto de ejemplo en USD a fecha de revisión. Se debe reconfirmar la tarifa, los impuestos, la renovación y la región antes de pagar.

| Concepto | Ejemplo |
| --- | ---: |
| [GitHub Free](https://docs.github.com/en/get-started/learning-about-github/githubs-plans), repositorio privado, sin servicios pagos | 0 USD |
| [DigitalOcean Basic](https://www.digitalocean.com/pricing/droplets), una CPU, 1 GiB RAM y 25 GiB de disco local | 6 USD/mes |
| [Copias diarias del proveedor](https://www.digitalocean.com/pricing/backups), ejemplo del 30 % | 1,80 USD/mes |
| [Dominio .com](https://porkbun.com/products/domains/com), ejemplo inicial sin prima | desde 11,81 USD/año |
| [Certificado de Let's Encrypt](https://letsencrypt.org/) con el proxy | 0 USD |

El ejemplo suma **105,41 USD el primer año**, unos 8,78 USD/mes. Con un dominio disponible y sin copias del proveedor la referencia de cómputo es 6 USD/mes. Con 2 GiB de RAM (12 USD/mes), copias diarias y el mismo dominio son unos 16,58 USD/mes. Aparte quedan copias cifradas fuera del proveedor, excedentes, soporte, actualización de noticias y cualquier licencia que resulte necesaria. El tamaño final depende de la carga observada. Un volumen que desaparezca al destruir el servidor obliga a recuperar la copia externa.

## GitHub, después de la aprobación

1. Elegir responsable y visibilidad. Empezar con un repositorio vacío privado y autenticación en dos pasos. [Guía de GitHub](https://docs.github.com/es/authentication/securing-your-account-with-two-factor-authentication-2fa/accessing-github-with-two-factor-authentication). Elegir un acceso de mínimo privilegio para leer versiones en el servidor. GitHub Pages sirve contenido estático. Esta aplicación necesita ejecutar Node.
2. Revisar la raíz con `git rev-parse --show-toplevel`. Si hay un repositorio padre, detenerse y preparar una copia limpia solo con la lista de archivos aprobada. No agregar otros proyectos ni datos de pruebas. El archivo .gitignore excluye estado privado, copias y archivos de entorno. No protege datos ya rastreados. [Archivos ignorados](https://docs.github.com/es/get-started/git-basics/ignoring-files)
3. Cuando se autorice iniciar el repositorio, desde esa raíz aislada ejecutar:

```sh
git init -b main
git add .gitignore README.md OPERACION.md index.html estilo.css rio.svg geografia.js mapa.js puentes.js zonas.js app.js
git add servidor.mjs hidrologia.mjs cuentas.mjs almacen.mjs respaldo.mjs pruebas.mjs rios.service.example Caddyfile.example
git status --short --ignored
git diff --cached --stat
git diff --cached --check
git ls-files -- .local '*.json' '*.sqlite*' '*.env' '*.tmp' '*.key'
```

El último comando debe quedar vacío. Revisá los cambios, particularmente rutas personales, bases, alias, contraseñas, nombres de sesión, archivos de pruebas y copias. No uses `git add .`. Solo tras la revisión de lo preparado, hacé el primer commit y vinculá el repositorio elegido:

```sh
git commit -m "Mapa hidrológico y reportes comunitarios"
git remote add origin URL_PRIVADA_ELEGIDA
git push -u origin main
```

Registrar el identificador de la versión aprobada. Ninguno de estos comandos se ejecutó durante la preparación. El despliegue no requiere crear un flujo de GitHub Actions.

## Puesta en marcha futura en Linux

1. Elegí un entorno de ensayo, sin tráfico público ni datos reales. Confirmá `node --version`, `node -p "typeof require('node:sqlite').DatabaseSync"` (debe ser function) y la ruta con `command -v node`. Probá `node pruebas.mjs` con ese mismo binario. Si el ejecutable no está en /usr/bin/node, ajustá la plantilla. Node 16 no sirve para publicar.
2. Entregá solo la versión revisada, por ejemplo mediante un archivo de `git archive` del commit aprobado. Extraé el código en /opt/rios, propiedad de administración y sin permiso de escritura para la aplicación. No copies el directorio personal de Windows, archivos temporales ni las pruebas anteriores de usuarios.
3. La plantilla requiere una identidad de servicio sin inicio de sesión, llamada rios, y un directorio persistente /var/lib/rios de esa identidad con modo 0700. systemd puede preparar StateDirectory. Si se monta un volumen, verificá primero que esté montado y sea privado. Los datos nunca deben quedar dentro del código. Para un volumen dedicado agregá una dependencia de montaje y verificá su presencia antes de permitir el arranque. Si falta el volumen, la creación inicial de otra base vacía puede parecer una pérdida de cuentas.
4. Prepará /etc/rios.env con control de administración, permiso 0600. Ejemplo ilustrativo de una sola línea: `PUBLIC_ORIGIN=https://rios.tudominio.example`. Usá tu dominio real, en minúsculas, sin barra final ni ruta. La plantilla de servicio fija NODE_ENV=production, DATA_DIR=/var/lib/rios y PORT=3000. La configuración de ejemplo de Caddy usa un dominio inválido deliberadamente. Reemplazalo con el mismo dominio de PUBLIC_ORIGIN. Ninguna contraseña forma parte de estos archivos.
5. Revisá y validá antes de activar las plantillas del proyecto. Por ejemplo, como administrador en el servidor elegido:

```sh
systemd-analyze verify --man=no /opt/rios/rios.service.example:rios.service
caddy validate --config /opt/rios/Caddyfile.example --adapter caddyfile
```

6. Una vez autorizada la activación, incorporá la unidad revisada en /etc/systemd/system/rios.service. Incorporá el bloque Caddy en la configuración del proxy, preservando otros dominios. Apuntá el DNS al servidor y confirmá las direcciones A y AAAA que realmente contestan. Gestioná los permisos y firewall del proveedor durante el despliegue. Para un host de ensayo dedicado, revisá las acciones antes de ejecutarlas:

```sh
systemctl daemon-reload
systemctl enable --now rios
systemctl status rios --no-pager
systemctl reload caddy
curl -fsS https://DOMINIO_ELEGIDO/salud
curl -fsS https://DOMINIO_ELEGIDO/datos
```

El proxy debe preservar el Host público y sobrescribir X-Forwarded-Proto y X-Forwarded-For con información del cliente directo. Los encabezados de terceros no se aceptan como evidencia de TLS. Si se agrega un CDN, balanceador o proxy intermedio, revisar la cadena de confianza y las direcciones antes de habilitarlo. La aplicación acepta solicitudes en 127.0.0.1. Solo se expone el proxy con HTTPS. No se necesitan CORS abiertos.

## Persistencia, cuentas y seguridad

- Un proceso, un volumen y una base en /var/lib/rios/rios.sqlite. SQLite usa WAL, confirmación FULL, consultas parametrizadas, controles de referencias y un voto único por lectura y usuario. Una corrección de altura cambia la clave, compuesta por el código de estación, fecha y nivel. Cada botón reemplaza el voto previo de esa lectura. El historial de votos anteriores queda almacenado y asociado al alias. Solo se muestran los totales y la opción del propio usuario. El voto no modifica ninguna tabla de la DMH.
- La contraseña se procesa con scrypt (N=32768, r=8, p=3), sal aleatoria individual de 32 bytes y comparación de tiempo constante. La aplicación solicita entre 12 y 128 caracteres. Los identificadores de sesión se generan al autenticar y expiran a las 8 horas o al cerrar sesión. Los reinicios cierran las sesiones. La base conserva usuarios y votos. [Guía de almacenamiento de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- El modo público exige origen HTTPS exacto, cabecera del proxy y directorio absoluto separado. La cookie __Host-sesion usa Secure, HttpOnly, SameSite=Strict y Path=/. Se verifican el origen y el tipo JSON y se acotan el tamaño de las solicitudes y el ritmo de intentos. Los límites de sesiones e intentos están en la memoria del proceso. La cuenta no garantiza identidad personal ni impide crear varias identidades. Evaluar límites por red y abuso de altas antes de anunciar el sitio. [Gestión de sesiones de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- No registrar cabeceras de cookies, contraseñas, cuerpos de solicitudes ni direcciones en registros permanentes sin una finalidad y plazo acordados. Revisar registros del proxy y del proveedor. No incrustar claves ni datos de usuarios en Git o en el frontend. Usar disco cifrado y copias cifradas. SQLite no cifra por sí mismo estos archivos. La pérdida del disco o del volumen sin copias implica pérdida de datos.
- El código HTML de las fuentes se procesa para extraer únicamente campos definidos. Los informes manuales se escriben en archivos del proyecto que generan HTML. Editarlos solo mediante revisión de código, sin aceptar contenido libre de terceros. Preparar una revisión de seguridad independiente y un plan para vulnerabilidades, privacidad, permisos y recuperación antes de habilitar altas reales.

## Copias y restauración

Propuesta para acordar: copia diaria, siete diarias y cuatro semanales, prueba de recuperación mensual. Un respaldo por día admite hasta 24 horas de pérdida si falla el disco. Verificar el objetivo de recuperación y la antigüedad de la última copia. Las instantáneas de un proveedor ayudan, pero se debe guardar también una copia independiente fuera del servidor.

**Copia en caliente.** Con la identidad del servicio y un directorio privado de destino preexistente, ejecutar con Node 24. El nombre de destino debe ser nuevo y la carpeta debe estar fuera del código. El programa usa la API de copia de SQLite y comprueba integridad y referencias. El archivo de salida contiene información privada. Cifrarlo antes de transferirlo a la ubicación de respaldo y controlar el acceso y la retención.

```sh
cd /opt/rios
archivo="/var/backups/rios/rios-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
DATA_DIR=/var/lib/rios /usr/bin/node respaldo.mjs copiar "$archivo"
/usr/bin/node respaldo.mjs verificar "$archivo"
```

**Ensayo de restauración.** Recuperar una copia descifrada en una máquina aislada sin tráfico. Verificarla con el comando anterior. Con el servicio de prueba detenido, colocarla con el nombre rios.sqlite en un DATA_DIR vacío de la identidad del servicio (directorio 0700, archivo 0600). No combinar archivos WAL o SHM de distintas fechas. Ejecutar un arranque en producción de prueba, comparar cantidades por lectura y revisar controles de acceso. Antes de operar, hacer una prueba autorizada de ingreso y cambio de voto con datos de ensayo y comprobar que se conserva después del reinicio.

**Recuperación real.** Requiere autorización, detener escrituras, conservar por separado la base y sus archivos auxiliares actuales, preparar un directorio limpio y repetir el ensayo con la versión compatible. Verificar las cantidades y la hora de la copia antes de restablecer tráfico. Nunca reemplazar solo el archivo principal mientras el servicio está escribiendo. Para volver a una versión anterior, ejecutar primero el código previo compatible. Restaurar la base únicamente si hace falta, informando los cambios que se perderían.

## Verificación y vigilancia

- /salud comprueba acceso a la tabla de votos. Devuelve el número de ciudades leídas y la hora del último intento de /datos. Cero o una fecha nula después de iniciar requieren una consulta a /datos. Un 200 de salud no confirma que el organismo haya publicado información reciente.
- El sitio solo solicita lecturas cuando se lo consulta. Sin visitantes no hay recolección continua. Vigilar externamente HTTPS, espacio libre y errores del servicio. Consultar /datos cada 10 minutos como máximo para supervisar la fuente. Revisar si faltan ciudades, máximos o fechas, si el encabezado cambió, si las fechas quedan atrasadas o si las tablas de lecturas no responden. No registrar el contenido de /datos asociado a una sesión.
- Comprobar DNS, TLS, reloj local, límites del proxy y directorio de datos. La hora de la captura no reemplaza la fecha de la medición. La interfaz conserva los informes de puentes no vigentes como antecedentes fechados y vence los de zonas. El responsable debe revisar las fuentes aunque el servidor esté sano.
- En el ensayo comprobar que el acceso directo a 3000 desde otra máquina falle, que el proxy redirija HTTP a HTTPS y que no exponga /rios.sqlite, /.local, /cuentas.mjs ni archivos privados. Probar navegación, lecturas, máximos, autenticación y persistencia después de reiniciar. Confirmar rechazo de origen extraño, lectura cambiada y solicitudes excesivas. No promover a público sin una copia externa restaurada con éxito y un procedimiento de reversión.

## Resultado de la revisión local

Windows con Node 24 permitió probar el perfil con origen HTTPS simulado mediante cabeceras en loopback, SQLite en un directorio temporal, lectura tras reapertura, copia de la base vacía, validación y rechazo de una segunda copia al mismo destino. Para las pruebas de cambio de opinión se usó una tabla anónima sin cuentas. No se ejercitó un registro real de usuario en esta etapa. En Chrome se comprobaron los marcadores, los selectores, la caducidad, filtros, historial y acceso al formulario a 1280 y 360 píxeles.

AlmaLinux bajo WSL tiene Node 16.20.2. Se probaron el arranque local, los archivos y las consultas a la DMH. Hubo esperas agotadas para dos historiales en el último ensayo, con lecturas y máximos de las cuatro ciudades desde la tabla general. Las pruebas de hidrología funcionaron. La plantilla del servicio pasó systemd-analyze verify. Quedan pendientes ensayar el perfil SQLite con Node 24 LTS en Linux y el proxy con certificado real. No se activó systemd ni Caddy. No se creó ni se publicó ningún repositorio.

