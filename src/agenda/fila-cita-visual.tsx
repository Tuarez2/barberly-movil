// Pieza visual compartida de una fila de cita (D-108, D-113, T10.137): columna izquierda con hora
// y duración, columna derecha con cliente, servicio y marca/estado opcional. La comparten
// AgendaLista (Hoy y Cierre del día) y la vista de conflicto de Bloquear horario.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { MarcaCliente } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

// Alto mínimo igual para todas las citas, dure lo que dure (≥ 64 dp, tocable). Con la fuente grande
// la fila crece; nunca se fija una altura.
export const ALTO_MINIMO_FILA_CITA = 64;
export const ANCHO_HORA_CITA = 68;
// La columna de la hora tiene ancho fijo: su texto no crece más que esto con la fuente del sistema.
export const ESCALA_MAXIMA_HORA_CITA = 1.2;

const tl = textos.agenda.lista;

export interface PropiedadesContenidoFilaCita {
  hora: string;
  duracionTexto: string;
  nombre: string;
  servicio: string;
  marca?: MarcaCliente | null;
  colorHora?: string;
  colorNombre?: string;
  metaDerecha?: ReactNode;
  testIDHora?: string;
  testIDDuracion?: string;
  testIDServicio?: string;
  testIDMarca?: string;
}

export function ContenidoFilaCita({
  hora,
  duracionTexto,
  nombre,
  servicio,
  marca = null,
  colorHora,
  colorNombre,
  metaDerecha,
  testIDHora,
  testIDDuracion,
  testIDServicio,
  testIDMarca,
}: PropiedadesContenidoFilaCita) {
  const { colores } = useTema();
  const tintaHora = colorHora ?? colores.colorTinta;
  const tintaNombre = colorNombre ?? colores.colorTinta;

  return (
    <>
      <View style={estilosFilaCita.columnaHora}>
        <Text
          maxFontSizeMultiplier={ESCALA_MAXIMA_HORA_CITA}
          style={[tipografia.hora, { color: tintaHora }]}
          testID={testIDHora}
        >
          {hora}
        </Text>
        <Text
          maxFontSizeMultiplier={ESCALA_MAXIMA_HORA_CITA}
          style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          testID={testIDDuracion}
        >
          {duracionTexto}
        </Text>
      </View>
      <View style={estilosFilaCita.datos}>
        <View style={estilosFilaCita.filaNombre}>
          <Text
            numberOfLines={1}
            style={[tipografia.textoChicoFuerte, estilosFilaCita.nombre, { color: tintaNombre }]}
          >
            {nombre}
          </Text>
          {metaDerecha}
        </View>
        <Text
          numberOfLines={1}
          style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
          testID={testIDServicio}
        >
          {servicio}
          {marca ? (
            <Text
              style={marca === 'AUSENCIAS' ? { color: colores.colorAviso } : undefined}
              testID={testIDMarca}
            >
              {` · ${tl.marca[marca]}`}
            </Text>
          ) : null}
        </Text>
      </View>
    </>
  );
}

export const estilosFilaCita = StyleSheet.create({
  fila: {
    alignItems: 'stretch',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: ALTO_MINIMO_FILA_CITA,
    overflow: 'hidden',
  },
  columnaHora: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingLeft: espacios.espacioOpcion,
    paddingVertical: espacios.espacio2,
    width: ANCHO_HORA_CITA,
  },
  datos: {
    flex: 1,
    gap: 1,
    justifyContent: 'center',
    paddingRight: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  filaNombre: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  nombre: { flexShrink: 1 },
});
