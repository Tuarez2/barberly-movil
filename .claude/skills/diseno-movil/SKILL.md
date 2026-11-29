---
name: diseno-movil
description: "Aspecto visual de la app: tokens, tema, fuentes, iconos, componentes y nodos de Figma. Usar al construir la interfaz de una pantalla. No usar para datos, rutas o estado (expo-pantallas)."
user-invocable: false
---

# Diseño movil

## Fuente de verdad
- `../api/docs/identidad-visual.md`: tokens, tipografia y marca.
- `../api/docs/pantallas.md`: pantalla → nodo de Figma, ruta y endpoints.

## Antes de construir una pantalla
1. Busca su nodo en `../api/docs/pantallas.md` (fileKey en ese archivo). Los nodos son los de la página **App 2.0** (51:2179); los del diseño 1.0 ya no se usan para la app.
2. Abre la sesión con `create_session` y el fileKey de `../api/docs/pantallas.md`. Luego carga la skill `/figma-design-to-code` con `Skill` (plugin de Figma); si no está instalada, lee el recurso MCP `skill://figma/figma-design-to-code/SKILL.md` con `ReadMcpResourceTool` (servidor `claude.ai Figma`). En segundo plano esa herramienta no existe: lee la misma URI con `get_figma_skill`.
   Figma puede estar conectado como `claude.ai Figma` (`mcp__claude_ai_Figma__*`) o como el plugin de diseño (`mcp__plugin_design_figma__*`); usa el que tengas. Si no tienes ninguno, dilo en Dudas y pide al orquestador capturas de los nodos.
3. Consulta el nodo con `get_design_context` y `get_screenshot`; usa `get_metadata` para ver la estructura de un marco y `get_variable_defs` si dudas de un token. `get_screenshot` entrega una URL de corta duración: descárgala con `curl -f -L -o /tmp/<nombre>.png "<url>"` y ábrela con `Read`.
4. El codigo de referencia de Figma se adapta a los componentes y tokens del proyecto; nunca se copia tal cual.

## Tema (`src/tema/`)
- `colores.ts` (modos claro y oscuro), `tipografia.ts`, `espacios.ts`, `radios.ts`, `sombras.ts` (`sombraNav`) y `conAlfa(token, alfa)` para fondos y bordes translúcidos (avisos).
- Hook `useTema()` con `useColorScheme`. Una pantalla que el diseño pinta siempre en un modo (Cita lista, oscura) envuelve su contenido en `ForzarModo`.
- Estilos de la App 2.0: `tituloPantalla` (con `TituloDestacado` para la palabra en cursiva), `tituloDetalle`, `tituloSeccion`, `tituloEstado`, `tituloTarjeta`, `tituloTicket`, `tituloCelebracion`, `numeroDia`, `opcion`, `hora`, `pestana`, `bloque`, `detalle`, `ayuda` y sus variantes; espacios `espacioIcono` 6, `espacioCompacto` 10 y `espacioOpcion` 14; radios `radioHora`, `radioOpcion`, `radioTicket`, `radioPestana` y `radioNav`. Todos están en `../api/docs/identidad-visual.md`.
- Sin colores ni tamaños escritos directamente en las pantallas: si Figma pide uno nuevo, se agrega al tema y a identidad visual.

## Fuentes
- `@expo-google-fonts/fraunces` y `@expo-google-fonts/dm-sans`.
- Cargadas con `useFonts` en el layout raiz, manteniendo el splash hasta que carguen: Fraunces 600, 600 cursiva y 700; DM Sans 400, 500, 600 y 700.

## Particularidades de React Native
- `letterSpacing` se mide en px: 0.08 em a 12 px ≈ 1.
- Horas y precios: `fontVariant: ['tabular-nums']`.

## Iconos
`lucide-react-native` (requiere `react-native-svg`), `strokeWidth` 1.75. Sin emojis como iconos.

## Librerias
- Sin librerias de componentes de interfaz (NativeBase, Tamagui, NativeWind): `StyleSheet` + tema.
- Graficos con `react-native-gifted-charts`.

## Componentes
En `src/componentes/`, con los nombres del marco "Componentes 2.0" de Figma (53:4). La lista con nodos esta en `../api/docs/pantallas.md`:
- `Boton` 8:77 (primario, secundario, peligro y texto) · `CampoTexto` = Campo 65:189 (normal, foco, error, bloqueado) · `Icono` = Iconos 2.0 53:5.
- Reserva: `EncabezadoPaso` 65:314 (barra con rayas) · `OpcionTarjeta` 65:332 · `ChipHora` 53:37 · `DiaCalendario` 57:148 · `BarraInferior` 56:184 · `Aviso` 69:520 · `Perforado` y `FilaDato` (ticket, 70:444).
- Explorar y detalle: `TarjetaBarberia` 53:38 · `Chip` 3:25/3:27 · `Pestanas` 56:155.
- Navegación: `NavFlotante` 70:842 (cliente, con `MarcoNavCliente`, que suma el velo) · `NavBarbero` 77:1022.

## Marca
"El corte" va en maximo 3 lugares (`../api/docs/identidad-visual.md` §6).

## Movimiento (D-26)
- Tokens en `src/tema/movimiento.ts`; reglas en `../api/docs/identidad-visual.md` §6.1.
- Animaciones con Reanimated (`entering` de layout y `useSharedValue` con `.set()`/`.get()`); siempre con `useReducedMotion()`.
- Respuesta háptica con `src/utilidades/haptica.ts` (toque al presionar, éxito al confirmar, error al fallar).
- Componentes base: `Boton`, `CampoTexto`, `Aviso`, `CorteDiagonal`, `Entrada`, `PantallaFormulario`, `PantallaCarga`.
- App 2.0: la barra de `EncabezadoPaso` avanza desde el paso anterior; `OpcionTarjeta`, `ChipHora`, `DiaCalendario`, `Pestanas` y las navegaciones dan `haptica.toque()` al elegir; el contenido nuevo entra con `Entrada` (acepta `estilo` para celdas de una grilla).

