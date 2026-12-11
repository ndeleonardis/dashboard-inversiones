# Levantar una copia de LemonHouse

Cada grupo usa su propia copia de LemonHouse. Una copia tiene su propio proyecto de Supabase, con la base y el login, su propio cliente de Google y su propio sitio. Esta guía arma una copia desde cero, hasta que la primera persona entra.

El repositorio no trae datos de nadie. Las personas, las cuentas y las categorías nuevas se cargan después, desde la app.

En esta guía, el sitio es `https://lemonhouse.example.com` y el ref del proyecto de Supabase es `TU-PROYECTO`. Cambialos por los tuyos en cada paso.

## Qué hace falta

- Node.js 22.12 o más nuevo, y git.
- Una cuenta de Supabase. El plan Free alcanza.
- Una cuenta de Google, para crear el cliente de login en Google Cloud.
- Un servidor con Nginx, un subdominio que apunte a él y acceso por SSH con una clave.

## 1. Bajar el código

```
git clone <dirección del repositorio>
cd dashboard-inversiones
npm install
```

## 2. Crear el proyecto de Supabase

1. En [supabase.com](https://supabase.com), creá un proyecto nuevo. Elegí la región más cercana (para Argentina, São Paulo).
2. Elegí una contraseña para la base y guardala. La vas a necesitar en el paso 3.
   - En Security, dejá tildados "Enable Data API" y "Automatically expose new tables", y destildado "Enable automatic RLS". La app usa la Data API. Los permisos y el RLS de cada tabla los ponen las migraciones, y los tests los prueban con estas opciones.
3. Anotá tres datos del proyecto:
   - **El ref.** Es lo que va después de `/project/` en la dirección del panel.
   - **La URL.** Es `https://TU-PROYECTO.supabase.co`.
   - **La key publicable.** Está en Project Settings, API Keys, y empieza con `sb_publishable_`. La secreta (`sb_secret_`) no se usa nunca.
4. Creá un token personal para la CLI de Supabase, en Account, Access Tokens. Se ve una sola vez, así que copialo directo al archivo del paso 3.

## 3. Completar `.env.production`

Copiá `.env.example` con el nombre `.env.production` y completá cada variable.

| Variable | Qué va |
|---|---|
| `VITE_SUPABASE_URL` | La URL del proyecto |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | La key publicable |
| `SUPABASE_PROJECT_ID` | El ref del proyecto |
| `SUPABASE_DB_PASSWORD` | La contraseña de la base |
| `SUPABASE_ACCESS_TOKEN` | El token personal de la CLI |
| `PUBLICAR_DESTINO` | El servidor y la carpeta del sitio, como `usuario@servidor:/var/www/lemonhouse`. Si entrás con un alias de SSH (paso 8), `alias:/var/www/lemonhouse` |
| `VITE_MODULO_PESAJE` | Opcional. `si` prende Pesaje (mirá "Prender Pesaje" más abajo). Vacía, Pesaje no aparece |

`.env.production` no se versiona, porque `.gitignore` lo deja afuera. No lo compartas ni lo pegues en ningún chat.

## 4. Subir la base

```
npm run db:subir:produccion -- --dry-run
npm run db:subir:produccion
```

El primero muestra qué va a subir, sin tocar nada. El segundo crea las tablas, las reglas y las categorías de gastos e ingresos.

Al proyecto real van solo las migraciones. Los datos de ejemplo del repositorio van solo al proyecto de desarrollo.

## 5. Login con Google

### En Google Cloud

1. En [console.cloud.google.com](https://console.cloud.google.com), creá un proyecto. Si ya tenés otro para desarrollar, ponele un nombre que los distinga, como "LemonHouse PRD". El nombre lo ves solo vos y se cambia en IAM & Admin, Settings. Para saber en cuál proyecto estás, fijate el ID en la dirección, después de `project=`.
2. Entrá a Google Auth Platform y apretá "Get started". El asistente pide el nombre de la app (LemonHouse), tu email de asistencia, el público y un email de contacto. El público es External, porque con una cuenta de Gmail no existe Internal.
3. Completá cada sección del menú de la izquierda. Cada una se guarda con Save.
   - **Branding.** Dejá el logo vacío, porque con logo Google exige verificar la app antes de publicarla. Página principal `https://lemonhouse.example.com` y política de privacidad `https://lemonhouse.example.com/privacidad`. En los dominios autorizados, el dominio de tu sitio sin el subdominio (`example.com`) y el de Supabase (`TU-PROYECTO.supabase.co`).
   - **Data Access.** En "Add or remove scopes", tildá `openid`, `.../auth/userinfo.email` y `.../auth/userinfo.profile`. No hace falta ninguno más. Update cierra el panel pero no guarda, así que después apretá Save abajo de la página. Los tres tienen que quedar en "Your non-sensitive scopes".
   - **Audience.** Queda en "Testing" y External. En Test users, cargá la cuenta de Google de cada persona del grupo. Google dice que en "Testing" solo entran esas cuentas, pero con los permisos básicos que pide LemonHouse no siempre lo aplica. Quién entra lo decide la invitación de los pasos 6 y 7, no esta lista (en el paso 10 está el porqué).
   - **Clients.** Creá un cliente de tipo "Web application". En los orígenes autorizados de JavaScript va `https://lemonhouse.example.com`, sin barra al final. En los URIs de redireccionamiento autorizados va `https://TU-PROYECTO.supabase.co/auth/v1/callback`.
4. Antes de apretar Create en Clients, abrí Supabase en otra pestaña, en el lugar del paso siguiente. Google muestra el secreto del cliente **una sola vez**. Copialo con el botón de copiar y pegalo directo en Supabase, sin descargar el archivo. El ID del cliente queda siempre a la vista.
   - **Si el secreto se pierde**, en la pantalla del cliente apretá "Add secret" y usá el nuevo. Después deshabilitá el viejo con Disable y borralo.

### En Supabase

1. En Authentication, Sign In / Providers, entrá a Google, prendé "Enable Sign in with Google" y pegá el ID y el secreto del cliente. "Callback URL (for OAuth)" tiene que ser igual al URI de redireccionamiento del cliente de Google.
   - **Ojo con el autocompletado del navegador.** Si guardaste una contraseña para supabase.com, el navegador puede llenar Client IDs con el usuario y el secreto con esa contraseña. Antes de guardar, revisá el ID y, con Reveal, que el secreto empiece con `GOCSPX-`. Si el navegador ofrece guardar la contraseña, elegí "Nunca".
2. En la lista de proveedores, entrá a Email y apagá "Enable Email provider". En LemonHouse se entra solo con Google.
3. Arriba, en User Signups, dejá prendido "Allow new users to sign up". Quién entra lo decide el hook del paso 6, no esta opción.
4. En Authentication, URL Configuration, poné `https://lemonhouse.example.com` como Site URL y sumalo a las Redirect URLs, sin barra al final. Que no quede `localhost` en ninguno de los dos.

## 6. Activar el hook de invitación

En Authentication, Hooks, agregá el hook "Before User Created". Elegí el tipo Postgres, el esquema `public` y la función `antes_de_crear_usuario`.

El hook deja crear el usuario solo si su email está invitado. Sin el hook, cualquiera con una cuenta de Google podría crear su usuario. No vería ningún dato, porque la base exige estar invitado, pero su usuario quedaría creado.

## 7. Invitar a las personas

La invitación es el email de una persona. Desde la app no se puede escribir, a propósito: lo carga solo quien administra la copia, desde el panel de Supabase.

- **Para invitar a alguien.** En Table Editor, tabla `persona`, cargá una fila con su nombre y el email de su cuenta de Google. Si la persona ya existe porque se creó desde la app, editá su fila y completá el email. Las mayúsculas no importan.
- **La primera persona.** Antes de entrar por primera vez, tiene que haber al menos una persona invitada: la tuya.
- **Para sacarle el acceso a alguien.** Primero borrá el email de su persona y dejá la celda vacía. Desde ese momento la base no le muestra nada, y la app la saca la próxima vez que la abre. Después borrá su usuario en Authentication, Users. La persona sigue en la base con sus cuentas y movimientos, y solo pierde el acceso.

## 8. Preparar el servidor

Estos comandos son para un servidor Debian o Ubuntu. Salvo el alias, se corren en el servidor, después de entrar con `ssh servidor`. Antes de pegar cada uno, fijate que el prompt sea el del servidor y no el de tu computadora.

1. **El acceso por SSH.** `npm run publicar` llama a `scp` y `ssh` sin opciones, así que no sabe qué clave usar. Si entrás al servidor con `ssh -i <clave> usuario@servidor`, armá un alias en `~/.ssh/config` (en Windows, `C:\Users\<tu usuario>\.ssh\config`):

   ```
   Host servidor
       HostName <IP del servidor>
       User <usuario>
       IdentityFile <ruta de la clave>
       IdentitiesOnly yes
   ```

   Probalo con `ssh servidor`. En `.env.production` va `PUBLICAR_DESTINO=servidor:/var/www/lemonhouse`.

2. **La carpeta del sitio**, a nombre del usuario con el que vas a publicar:

   ```
   sudo mkdir -p /var/www/lemonhouse
   sudo chown $USER /var/www/lemonhouse
   ```

3. **El certificado HTTPS.** Si el subdominio todavía no tiene uno, sacalo con Certbot:

   ```
   sudo certbot certonly --nginx -d lemonhouse.example.com
   ```

4. **La configuración de Nginx.** Copiá `docs/nginx-ejemplo.conf` al servidor como `/etc/nginx/sites-available/lemonhouse`. Cambiá `lemonhouse.example.com` y `TU-PROYECTO` por los tuyos, y activala:

   ```
   sudo ln -s /etc/nginx/sites-available/lemonhouse /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl reload nginx
   ```

   Si `TU-PROYECTO` queda sin cambiar, la página abre pero no puede hablar con Supabase, y no se puede entrar.

## 9. Publicar

Desde tu computadora:

```
npm run verificar
npm run publicar
```

`verificar` corre los tests, el chequeo de tipos y el build. `publicar` arma el sitio con `.env.production` y lo sube con `scp` al destino de `PUBLICAR_DESTINO`. `index.html` va al final, con otro nombre, y se renombra en el servidor con `ssh`: si la conexión se corta, el sitio sigue con la versión anterior. Si el servidor pide la contraseña en cada paso, o no encuentra la clave, revisá el alias del paso 8.

**Para publicar una versión nueva**, primero subí la base si hay migraciones nuevas, con `npm run db:subir:produccion`. Después corré `verificar` y `publicar`. Los archivos viejos de `assets/` quedan en el servidor y no molestan.

## 10. Probar

1. Abrí `https://lemonhouse.example.com`. Tiene que verse la pantalla de entrar, con el enlace a la privacidad.
2. Entrá con una cuenta invitada. Tenés que llegar al resumen.
3. Probá con una cuenta de Google no invitada. No hace falta cargarla como usuario de prueba. Tiene que aparecer "Este email no tiene acceso a LemonHouse", y en Authentication, Users no tiene que aparecer ningún usuario nuevo.
   - **Por qué alcanza con la invitación.** Pensalo como un edificio con dos porteros. El de la puerta de calle es Google, que en "Testing" dice que solo deja pasar a los usuarios de prueba. El de la puerta del departamento es LemonHouse, con el hook del paso 6, que deja pasar solo a los emails invitados. En la prueba de esta guía, el portero de la calle dejó pasar una cuenta que no estaba en su lista, y la frenó el del departamento. Los datos los protege el del departamento, así que la lista de Google no es lo que cuida a LemonHouse.
   - **Si Google muestra su propio error de acceso bloqueado**, es porque el portero de la calle sí pidió la lista. Cargá esa cuenta en Test users y probá de nuevo.
4. En un celular Android, abrí el sitio en Chrome, tocá el menú ⋮ de arriba a la derecha y elegí "Instalar app" (o "Agregar a la pantalla principal" y después "Instalar"). La app queda entre las aplicaciones del celular. Abre sin la barra del navegador y se entra con Google sin salir de ella.
   - **Samsung Internet no la instala.** Muestra una flecha en la barra de direcciones que pregunta "Add this website to the Apps screen?", pero la app no aparece entre las aplicaciones del celular, solo como acceso en la página de inicio del navegador. Lo más probable es que sea porque LemonHouse no tiene service worker, a propósito: uno que guarde la app puede dejar a alguien con una versión vieja después de publicar. En un Samsung, instalala con Chrome.

## 11. Publicar la app de Google

Google dice que, mientras la app esté en "Testing", solo entran las cuentas cargadas como usuarios de prueba, aunque con permisos básicos no siempre lo aplica (paso 10). Con el sitio y la página de privacidad ya publicados, pasala a producción en Google Auth Platform, Audience, "Publish app". Así, para que una persona nueva entre alcanza con invitarla como en el paso 7, sin depender de que Google aplique o no su lista.

LemonHouse pide solo el email y el perfil, que para Google son permisos básicos. Si Google pide verificar la marca, lo hace desde su Centro de verificación con la página principal y la de privacidad de la sección Branding.

## 12. Conectar el proceso que trae los precios

Los valores actuales los escribe un proceso externo (por ejemplo un flujo de n8n), no la app. Entra con su propio usuario de la base, `carga_precios`, que las migraciones crean sin login. Ese usuario no puede leer ninguna tabla: solo puede pedir la lista de instrumentos a cotizar y guardar precios. Si alguien consiguiera su contraseña, no vería ningún dato personal.

1. Generá una contraseña larga con un gestor de contraseñas.
2. En el panel de Supabase, SQL Editor, corré esto con tu contraseña, y después borrá la consulta del editor sin guardarla:
   ```sql
   alter role carga_precios with login password 'LA-CONTRASEÑA';
   ```
3. Cargá la conexión en el proceso, con los datos de "Connect" > "Session pooler" del panel. El servidor y el puerto son los del pooler, la base es `postgres` y el usuario es `carga_precios.ID-DEL-PROYECTO`, con el id que figura en la dirección del panel. Desde una VM sin IPv6 hay que usar el pooler, porque la conexión directa es solo IPv6. La contraseña va solo en la credencial del proceso, nunca en el repositorio ni en `.env`.
4. Probá la conexión con estas dos consultas. La primera tiene que devolver los instrumentos y la segunda tiene que fallar con "permission denied":
   ```sql
   select * from public.instrumentos_a_cotizar();
   select count(*) from public.persona;
   ```

El proceso usa estas funciones:

- `instrumentos_a_cotizar()` devuelve el id, el tipo, el ticker, la moneda, el código CAFCI, la **clave**, la fecha del último valor guardado (`ultima_fecha`, vacía si no tiene ninguno) y `precio_cada` (cada cuántas unidades cotiza el tipo: 100 para la ON y 1 para el resto) de cada instrumento. La clave es con lo que se pide el precio a la fuente: el código CAFCI de un FCI y el ticker del resto. Un FCI sin código CAFCI no tiene clave, y no se le puede pedir precio. No trae cantidades, cuentas ni personas.
- `guardar_precios(precios)` recibe todos los precios de una corrida como una lista JSON. Cada precio lleva la clave tal como vino de `instrumentos_a_cotizar()`. `cada` dice cada cuántas unidades es el valor, tal como lo publica la fuente: 1000 para un FCI de la CAFCI, 100 para una ON y 1 para el resto.
  ```sql
  select * from public.guardar_precios('[
    {"instrumento_id": "…", "clave": "1234", "fecha": "2026-11-02", "valor": 2345678.90, "cada": 1000, "moneda": "ARS", "fuente": "CAFCI"}
  ]'::jsonb);
  ```
  Devuelve `guardados` (cuántos precios cambiaron) y `salteados`. Si ya hay un precio de ese instrumento en esa fecha, lo reemplaza, y si el mismo instrumento y fecha vienen dos veces, se queda con el último. Saltea, sin fallar, el precio de un instrumento que se borró o cuya clave o moneda cambió mientras corría el proceso: era de otro instrumento. En cambio, un valor inválido (cero, negativo o con más de 8 decimales) o una fecha posterior a hoy rechazan la corrida entera, así el error se nota.

- `reservar_aviso_del_dia()` y `reservar_aviso_de_falla_del_dia()` devuelven `true` la primera vez de cada día y `false` el resto. Las usa el flujo del paso 14 para mandar como mucho un mail de cada tipo por día.

Para sacarle el acceso al proceso: `alter role carga_precios nologin;`.

## 13. Traer solos los valores de los FCI

Cada noche, a las 23:30 (hora argentina), un flujo de n8n copia el último valor de cada FCI con código CAFCI, y la primera vez todos los valores desde el 19/10/2026. Si el flujo no corre unos días, la próxima corrida trae los que faltan, sin que haga falta ningún paso a mano. Si algo falla, manda un mail. El flujo está en `n8n/precios-fci.json`, y las decisiones (qué se guarda, qué se avisa) están en `n8n/logica.js`, con sus tests. Se arma con `npm run flujo`: no se edita a mano.

**Antes de empezar.** Tienen que estar el paso 12 (el usuario `carga_precios` con su contraseña) y el servicio de cuotapartes corriendo en la misma red que n8n, con una clave para LemonHouse (ver `docs/operar.md` de ese proyecto). Las migraciones de la app tienen que estar subidas a la base real: sin ellas, la posición no muestra el valor.

1. **Crear tres credenciales en n8n** (Credentials, Create credential). Los nombres tienen que ser exactamente estos, porque el flujo las busca por nombre:
   - `LemonHouse carga_precios`, de tipo Postgres. Con los datos del paso 12: servidor y puerto del pooler, base `postgres`, usuario `carga_precios.ID-DEL-PROYECTO` y su contraseña. En SSL, "require".
   - `Servicio de cuotapartes`, de tipo Header Auth. En "Name" va `X-Clave` y en "Value" la clave de LemonHouse del servicio.
   - `Correo de avisos`, de tipo SMTP, con los datos del correo desde el que salen los avisos.
2. **Cargar dos variables de entorno en n8n**: `MAIL_AVISOS` con la dirección que recibe los avisos y `MAIL_DE` con la que los envía. Van en el `.env` del stack de n8n, nunca en el repo. Si n8n tiene bloqueado el acceso a las variables desde los nodos (`N8N_BLOCK_ENV_ACCESS_IN_NODE=true`), hay que dejarlo en `false` para que el flujo las lea.
3. **Importar el flujo.** En n8n, Workflows, Import from file, y elegí `n8n/precios-fci.json`. Abrí cada nodo marcado con una advertencia y elegí su credencial.
4. **Que el flujo avise cuando falla.** En el flujo, Settings, "Error workflow": elegí este mismo flujo.
5. **Antes de activar, revisá el código de IOL Dólar Ahorro Plus.** En el instrumento tiene que estar el código CAFCI de su Clase D. Un código de otra clase del mismo fondo tiene valor y moneda, y no hay forma de detectar el error.
6. **Probarlo a mano.** Con "Execute workflow". La primera vez trae el histórico entero de cada FCI. Después fijate en la app: el FCI tiene que mostrar su valor con la fecha del día anterior hábil, y "Ver evolución" tiene que mostrar el gráfico.
7. **Activarlo** (el interruptor "Active" arriba a la derecha). Desde esa noche corre solo.

**Qué mail puede llegar.**

| Asunto | Qué pasó | Qué hacer |
|---|---|---|
| `LemonHouse: N fondos sin valor` | Algún fondo no recibió valor y el mail dice cuál y por qué. Los demás se guardaron | "No existe en la CAFCI": corregí el código en el instrumento. "No publica valor": no hay nada que corregir. "Viene en otra moneda": revisá que el código sea el de la clase en la moneda del instrumento |
| `LemonHouse: la planilla de la CAFCI está vieja` | La última planilla que tiene el servicio tiene más de 4 días: puede que su carga haya dejado de correr | Mirá `/v1/estado` del servicio y su ingesta (ver `docs/operar.md` de cuotapartes-ar) |
| `LemonHouse: falló la corrida de precios` | La corrida no terminó (el servicio no respondió, o la base rechazó los valores). El mail dice en qué paso | La app sigue mostrando los últimos valores con su fecha, y a la noche siguiente vuelve a intentar sola |

Una corrida sin problemas no manda mail. Si un fondo se queda sin valor y el mail no sale, a los 7 días la app lo marca como desactualizado.

## 14. Traer el precio de las acciones, los CEDEARs y las ONs

Cuando alguien del grupo abre la app, un flujo de n8n trae de la API de PPI (Portfolio Personal Inversiones) el último precio de cada acción, CEDEAR y ON cargados, y lo guarda. Lo hace como mucho una vez cada 20 minutos, aunque la app se abra muchas veces. La app no espera: muestra los precios guardados y se actualiza sola cuando llegan los nuevos. El flujo está en `n8n/precios-mercado.json` y las decisiones (qué se guarda, qué se avisa) están en `n8n/logica-mercado.js`, con sus tests. Se arma con `npm run flujo`: no se edita a mano.

Cómo sigue el pedido:
1. La app le pega a `/api/precios` de su propio sitio, con la sesión de quien la abrió.
2. Nginx se lo pasa a n8n.
3. n8n le pregunta a la base, con esa sesión, si puede pedir: la base dice que no si quien abrió la app no es del grupo, o si alguien pidió hace menos de 20 minutos.
4. Si puede, n8n entra a PPI con las claves de su credencial, pide cada precio y lo guarda con `carga_precios`.

Las claves de PPI nunca llegan a la app.

**Antes de empezar.**
- Tienen que estar el paso 12 y las credenciales `LemonHouse carga_precios` y `Correo de avisos` del paso 13, con `MAIL_AVISOS` y `MAIL_DE`.
- Hace falta una cuenta en PPI de alguien del grupo.
- **Las claves de la API de PPI permiten operar y transferir, no solo leer precios.** LemonHouse solo busca instrumentos y pide precios (un test lo controla sobre el flujo). Aun así, conviene usar una cuenta de PPI con poca plata.
- **Los términos de PPI permiten el uso propio y prohíben retransmitir los precios a terceros.** La app los muestra solo a los miembros del grupo, con login, y cada copia usa las claves de su propio grupo. Nunca los publiques.

1. **Activar la API en PPI.**
   - En tu cuenta de PPI, Gestiones, "Gestión de servicio API". Aceptá los términos y generá las claves (pública y privada).
   - Copialas directo a la credencial del paso siguiente: nunca en un archivo, en el repo ni en un chat.
2. **Crear la credencial `PPI claves de API` en n8n**, de tipo Custom Auth, con los cuatro encabezados que pide la API REST de PPI. Los cuatro valores están en tu cuenta de PPI, en Gestiones, "Gestión de servicio API": `AuthorizedClient` y `ClientKey` identifican tu acceso, y `ApiKey` y `ApiSecret` son las claves pública y privada.
   ```json
   {
     "headers": {
       "AuthorizedClient": "EL-DE-TU-CUENTA",
       "ClientKey": "EL-DE-TU-CUENTA",
       "ApiKey": "TU-CLAVE-PUBLICA",
       "ApiSecret": "TU-CLAVE-PRIVADA"
     }
   }
   ```
3. **Cargar dos variables de entorno en n8n**, en el `.env` del stack, como en el paso 13:
   - `SUPABASE_URL`: la misma dirección que `VITE_SUPABASE_URL` de `.env.production`.
   - `SUPABASE_CLAVE_PUBLICABLE`: la misma key que `VITE_SUPABASE_PUBLISHABLE_KEY`.

   No son secretos (la app publicada ya las tiene), pero son de tu copia y no van en el repo.
4. **Importar el flujo.**
   - En n8n, Workflows, Import from file, y elegí `n8n/precios-mercado.json`.
   - Abrí cada nodo marcado con una advertencia y elegí su credencial. Los dos nodos de mail casi siempre la piden.
   - **Elegir una credencial no cuenta como cambio**, así que n8n no la guarda. Después de elegirla, mové apenas cualquier nodo y guardá con Ctrl+S. Si al activar dice "Credential not configured", es esto.
   - **n8n no toma la configuración que trae el archivo.** En Settings, poné a mano:
     - "Timezone": America/Argentina/Buenos_Aires.
     - "Save successful production executions": **Do not save**. Si queda en "Save", cada ejecución guarda el token de sesión de quien abrió la app.
5. **Activarlo** con el interruptor "Active" (en las versiones nuevas de n8n, el botón "Publish"). El webhook solo responde con el flujo activo.
   - Recién con el flujo activo se lo puede elegir como flujo de error. Volvé a Settings y en "Error workflow" elegí este mismo flujo. Si aparece dos veces, es la que no está en gris.
   - **Si estás reemplazando una versión anterior del flujo**, desactivá primero la vieja, porque las dos usan la misma dirección de webhook y n8n no deja activar la nueva. Cuando la nueva ande, archivá la vieja.
6. **Sumar `/api/precios` en Nginx.**
   - Copiá de `docs/nginx-ejemplo.conf` la línea `limit_req_zone` y la `location = /api/precios` al sitio de tu copia.
   - En `DIRECCION-INTERNA-DEL-WEBHOOK` va la "Production URL" del nodo "Al abrir la app", con el dominio cambiado por la dirección y el puerto con que el servidor llega a n8n (por ejemplo `http://127.0.0.1:5678/webhook/lemonhouse-precios`).
   - Después: `sudo nginx -t` y, si dice que está bien, `sudo systemctl reload nginx`.
7. **Probarlo.** Abrí la app en horario de mercado y mirá Inversiones: las acciones, los CEDEARs y las ONs tienen que mostrar un valor con la fecha de hoy. El flujo **no guarda las ejecuciones que salen bien**, porque llevan el token de sesión de quien abrió la app: en n8n, Executions, solo vas a ver las que fallaron. Para ver el recorrido completo, probalo con "Execute workflow" fijando (pin) la salida de "Al abrir la app" y de "Reservar el pedido", y sacá el pin antes de activarlo.

**Qué mail puede llegar.** Como mucho uno de cada tipo por día.

| Asunto | Qué pasó | Qué hacer |
|---|---|---|
| `LemonHouse: N instrumentos sin precio` | Algún instrumento no recibió precio, y el mail dice cuál y por qué. Los demás se guardaron | "No encontró la especie": revisá el ticker (la especie exacta, con su sufijo: `AAPLD` para dólares), o puede ser una ON vencida. "Está cargada en dólares" o "en pesos": el ticker es de la otra especie. "No dice en qué moneda": avisá, hay que revisar la lógica |
| `LemonHouse: falló el pedido de precios de mercado` | El pedido no terminó (PPI rechazó las claves, no respondió, o la base rechazó los precios). El mail dice en qué paso | La app sigue con los últimos precios, y vuelve a intentar a los 20 minutos. Si fue el paso "Entrar a PPI", revisá que las claves sigan vigentes |

**Si sospechás que se filtraron las claves de PPI,** anulalas en PPI (Gestiones, "Gestión de servicio API"), generá otras y cargalas en la credencial.

**Para apagarlo,** desactivá el flujo. La app sigue mostrando el último precio con su fecha, y a los 7 días lo marca como desactualizado. Una copia que no trae precios de mercado no necesita nada de esto: sus acciones, CEDEARs y ONs dicen "Sin precio".

## 15. Traer el precio de las acciones y los ETF de USA, y de la cripto

El mismo pedido del paso 14 le pide además a Alpaca el precio de las acciones y los ETF que cotizan en USA, y el de la cripto. Usa el mismo tope de 20 minutos y los mismos mails. Es el mismo flujo (`n8n/precios-mercado.json`): si ya hiciste el paso 14, alcanza con sumar la credencial y reimportarlo.

Qué precio trae:
- **Acciones y ETF de USA:** el de todo el mercado, con 15 minutos de demora. Fuera de horario, el cierre de la última rueda, con la fecha de ese día en USA.
- **Cripto:** el último precio contra el dólar (`BTC` se pide como BTC/USD), con la fecha del día argentino en que se operó.

Todo va en dólares: una acción o un ETF de USA y una cripto se cargan siempre en dólares, y la app no deja elegir pesos. Si PPI o Alpaca fallan, la otra fuente guarda igual.

**Antes de empezar.**
- Tiene que estar el paso 14.
- **Se usa una cuenta de práctica de Alpaca (paper trading), sin plata real.** Se abre con un mail desde cualquier país. Con sus claves solo se puede operar con plata de mentira, así que si se filtran no hay nada en juego. LemonHouse solo pide precios (un test lo controla sobre el flujo).
- **Alpaca no permite redistribuir sus datos.** La app los muestra solo a los miembros del grupo, con login, y cada copia usa sus propias claves. Nunca los publiques.

1. **Abrir la cuenta de práctica en Alpaca.**
   - Registrate en alpaca.markets con un mail. No hace falta abrir una cuenta real.
   - En el panel, elegí la cuenta de práctica ("Paper"), y en "API Keys" generá las claves. Te muestra la clave (Key) y el secreto (Secret); el secreto se ve una sola vez.
   - Copialas directo a la credencial del paso siguiente: nunca en un archivo, en el repo ni en un chat.
2. **Crear la credencial `Alpaca claves de API` en n8n**, de tipo Custom Auth, con los dos encabezados que pide Alpaca:
   ```json
   {
     "headers": {
       "APCA-API-KEY-ID": "TU-CLAVE",
       "APCA-API-SECRET-KEY": "TU-SECRETO"
     }
   }
   ```
3. **Reimportar el flujo**, igual que en el paso 14 (punto 4 y punto 5):
   - Despublicá la versión anterior antes de publicar la nueva: usan la misma dirección de webhook.
   - En cada nodo con advertencia, elegí la credencial. Los dos nodos "Pedir a Alpaca" llevan `Alpaca claves de API`.
   - Mové apenas un nodo y guardá, porque elegir una credencial no cuenta como cambio.
   - En Settings, poné de nuevo la zona horaria y "Save successful production executions": **Do not save**. Una vez publicado, elegí este mismo flujo como "Error workflow".
   - Cuando la nueva ande, archivá la vieja.
4. **Corregir el mercado de lo que ya está cargado.** Las acciones ya cargadas quedaron en el mercado Argentina. Si alguna es de USA (por ejemplo, la tenés en un broker del exterior), entrá a Instrumentos, abrila y cambiá "Mercado" a USA. Sus precios viejos se borran y el próximo pedido trae el de Alpaca. Los ETF ya cargados en dólares quedaron en USA.
5. **Probarlo.** Abrí la app y mirá Inversiones: las acciones y los ETF de USA y la cripto tienen que mostrar un valor con su fecha.

**Qué mail puede llegar, además de los del paso 14.** Como mucho uno de cada tipo por día.

| Asunto | Qué pasó | Qué hacer |
|---|---|---|
| `LemonHouse: N instrumentos sin precio` | Lo mismo que en el paso 14, con motivos de Alpaca | "Alpaca no encontró el ticker": revisá el ticker, o si la acción es en realidad argentina, cambiale el mercado. "Alpaca no tiene el par XYZ/USD": esa cripto no está en Alpaca, o el ticker lleva el par (poné `BTC`, no `BTC/USD`) |
| `LemonHouse: una fuente de precios no respondió` | PPI o Alpaca no respondieron, o rechazaron las claves. El mail dice cuál. La otra guardó igual. Tiene su propio tope por día, aparte del de falla del pedido | La app sigue con los últimos precios y vuelve a intentar a los 20 minutos. Si dice "código 401" o "403", revisá las claves de esa fuente |

**Si sospechás que se filtraron las claves de Alpaca,** en el panel de Alpaca, "API Keys", regeneralas y cargá las nuevas en la credencial.

**Una copia sin cuenta en Alpaca** no necesita nada de esto mientras no cargue acciones o ETF de USA ni cripto: el flujo no llama a Alpaca si no hay nada para pedirle. Si los carga sin la credencial, quedan en "Sin precio" y llega el mail de falla.

## Prender Pesaje (opcional)

Pesaje es un registro semanal del peso de personas y mascotas. No tiene que ver con las finanzas: es un módulo aparte que viene apagado, y una copia que no lo prende no lo ve. Sus tablas existen igual en la base, vacías.

1. Agregá esta línea a `.env.production`:

   ```
   VITE_MODULO_PESAJE=si
   ```

   Va en la computadora desde donde publicás, no en el servidor. `npm run publicar` arma la app con ese archivo y al servidor sube solo el resultado.
2. Publicá de nuevo (paso 9).
3. En la app, entrá a Pesaje, después a **Quiénes se pesan**, y agregá a cada uno con su objetivo: bajar, subir o sin objetivo.

Para probarlo en desarrollo, la misma línea va en `.env.development`. Para apagarlo, borrá la línea y publicá de nuevo: lo cargado no se borra, y reaparece si se vuelve a prender.

## Para tener en cuenta

- **Si al subir las migraciones una falla con "already exists"**, puede que esté aplicada pero no anotada en la lista de migraciones del proyecto (pasó el 2026-12-11 con dos del 2026-12-10). Antes de tocar nada, comprobá en el SQL Editor que existe lo que crea (funciones, vistas, tablas). Si existe, anotala como aplicada sin volver a correrla: `insert into supabase_migrations.schema_migrations (version, name) values ('AAAAMMDDHHMMSS', 'nombre');`, y subí de nuevo.
- **Supabase Free pausa el proyecto** después de una semana sin uso. Los datos quedan, y se reactiva desde el panel.
- **La v1 no arma backups** de la base. Queda pendiente como un cambio aparte (sección 10 del plan de la v1). Hasta que exista, no tires el registro que usabas antes.
- **Para desarrollar**, se repite todo con otro proyecto de Supabase y `.env.development`. En ese proyecto, `npm run db:subir` también carga los datos de ejemplo, y `npm run dev` levanta la app en `http://localhost:5173`, que va como Site URL.
