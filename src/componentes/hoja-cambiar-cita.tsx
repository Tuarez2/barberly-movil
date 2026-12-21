// Hoja "Cambiar cita" del detalle (D-101, T10.133): elegir entre cambiar hora, cambiar barbero y
// cambiar servicio (en ese orden). Tanto el servicio (O6, D-83) como el barbero (T10.133) se
// eligen dentro de la misma hoja, sin abrir un segundo modal mientras este se cierra.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import type { BarberoBarberia } from '@/api/contrato';
import { textos } from '@/textos';
import { espacios, tipografia } from '@/tema';

import { Boton } from './boton';
import { ContenidoCambiarServicio } from './hoja-cambiar-servicio';
import { HojaInferior } from './hoja-inferior';
import { ListaOpcionesBarbero } from './lista-opciones-barbero';
import { TituloDestacado } from './titulo-destacado';

const t = textos.detalleCita;

type VistaHojaCambio = 'menu' | 'barbero' | 'servicio';

interface PropiedadesHojaCambiarCita {
  visible: boolean;
  citaId: string;
  barberiaId: string;
  barberoId: string;
  servicioActualId: string;
  anticipoPagado: string | null;
  puedeCambiarServicio?: boolean;
  otrosBarberos?: readonly BarberoBarberia[];
  alCambiarHora: () => void;
  alElegirBarbero?: (barbero: BarberoBarberia) => Promise<void> | void;
  // El servicio se cambió.
  alCambiar: () => void;
  alCerrar: () => void;
}

export function HojaCambiarCita({ visible, ...propiedades }: PropiedadesHojaCambiarCita) {
  const [validandoBarbero, setValidandoBarbero] = useState(false);

  return (
    <HojaInferior
      visible={visible}
      alCerrar={() => {
        if (!validandoBarbero) propiedades.alCerrar();
      }}
      etiquetaCerrar={t.cambiarCita.cerrar}
      desplazable
      testID="hoja-cambiar-cita"
    >
      {visible ? (
        <Contenido
          {...propiedades}
          validandoBarbero={validandoBarbero}
          alCambiarValidandoBarbero={setValidandoBarbero}
        />
      ) : null}
    </HojaInferior>
  );
}

function Contenido({
  alCambiarHora,
  alElegirBarbero,
  puedeCambiarServicio = true,
  otrosBarberos = [],
  validandoBarbero,
  alCambiarValidandoBarbero,
  ...servicio
}: Omit<PropiedadesHojaCambiarCita, 'visible'> & {
  validandoBarbero: boolean;
  alCambiarValidandoBarbero: (valor: boolean) => void;
}) {
  const enLinea = useEnLinea();
  const [vista, setVista] = useState<VistaHojaCambio>('menu');
  const [barberoValidandoId, setBarberoValidandoId] = useState<string | null>(null);
  const validandoRef = useRef(false);

  const elegirBarbero = async (barbero: BarberoBarberia) => {
    if (!alElegirBarbero || !enLinea || validandoRef.current) return;
    validandoRef.current = true;
    setBarberoValidandoId(barbero.id);
    alCambiarValidandoBarbero(true);
    try {
      await alElegirBarbero(barbero);
    } finally {
      validandoRef.current = false;
      setBarberoValidandoId(null);
      alCambiarValidandoBarbero(false);
    }
  };

  if (vista === 'servicio') {
    return (
      <ContenidoCambiarServicio
        {...servicio}
        visible
        puedeReprogramar
        alReprogramar={alCambiarHora}
      />
    );
  }

  if (vista === 'barbero') {
    return (
      <View style={estilos.opciones} testID="hoja-cambiar-barbero-detalle">
        <TituloDestacado
          tramos={[
            t.reprogramar.elegirBarberoTitulo[0],
            { texto: t.reprogramar.elegirBarberoTitulo[1] },
          ]}
          estilo={tipografia.tituloHoja}
        />
        <ListaOpcionesBarbero
          barberos={otrosBarberos}
          seleccionadoId={barberoValidandoId}
          deshabilitado={!enLinea || validandoBarbero}
          alElegir={(barbero) => void elegirBarbero(barbero)}
        />
      </View>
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
      {otrosBarberos.length > 0 && alElegirBarbero ? (
        <Boton
          etiqueta={t.reprogramar.cambiarBarbero}
          tipo="secundario"
          deshabilitado={!enLinea}
          alPresionar={() => setVista('barbero')}
          testID="boton-cambiar-barbero"
        />
      ) : null}
      {puedeCambiarServicio ? (
        <Boton
          etiqueta={t.cambiarServicio.boton}
          tipo="secundario"
          deshabilitado={!enLinea}
          alPresionar={() => setVista('servicio')}
          testID="boton-cambiar-servicio"
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  opciones: { gap: espacios.espacioOpcion },
});
