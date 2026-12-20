import { type ComponentRef, type Ref, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';

import { Icono, type NombreIcono } from './icono';

interface PropiedadesCampo extends Omit<TextInputProps, 'style'> {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  etiqueta: string;
  error?: string;
  ayuda?: string;
  icono?: NombreIcono;
  prefijo?: string;
  esClave?: boolean;
  bloqueado?: boolean;
  // Área de texto de 96 dp de alto para notas (Resumen Premium, D-110).
  areaTexto?: boolean;
}

const ALTO_CAJA = 54;
const ALTO_AREA = 96;
const TAMANO_ICONO_ALERTA = 14;
const TAMANO_ICONO_CAMPO = 18;
const TAMANO_ICONO_ESCUDO = 18;
const TAMANO_ICONO_OJO = 20;

// Campo de la App 2.0 (Figma 65:189, D-53): normal, foco (borde de tinta de 2), error (borde rojo
// de 2 con el mensaje y su alerta), bloqueado (borde punteado y escudo), icono opcional, prefijo
// fijo (p. ej. "+593") y boton ojo en contraseña.
export function CampoTexto({
  ref,
  etiqueta,
  error,
  ayuda,
  icono,
  prefijo,
  esClave = false,
  bloqueado = false,
  areaTexto = false,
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

  const colorIcono = error
    ? colores.colorError
    : enfocado
      ? colores.colorTinta
      : colores.colorTextoSecundario;

  return (
    <View style={estilos.contenedor}>
      <Text style={[tipografia.detalleFuerte, { color: colores.colorTinta }]}>{etiqueta}</Text>
      <View
        style={[estilos.caja, areaTexto && estilos.cajaArea, estiloCaja]}
        testID={entrada.testID ? `${entrada.testID}-caja` : 'caja-campo'}
      >
        {icono ? <Icono nombre={icono} color={colorIcono} tamano={TAMANO_ICONO_CAMPO} /> : null}
        {prefijo ? (
          <View
            style={[estilos.prefijo, { borderRightColor: colores.colorBorde }]}
            testID={entrada.testID ? `${entrada.testID}-prefijo` : 'prefijo-campo'}
          >
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>{prefijo}</Text>
          </View>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={etiqueta}
          accessibilityHint={error ?? (bloqueado ? textos.campo.bloqueado : ayuda)}
          accessibilityState={{ disabled: bloqueado }}
          cursorColor={colores.colorPrimario}
          selectionColor={colores.colorPrimario}
          placeholderTextColor={colores.colorTextoSecundario}
          secureTextEntry={esClave && !claveVisible}
          multiline={areaTexto || entrada.multiline}
          textAlignVertical={areaTexto ? 'top' : entrada.textAlignVertical}
          style={[
            tipografia.cuerpo,
            estilos.entrada,
            areaTexto && estilos.entradaArea,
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
            nombre="candado"
            color={colores.colorTextoSecundario}
            tamano={TAMANO_ICONO_ESCUDO}
          />
        ) : null}
        {esClave && !bloqueado ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={claveVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            hitSlop={espacios.espacio2}
            onPress={() => setClaveVisible((visible) => !visible)}
            style={estilos.mostrar}
            testID={entrada.testID ? `${entrada.testID}-ojo` : 'boton-ojo-clave'}
          >
            <Icono
              nombre={claveVisible ? 'ojoCerrado' : 'ojo'}
              color={colores.colorTextoSecundario}
              tamano={TAMANO_ICONO_OJO}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          entering={
            reducir
              ? FadeIn.duration(movimiento.duracionRapida)
              : FadeInDown.duration(movimiento.duracionRapida)
          }
          exiting={FadeOut.duration(movimiento.duracionRapida)}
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
  cajaArea: {
    alignItems: 'flex-start',
    minHeight: ALTO_AREA,
  },
  prefijo: {
    borderRightWidth: 1,
    paddingRight: espacios.espacio2,
  },
  entrada: { flex: 1, paddingVertical: espacios.espacio3 },
  entradaArea: { minHeight: ALTO_AREA },
  mostrar: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: espacios.espacio7,
    minWidth: espacios.espacio7,
  },
  ayuda: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoAyuda: { flexShrink: 1 },
});
