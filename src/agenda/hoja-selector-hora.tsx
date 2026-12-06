// Selector de hora en HojaInferior para Bloquear horario: columna desplazable con horas que tienen
// al menos un minuto válido y 4 botones de minutos (:00 :15 :30 :45). Al elegir una hora se marca
// automáticamente su primer minuto válido; el barbero puede cambiarlo antes de confirmar.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type GrupoHoraValida, MINUTOS_BLOQUE, type MinutoBloque } from '@/agenda/bloqueos';
import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

interface PropiedadesHojaSelectorHora {
  visible: boolean;
  titulo: string;
  grupos: readonly GrupoHoraValida[];
  valorActual: string;
  alElegir: (hora: string) => void;
  alCerrar: () => void;
}

const ALTO_LISTA_HORAS = 216;
const ALTO_FILA_HORA = 44;
const ALTO_MINUTO = 48;

function seleccionInicial(grupos: readonly GrupoHoraValida[], valorActual: string) {
  if (grupos.length === 0) return { hora: '', minuto: '' as MinutoBloque | '' };
  const [horaActual, minutoActual] = valorActual.split(':') as [string, MinutoBloque | undefined];
  const grupoActual = grupos.find(
    (grupo) => grupo.hora === horaActual && minutoActual && grupo.minutos.includes(minutoActual),
  );
  if (grupoActual && minutoActual) return { hora: grupoActual.hora, minuto: minutoActual };
  const primero = grupos[0]!;
  return { hora: primero.hora, minuto: primero.minutos[0]! };
}

export function HojaSelectorHora({
  visible,
  titulo,
  grupos,
  valorActual,
  alElegir,
  alCerrar,
}: PropiedadesHojaSelectorHora) {
  const { colores } = useTema();
  const t = textos.bloqueos;
  const [visiblePrevio, setVisiblePrevio] = useState(visible);
  const [seleccion, setSeleccion] = useState(() => seleccionInicial(grupos, valorActual));

  // Al abrirse la hoja, sincroniza la selección inicial sin esperar a un efecto posterior.
  if (visible !== visiblePrevio) {
    setVisiblePrevio(visible);
    if (visible) {
      setSeleccion(seleccionInicial(grupos, valorActual));
    }
  }

  const grupoActivo = grupos.find((grupo) => grupo.hora === seleccion.hora) ?? grupos[0];
  const horaActiva = grupoActivo?.hora ?? '';
  const minutoActivo =
    grupoActivo && seleccion.minuto && grupoActivo.minutos.includes(seleccion.minuto)
      ? seleccion.minuto
      : (grupoActivo?.minutos[0] ?? '');
  const horaCompleta = horaActiva && minutoActivo ? `${horaActiva}:${minutoActivo}` : '';

  const elegirHoraBase = (grupo: GrupoHoraValida) => {
    haptica.toque();
    // Al cambiar de hora se marca automáticamente su primera opción de minutos válida.
    setSeleccion({ hora: grupo.hora, minuto: grupo.minutos[0]! });
  };

  const elegirMinuto = (minuto: MinutoBloque) => {
    if (!grupoActivo || !grupoActivo.minutos.includes(minuto)) return;
    haptica.toque();
    setSeleccion({ hora: grupoActivo.hora, minuto });
  };

  return (
    <HojaInferior
      visible={visible}
      alCerrar={alCerrar}
      etiquetaCerrar={t.cerrarSelector}
      testID="hoja-selector-hora"
    >
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
      >
        {titulo}
      </Text>

      {grupos.length === 0 ? (
        <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
          {t.sinHorasDisponibles}
        </Text>
      ) : (
        <View style={estilos.columnas}>
          <View style={estilos.columnaHoras}>
            <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
              {t.horasEtiqueta}
            </Text>
            <ScrollView
              showsVerticalScrollIndicator
              style={[
                estilos.listaHoras,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              contentContainerStyle={estilos.contenidoHoras}
              testID="lista-horas-hoja"
            >
              {grupos.map((grupo) => {
                const seleccionada = grupo.hora === horaActiva;
                return (
                  <Pressable
                    key={grupo.hora}
                    accessibilityRole="radio"
                    accessibilityLabel={`${grupo.hora} horas`}
                    accessibilityState={{ selected: seleccionada }}
                    onPress={() => elegirHoraBase(grupo)}
                    style={[
                      estilos.filaHora,
                      seleccionada && { backgroundColor: colores.colorPrimario },
                    ]}
                    testID={`hora-base-${grupo.hora}`}
                  >
                    <Text
                      style={[
                        tipografia.hora,
                        { color: seleccionada ? colores.colorSobrePrimario : colores.colorTinta },
                      ]}
                    >
                      {`${grupo.hora} h`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={estilos.columnaMinutos}>
            <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
              {t.minutosEtiqueta}
            </Text>
            <View style={estilos.listaMinutos} testID="lista-minutos-hoja">
              {MINUTOS_BLOQUE.map((minuto) => {
                const habilitado = Boolean(grupoActivo?.minutos.includes(minuto));
                const seleccionado = habilitado && minutoActivo === minuto;
                return (
                  <Pressable
                    key={minuto}
                    accessibilityRole="radio"
                    accessibilityLabel={`${horaActiva}:${minuto}`}
                    accessibilityState={{ selected: seleccionado, disabled: !habilitado }}
                    disabled={!habilitado}
                    onPress={() => elegirMinuto(minuto)}
                    style={[
                      estilos.botonMinuto,
                      {
                        backgroundColor: seleccionado
                          ? colores.colorPrimario
                          : colores.colorSuperficie,
                        borderColor: seleccionado ? colores.colorPrimario : colores.colorBorde,
                      },
                      !habilitado && estilos.minutoDeshabilitado,
                    ]}
                    testID={`minuto-${minuto}`}
                  >
                    <Text
                      style={[
                        tipografia.hora,
                        {
                          color: seleccionado
                            ? colores.colorSobrePrimario
                            : habilitado
                              ? colores.colorTinta
                              : colores.colorTextoSecundario,
                        },
                      ]}
                    >
                      {`:${minuto}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {horaCompleta ? (
        <Boton
          etiqueta={t.usarHora(horaCompleta)}
          alPresionar={() => {
            alElegir(horaCompleta);
            alCerrar();
          }}
          testID="boton-confirmar-hora"
        />
      ) : null}
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  columnas: { flexDirection: 'row', gap: espacios.espacio3 },
  columnaHoras: { flex: 1, gap: espacios.espacio2 },
  columnaMinutos: { flex: 1, gap: espacios.espacio2 },
  listaHoras: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    maxHeight: ALTO_LISTA_HORAS,
  },
  contenidoHoras: { gap: espacios.espacio1, padding: espacios.espacio1 },
  filaHora: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    justifyContent: 'center',
    minHeight: ALTO_FILA_HORA,
    paddingHorizontal: espacios.espacio3,
  },
  listaMinutos: { gap: espacios.espacio2 },
  botonMinuto: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: ALTO_MINUTO,
    paddingHorizontal: espacios.espacio3,
  },
  minutoDeshabilitado: { opacity: 0.4 },
});
