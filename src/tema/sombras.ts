// docs/identidad-visual.md §4: sin sombras difusas, salvo la hoja inferior y la navegación
// flotante de la App 2.0. El color sale de colorTinta al usarla.
export const sombras = {
  sombraNav: {
    elevation: 8,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
  },
} as const;
