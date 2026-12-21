import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { movimiento, tipografia } from '@/tema';

// Conteo ascendente compartido por el resumen de Hoy y Semana (D-26, D-104, D-113).
export function useCifraAnimada(destino: number, animar: boolean): number {
  const reducir = useReducedMotion();
  const animacionActiva = animar && !reducir;
  const [visible, setVisible] = useState(() => (animacionActiva ? 0 : destino));
  const ultimo = useRef(visible);

  useEffect(() => {
    if (!animacionActiva) ultimo.current = destino;
    const desde = ultimo.current;
    const inicio = performance.now();
    let cuadro = requestAnimationFrame(function avanzar() {
      const progreso =
        animacionActiva && desde !== destino
          ? Math.min(1, (performance.now() - inicio) / movimiento.duracionCifras)
          : 1;
      const valor = Math.round(desde + (destino - desde) * progreso);
      ultimo.current = valor;
      setVisible(valor);
      if (progreso < 1) cuadro = requestAnimationFrame(avanzar);
    });
    return () => cancelAnimationFrame(cuadro);
  }, [animacionActiva, destino]);

  return animacionActiva ? visible : destino;
}

export function CifraAscendente({
  valor,
  color,
  animar = true,
}: {
  valor: string;
  color: string;
  animar?: boolean;
}) {
  const dinero = valor.startsWith('$');
  const destino = dinero ? Math.round(Number(valor.slice(1)) * 100) : Number(valor);
  const visible = useCifraAnimada(destino, animar);

  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[tipografia.cifraAgenda, { color }]}
      testID="cifra-ascendente"
    >
      {dinero ? `$${(visible / 100).toFixed(2)}` : String(visible)}
    </Text>
  );
}
