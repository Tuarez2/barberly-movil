# AGENTS.md — Barberly (app móvil)

App móvil de Barberly para clientes y barberos, con asesor de estilo por IA. Expo con Expo Router; solo habla con la API (`barberly-api`).
El propietario no usa esta app: lo administrativo va en `barberly-panel` (D-10). Si un propietario entra aquí, usa la app como cliente, o como barbero si tiene esa membresía, y ve un aviso para ir al panel.
Fuente de verdad: `../api/docs/DERCAS.md` + `../api/docs/decisiones.md` (D-11); si se contradicen, gana la decisión más reciente. Si difieren de este archivo, ganan ellos: avisa, no improvises.

## Repositorios (D-11)

Los tres se clonan en la carpeta de trabajo `Barberly/` como `api/` (`barberly-api`, con `docs/`), `frontend/` (`barberly-movil`, este) y `web/` (`barberly-panel`). El espacio de trabajo multi-repositorio vive en `Barberly/CLAUDE.md` (D-27, D-78). La documentación se lee en `../api/docs/` y no se copia aquí.
`src/api/contrato.ts` es una copia del contrato de la API (`src/compartido/contrato.ts` en `barberly-api`); la referencia es `GET /api/v1/documentacion`.

## Stack (fijo: no cambies de librería sin preguntar)

- React Native, Expo Router, TypeScript estricto, TanStack Query, React Hook Form + Zod, Luxon, expo-secure-store, Reanimated, expo-haptics, jest-expo.
- Movimiento (D-26): tokens en `src/tema/movimiento.ts` y componentes base en `src/componentes/` (`Boton`, `CampoTexto`, `Aviso`, `CorteDiagonal`, `Entrada`, `PantallaFormulario`, `PantallaCarga`); úsalos antes de crear otros.
- Sesión: `src/sesion/proveedor-sesion.tsx` (`useSesion`) y `src/api/cliente.ts` (`pedir`, renovación automática).
- ESLint y Prettier. Toda dependencia nueva se justifica en el PR.

## Nombres

- Lo propio va en español sin tildes ni ñ: rutas, carpetas, archivos, componentes, funciones, variables, tipos y pruebas.
- En inglés solo lo que impone la tecnología: palabras reservadas, librerías y sus APIs, `id`, términos técnicos (`token`, `hash`) y archivos estándar.
- Componentes y tipos `PascalCase`; variables `camelCase`; códigos de error `MAYUSCULAS`; rutas y archivos en minúsculas con guiones.

## Flujo SDD

1. Lee `../api/docs/especificaciones/<modulo>.md` y lo que referencia.
2. Si cambia el comportamiento, la especificación se actualiza antes en `barberly-api`.
3. Presenta un plan de 5 a 8 líneas por funcionalidad y espera OK (D-27); las dudas menores se anotan en el PR.
4. Tareas pequeñas, una rama por tarea, un PR por funcionalidad; no refactorices fuera del alcance.
5. Pruebas desde los criterios de aceptación.
6. Cita los códigos RN/AUT en commits y pruebas.

### Verificación y entrega

- Durante el trabajo, corre `npm run lint`, `npm run typecheck` y solo las pruebas relacionadas con los archivos tocados. Usa `npm test -- --findRelatedTests src/ruta/archivo.tsx` o el archivo de prueba concreto con `npm test -- pruebas/archivo.prueba.tsx`.
- Nunca dos suites a la vez (tampoco en dos repositorios o dos sesiones), ni lint o typecheck en paralelo con las pruebas: la memoria no alcanza.
- Para cambios solo en `docs/**` o `*.md`, basta `npx prettier --check --ignore-unknown -- <archivos cambiados>`. Revisa solo los archivos existentes, respeta las exclusiones del proyecto y omite la suite de pruebas.
- Para los demás cambios, ejecuta `bash .claude/skills/verificar/scripts/verificar.sh` una sola vez al final, antes del push. Repite la suite completa solo si algo falla.
- Publica, abre o actualiza el PR, informa y termina. El usuario revisa el CI exigido por la protección de `main` antes de fusionarlo.

## Tareas y Git

- Las tareas están en `../api/docs/hoja-de-ruta.md`; si no está, primero se agrega allí.
- Git es automático (D-29): Claude crea la rama de la funcionalidad y la de cada tarea, hace el commit de cada tarea tras las comprobaciones del flujo y con `revisor-seguridad` sin Bloqueantes, la une a su funcionalidad con `--no-ff`, publica la rama y abre el PR con `gh pr create`.
- El usuario aprueba el plan, prueba en el teléfono, revisa el PR y lo fusiona en GitHub con el CI en verde. Claude nunca fusiona un PR.
- Nunca commit ni merge en `main`, nunca push a `main` ni con `--force`: lo bloquea el hook `proteger`.
- Programa la sesión principal con las skills, incluidas las pruebas; los subagentes (`revisor-seguridad`, `Explore`) no crean ramas ni hacen commit o push (D-78).

## Comandos

- `npm install` en la raíz.
- `npm run lint` · `npm run typecheck` · `npm run test` · `npm run formato`.
- `npx expo start` (Expo Go, Android). Rutas tipadas: se regeneran solas con `expo start`.

## Referencias

- `../api/docs/pantallas.md` (pantalla → nodo, ruta y endpoints) · `../api/docs/identidad-visual.md` (tokens; enlace a Figma).
- `../api/docs/errores.md` · `../api/docs/decisiones.md` · `../api/docs/especificaciones/`.
- `../api/docs/flujo-de-trabajo.md` · `../api/docs/hoja-de-ruta.md` (solo la fila de la tarea, nunca completa).
- `../api/docs/DERCAS.md`: solo la sección puntual, nunca completo.

## Reglas no negociables

- La app solo habla con la API; las reglas de negocio las aplica siempre el backend.
- Datos, navegación, formularios y errores: skill `expo-pantallas`. Interfaz: skill `diseno-movil`.
- Sin pantallas de propietario (D-10).
- Foto del rostro (RN-27): solo en memoria y solo hacia la API; nunca se guarda en el dispositivo.

## Hecho significa

Cumple su HU · pruebas pasan · `lint` y `typecheck` limpios · probado en Android (Expo Go).

## No hacer

- Nombrar en inglés algo propio.
- Confiar en la validación de la app en lugar de la del backend.
- Exponer correos de otros usuarios o datos entre barberías.
- Guardar tokens fuera de expo-secure-store.
- Inventar endpoints, campos o errores: usa DERCAS §9, §10 y Anexo B, o pregunta.
