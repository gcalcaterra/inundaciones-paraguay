# Inundaciones en Paraguay



## Consultas

Aplicación de consulta hidrológica en español. El mapa distingue los niveles de agua, los reportes de puentes y los de inundación y evacuación. Las fechas de medición corresponden a la fuente. El horario de consulta indica cuándo el panel revisó la información. Usá **Actualizar niveles** para pedir una nueva consulta. La DMH puede seguir mostrando la misma fecha de lectura.

- [Lecturas convencionales y máximos históricos de la DMH](https://www.meteorologia.gov.py/nivel-rio/indexconvencional.php)
- [Estaciones automáticas de la DMH](https://www.meteorologia.gov.py/nivel-rio/indexautomatica.php)

Los medidores tienen escalas propias. Si un reporte está vencido o no se confirmó, su ausencia no indica que el lugar sea seguro. Para emergencias, consultá los avisos de las autoridades.

## Ejecutar localmente

Con Node 24 LTS actualizado, en la raíz del proyecto:

```sh
node servidor.mjs
```

Abrí http://127.0.0.1:3000/. Los datos de cuenta de revisión quedan en una carpeta privada de este equipo. La variante para Cloudflare está en `cloudflare/` y mantiene cuentas y votos bloqueados.

## Colaborar

Antes de enviar cambios leé [CONTRIBUIR.md](CONTRIBUIR.md). Para actualizar un reporte, incluí el enlace directo, la fecha de publicación, el tramo o sector afectado y el alcance preciso. Para contribuir al código, trabajá en una rama y abrí un pull request. Las pruebas de hidrología y seguridad están en `pruebas.mjs` y en `cloudflare/test/`.

No subas cuentas locales, cookies, credenciales, archivos de entorno, bases o respaldos. Para informar un problema de seguridad, contactá primero al responsable del proyecto por un medio privado.

[Uso y fuentes](GUIA.md) · [Operación en Linux](OPERACION.md) · [Consulta en Workers y D1](cloudflare/README.md)
