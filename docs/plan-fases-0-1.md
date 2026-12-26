# Plan de las fases 0 y 1

Estado: fase 0 superada (2026-12-26, también desde Cuba). Fase 1 implementada, pendiente de aprobación. `collaborator_access` se llama `member_access` porque ahora sirve a todos los roles.

## Punto de partida

- El proyecto todavía no tiene código.
- Hay Node 24, npm y git. Faltan Docker y Vercel CLI.
- Supabase: un proyecto gratuito dedicado y vacío en `us-west-2`. Las funciones de Vercel irán en la misma zona.
- Las pruebas de la fase 1 necesitan un segundo proyecto de Supabase o Docker.

## Fase 0: acceso desde Cuba

### Qué se construye

Un proyecto Next.js mínimo, desplegado en Vercel, con una sola página:

| Comprobación | Cómo | ¿Imprescindible? |
|---|---|---|
| El teléfono llega a Vercel | La página carga | Sí |
| El teléfono llega a nuestra API | El navegador llama a `/api/ping` | Sí |
| El servidor llega a Supabase | `/api/ping` consulta el health de Auth | Sí |
| El teléfono llega a Supabase | El navegador consulta el mismo health | No, es informativo |

La página muestra cada resultado en grande, con el tiempo de respuesta y la fecha, para enviar una captura por WhatsApp. No usa imágenes ni fuentes externas.

### La prueba

1. Sin VPN, con datos móviles.
2. Sin VPN, con wifi si tiene.
3. Repetir otro día a otra hora, porque una sola prueba no distingue un bloqueo de un corte.

**Criterio:** si las tres comprobaciones imprescindibles funcionan, seguimos. Si Vercel no abre, me detengo y propongo otro alojamiento, que habrá que probar igual antes de elegirlo.

No encontré información fiable que confirme ni descarte que Vercel o Supabase bloqueen Cuba. Tampoco revisé sus términos de servicio respecto a las sanciones de EE. UU.: la prueba responde si funciona hoy, no si está permitido.

## Fase 1: proyecto, migraciones, RLS y login

### Estructura

```
app/api/v1/          route handlers, solo HTTP
lib/schemas/         Zod y OpenAPI
lib/services/        lógica de negocio
lib/supabase/        cliente con el token del usuario
lib/server/pin/      único módulo que usa la clave secreta
lib/errors/          formato único de error
supabase/migrations/
tests/
```

Las variables de entorno se validan con Zod al arrancar.

### Base de datos

Se crean todas las tablas del documento. Las funciones de reservas y pedidos llegan en las fases 2 y 3.

Cambios que propongo sobre el esquema (necesitan tu aprobación):

| Cambio | Motivo |
|---|---|
| `members.removed_at` | Quitar a un familiar sin perder quién agregó o compró cada cosa |
| `items.idempotency_key`, única por miembro | Reintentos sin duplicados |
| `private.activation_attempts` | Limitar activaciones por IP; en Vercel la memoria no se comparte entre instancias |

### RLS

- RLS activado en todas las tablas, filtrando por la familia del miembro.
- **El colaborador no tiene permiso de lectura sobre `items`.** RLS filtra filas, no columnas: si puede leer la fila, puede leer `claimed_by` consultando Supabase directamente. Lee y agrega mediante funciones de Postgres que devuelven solo nombre, cantidad, unidad, urgente y estado.
- El colaborador no tiene acceso a pedidos, líneas, precios ni a otros miembros. Del catálogo ve solo lo necesario para los botones rápidos, sin `store_url`.
- Las columnas de estado y reserva de `items`, y las tablas de pedidos, solo se escriben mediante funciones, para que nadie se salte las reglas yendo directo a Supabase.
- `collaborator_access` está en el esquema `private`. Se accede por funciones que solo puede ejecutar el rol de la clave secreta.

### Cambio: todos entran con PIN

No hay login por correo para nadie. Sustituye esa parte del documento original.

