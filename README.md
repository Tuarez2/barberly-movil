# Barlis — app móvil

> Nombre comercial: **Barlis** (D-79). Los nombres internos (repositorios `barberly-*`, carpeta `Barberly/`, paquetes, claves de almacenamiento y variables) no cambian.

App de Barlis para clientes y barberos, hecha con Expo. El propietario administra su barbería en `barberly-panel` (D-10).

Los tres repositorios de Barlis (D-11) se clonan en la misma carpeta `Barberly/`:

- `api/` (`barberly-api`): API Express + Prisma + PostgreSQL y documentación en `docs/`.
- `frontend/` (`barberly-movil`): este repositorio.
- `web/` (`barberly-panel`): panel web del propietario.

El rediseño de Explorar (T10.56), aprobado en un Android físico, está descrito en la [documentación de pantallas de Barlis](https://github.com/Tuarez2/barberly-api/blob/main/docs/pantallas.md).

## Requisitos

- Node.js 26 (`nvm use` lee `.nvmrc`).
- La API corriendo en local (ver `api/README.md`).
- APK de desarrollo (development build) instalada en Android en la misma red que el computador.

## Instalación

```bash
nvm use
npm install
cp .env.example .env
```

## Variables de entorno

Todas las variables están documentadas en `.env.example`:

- `EXPO_PUBLIC_URL_API`: URL de la API usando la IP local de tu computador (no `localhost`), por ejemplo `http://192.168.0.10:3000/api/v1`.
- `EXPO_PUBLIC_URL_PANEL`: URL del panel web en red local (`npm run dev -- --host` en `web/`) para abrir `/terminos`, `/privacidad` y «Tengo una barbería».
- `EXPO_PUBLIC_SOPORTE_CORREO` y `EXPO_PUBLIC_SOPORTE_WHATSAPP`: canales opcionales de Ayuda. Si ambos están vacíos o son inválidos, «Escríbenos» queda oculto.

Para activar soporte en desarrollo, agrega uno o ambos valores a tu `.env` local. Usa los siguientes formatos con los datos de tu equipo:

- Correo completo, por ejemplo `soporte@example.com`.
- WhatsApp con número local de Ecuador (`0990000000`), número internacional (`+593990000000`) o enlace HTTPS con host exacto `wa.me`, `api.whatsapp.com` o `whatsapp.com`. Por ejemplo, `https://wa.me/593990000000`. Los números de estos ejemplos son ilustrativos.

Para distribuir el cambio, configura las mismas variables en el entorno de EAS que usa el perfil de compilación y genera una compilación nueva. Expo incorpora esos valores al código de la app durante la compilación.

## Abrir la app

Con la development build instalada (abre la app **Barlis**, no Expo Go):

```bash
npx expo start --dev-client
```

Si el teléfono y el computador no están en la misma red:

```bash
npx expo start --dev-client --tunnel
```

## Development build (Android)

El build de desarrollo actual ya incluye `expo-media-library` (junto con Google Sign-in y avisos push). Los cambios de JavaScript, pantallas o estilos no requieren compilar de nuevo; solo hace falta un build nuevo si cambian módulos nativos, permisos en `app.json`, `google-services.json` o el ícono/splash:

```bash
npx eas-cli@latest build --profile development --platform android
```

## Activos de marca y contrato

- `assets/marca/icono-tienda-512.png` es el ícono para Google Play.
- `src/api/contrato.ts` es una copia byte a byte de `src/compartido/contrato.ts` de `barberly-api`.

## Verificación

Desde la carpeta raíz `Barberly/`:

```bash
bash .claude/scripts/verificar.sh frontend
```

También puedes correr en `frontend/`: `npm run formato && npx prettier --check .`, `npm run lint`, `npm run typecheck` y `npm run test`.

## Capturas UX con Maestro (Android por USB)

Los flujos en `.maestro/capturas/` (`acceso.yaml`, `cliente.yaml` y `barbero.yaml`, D-25) recorren las pantallas de la app contra un teléfono Android conectado por USB (`app.barlis`) y guardan los PNG en `.maestro/salida/` (ignorado por Git). No agregan dependencias npm.

**Forma recomendada (build `preview`):** compila e instala una APK con el perfil `preview` (`npx eas-cli@latest build --profile preview --platform android`), que trae el bundle JS empaquetado y **no depende de Metro** ni del selector de `expo-dev-client`.

### Requisitos externos (fuera de npm)

- **Java (JDK 17 o superior):** `java -version`
- **Android Platform Tools (`adb`):** `adb devices` debe mostrar tu teléfono en estado `device` (con Depuración USB activa).
- **Maestro CLI:** instala con `curl -Ls "https://get.maestro.mobile.dev" | bash` y verifica con `maestro --version`.

### Ejecución

1. Si usas **build de desarrollo** (`expo-dev-client`), levanta la API y Metro (`npx expo start --dev-client`), expón los puertos por USB con `adb reverse` y abre la app con el esquema `barlis://` (si tu build usa el esquema del slug, prueba `exp+barberly://`):

```bash
adb reverse tcp:8081 tcp:8081
# Si tu API corre en localhost del computador:
adb reverse tcp:3000 tcp:3000
```

2. Corre los flujos pasando la URL de Metro (solo necesaria si `expo-dev-client` muestra el selector) y las credenciales de los usuarios de semilla con `-e` (nunca leyendo `.env`):

```bash
mkdir -p .maestro/salida
AUDITORIA_URL_METRO="barlis://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"

maestro test .maestro/capturas/acceso.yaml \
  -e AUDITORIA_URL_METRO="$AUDITORIA_URL_METRO" \
  --test-output-dir .maestro/salida

maestro test .maestro/capturas/cliente.yaml \
  -e AUDITORIA_URL_METRO="$AUDITORIA_URL_METRO" \
  -e AUDITORIA_CLIENTE_CORREO=cliente@ejemplo.com \
  -e AUDITORIA_CLIENTE_CLAVE=tu_clave_de_prueba \
  --test-output-dir .maestro/salida

maestro test .maestro/capturas/barbero.yaml \
  -e AUDITORIA_URL_METRO="$AUDITORIA_URL_METRO" \
  -e AUDITORIA_BARBERO_CORREO=barbero@ejemplo.com \
  -e AUDITORIA_BARBERO_CLAVE=tu_clave_de_prueba \
  --test-output-dir .maestro/salida
```

**Privacidad (RN-27):** todos los flujos niegan explícitamente el permiso de cámara (`camera: deny`) y verifican que `camara-asesor` no sea visible antes de tomar captura; del Asesor solo se captura el estado de consentimiento o permiso, nunca la cámara ni el rostro.
