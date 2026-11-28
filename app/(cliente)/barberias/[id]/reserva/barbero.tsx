// Reserva 2 Barbero (nodo 9:108, T3.7): solo los barberos que ofrecen el servicio elegido (RN-23)
// y "Cualquiera disponible" (RES-02), que reserva sin barberoId (CU-07 A3).
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { FilaBarbero } from '@/componentes/fila-barbero';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { rutaPaso } from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  ListaTarjeta,
  PantallaPaso,
  VolverAElegir,
} from '@/reserva/pantalla-paso';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.reserva.barbero;
const TAMANO_FOTO = 44;

export default function ReservaBarbero() {
  const router = useRouter();
  const { estado, servicios, barberos, servicio, ofrecen } = useSeleccionReserva();
  const subtitulo = servicio
    ? t.resumenServicio(
        servicio.nombre,
        textos.detalleBarberia.duracion(servicio.duracionMinutos),
        textos.detalleBarberia.precio(servicio.precio),
      )
    : undefined;

  // null = Cualquiera disponible.
  const elegir = (barberoId: string | null) =>
    router.push(rutaPaso('fecha-hora', { ...estado, barberoId }));

  return (
    <PantallaPaso paso={2} titulo={t.titulo} subtitulo={subtitulo} testID="reserva-barbero">
      <ContenidoConsultas consultas={[servicios, barberos]} cargando={t.cargando}>
        {() => {
          // El servicio ya no está activo (o el enlace no lo trae): se vuelve a elegir. En este paso
          // un barberoId en la ruta no importa: aquí se elige de nuevo.
          if (!servicio) {
            return (
              <VolverAElegir
                paso="servicio"
                texto={t.servicioNoDisponible}
                testID="servicio-no-disponible"
              />
            );
          }
          if (ofrecen.length === 0) {
            return <VolverAElegir paso="servicio" texto={t.sinBarberos} testID="sin-barberos" />;
          }
          const nombres = new Map(servicios.data?.map((s) => [s.id, s.nombre]));
          return (
            <ListaTarjeta>
              {[
                <FilaCualquiera key="cualquiera" alPresionar={() => elegir(null)} />,
                ...ofrecen.map((barbero) => (
                  <FilaBarbero
                    key={barbero.id}
                    barbero={barbero}
                    servicios={barbero.servicios
                      .map((id) => nombres.get(id))
                      .filter((nombre): nombre is string => nombre !== undefined)}
                    pista={t.pista}
                    alPresionar={() => elegir(barbero.id)}
                  />
                )),
              ]}
            </ListaTarjeta>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

// Misma forma que FilaBarbero, con un círculo punteado en lugar de la foto.
function FilaCualquiera({ alPresionar }: { alPresionar: () => void }) {
  const { colores } = useTema();
  return (
    <FilaPresionable
      etiqueta={`${t.cualquiera}, ${t.cualquieraDetalle}`}
      pista={t.pista}
      alPresionar={alPresionar}
      testID="fila-cualquiera"
      estilo={estilos.fila}
    >
      <View style={[estilos.circulo, { borderColor: colores.colorTextoSecundario }]} />
      <View style={estilos.datos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>{t.cualquiera}</Text>
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.cualquieraDetalle}
        </Text>
      </View>
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  circulo: {
    borderRadius: radios.radioTotal,
    borderStyle: 'dashed',
    borderWidth: 1,
    height: TAMANO_FOTO,
    width: TAMANO_FOTO,
  },
  datos: { flex: 1, gap: espacios.espacio1 },
});
