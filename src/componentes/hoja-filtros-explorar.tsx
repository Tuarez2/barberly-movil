import { StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

import { Boton } from './boton';
import { Chip } from './chip';
import { HojaInferior } from './hoja-inferior';

interface PropiedadesHojaFiltros {
  visible: boolean;
  alCerrar: () => void;
  servicio?: string;
  abierta: boolean;
  alElegirServicio: (servicio: string | undefined) => void;
  alCambiarAbierta: (abierta: boolean) => void;
}

const t = textos.explorar;

// Hoja de filtros de Explorar (BUS-03, D-58; sin nodo en Figma, usa los componentes App 2.0): servicio
// y abierta ahora. Los cambios se aplican al tocarlos; "Ver resultados" solo cierra la hoja.
export function HojaFiltrosExplorar({
  visible,
  alCerrar,
  servicio,
  abierta,
  alElegirServicio,
  alCambiarAbierta,
}: PropiedadesHojaFiltros) {
  const { colores } = useTema();
  return (
    <HojaInferior
      visible={visible}
      alCerrar={alCerrar}
      etiquetaCerrar={t.cerrarFiltros}
      testID="hoja-filtros"
    >
      <View style={estilos.contenido}>
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
        >
          {t.tituloFiltros}
        </Text>
        <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
          {t.servicioFiltro}
        </Text>
        <View style={estilos.chips}>
          {t.servicios.map((nombre) => (
            <Chip
              key={nombre}
              etiqueta={nombre}
              seleccionado={servicio === nombre}
              alPresionar={() => alElegirServicio(servicio === nombre ? undefined : nombre)}
              testID={`filtro-servicio-${nombre}`}
            />
          ))}
        </View>
        <View style={estilos.chips}>
          <Chip
            etiqueta={t.abiertaAhora}
            seleccionado={abierta}
            alPresionar={() => alCambiarAbierta(!abierta)}
            testID="filtro-abierta"
          />
        </View>
        <Boton etiqueta={t.aplicarFiltros} alPresionar={alCerrar} testID="boton-aplicar-filtros" />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
});
