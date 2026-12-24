# Link Labs · Apps

Cada carpeta es una app con su propia dirección. Lo que se sube a `main` se publica solo en unos minutos.

## Apps

| App | Para qué sirve | Abrir | Carpeta |
|---|---|---|---|
| **BordaLink** | App principal del taller: clientes, pedidos y producción | [abrir](https://bordalink.github.io/) | raíz (`index.html`) |
| **Link** | Asistente de voz: escucha, anota pedidos y, al confirmarlos, llena la hoja de cada giro (orden, comanda, cita…) | [abrir](https://bordalink.github.io/asistente/) | [`asistente/`](asistente) |
| **Orden de trabajo** | Órdenes, cobro, anticipos y factura | [abrir](https://bordalink.github.io/orden/) | [`orden/`](orden) |
| **BordaConnect** | Recibe diseños DST compartidos desde el celular | [abrir](https://bordalink.github.io/bordaconnect/) | [`bordaconnect/`](bordaconnect) |
| **Ponchado y bordado** | Vista realista del bordado | [abrir](https://bordalink.github.io/bordado/) | [`bordado/`](bordado) |
| **Ponchado automático** | Genera el ponchado a partir de una imagen | [abrir](https://bordalink.github.io/ponchado/) | [`ponchado/`](ponchado) |
| **Estudio de anuncios** | Fotos de prendas para publicidad | [abrir](https://bordalink.github.io/estudio/) | [`estudio/`](estudio) |
| **Calculadora** | Calculadora | [abrir](https://bordalink.github.io/calc/) | [`calc/`](calc) |
| **Bienes Raíces Mondragón** | Casas, crédito, recorridos y Link en vivo | [abrir](https://bordalink.github.io/mondragon/) | [`mondragon/`](mondragon) |

G&J Aviation tiene su propio repositorio: [gj-aviation](https://github.com/BordaLink/gj-aviation).

## Apps para Android

- [Link.apk](https://bordalink.github.io/asistente/Link.apk)
- [OrdenBordaLink.apk](https://bordalink.github.io/orden/OrdenBordaLink.apk)

## Conectar la app Link sin contraseña

En el navegador donde BordaLink ya está abierto: [sacar código](https://bordalink.github.io/asistente/codigo/).

## Servidor (`supabase/functions/`)

| Función | Qué hace |
|---|---|
| `link-ia` | Respuestas de Link y anotado de pedidos |
| `link-vivo` | Permiso temporal para la voz en vivo de Link |
| `link-codigo` | Código de un solo uso para conectar otro aparato |
| `link-cuenta` | Crea cuentas nuevas de Link con clave de invitación (con topes de uso propios) |
| `avisos` | Notificaciones con el celular bloqueado |
| `ia-imagen` | Mejora de imagen y efecto bordado |
| `facturar` | Emite la factura de una orden |
| `brm-link` | Link, fotos y acceso de Bienes Raíces Mondragón |

Subir una función aquí no la publica: se publica aparte, en Supabase.

## Reglas para no romper nada

- **No cambiar el nombre de las carpetas.** Los APK, los íconos instalados y los enlaces ya compartidos dependen de esas direcciones.
- `jarvis/` y `facturas/` solo mandan a la dirección nueva. Se quedan por los íconos viejos.
- **Este repositorio es público.** Nunca subir contraseñas, claves de Gemini ni la llave de firma de los APK (`.jks`).
