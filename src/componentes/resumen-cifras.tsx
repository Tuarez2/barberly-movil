import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

export type TonoCifra = 'tinta' | 'exito' | 'acento';

export interface Cifra {
  clave: string;
  valor: string;
  texto: string;
  tono?: TonoCifra;
}

interface PropiedadesResumenCifras {
  cifras: readonly Cifra[];
  testID?: string;
  animar?: boolean;
  enfocada?: boolean;
  pie?: ReactNode;
}

// Resumen del día o de la semana del barbero (App 2.0, 60:157 y 77:1124): tres cifras en tarjetas
// iguales; cada una se lee como "8 citas".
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

export function ResumenCifras({
  cifras,
  testID,
  animar = false,
  enfocada = true,
  pie,
}: PropiedadesResumenCifras) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const color: Record<TonoCifra, string> = {
    tinta: colores.colorTinta,
    exito: colores.colorExito,
    acento: colores.colorAcentoTexto,
  };

  return (
    <View style={estilos.bloque} testID={testID}>
      <View style={estilos.fila}>
        {cifras.map((cifra) => (
          <View
            key={cifra.clave}
            accessible
            accessibilityLabel={textos.agenda.etiquetaResumen(cifra.valor, cifra.texto)}
            style={[
              estilos.tarjeta,
              animar && cifra.valor.startsWith('$') && estilos.tarjetaImporte,
              { backgroundColor: colores.colorSuperficie },
            ]}
            testID={testID ? `${testID}-${cifra.clave}` : undefined}
          >
            {animar && !reducir ? (
              <CifraAscendente
                valor={cifra.valor}
                color={color[cifra.tono ?? 'tinta']}
                animar={enfocada}
              />
            ) : (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  animar ? tipografia.cifraAgenda : estilos.valor,
                  { color: color[cifra.tono ?? 'tinta'] },
                ]}
              >
                {cifra.valor}
              </Text>
            )}
            <Text
              numberOfLines={1}
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            >
              {cifra.texto}
            </Text>
          </View>
        ))}
      </View>
      {pie}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio2 },
  fila: { flexDirection: 'row', gap: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    flex: 1,
    paddingLeft: espacios.espacioOpcion,
    paddingRight: espacios.espacio2,
    paddingVertical: espacios.espacioCompacto,
  },
  tarjetaImporte: { flex: 1.55 },
  valor: {
    ...tipografia.titulo,
    fontFamily: tipografia.cifraAgenda.fontFamily,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.24,
  },
});
