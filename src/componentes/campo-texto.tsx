import { type ComponentRef, type Ref, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

import { Icono } from './icono';

interface PropiedadesCampo extends Omit<TextInputProps, 'style'> {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  etiqueta: string;
  error?: string;
  ayuda?: string;
  esClave?: boolean;
  bloqueado?: boolean;
}

const ALTO_CAJA = 54;
const TAMANO_ICONO_ALERTA = 14;
const TAMANO_ICONO_ESCUDO = 18;

// Campo de la App 2.0 (Figma 65:189): normal, foco (borde de tinta de 2), error (borde rojo de 2
// con el mensaje y su alerta) y bloqueado (borde punteado y escudo).
export function CampoTexto({
  ref,
  etiqueta,
  error,
  ayuda,
  esClave = false,
  bloqueado = false,
  ...entrada
}: PropiedadesCampo) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const [enfocado, setEnfocado] = useState(false);
  const [claveVisible, setClaveVisible] = useState(false);

  const estiloCaja = bloqueado
    ? {
        backgroundColor: colores.colorFondo,
        borderColor: colores.colorBorde,
        borderStyle: 'dashed' as const,
        borderWidth: 1,
      }
    : {
        backgroundColor: colores.colorSuperficie,
        borderColor: error
          ? colores.colorError
          : enfocado
            ? colores.colorTinta
            : colores.colorBorde,
        borderWidth: error || enfocado ? 2 : 1,
      };

  return (
    <View style={estilos.contenedor}>
      <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>{etiqueta}</Text>
      <View
        style={[estilos.caja, estiloCaja]}
        testID={entrada.testID ? `${entrada.testID}-caja` : 'caja-campo'}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={etiqueta}
          accessibilityHint={error ?? (bloqueado ? textos.campo.bloqueado : ayuda)}
          accessibilityState={{ disabled: bloqueado }}
          cursorColor={colores.colorPrimario}
          selectionColor={colores.colorPrimario}
          placeholderTextColor={colores.colorTextoSecundario}
          secureTextEntry={esClave && !claveVisible}
          style={[
            tipografia.cuerpo,
            estilos.entrada,
            { color: bloqueado ? colores.colorTextoSecundario : colores.colorTinta },
          ]}
          {...entrada}
          // Después del resto: bloqueado siempre gana.
          editable={!bloqueado && entrada.editable !== false}
          onFocus={(evento) => {
            setEnfocado(true);
            entrada.onFocus?.(evento);
          }}
          onBlur={(evento) => {
            setEnfocado(false);
            entrada.onBlur?.(evento);
          }}
        />
        {bloqueado ? (
          <Icono
            nombre="escudo"
            color={colores.colorTextoSecundario}
            tamano={TAMANO_ICONO_ESCUDO}
          />
        ) : null}
        {esClave && !bloqueado ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={claveVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            hitSlop={8}
            onPress={() => setClaveVisible((visible) => !visible)}
            style={estilos.mostrar}
          >
            <Text style={[tipografia.textoChico, { color: colores.colorTextoPrimario }]}>
              {claveVisible ? 'Ocultar' : 'Mostrar'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          entering={reducir ? undefined : FadeInDown.duration(movimiento.duracionRapida)}
          exiting={reducir ? undefined : FadeOut.duration(movimiento.duracionRapida)}
          style={estilos.ayuda}
        >
          <Icono nombre="alerta" color={colores.colorError} tamano={TAMANO_ICONO_ALERTA} />
          <Text style={[tipografia.ayuda, estilos.textoAyuda, { color: colores.colorError }]}>
            {error}
          </Text>
        </Animated.View>
      ) : ayuda ? (
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{ayuda}</Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacioIcono },
  caja: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    minHeight: ALTO_CAJA,
    paddingHorizontal: espacios.espacio4,
  },
  entrada: { flex: 1, paddingVertical: espacios.espacio3 },
  mostrar: { justifyContent: 'center', minHeight: 44, paddingLeft: espacios.espacio2 },
  ayuda: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoAyuda: { flexShrink: 1 },
});
