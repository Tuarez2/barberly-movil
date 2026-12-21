// Un día de Semana Premium (D-113, T10.136; AGE-02): día y número a la izquierda, citas y dato
// contextual arriba + FranjaDia abajo (o candado con motivo en bloqueos de día completo, o
// «No trabajas»). Hoy lleva barra lateral roja de 4 px; lo pasado se atenúa por color de texto,
// nunca con opacidad. Se retiran MarcaClienteChip y el horario visible (sigue en accessibilityLabel).
import { StyleSheet, Text, View } from 'react-native';

import type { EjeFranja, TramoFranja } from '@/agenda/franja-dia';
import { espacios, radios, tipografia, useTema } from '@/tema';

import { FilaPresionable } from './fila-presionable';
import { FranjaDia } from './franja-dia';
import { Icono } from './icono';

export const ANCHO_COLUMNA_FECHA_SEMANA = 40;
const GROSOR_BARRA_HOY = 4;
const TAMANO_FLECHA = 16;
const TAMANO_CANDADO = 15;

export interface DatoDerechoDia {
  texto: string;
  tono: 'tinta' | 'secundario' | 'aviso';
}

interface PropiedadesFilaDiaSemana {
  diaSemana: string;
  dia: string;
  esHoy: boolean;
  esPasado: boolean;
  // Bloqueo que cubre el día entero (sin jornada ni citas): muestra candado y motivo.
  bloqueoTexto?: string | null;
  // Sin jornada, sin citas y sin bloqueo de día completo: muestra «No trabajas».
  noTrabajasTexto?: string | null;
  // "5 citas" o "Sin citas" cuando hay jornada o citas.
  textoCitas?: string | null;
  datoDerecho?: DatoDerechoDia | null;
  tramos?: readonly TramoFranja[];
  eje?: EjeFranja;
  ahoraMinutos?: number | null;
  etiqueta: string;
  pista: string;
  alPresionar: () => void;
  testID?: string;
}

export function FilaDiaSemana({
  diaSemana,
  dia,
  esHoy,
  esPasado,
  bloqueoTexto = null,
  noTrabajasTexto = null,
  textoCitas = null,
  datoDerecho = null,
  tramos = [],
  eje,
  ahoraMinutos = null,
  etiqueta,
  pista,
  alPresionar,
  testID,
}: PropiedadesFilaDiaSemana) {
  const { colores } = useTema();
  const esBloqueado = Boolean(bloqueoTexto);
  const esSinTrabajo = Boolean(noTrabajasTexto) && !esBloqueado;
  const atenuado = esPasado || esSinTrabajo || esBloqueado;

  const colorDato = datoDerecho
    ? datoDerecho.tono === 'aviso'
      ? colores.colorAviso
      : datoDerecho.tono === 'secundario'
        ? colores.colorTextoSecundario
        : colores.colorTinta
    : colores.colorTinta;

  return (
    <FilaPresionable
      etiqueta={etiqueta}
      pista={pista}
      alPresionar={alPresionar}
      testID={testID}
      estilo={[
        estilos.fila,
        {
          backgroundColor: esBloqueado ? colores.colorBorde : colores.colorSuperficie,
          borderColor: esBloqueado ? colores.colorBorde : colores.colorBorde,
        },
        esHoy && {
          borderLeftColor: colores.colorPrimario,
          borderLeftWidth: GROSOR_BARRA_HOY,
        },
      ]}
    >
      <View style={estilos.fecha}>
        <Text
          maxFontSizeMultiplier={1.2}
          style={[
            tipografia.bloqueFecha,
            estilos.diaSemana,
            { color: esHoy ? colores.colorTextoPrimario : colores.colorTextoSecundario },
          ]}
        >
          {diaSemana}
        </Text>
        <Text
          maxFontSizeMultiplier={1.2}
          style={[
            estilos.numero,
            { color: atenuado ? colores.colorTextoSecundario : colores.colorTinta },
          ]}
        >
          {dia}
        </Text>
      </View>

      <View style={estilos.centro}>
        {esBloqueado ? (
          <View style={estilos.filaBloqueo}>
            <Icono nombre="candado" color={colores.colorTextoSecundario} tamano={TAMANO_CANDADO} />
            <Text
              numberOfLines={2}
              style={[
                tipografia.textoChicoMedio,
                estilos.textoBloqueo,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {bloqueoTexto}
            </Text>
          </View>
        ) : esSinTrabajo ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {noTrabajasTexto}
          </Text>
        ) : (
          <View style={estilos.cuerpoDia}>
            <View style={estilos.encabezadoDia}>
              <Text
                style={[
                  tipografia.detalleFuerte,
                  estilos.textoCitas,
                  { color: esPasado ? colores.colorTextoSecundario : colores.colorTinta },
                ]}
              >
                {textoCitas}
              </Text>
              {datoDerecho ? (
                <Text style={[tipografia.detalleFuerte, estilos.datoDerecho, { color: colorDato }]}>
                  {datoDerecho.texto}
                </Text>
              ) : null}
            </View>
            {eje ? (
              <FranjaDia
                tramos={tramos}
                inicio={eje.inicio}
                fin={eje.fin}
                alto={10}
                ahora={esHoy ? ahoraMinutos : null}
                testID={testID ? `franja-${testID}` : undefined}
              />
            ) : null}
          </View>
        )}
      </View>

      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 62,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacioCompacto,
  },
  fecha: { alignItems: 'center', width: ANCHO_COLUMNA_FECHA_SEMANA },
  diaSemana: { textTransform: 'uppercase' },
  numero: { ...tipografia.tituloSeccion, fontVariant: ['tabular-nums'] },
  centro: { flex: 1, justifyContent: 'center' },
  cuerpoDia: { gap: espacios.espacio2 },
  encabezadoDia: {
    alignItems: 'center',
    columnGap: espacios.espacio2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 2,
  },
  textoCitas: { flexShrink: 1 },
  datoDerecho: { flexShrink: 1, fontVariant: ['tabular-nums'] },
  filaBloqueo: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
  textoBloqueo: { flex: 1 },
});
