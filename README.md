# Mi Bolsillo

Aplicación web para administrar ingresos, gastos y compras en cuotas en pesos chilenos. Los datos se guardan en el almacenamiento local del navegador.

## Uso

Abre `index.html` en un navegador moderno o sirve la carpeta con un servidor HTTP local. En Windows, por ejemplo, puedes ejecutar `python -m http.server 8000` y abrir http://localhost:8000.

Desde la barra inferior puedes registrar gastos, ingresos y abonos. Los abonos permiten pagos anticipados y parciales hasta el saldo pendiente. La fecha del abono puede ser hoy o una fecha anterior. Las cuotas automáticas vencidas se registran al abrir la aplicación y mientras permanece abierta.

Al crear un gasto, elige una forma de pago

- **Cuotas mensuales manuales** crean un calendario. Cada cuota se paga al registrar un abono. Puedes pagar una parte o anticipar varias cuotas.
- **Cuotas mensuales automáticas** registran los pagos vencidos en el historial y descuentan el saldo si activaste esa opción. Son registros internos de la app y no realizan transferencias bancarias.
- **Abonos libres** permiten pagar una deuda sin calendario de cuotas.

En ambos planes puedes indicar cuántas cuotas ya estaban pagadas al registrar la compra. La fecha indicada corresponde a la próxima cuota pendiente cuando ya hay cuotas pagadas.

Puedes cambiar un plan entre manual y automático desde **Editar**. Al activar el modo automático, la app solicita confirmación porque también puede registrar cuotas vencidas de meses anteriores.

Al abrir la app aparece un aviso si hay cuotas manuales pendientes cuya fecha ya llegó. Incluye atrasos de meses anteriores, pagos parciales y acceso para registrar un abono. El aviso queda disponible en el resumen hasta completar esas cuotas.

En **Respaldo** puedes exportar o importar un archivo JSON. Los datos pertenecen al navegador y al origen desde el que abres la aplicación. Exporta un respaldo antes de cambiar de dispositivo, navegador u origen.

## Pruebas

Con Node.js 18 o posterior, ejecuta:

```sh
node --test tests/bolsillo.test.cjs
```

Las pruebas verifican abonos, cuotas manuales y automáticas, fechas, respaldos y recuperación del almacenamiento. No se requieren dependencias externas.
