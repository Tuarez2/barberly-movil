// Hoja "Cambiar cita" del detalle (D-101): elegir entre cambiar la hora y cambiar el servicio. El
// servicio se cambia dentro de la misma hoja con el contenido de siempre (O6, D-83), sin abrir un
// segundo modal mientras este se cierra.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import { textos } from '@/textos';
import { espacios, tipografia } from '@/tema';

import { Boton } from './boton';
import { ContenidoCambiarServicio } from './hoja-cambiar-servicio';
import { HojaInferior } from './hoja-inferior';
import { TituloDestacado } from './titulo-destacado';

const t = textos.detalleCita;

interface PropiedadesHojaCambiarCita {
  visible: boolean;
  citaId: string;
  barberiaId: string;
  barberoId: string;
  servicioActualId: string;
  anticipoPagado: string | null;
  alCambiarHora: () => void;
  // El servicio se cambió.
  alCambiar: () => void;
  alCerrar: () => void;
}

export function HojaCambiarCita({ visible, ...propiedades }: PropiedadesHojaCambiarCita) {
  return (
    <HojaInferior
      visible={visible}
      alCerrar={propiedades.alCerrar}
      etiquetaCerrar={t.cambiarCita.cerrar}
      testID="hoja-cambiar-cita"
    >
      {visible ? <Contenido {...propiedades} /> : null}
    </HojaInferior>
  );
}

function Contenido({ alCambiarHora, ...servicio }: Omit<PropiedadesHojaCambiarCita, 'visible'>) {
  const enLinea = useEnLinea();
  const [eligiendoServicio, setEligiendoServicio] = useState(false);

  if (eligiendoServicio) {
    return (
      <ContenidoCambiarServicio
        {...servicio}
        visible
        puedeReprogramar
        alReprogramar={alCambiarHora}
      />
    );
  }

  return (
    <View style={estilos.opciones}>
      <TituloDestacado
        tramos={[t.cambiarCita.titulo[0], { texto: t.cambiarCita.titulo[1] }]}
        estilo={tipografia.tituloHoja}
      />
      <Boton
        etiqueta={t.cambiarHora}
        tipo="secundario"
        deshabilitado={!enLinea}
        alPresionar={() => {
          servicio.alCerrar();
          alCambiarHora();
        }}
        testID="boton-cambiar-hora"
      />
      <Boton
        etiqueta={t.cambiarServicio.boton}
        tipo="secundario"
        deshabilitado={!enLinea}
        alPresionar={() => setEligiendoServicio(true)}
        testID="boton-cambiar-servicio"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  opciones: { gap: espacios.espacioOpcion },
});
