// Reserva 3 Fecha y hora (nodo 9:160): provisional hasta T3.8. Solo muestra lo elegido en los
// pasos 1 y 2, validado con useSeleccionReserva: un servicio o barbero que no vale pide volver a
// elegir (RN-23).
import { StyleSheet, Text, View } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import {
  ContenidoConsultas,
  ListaTarjeta,
  PantallaPaso,
  VolverAElegir,
} from '@/reserva/pantalla-paso';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

const t = textos.reserva.fechaHora;
const tBarbero = textos.reserva.barbero;

export default function ReservaFechaHora() {
  const { servicios, barberos, servicio, barbero, problema } = useSeleccionReserva();

  return (
    <PantallaPaso paso={3} titulo={t.titulo} testID="reserva-fecha-hora">
      <ContenidoConsultas consultas={[servicios, barberos]} cargando={tBarbero.cargando}>
        {() => {
          if (problema === 'servicio' || !servicio) {
            return (
              <VolverAElegir
                paso="servicio"
                texto={tBarbero.servicioNoDisponible}
                testID="servicio-no-disponible"
              />
            );
          }
          if (problema === 'barbero') {
            return (
              <VolverAElegir
                paso="barbero"
                texto={tBarbero.barberoNoDisponible}
                testID="barbero-no-disponible"
              />
            );
          }
          return (
            <>
              <ListaTarjeta>
                <Dato key="servicio" etiqueta={t.servicio} valor={servicio.nombre} />
                <Dato
                  key="barbero"
                  etiqueta={t.barbero}
                  valor={barbero?.nombreVisible ?? tBarbero.cualquiera}
                />
              </ListaTarjeta>
              <Aviso tipo="informacion" mensaje={t.pronto} testID="aviso-fecha-hora" />
            </>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const { colores } = useTema();
  return (
    <View accessible accessibilityLabel={`${etiqueta}: ${valor}`} style={estilos.dato}>
      <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
        {etiqueta}
      </Text>
      <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  dato: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
    paddingVertical: espacios.espacio3,
  },
});
