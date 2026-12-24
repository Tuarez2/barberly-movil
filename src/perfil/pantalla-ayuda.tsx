// Ayuda por grupo de navegación y canales públicos opcionales (AUT-05, D-56, D-114).
import { useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Aviso } from '@/componentes/aviso';
import { Icono } from '@/componentes/icono';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo } from '@/utilidades/navegacion';
import { type CanalSoporte, canalesSoporte } from '@/utilidades/soporte';

const t = textos.ayuda;
const ALTO_PREGUNTA = 52;
const TAMANO_ICONO = 20;
const ESPERA_TRAS_ABRIR_MS = 1000;
const ANCHO_BASE_TEXTO_CONTACTO = 88;
const RELLENO_CONTACTO = espacios.espacio3;
const SEPARACION_CONTACTOS = espacios.espacio3;

export default function PantallaAyuda() {
  const { colores } = useTema();
  const segmentos = useSegments();
  const preguntas = t.preguntas[segmentos[0] === '(barbero)' ? 'barbero' : 'cliente'];
  const reducir = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const anchoUtil = width - espacios.espacio5 * 2;
  const anchoBoton =
    ANCHO_BASE_TEXTO_CONTACTO * Math.max(1, fontScale) +
    TAMANO_ICONO +
    RELLENO_CONTACTO * 2 +
    espacios.espacioCompacto +
    2;

  const [abierta, setAbierta] = useState<number | null>(0);
  const [ocupado, setOcupado] = useState(false);
  const [errorContacto, setErrorContacto] = useState<string | null>(null);
  const intento = useRef<{ bloqueado: boolean } | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { correo, whatsapp } = canalesSoporte();
  const hayContacto = Boolean(correo || whatsapp);
  const ladoALado =
    Boolean(correo && whatsapp) &&
    Math.round(fontScale * 100) < 130 &&
    anchoUtil >= anchoBoton * 2 + SEPARACION_CONTACTOS;

  useEffect(() => {
    if (!hayContacto) return;
    let estadoAnterior = AppState.currentState;
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active' && estadoAnterior !== 'active' && intento.current?.bloqueado) {
        clearTimeout(temporizador.current);
        intento.current.bloqueado = false;
        setOcupado(false);
      }
      estadoAnterior = estado;
    });
    return () => {
      suscripcion.remove();
      clearTimeout(temporizador.current);
      intento.current = null;
    };
  }, [hayContacto]);

  const abrir = async (canal: CanalSoporte) => {
    if (intento.current?.bloqueado) return;
    const actual = { bloqueado: true };
    intento.current = actual;
    setOcupado(true);
    setErrorContacto(null);
    haptica.toque();
    try {
      await Linking.openURL(canal.destino);
      if (intento.current !== actual || !actual.bloqueado) return;
      temporizador.current = setTimeout(() => {
        actual.bloqueado = false;
        setOcupado(false);
      }, ESPERA_TRAS_ABRIR_MS);
    } catch {
      if (intento.current !== actual) return;
      actual.bloqueado = false;
      setOcupado(false);
      setErrorContacto(canal.contacto);
      // La región viva de Aviso anuncia el error en Android. VoiceOver requiere un anuncio.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t.errorContacto);
    }
  };

  return (
    <PantallaFormulario titulo={t.titulo} respaldoVolver={respaldoPerfilDeGrupo(segmentos)}>
      <View>
        {preguntas.map(({ pregunta, respuesta }, indice) => {
          const expandida = abierta === indice;
          return (
            <View
              key={pregunta}
              style={indice > 0 && [estilos.separador, { borderTopColor: colores.colorBorde }]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={pregunta}
                accessibilityState={{ expanded: expandida }}
                onPress={() => {
                  haptica.toque();
                  setAbierta(expandida ? null : indice);
                }}
                style={estilos.pregunta}
                testID={`faq-pregunta-${indice}`}
              >
                <Text
                  style={[
                    tipografia.cuerpoFuerte,
                    estilos.textoFlex,
                    { color: colores.colorTinta },
                  ]}
                >
                  {pregunta}
                </Text>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={estilos.icono}
                >
                  <Icono
                    nombre={expandida ? 'arriba' : 'abajo'}
                    color={colores.colorTextoSecundario}
                    tamano={TAMANO_ICONO}
                  />
                </View>
              </Pressable>
              {expandida ? (
                <Animated.View
                  entering={reducir ? undefined : FadeInDown.duration(movimiento.duracionRapida)}
                  style={estilos.respuesta}
                  testID={`faq-respuesta-${indice}`}
                >
                  <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                    {respuesta}
                  </Text>
                </Animated.View>
              ) : null}
            </View>
          );
        })}
      </View>
      {hayContacto ? (
        <View style={estilos.contacto} testID="seccion-contacto-ayuda">
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.contactoTitulo}
          </Text>
          <View
            style={[estilos.canales, ladoALado && estilos.canalesEnFila]}
            testID="canales-soporte"
          >
            {(
              [
                { clave: 'whatsapp', canal: whatsapp, icono: 'mensaje' },
                { clave: 'correo', canal: correo, icono: 'correo' },
              ] as const
            ).map(({ clave, canal, icono }) => {
              if (!canal) return null;
              const { titulo, descripcion } = t[clave];
              return (
                <Pressable
                  key={clave}
                  accessibilityRole="button"
                  accessibilityLabel={titulo}
                  accessibilityHint={descripcion}
                  accessibilityState={{ busy: ocupado, disabled: ocupado }}
                  disabled={ocupado}
                  onPress={() => void abrir(canal)}
                  style={[
                    estilos.botonContacto,
                    { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                    ladoALado && estilos.textoFlex,
                  ]}
                  testID={`boton-soporte-${clave}`}
                >
                  <View style={estilos.icono}>
                    <Icono
                      nombre={icono}
                      color={colores.colorTextoSecundario}
                      tamano={TAMANO_ICONO}
                    />
                  </View>
                  <View style={estilos.textoFlex}>
                    <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                      {titulo}
                    </Text>
                    <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                      {descripcion}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {errorContacto ? (
            <View style={estilos.contacto} testID="error-soporte">
              <Aviso mensaje={t.errorContacto} />
              <Text selectable style={[tipografia.cuerpoMedio, { color: colores.colorTinta }]}>
                {errorContacto}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  separador: { borderTopWidth: 1 },
  pregunta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_PREGUNTA,
    paddingVertical: espacios.espacio3,
  },
  respuesta: { paddingBottom: espacios.espacio4 },
  icono: { flexShrink: 0, width: TAMANO_ICONO },
  textoFlex: { flex: 1, minWidth: 0 },
  contacto: { gap: espacios.espacio3 },
  canales: { gap: SEPARACION_CONTACTOS },
  canalesEnFila: { flexDirection: 'row' },
  botonContacto: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    minHeight: ALTO_PREGUNTA,
    padding: RELLENO_CONTACTO,
  },
});
