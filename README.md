# Barberly — app móvil

App de Barberly para clientes y barberos, hecha con Expo. El propietario administra su barbería en `barberly-panel` (D-10).

Barberly tiene tres repositorios (D-11) que se clonan en la misma carpeta:

- `barberly-api`: API con Express, Prisma y PostgreSQL, y la documentación del proyecto en `docs/`.
- `barberly-movil`: este repositorio.
- `barberly-panel`: panel web del propietario.

## Requisitos

- Node.js 26 (`nvm use` lee `.nvmrc`).
- La API corriendo en local (ver el README de `barberly-api`).
- Expo Go para Android, compatible con el SDK 58, en la misma red que el computador; o la development build para Google Sign-in y avisos push (ver más abajo).

## Instalación

```bash
nvm use
npm install
cp .env.example .env
```

En `.env`, `EXPO_PUBLIC_URL_API` debe usar la IP local del computador, por ejemplo `http://192.168.1.10:3000/api/v1`.

Para abrir `/terminos`, `/privacidad` y el enlace de **"Tengo una barbería"** desde el teléfono en desarrollo, arranca el panel web en `web/` con `npm run dev -- --host` y configura `EXPO_PUBLIC_URL_PANEL` en `.env` con la IP local de tu laptop (por ejemplo `http://192.168.1.10:5173`). Si `EXPO_PUBLIC_URL_PANEL` no está definida, la app oculta esos enlaces sin fallar.

## Uso

```bash
npm run start
```

Escanea el QR con Expo Go. Sin red común: `npx expo start --tunnel`.

## Development build (Android)

Google Sign-in y los avisos push necesitan código nativo que Expo Go no trae. La development build es un APK propio de Barberly con `expo-dev-client`: se instala una vez en el teléfono y carga el JavaScript desde `npx expo start`, igual que Expo Go.

Compilar (en EAS, perfil `development` de `eas.json`; la llave de firma ya existe y su SHA-1 está en Firebase):

```bash
npx eas-cli@latest build --profile development --platform android
```

Al terminar, EAS da un enlace y un QR para descargar el APK. En el teléfono se abre el enlace, se permite instalar apps de origen desconocido para el navegador y se instala.

Hay que volver a compilar solo cuando cambia lo nativo:

- una librería con código nativo nueva o actualizada (por ejemplo, una versión nueva de los paquetes `expo-*`);
- un plugin, un permiso u otra opción nativa de `app.json`;
- `google-services.json`;
- el ícono o el splash.

Los cambios de JavaScript, pantallas o estilos no necesitan otra build.

Día a día:

```bash
npx expo start --dev-client
```

Abre la app Barberly (no Expo Go) y escanea el QR o elige el servidor. Sin red común: `npx expo start --dev-client --tunnel`.

## Verificación

```bash
bash .claude/skills/verificar/scripts/verificar.sh
```

Corre `lint`, `typecheck` y `test`.

## Contrato con la API

`src/api/contrato.ts` es una copia de `src/compartido/contrato.ts` de `barberly-api`. Si cambia en la API, se copia aquí en la misma funcionalidad. La referencia completa es `GET /api/v1/documentacion`.
