import { StyleSheet, Text, View } from 'react-native';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { coloresDeSeleccion, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Presionable } from './presion';

export type VarianteDiaCalendario = 'compacto' | 'premium';

interface PropiedadesDiaCalendario {
  diaSemana: string;
  dia: string;
  etiqueta: string;
  pista?: string;
  seleccionado: boolean;
  // Un día sin horario libre se muestra apagado pero se puede tocar para la lista de espera (NOT-04).
  disponible: boolean;
  // Variante premium (D-110, D-145): 64×88 con «N libres» si quedan de 1 a 4 horas, «Lleno», «Tu cita»
  // (D-112) o «Cerrado» (`textoCerrado` lo cambia por «No está» cuando falta solo el barbero).
  // Si se pasa `nota` (Bloquear horario, D-113), se muestra ese texto en su lugar («N citas»,
  // «1 cita», «Libre», «Cerrado», «Bloqueado», o cadena vacía mientras carga para reservar espacio).
  variante?: VarianteDiaCalendario;
  libres?: number;
  cerrado?: boolean;
  textoCerrado?: string;
  soloCruzaConTusCitas?: boolean;
  nota?: string | null;
  alPresionar: () => void;
  testID?: string;
}

// Medidas del día en la tira semanal (App 2.0, Figma 57:148); el esqueleto usa las mismas.
export const ANCHO_DIA = 47;
export const ALTO_DIA = 72;
// Medidas de la tira en Reserva Premium (D-110).
export const ANCHO_DIA_PREMIUM = 64;
export const ALTO_DIA_PREMIUM = 88;
export const OPACIDAD_BLOQUEADO = 0.55;
const OPACIDAD_LLENO = 0.6;
const OPACIDAD_CERRADO = 0.4;
// D-145: hasta esta cantidad de horas libres el día avisa «N libres»; con más no dice nada.
const MAXIMO_POCOS = 4;

// Día de la tira semanal (Reserva y Bloquear, T8.58; variante Premium en D-110): día de la semana y
// número en Fraunces. D-26: baja a 0,97 con resorte firme y da un toque; con "reducir movimiento"
// no escala.
export function DiaCalendario({
  diaSemana,
  dia,
  etiqueta,
  pista,
  seleccionado,
  disponible,
  variante = 'compacto',
  libres,
  cerrado = false,
  textoCerrado = textos.reserva.fechaHora.cerrado,
  soloCruzaConTusCitas = false,
  nota,
  alPresionar,
  testID,
}: PropiedadesDiaCalendario) {
  const { colores } = useTema();
  const seleccion = coloresDeSeleccion(colores);
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const esPremium = variante === 'premium';
  const usaNota = nota !== undefined;
  const deshabilitado = esPremium && cerrado;
  const libresReales = libres ?? (disponible ? MAXIMO_POCOS + 1 : 0);
  const esLleno = esPremium && !usaNota && !cerrado && libresReales === 0;

  const animarA = (valor: number) => {
    if (!reducir && !deshabilitado) escala.set(withSpring(valor, movimiento.resorteFirme));
  };

  const colorSemana =
    seleccionado && !deshabilitado ? seleccion.texto : colores.colorTextoSecundario;
  const colorNumero =
    seleccionado && !deshabilitado
      ? seleccion.texto
      : esPremium
        ? cerrado || esLleno
          ? colores.colorTextoSecundario
          : colores.colorTinta
        : disponible
          ? colores.colorTinta
          : colores.colorBorde;

  const colorNota = seleccionado && !deshabilitado ? seleccion.texto : colores.colorTextoSecundario;

  const estiloOpacidad = esPremium
    ? cerrado
      ? estilos.cerrado
      : esLleno && !seleccionado
        ? estilos.lleno
        : undefined
    : !disponible && !seleccionado
      ? estilos.bloqueado
      : undefined;

  return (
    <Presionable
      estiloPresion={estiloAnimado}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={deshabilitado ? undefined : pista}
      accessibilityState={{
        selected: deshabilitado ? false : seleccionado,
        ...(esPremium ? { disabled: deshabilitado } : {}),
      }}
      disabled={esPremium ? deshabilitado : undefined}
      testID={testID}
      onPressIn={() => animarA(movimiento.escalaPresionado)}
      onPressOut={() => animarA(1)}
      onPress={() => {
        if (deshabilitado) return;
        haptica.toque();
        alPresionar();
      }}
      estilo={[
        esPremium ? estilos.diaPremium : estilos.dia,
        esPremium && usaNota && estilos.diaPremiumConNota,
        seleccionado && !deshabilitado
          ? { backgroundColor: seleccion.fondo, borderColor: seleccion.borde }
          : { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        estiloOpacidad,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[esPremium ? tipografia.bloqueFecha : tipografia.ayuda, { color: colorSemana }]}
      >
        {diaSemana}
      </Text>
      <Text style={[tipografia.numeroDia, { color: colorNumero }]}>{dia}</Text>
      {esPremium ? (
        <View style={estilos.indicador}>
          {usaNota ? (
            nota ? (
              <Text
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.1}
                minimumFontScale={0.9}
                numberOfLines={1}
                style={[estilos.notaPremium, { color: colorNota }]}
                testID={testID ? `${testID}-nota` : undefined}
              >
                {nota}
              </Text>
            ) : null
          ) : cerrado ? (
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              numberOfLines={1}
              style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            >
              {textoCerrado}
            </Text>
          ) : esLleno ? (
            <Text
              numberOfLines={1}
              style={[
                tipografia.ayuda,
                { color: seleccionado ? seleccion.texto : colores.colorTextoSecundario },
              ]}
            >
              {soloCruzaConTusCitas
                ? textos.reserva.fechaHora.diaTuCita
                : textos.reserva.fechaHora.lleno}
            </Text>
          ) : libresReales <= MAXIMO_POCOS ? (
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              numberOfLines={1}
              style={[
                tipografia.ayuda,
                { color: seleccionado ? seleccion.texto : colores.colorAviso },
              ]}
              testID={testID ? `${testID}-libres` : undefined}
            >
              {textos.reserva.fechaHora.libresBloque(libresReales)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Presionable>
  );
}

const estilos = StyleSheet.create({
  dia: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio1,
    height: ALTO_DIA,
    justifyContent: 'center',
    width: ANCHO_DIA,
  },
  diaPremium: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio1,
    justifyContent: 'center',
    minHeight: ALTO_DIA_PREMIUM,
    paddingHorizontal: espacios.espacio1,
    paddingVertical: espacios.espacio2,
    width: ANCHO_DIA_PREMIUM,
  },
  // Con nota textual («Bloqueado», «10 citas») reduce el relleno lateral para caber en 64 px a 1,3×.
  diaPremiumConNota: { paddingHorizontal: 2 },
  indicador: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: tipografia.ayuda.lineHeight,
    width: '100%',
  },
  notaPremium: {
    ...tipografia.ayuda,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  bloqueado: { opacity: OPACIDAD_BLOQUEADO },
  lleno: { opacity: OPACIDAD_LLENO },
  cerrado: { opacity: OPACIDAD_CERRADO },
});
