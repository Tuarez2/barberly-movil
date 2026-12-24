import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

const TAMANO_ICONO_CAJA = 44;
const ALFA_BORDE_LATON = 0.45;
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
  // D-137: el asesor es lo especial de la pantalla: ícono y borde en latón. Sin conexión, neutro.
  const acento = colores.colorAcentoTexto;
  const borde = enLinea ? conAlfa(acento, ALFA_BORDE_LATON) : colores.colorBorde;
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
            borderColor: pressed ? colores.colorTextoSecundario : borde,
          },
        ]}
        testID={enBarberia ? 'boton-abrir-asesor' : 'tarjeta-asesor'}
      >
        <View
          style={[
            estilos.caja,
            {
              backgroundColor: colores.colorFondo,
              borderColor: colores.colorBorde,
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
        <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={18} />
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
