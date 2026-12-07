import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

const TAMANO_ICONO_CAJA = 44;
const t = textos.explorar.asesor;

// Tarjeta beige del asesor en Explorar (App 2.0, 56:20): icono cuadrado latón con destello, la
// invitación y una flecha. Abre la pestaña Asesor. Sin conexión queda deshabilitada (D-73).
export function TarjetaAsesor({ alAbrir }: { alAbrir: () => void }) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  return (
    <View style={estilos.margen}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.etiqueta}
        accessibilityState={{ disabled: !enLinea }}
        disabled={!enLinea}
        onPress={() => {
          haptica.toque();
          alAbrir();
        }}
        style={[
          estilos.tarjeta,
          { backgroundColor: conAlfa(colores.colorAcento, 0.15), borderColor: colores.colorBorde },
          !enLinea && estilos.deshabilitado,
        ]}
        testID="tarjeta-asesor"
      >
        <View style={[estilos.caja, { backgroundColor: colores.colorAcento }]}>
          <Icono nombre="destello" color={colores.colorFondo} tamano={22} />
        </View>
        <View style={estilos.texto}>
          <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
            {t.titulo}
          </Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
          >
            {enLinea ? t.detalle : textos.sinConexion.explicacionAccion}
          </Text>
        </View>
        <Icono nombre="siguiente" color={colores.colorTinta} tamano={20} />
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  margen: { paddingHorizontal: espacios.espacio5 },
  tarjeta: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioOpcion,
    minHeight: 64,
    padding: espacios.espacioOpcion,
  },
  deshabilitado: { opacity: 0.55 },
  caja: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    height: TAMANO_ICONO_CAJA,
    justifyContent: 'center',
    width: TAMANO_ICONO_CAJA,
  },
  texto: { flex: 1, gap: 2 },
});
