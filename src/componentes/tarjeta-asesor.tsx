import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useEnLinea } from '@/api/conexion';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

const TAMANO_ICONO_CAJA = 44;
const t = textos.explorar.asesor;

export function TarjetaAsesor({
  alAbrir,
  origen = 'explorar',
}: {
  alAbrir: () => void;
  origen?: 'explorar' | 'barberia';
}) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const enBarberia = origen === 'barberia';
  const titulo = enBarberia ? textos.detalleBarberia.asesor : t.titulo;
  const descripcion = enBarberia ? textos.detalleBarberia.asesorDetalle : t.detalle;
  const detalle = enLinea ? descripcion : textos.sinConexion.explicacionAccion;
  const etiquetaEnLinea = enBarberia ? `${titulo}. ${descripcion}` : t.etiqueta;
  const acento = colores.colorAcentoTexto;
  return (
    <View style={enBarberia ? undefined : estilos.margen}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={enLinea ? etiquetaEnLinea : `${titulo} ${detalle}`}
        accessibilityHint={enBarberia && enLinea ? textos.asesor.pistaBarberia : undefined}
        accessibilityState={{ disabled: !enLinea }}
        disabled={!enLinea}
        onPress={() => {
          haptica.toque();
          alAbrir();
        }}
        style={({ pressed }) => [
          estilos.tarjeta,
          {
            backgroundColor: colores.colorSuperficie,
            borderColor: enLinea ? conAlfa(acento, pressed ? 1 : 0.68) : colores.colorBorde,
          },
        ]}
        testID={enBarberia ? 'boton-abrir-asesor' : 'tarjeta-asesor'}
      >
        {enLinea ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="luz-asesor" x1="0" y1="0" x2="1" y2="0.55">
                  <Stop offset="0" stopColor={colores.colorAcento} stopOpacity={0.14} />
                  <Stop offset="1" stopColor={colores.colorAcento} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#luz-asesor)" />
            </Svg>
          </View>
        ) : null}
        <View
          style={[
            estilos.caja,
            {
              backgroundColor: enLinea ? conAlfa(colores.colorAcento, 0.1) : colores.colorFondo,
              borderColor: enLinea ? conAlfa(acento, 0.62) : colores.colorBorde,
            },
          ]}
        >
          <Icono
            nombre="destello"
            color={enLinea ? acento : colores.colorTextoSecundario}
            tamano={22}
          />
        </View>
        <View style={estilos.texto}>
          <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{titulo}</Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {detalle}
          </Text>
        </View>
        <Icono
          nombre="siguiente"
          color={enLinea ? acento : colores.colorTextoSecundario}
          tamano={18}
        />
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacios.espacio5 },
  tarjeta: {
    alignItems: 'center',
    borderRadius: radios.radioTicket,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioOpcion,
    minHeight: 64,
    overflow: 'hidden',
    padding: espacios.espacioOpcion,
  },
  caja: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    height: TAMANO_ICONO_CAJA,
    justifyContent: 'center',
    width: TAMANO_ICONO_CAJA,
  },
  texto: { flex: 1, gap: 2 },
});
