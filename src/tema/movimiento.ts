// docs/identidad-visual.md §6.1 (D-26). Si cambia un valor, se cambia alli.
import { Easing } from 'react-native-reanimated';

export const movimiento = {
  duracionRapida: 150,
  duracionBase: 250,
  duracionLenta: 400,
  duracionGiroPoste: 800,
  duracionGiro: 900,
  escalonado: 40,
  // D-142: la cascada tiene como máximo 4 pasos; los demás entran con el cuarto.
  pasosCascada: 4,
  opacidadAtenuada: 0.45,
  desplazamientoEntrada: 8,
  escalaPresionado: 0.97,
  opacidadPresionado: 0.1,
  duracionCifras: 600,
  perspectivaTicket: 1000,
  giroTicket: 75,
  giroSello: '-8deg',
  escalaEntradaSello: 1.4,
  resorteSuave: { damping: 18, stiffness: 180 },
  resorteFirme: { damping: 20, stiffness: 320 },
  curvaSalida: Easing.out(Easing.cubic),
} as const;
