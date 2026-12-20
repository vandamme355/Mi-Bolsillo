# Mi Bolsillo

Aplicación web para administrar ingresos, gastos y compras en cuotas en pesos chilenos. Los datos se guardan en el almacenamiento local del navegador.

## Uso

Abre `index.html` en un navegador moderno o sirve la carpeta con un servidor HTTP local. En Windows, por ejemplo, puedes ejecutar `python -m http.server 8000` y abrir http://localhost:8000.

Desde la barra inferior puedes registrar gastos, ingresos y abonos. Los abonos permiten pagos anticipados y parciales hasta el saldo pendiente. La fecha del abono puede ser hoy o una fecha anterior. Las cuotas automáticas vencidas se registran al abrir la aplicación y mientras permanece abierta.

El botón **Actualizar**, debajo de la versión, vuelve a cargar la app desde el sitio. Requiere conexión y conserva los registros del navegador.

En el resumen, **Ocultar compras en cuotas** contrae el apartado completo. El botón **Mostrar compras en cuotas** lo recupera. La preferencia se guarda en el dispositivo y los avisos y pagos siguen funcionando.

Al crear un gasto, elige una forma de pago

- **Cuotas mensuales manuales** crean un calendario. Cada cuota se paga al registrar un abono. Puedes pagar una parte o anticipar varias cuotas.
- **Cuotas mensuales automáticas** registran los pagos vencidos en el historial y descuentan el saldo si activaste esa opción. Son registros internos de la app y no realizan transferencias bancarias.
- **Abonos libres** permiten pagar una deuda sin calendario de cuotas.

En abonos libres, **Monto ya pagado** registra lo cancelado antes de ingresar la deuda. Se resta del monto total para calcular lo pendiente y no vuelve a descontarse del saldo mensual.

En ambos planes puedes indicar cuántas cuotas ya estaban pagadas al registrar la compra. La fecha indicada corresponde a la próxima cuota pendiente cuando ya hay cuotas pagadas.

Puedes cambiar un plan entre manual y automático desde **Editar**. Al activar el modo automático, la app solicita confirmación porque también puede registrar cuotas vencidas de meses anteriores.

Al abrir la app aparece un aviso si hay cuotas manuales pendientes cuya fecha ya llegó. Incluye atrasos de meses anteriores, pagos parciales y acceso para registrar un abono. El aviso queda disponible en el resumen hasta completar esas cuotas.

El aviso ofrece **Pagar** para la primera cuota pendiente de cada plan cuando el saldo disponible del mes actual alcanza. Al confirmar se registra el abono y se descuenta del saldo. Los ingresos futuros quedan fuera del saldo disponible de hoy. El botón registra el pago en la app y no realiza transferencias bancarias.

En **Compras en cuotas**, **Pagar cuota** registra la próxima cuota pendiente, previa confirmación y comprobación del saldo. Puedes eliminar un gasto desde **Editar → Eliminar gasto**.

En **Respaldo** puedes exportar o importar un archivo JSON. Los datos pertenecen al navegador y al origen desde el que abres la aplicación. Exporta un respaldo antes de cambiar de dispositivo, navegador u origen.

## Conservar los registros al quitar el icono

El sistema operativo puede borrar el almacenamiento de una app web al eliminarla. En iPhone, la app de inicio tiene almacenamiento separado de Safari. Para conservar los registros, abre **Respaldo → Guardar copia en Archivos / compartir** y guarda el JSON en una carpeta externa. Después de reinstalar, usa **Importar respaldo** para recuperar los datos.

En navegadores compatibles puedes usar **Vincular archivo automático**. La app actualizará el archivo elegido al guardar cambios mientras tenga permiso. Si el navegador olvida el permiso o el vínculo, vuelve a autorizarlo o importa el archivo manualmente. El respaldo externo permanece en la ubicación que elegiste. En iPhone normalmente tendrás que guardar una nueva copia manualmente después de cambios importantes.

La app solicita almacenamiento persistente cuando abres Respaldo, si el navegador lo admite. Esa solicitud no garantiza conservar datos al desinstalar o borrar datos del sitio. No hay sincronización automática entre dispositivos.

## Pruebas

Con Node.js 18 o posterior, ejecuta:

```sh
node --test tests/*.test.cjs
```

Las pruebas verifican abonos, cuotas manuales y automáticas, fechas, respaldos y recuperación del almacenamiento. No se requieren dependencias externas.
