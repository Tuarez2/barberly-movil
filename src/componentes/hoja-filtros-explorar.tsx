import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { OrdenBarberias } from '@/api/barberias';
import { type Cuando, type EstadoFiltros, RADIOS_KM } from '@/explorar/filtros';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

import { Aviso } from './aviso';
import { Boton } from './boton';
import { Chip } from './chip';
import { HojaInferior } from './hoja-inferior';

interface PropiedadesHojaFiltros {
  visible: boolean;
  alCerrar: () => void;
  filtros: EstadoFiltros;
  // Cuántas barberías hay con estos filtros; sin definir mientras se consulta.
  total?: number;
  // Lo que pasó al pedir la ubicación desde la hoja.
  aviso?: string;
  buscando: boolean;
  alCambiar: (cambios: Partial<EstadoFiltros>) => void;
  alElegirRadio: (radioKm: number | undefined) => void;
  alElegirOrden: (orden: OrdenBarberias) => void;
  alAlternarFavoritas: () => void;
  alLimpiar: () => void;
}

const t = textos.explorar;

const CUANDO: { valor: Cuando | undefined; etiqueta: string; clave: string }[] = [
  { valor: undefined, etiqueta: t.cuandoCualquiera, clave: 'cualquiera' },
  { valor: 'abierta', etiqueta: t.abiertaAhora, clave: 'abierta' },
  { valor: 'hoy', etiqueta: t.accesoLibreHoy, clave: 'hoy' },
  { valor: 'manana', etiqueta: t.accesoLibreManana, clave: 'manana' },
];
const ORDENES: { valor: OrdenBarberias; etiqueta: string }[] = [
  { valor: 'recomendado', etiqueta: t.ordenRecomendadas },
  { valor: 'cercania', etiqueta: t.ordenCercanas },
  { valor: 'valoracion', etiqueta: t.ordenValoradas },
];

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { colores } = useTema();
  return (
    <View style={estilos.grupo}>
      <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>{titulo}</Text>
      <View style={estilos.chips}>{children}</View>
    </View>
  );
}

// Hoja de filtros de Explorar (BUS-03, D-58, D-144; sin nodo en Figma, usa los componentes App 2.0).
// Comparte el estado con la fila: cada cambio se aplica al tocarlo y el botón de abajo solo cierra.
export function HojaFiltrosExplorar({
  visible,
  alCerrar,
  filtros,
  total,
  aviso,
  buscando,
  alCambiar,
  alElegirRadio,
  alElegirOrden,
  alAlternarFavoritas,
  alLimpiar,
}: PropiedadesHojaFiltros) {
  const { colores } = useTema();
  return (
    <HojaInferior
      visible={visible}
      alCerrar={alCerrar}
      etiquetaCerrar={t.cerrarFiltros}
      desplazable
      testID="hoja-filtros"
    >
      <View style={estilos.contenido}>
        <View style={estilos.cabecera}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloEstado, estilos.titulo, { color: colores.colorTinta }]}
          >
            {t.tituloFiltros}
          </Text>
          <Boton
            etiqueta={t.limpiarFiltros}
            tipo="texto"
            alPresionar={alLimpiar}
            testID="boton-limpiar-filtros"
          />
        </View>
        {buscando ? (
          <Aviso tipo="informacion" mensaje={t.buscandoUbicacion} testID="buscando-en-hoja" />
        ) : null}
        {aviso ? <Aviso mensaje={aviso} testID="aviso-ubicacion-hoja" /> : null}
        <Grupo titulo={t.distanciaFiltro}>
          {RADIOS_KM.map((km) => (
            <Chip
              key={km}
              etiqueta={t.radioKm(km)}
              seleccionado={filtros.radioKm === km}
              alPresionar={() => alElegirRadio(km)}
              testID={`filtro-radio-${km}`}
            />
          ))}
          <Chip
            etiqueta={t.radioCualquiera}
            seleccionado={filtros.radioKm === undefined}
            alPresionar={() => alElegirRadio(undefined)}
            testID="filtro-radio-cualquiera"
          />
        </Grupo>
        <Grupo titulo={t.cuandoFiltro}>
          {CUANDO.map(({ valor, etiqueta, clave }) => (
            <Chip
              key={clave}
              etiqueta={etiqueta}
              seleccionado={filtros.cuando === valor}
              alPresionar={() => alCambiar({ cuando: valor })}
              testID={`filtro-cuando-${clave}`}
            />
          ))}
        </Grupo>
        <Grupo titulo={t.calificacionFiltro}>
          <Chip
            etiqueta={t.accesoCuatroMas}
            etiquetaAccesible={t.cuatroMasAccesible}
            seleccionado={filtros.cuatroMas}
            alPresionar={() => alCambiar({ cuatroMas: !filtros.cuatroMas })}
            testID="filtro-cuatro-mas"
          />
        </Grupo>
        <Grupo titulo={t.servicioFiltro}>
          {t.servicios.map((nombre) => (
            <Chip
              key={nombre}
              etiqueta={nombre}
              seleccionado={filtros.servicio === nombre}
              alPresionar={() =>
                alCambiar({ servicio: filtros.servicio === nombre ? undefined : nombre })
              }
              testID={`filtro-servicio-${nombre}`}
            />
          ))}
        </Grupo>
        <Grupo titulo={t.favoritasFiltro}>
          <Chip
            etiqueta={t.soloFavoritas}
            seleccionado={filtros.favoritas}
            alPresionar={alAlternarFavoritas}
            testID="filtro-favoritas"
          />
        </Grupo>
        <Grupo titulo={t.ordenFiltro}>
          {ORDENES.map(({ valor, etiqueta }) => (
            <Chip
              key={valor}
              etiqueta={etiqueta}
              seleccionado={filtros.orden === valor}
              alPresionar={() => alElegirOrden(valor)}
              testID={`filtro-orden-${valor}`}
            />
          ))}
        </Grupo>
        <Boton
          etiqueta={t.verBarberias(total)}
          alPresionar={alCerrar}
          testID="boton-aplicar-filtros"
        />
      </View>
    </HojaInferior>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio4 },
  cabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  titulo: { flex: 1 },
  grupo: { gap: espacios.espacio2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
});
