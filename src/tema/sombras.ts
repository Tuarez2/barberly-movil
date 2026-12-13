// docs/identidad-visual.md §4: sin sombras difusas en tarjetas (borde 1 px + fondo/superficie).
// Solo existen sombraHoja (hoja inferior: negro 12 %, y -4 px, radio 16 px) y sombraNav (navegación
// flotante de la App 2.0: colorTinta al 28 %, y 12 px, radio 14 px).
export const sombras = {
  sombraHoja: {
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
  sombraNav: {
    elevation: 8,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
  },
} as const;
