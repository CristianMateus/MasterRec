# Regalos de TikTok en Broadcast · M10

La conexión directa entrega por NDJSON un paquete `{ gift, receivedAt }` por regalo aceptado.
`receivedAt` es la hora local de recepción en milisegundos Unix. En el navegador,
`web/tiktok-chat.mjs` llama a `receiveGift(gift)` una vez, antes del dibujo.
M11 y M14 deben consumir ese evento aunque la cola de alertas esté llena o la voz esté apagada.
Las pruebas privadas de la interfaz quedan fuera de este flujo.

## Contrato de gift

| Campo | Significado |
| --- | --- |
| `type`, `room` | Plataforma `tiktok` y sala del directo. La sala se conserva al reconectar al mismo directo. |
| `eventId` | Clave opaca de grupo o mensaje con ámbito de sala. Es `null` sin identidad estable. |
| `id`, `groupId`, `senderId` | Identificadores opcionales de mensaje, grupo y usuario, como cadenas. |
| `name`, `photo` | Nombre visible y foto opcional para las alertas. |
| `giftId`, `giftName` | Identificador de regalo como cadena y nombre de presentación, con «Regalo» como respaldo. |
| `streak`, `count` | Indica una racha cerrada y la cantidad final de unidades de `repeatCount`. Sin cantidad se entrega `null` y se muestra ×?. |
| `diamondCount` | Dato positivo de `gift.diamondCount` o `null`. No se interpreta como saldo, precio ni ingreso. |
| `unitCoins`, `coinSource` | Precio unitario en monedas y referencia pública de su procedencia. Ambos son `null` sin verificación. |
| `totalCoins` | Producto de `unitCoins` por `count`, o `null` si falta un factor o se supera el entero seguro de JavaScript. |

**Catálogo de sala.** Al conectar o reconectar, el servidor llama a `fetchAvailableGifts(room)`
de `tiktok-live-connector@2.6.0` en paralelo al chat. La sección «Retrieve Available Gifts»
del README del conector identifica `diamond_count` de `gift/list/` como coste unitario.
Se cruza el ID con el catálogo de esa conexión. Se descartan precios contradictorios,
no positivos o inseguros. El campo del mensaje de regalo no fija el precio ni representa ingresos.

El paquete `{ catalog }` indica cuántos precios están disponibles. Si la consulta falla
o devuelve una lista vacía, se reintenta cada 30 s. Un ID desconocido también solicita
una actualización limitada a una cada 30 s. Se guardan en memoria hasta 4096 eventos
pendientes de la sala con ID estable y cantidad conocida. Si llega el precio, `{ credit }`
actualiza exclusivamente el frasco sin repetir la alerta ni el agradecimiento. Cambiar
de sala o cerrar el servidor descarta pendientes. Las pruebas usan catálogos sintéticos.

## Consumo y límites

- Para Coin Jar, sumar una vez únicamente `totalCoins` conocido. Para transformaciones,
  comparar el umbral con la unidad elegida. Si falta el valor, indicar «no disponible»
  y omitir la operación. Nunca multiplicar el total otra vez ni repetir por salida.
- El tipo 1 o la marca `gift.combo` requieren cierre `repeatEnd`. Se ignoran avances
  acumulativos y no se suman `comboCount` ni `groupCount`. Sin cierre no se acredita una racha.
- `acceptGift` conserva hasta 4096 claves en memoria entre reconexiones automáticas y
  manuales. Comprueba el mensaje y, en rachas, el grupo por remitente y regalo.
  Sin identificadores estables usa sala, remitente, regalo y cantidad durante cinco
  segundos. Puede fusionar coincidencias o dejar pasar repeticiones tardías. Reiniciar
  el servidor o expulsar claves elimina esa protección. No hay saldo persistente en M10.

## Rosas en Potaje Plaza

Potaje Plaza usa el ID [5655 de Rosa](https://czatboxtt.com/en/prezenty-tiktok/5655-rose/).
Requiere una racha cerrada, identidad estable del evento e
ID numérico del remitente en la sala activa. Si los datos del remitente o de la sala
se contradicen, el evento lleva `attributionAmbiguous` y la plaza omite el ramo.
El ramo dura 6,5 segundos y la plaza solo admite a un remitente nuevo si queda una
plaza libre. Las alertas, el agradecimiento y Coin Jar conservan sus reglas.

## Verificación desde la raíz

Con Node 24, ejecutar `node --test "apps/broadcast/tests/*.test.mjs"` y
`node apps/broadcast/tests/gifts-browser.mjs` (Edge y Playwright).
Se usan eventos sintéticos y perfil temporal. Se comprueban las alertas, voz simulada,
ráfagas, ambas orientaciones y vertical retenida. No se validan precios reales,
recepción en un LIVE público ni dispositivos físicos.
