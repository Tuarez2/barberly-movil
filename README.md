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
