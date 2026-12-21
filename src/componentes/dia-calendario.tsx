import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { coloresDeSeleccion, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export type VarianteDiaCalendario = 'compacto' | 'premium';

interface PropiedadesDiaCalendario {
  diaSemana: string;
  dia: string;
  etiqueta: string;
  pista?: string;
  seleccionado: boolean;
  // Un día sin horario libre se muestra apagado pero se puede tocar para la lista de espera (NOT-04).
  disponible: boolean;
  // Variante premium (D-110): 64×88 con puntos según `libres`, «Lleno», «Tu cita» (D-112) o «Cerrado».
  // Si se pasa `nota` (Bloquear horario, D-113), reemplaza los puntos por ese texto («N citas»,
  // «1 cita», «Libre», «Cerrado», «Bloqueado», o cadena vacía mientras carga para reservar espacio).
  variante?: VarianteDiaCalendario;
  libres?: number;
  cerrado?: boolean;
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
const TAMANO_PUNTO = 5;
const UMBRAL_MUCHOS = 8;
const UMBRAL_MEDIOS = 3;

// Umbrales de puntos en Reserva Premium (D-110): 3 si ≥ 8, 2 si 3–7, 1 si 1–2, 0 sin puntos.
export function puntosDeDisponibilidad(libres: number): 0 | 1 | 2 | 3 {
  if (libres >= UMBRAL_MUCHOS) return 3;
  if (libres >= UMBRAL_MEDIOS) return 2;
  if (libres >= 1) return 1;
  return 0;
}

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
  soloCruzaConTusCitas = false,
  nota,
  alPresionar,
  testID,
}: PropiedadesDiaCalendario) {
  const { modo, colores } = useTema();
  const seleccion = coloresDeSeleccion(modo, colores);
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const esPremium = variante === 'premium';
  const usaNota = nota !== undefined;
  const deshabilitado = esPremium && cerrado;
  const libresReales = libres ?? (disponible ? UMBRAL_MUCHOS : 0);
  const puntos = esPremium && !usaNota && !cerrado ? puntosDeDisponibilidad(libresReales) : 0;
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

  const colorPunto = seleccionado
    ? seleccion.texto
    : puntos === 1
      ? modo === 'claro'
        ? colores.colorAcentoTexto
        : colores.colorAcento
      : colores.colorTinta;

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
    <Animated.View style={estiloAnimado}>
      <Pressable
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
        style={[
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
                numberOfLines={1}
                style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
              >
                {textos.reserva.fechaHora.cerrado}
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
            ) : (
              <View style={estilos.filaPuntos} testID={testID ? `${testID}-puntos` : undefined}>
                {Array.from({ length: puntos }, (_, indice) => (
                  <View
                    key={indice}
                    style={[estilos.punto, { backgroundColor: colorPunto }]}
                    testID={testID ? `${testID}-punto-${indice}` : undefined}
                  />
                ))}
              </View>
            )}
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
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
  filaPuntos: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
    justifyContent: 'center',
  },
  punto: {
    borderRadius: radios.radioTotal,
    height: TAMANO_PUNTO,
    width: TAMANO_PUNTO,
  },
  bloqueado: { opacity: OPACIDAD_BLOQUEADO },
  lleno: { opacity: OPACIDAD_LLENO },
  cerrado: { opacity: OPACIDAD_CERRADO },
});
