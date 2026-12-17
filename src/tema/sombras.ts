// docs/identidad-visual.md §4: sin sombras difusas en tarjetas (borde 1 px + fondo/superficie).
// Las hojas y el menú flotante tienen sombra. En claro la del menú es más tenue.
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
  sombraNavClara: {
    elevation: 2,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
} as const;