- La web no habla nunca con Supabase: todo pasa por la API.
- Las rutas son `/api/v1/auth/{activate,login,refresh,logout}`, para todos los roles.
- El admin crea a cada familiar en **Familia** con nombre y rol, y le envía un código de activación. Desaparecen las invitaciones (`/invitations` y su tabla) y `POST /families`.
- La familia y el primer admin se crean con un script que se ejecuta desde tu computadora e imprime el código de activación. El mismo script sirve si el admin olvida el PIN o cambia de teléfono.
- Cambiar de rol ya no exige un correo real.
- La prueba de "invitación vencida o usada" queda cubierta por la del código de activación.
- No hace falta SMTP ni dominio.

Conviene que haya **dos admins**, para que uno pueda restablecer al otro.

### Acceso por PIN

**Crear** (`POST /members`): se crea un usuario de Auth con un correo interno falso (nunca se envía nada), su fila en `members` y un código de un solo uso de 16 caracteres que vence en 7 días. En la base queda solo el hash. El mensaje de WhatsApp lleva el código como texto y el enlace sin él.

**Activar** (`/activate`, código y PIN): el servidor consume el código de forma atómica, guarda el PIN con Argon2id, genera la credencial de dispositivo y guarda su hash.

**Entrar** (`/login`, dispositivo y PIN):

1. Una función de Postgres busca por el hash del dispositivo, bloquea la fila y **cuenta el intento antes de verificar el PIN**. Así los intentos simultáneos no superan el límite.
2. El servidor verifica Argon2id. Si acierta, pone el contador a cero.
3. Emite la sesión:

```ts
const { data } = await admin.auth.admin.generateLink({
  type: 'magiclink',
  email: internalEmail,
})
const { data: auth } = await publicClient.auth.verifyOtp({
  token_hash: data.properties.hashed_token,
  type: 'email',
})
// auth.session: access_token y refresh_token normales
```

`generateLink` genera el token sin enviar correo y `verifyOtp` lo canjea por una sesión normal, así que `auth.uid()` y RLS funcionan como con los demás. Las dos operaciones están documentadas; usarlas juntas para este fin es un diseño nuestro, y lo primero de la fase 1 será probarlo contra el proyecto real, incluido el dominio del correo interno.

**Renovar y salir** (`/refresh`, `/logout`): pasan por nuestra API. `/refresh` exige también la credencial de dispositivo. RLS comprueba además que el `session_id` del token siga existiendo, para que cerrar sesión tenga efecto inmediato.

**Restablecer** (`/reset`): se crea un usuario de Auth **nuevo**, se apunta `members.user_id` a él, se borra el anterior y se genera otro código. Los tokens viejos dejan de coincidir con ningún miembro al instante y el historial se conserva. Esto también anula cualquier contraseña o correo que alguien hubiera puesto a la cuenta usando un token robado. Quitar el acceso es lo mismo sin generar código.

**PIN obvios rechazados:** un solo dígito repetido, secuencias ascendentes o descendentes y patrones como `121212` o `123123`.

**Límites:** 5 fallos seguidos bloquean 15 minutos; 10 sin ningún acierto bloquean hasta que el admin restablezca. Activación: 10 intentos por IP cada hora.

**En el teléfono:** la credencial se guarda en el almacenamiento del navegador. El colaborador usa iPhone: Safari y la app instalada no comparten almacenamiento, así que hay que instalar primero y activar dentro de la app. Borrar los datos del navegador obliga a pedir un código nuevo.

### Pruebas de la fase 1

Se escriben antes que el código, con Vitest contra un Supabase real:

- Una familia no puede leer ni cambiar datos de otra.
- El colaborador, con su token y directo a Supabase, no lee `items`, pedidos ni precios.
- El PIN correcto no funciona en un teléfono no activado.
- Los bloqueos se aplican también con intentos simultáneos.
- Un código vencido o usado no funciona.
- Restablecer invalida PIN, dispositivo y sesiones.

Las demás pruebas obligatorias llegan con sus endpoints. Las pantallas de login se hacen en la fase 4; la fase 1 entrega la API y sus pruebas.

### Orden

1. Probar el mecanismo de sesión.
2. Base del proyecto: errores, entorno, OpenAPI.
3. Migraciones y RLS, con sus pruebas.
4. Acceso por PIN, script del primer admin y `GET /me`, con sus pruebas.
5. Revisión de seguridad y resumen para tu aprobación.
