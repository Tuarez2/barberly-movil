// D-142 (T10.318): la navegación usa los colores de la app. Sin esto, las escenas y pilas sin fondo
// propio heredan el gris claro del tema por defecto y destellan al cambiar de pantalla en oscuro.
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { type ReactNode, useEffect, useMemo } from 'react';

import { type ModoTema, useTema } from '@/tema';
import type { ColoresTema } from '@/tema/colores';

export function temaNavegacion(modo: ModoTema, colores: ColoresTema) {
  const base = modo === 'oscuro' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      primary: colores.colorPrimario,
      background: colores.colorFondo,
      card: colores.colorSuperficie,
      text: colores.colorTinta,
      border: colores.colorBorde,
      notification: colores.colorAviso,
    },
  };
}

export function TemaNavegacion({ children }: { children: ReactNode }) {
  const { modo, colores } = useTema();
  const tema = useMemo(() => temaNavegacion(modo, colores), [modo, colores]);

  // La ventana de Android, detrás de todo: cubre el teléfono en claro con la app en oscuro. Si
  // falla, se queda como estaba.
  useEffect(() => {
    void Promise.resolve()
      .then(() => SystemUI.setBackgroundColorAsync(colores.colorFondo))
      .catch(() => undefined);
  }, [colores.colorFondo]);

  return <ThemeProvider value={tema}>{children}</ThemeProvider>;
}
