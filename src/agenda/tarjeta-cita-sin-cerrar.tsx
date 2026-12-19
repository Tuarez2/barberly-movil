import { StyleSheet, Text, View } from 'react-native';

import type { CitaAgenda } from '@/api/contrato';
import { Boton } from '@/componentes/boton';
import { Icono } from '@/componentes/icono';
import { Tarjeta } from '@/componentes/tarjeta';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

import { type AccionCita, puedeCerrarCita } from './acciones-cita';
import { duracionMinutos } from './agenda';
import { cuandoCita } from './cuando-cita';

const t = textos.agenda;
const TAMANO_FLECHA = 20;

interface Propiedades {
  cita: CitaAgenda;
  // Total de citas sin cerrar: con más de una aparece «Ver todas».
  total: number;
  zona: string;
  ahora: Date;
  enLinea: boolean;
  // Un solo acento fuerte por pantalla: Completar es primario solo si no hay cita del momento.
  enfasis: boolean;
  alAbrir: (cita: CitaAgenda) => void;
  alAccionar: (cita: CitaAgenda, accion: AccionCita) => void;
  alVerTodas: () => void;
}

// D-104, RN-20, AGE-11: la primera cita pendiente de cierre, con sus acciones. Un toque abre su
// detalle; Completar y Ausente usan las mismas reglas que la línea de tiempo.
export function TarjetaCitaSinCerrar({
  cita,
  total,
  zona,
  ahora,
  enLinea,
  enfasis,
  alAbrir,
  alAccionar,
  alVerTodas,
}: Propiedades) {
  const { colores } = useTema();
  const nombre = cita.cliente.nombre?.trim() || t.cliente;
  const cuando = cuandoCita(cita, zona);
  const servicio = t.servicio(cita.servicio.nombre, duracionMinutos(cita));
  const puedeCerrar = puedeCerrarCita(cita, ahora);

  return (
    <Tarjeta
      alPresionar={() => alAbrir(cita)}
      etiquetaAccesible={t.tarjetaSinCerrar.etiqueta(nombre, cuando, servicio)}
      pistaAccesible={t.pistaCita}
      estilo={estilos.tarjeta}
      testID="tarjeta-cita-sin-cerrar"
    >
      <View style={estilos.cabecera}>
        <View style={estilos.textos}>
          <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
            {t.tarjetaSinCerrar.titulo}
          </Text>
          <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>{nombre}</Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {cuando} · {servicio}
          </Text>
        </View>
        <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
      </View>
      {puedeCerrar ? (
        <View style={estilos.botones}>
          <View style={estilos.boton}>
            <Boton
              etiqueta={t.premium.ausente}
              tipo="secundario"
              deshabilitado={!enLinea}
              alPresionar={() => alAccionar(cita, 'ausente')}
              testID="sin-cerrar-ausente"
            />
          </View>
          <View style={estilos.boton}>
            <Boton
              etiqueta={t.premium.completar}
              tipo={enfasis ? 'primario' : 'secundario'}
              deshabilitado={!enLinea}
              alPresionar={() => alAccionar(cita, 'completar')}
              testID="sin-cerrar-completar"
            />
          </View>
        </View>
      ) : null}
      {total > 1 ? (
        <Boton
          etiqueta={t.tarjetaSinCerrar.verTodas}
          tipo="texto"
          alPresionar={alVerTodas}
          testID="sin-cerrar-ver-todas"
        />
      ) : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espacios.espacio3 },
  cabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  textos: { flex: 1, gap: espacios.espacio1 },
  botones: { flexDirection: 'row', gap: espacios.espacio3 },
  boton: { flex: 1 },
});
