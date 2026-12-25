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
import { TituloDestacado } from './titulo-destacado';
import { VistaCambiarBarbero } from './vista-cambiar-barbero';

const t = textos.detalleCita;

type VistaHojaCambio = 'menu' | 'barbero' | 'servicio';

interface PropiedadesHojaCambiarCita {
  visible: boolean;
  citaId: string;
  barberiaId: string;
  barberoId: string;
  // La cita tal como está, para «Cambiar de barbero».
  barberoActual: { nombreVisible: string; urlFoto: string | null };
  iniciaEn: string;
  zona: string;
  servicioActualId: string;
  duracionActual: number;
  anticipoPagado: string | null;
  puedeCambiarServicio?: boolean;
  otrosBarberos?: readonly BarberoBarberia[];
  // Con servicioId (D-146), Fecha y hora abre con ese servicio.
  alCambiarHora: (servicioId?: string) => void;
  alElegirBarbero?: (barbero: BarberoBarberia) => Promise<void> | void;
  // El servicio se cambió.
  alCambiar: () => void;
  alCerrar: () => void;
}

export function HojaCambiarCita({ visible, ...propiedades }: PropiedadesHojaCambiarCita) {
  const [validandoBarbero, setValidandoBarbero] = useState(false);
  const [guardandoServicio, setGuardandoServicio] = useState(false);

  return (
    <HojaInferior
      visible={visible}
      alCerrar={() => {
        // D-142: tampoco mientras se guarda el servicio.
        if (!validandoBarbero && !guardandoServicio) propiedades.alCerrar();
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
          alCambiarGuardando={setGuardandoServicio}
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
  barberoActual,
  iniciaEn,
  zona,
  alCambiarGuardando,
  ...servicio
}: Omit<PropiedadesHojaCambiarCita, 'visible'> & {
  validandoBarbero: boolean;
  alCambiarValidandoBarbero: (valor: boolean) => void;
  alCambiarGuardando: (guardando: boolean) => void;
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
        alCambiarGuardando={alCambiarGuardando}
        {...servicio}
        barberoNombre={barberoActual.nombreVisible}
        iniciaEn={iniciaEn}
        zona={zona}
        visible
        puedeReprogramar
        alReprogramar={alCambiarHora}
      />
    );
  }

  if (vista === 'barbero') {
    return (
      <VistaCambiarBarbero
        cita={{
          citaId: servicio.citaId,
          barberiaId: servicio.barberiaId,
          servicioId: servicio.servicioActualId,
          iniciaEn,
          zona,
        }}
        actual={barberoActual}
        barberos={otrosBarberos}
        validandoId={barberoValidandoId}
        deshabilitado={!enLinea || validandoBarbero}
        alElegir={(barbero) => void elegirBarbero(barbero)}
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
