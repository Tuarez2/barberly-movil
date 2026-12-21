// Selector de hora en HojaInferior (Bloquear horario y Editar mi día, D-113, D-100):
// cuadrícula de 5 columnas para horas y 4 columnas para minutos (:00 :15 :30 :45), usando
// `coloresDeSeleccion` para la opción activa. Al elegir una hora se marca automáticamente su primer
// minuto válido; el barbero puede cambiarlo antes de confirmar.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type GrupoHoraValida, MINUTOS_BLOQUE, type MinutoBloque } from '@/agenda/bloqueos';
import { Boton } from '@/componentes/boton';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { coloresDeSeleccion, espacios, radios, tipografia, useTema } from '@/tema';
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

const COLUMNAS_HORA = 5;
const ALTO_MAXIMO_HORAS = 216;
const ALTO_CELDA_HORA = 44;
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

function dividirEnFilas<T>(elementos: readonly T[], columnas: number): (T | null)[][] {
  const filas: (T | null)[][] = [];
  for (let indice = 0; indice < elementos.length; indice += columnas) {
    const fila: (T | null)[] = elementos.slice(indice, indice + columnas);
    while (fila.length < columnas) fila.push(null);
    filas.push(fila);
  }
  return filas;
}

export function HojaSelectorHora({
  visible,
  titulo,
  grupos,
  valorActual,
  alElegir,
  alCerrar,
}: PropiedadesHojaSelectorHora) {
  const { modo, colores } = useTema();
  const seleccionTema = coloresDeSeleccion(modo, colores);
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
  const filasHoras = dividirEnFilas(grupos, COLUMNAS_HORA);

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
        <View style={estilos.secciones}>
          <View style={estilos.seccion}>
            <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
              {t.horasEtiqueta}
            </Text>
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={estilos.scrollHoras}
              contentContainerStyle={estilos.cuadriculaHoras}
              testID="lista-horas-hoja"
            >
              {filasHoras.map((fila, indiceFila) => (
                <View key={indiceFila} style={estilos.fila}>
                  {fila.map((grupo, indiceCol) => {
                    if (!grupo) {
                      return <View key={`vacio-${indiceCol}`} style={estilos.celdaVacia} />;
                    }
                    const seleccionada = grupo.hora === horaActiva;
                    return (
                      <Pressable
                        key={grupo.hora}
                        accessibilityRole="radio"
                        accessibilityLabel={`${grupo.hora} horas`}
                        accessibilityState={{ selected: seleccionada }}
                        onPress={() => elegirHoraBase(grupo)}
                        style={[
                          estilos.celdaHora,
                          {
                            backgroundColor: seleccionada
                              ? seleccionTema.fondo
                              : colores.colorSuperficie,
                            borderColor: seleccionada ? seleccionTema.borde : colores.colorBorde,
                          },
                        ]}
                        testID={`hora-base-${grupo.hora}`}
                      >
                        <Text
                          maxFontSizeMultiplier={1.2}
                          style={[
                            tipografia.hora,
                            { color: seleccionada ? seleccionTema.texto : colores.colorTinta },
                          ]}
                        >
                          {grupo.hora}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </View>

          <View style={estilos.seccion}>
            <Text style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}>
              {t.minutosEtiqueta}
            </Text>
            <View style={estilos.fila} testID="lista-minutos-hoja">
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
                          ? seleccionTema.fondo
                          : colores.colorSuperficie,
                        borderColor: seleccionado ? seleccionTema.borde : colores.colorBorde,
                      },
                      !habilitado && estilos.minutoDeshabilitado,
                    ]}
                    testID={`minuto-${minuto}`}
                  >
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={[
                        tipografia.hora,
                        {
                          color: seleccionado
                            ? seleccionTema.texto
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
  secciones: { gap: espacios.espacio4 },
  seccion: { gap: espacios.espacio2 },
  scrollHoras: { maxHeight: ALTO_MAXIMO_HORAS },
  cuadriculaHoras: { gap: espacios.espacio2 },
  fila: { flexDirection: 'row', gap: espacios.espacio2 },
  celdaHora: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: ALTO_CELDA_HORA,
    paddingHorizontal: espacios.espacio1,
  },
  celdaVacia: { flex: 1 },
  botonMinuto: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: ALTO_MINUTO,
    paddingHorizontal: espacios.espacio1,
  },
  minutoDeshabilitado: { opacity: 0.4 },
});
