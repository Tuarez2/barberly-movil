# Barlis — app móvil

> Nombre comercial: **Barlis** (D-79). Los nombres internos (repositorios `barberly-*`, carpeta `Barberly/`, paquetes, claves de almacenamiento y variables) no cambian.

App de Barlis para clientes y barberos, hecha con Expo. El propietario administra su barbería en `barberly-panel` (D-10).

Los tres repositorios de Barlis (D-11) se clonan en la misma carpeta `Barberly/`:

- `api/` (`barberly-api`): API Express + Prisma + PostgreSQL y documentación en `docs/`.
- `frontend/` (`barberly-movil`): este repositorio.
- `web/` (`barberly-panel`): panel web del propietario.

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
- `EXPO_PUBLIC_SOPORTE_CORREO` y `EXPO_PUBLIC_SOPORTE_WHATSAPP`: canales opcionales de la pantalla Ayuda.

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

Los flujos en `.maestro/capturas/` (`acceso.yaml`, `cliente.yaml` y `barbero.yaml`, D-25) recorren las pantallas de la app contra un teléfono Android conectado por USB con la build de desarrollo (`app.barlis`) y Metro corriendo, y guardan los PNG en `.maestro/salida/` (ignorado por Git). No agregan dependencias npm.

### Requisitos externos (fuera de npm)

- **Java (JDK 17 o superior):** `java -version`
- **Android Platform Tools (`adb`):** `adb devices` debe mostrar tu teléfono en estado `device` (con Depuración USB activa).
- **Maestro CLI:** instala con `curl -Ls "https://get.maestro.mobile.dev" | bash` y verifica con `maestro --version`.

### Ejecución

1. Levanta la API en local y Metro (`npx expo start --dev-client`), y abre la build de desarrollo **Barlis** en el teléfono.
2. Corre los flujos pasando las credenciales de los usuarios de semilla con `-e` (nunca leyendo `.env`):

```bash
mkdir -p .maestro/salida

maestro test .maestro/capturas/acceso.yaml \
  --test-output-dir .maestro/salida

maestro test .maestro/capturas/cliente.yaml \
  -e AUDITORIA_CLIENTE_CORREO=cliente@ejemplo.com \
  -e AUDITORIA_CLIENTE_CLAVE=tu_clave_de_prueba \
  --test-output-dir .maestro/salida

maestro test .maestro/capturas/barbero.yaml \
  -e AUDITORIA_BARBERO_CORREO=barbero@ejemplo.com \
  -e AUDITORIA_BARBERO_CLAVE=tu_clave_de_prueba \
  --test-output-dir .maestro/salida
```

**Privacidad (RN-27):** todos los flujos niegan explícitamente el permiso de cámara (`camera: deny`) y verifican que `camara-asesor` no sea visible antes de tomar captura; del Asesor solo se captura el estado de consentimiento o permiso, nunca la cámara ni el rostro.
