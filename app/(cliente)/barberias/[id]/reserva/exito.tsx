// Reserva exitosa (nodo 9:351, RES-06, T3.8, D-26): la cita creada con el barbero asignado (también
// con Cualquiera disponible), fecha y hora en la zona de la barbería y su estado. Usa solo la cita que
// dejó POST /citas en la caché: GET /citas/:id no existe hasta E2.D, así que sin ella se muestra un
// aviso propio. El corte se dibuja como confirmación (identidad visual §6); con "reducir movimiento"
// queda quieto. Volver a Explorar (y el botón atrás de Android) cierra toda la pila de la reserva.
// La foto de referencia (RES-14) llega después.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarberia } from '@/api/barberias';
import { useCitaEnCache } from '@/api/citas';
import type { Cita } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { Entrada } from '@/componentes/entrada';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { FilaDato } from '@/componentes/fila-dato';
import { ContenidoConsultas, ListaTarjeta } from '@/reserva/pantalla-paso';
import { textos } from '@/textos';
import { espacios, movimiento, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';

const t = textos.reserva.exito;
const EXPLORAR = '/(cliente)/explorar';

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

export default function ReservaExito() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ id: string; citaId: string }>();
  const cita = useCitaEnCache(unico(parametros.citaId));

  const volverExplorar = () => router.dismissTo(EXPLORAR);

  // Atrás no regresa al resumen: la cita ya existe. Solo mientras esta pantalla tiene el foco.
  useFocusEffect(
    useCallback(() => {
      const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
        router.dismissTo(EXPLORAR);
        return true;
      });
      return () => suscripcion.remove();
    }, [router]),
  );

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <ScrollView
        testID="reserva-exito"
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: margenes.top + espacios.espacio7,
            paddingBottom: margenes.bottom + espacios.espacio5,
          },
        ]}
      >
        <Entrada>
          <View style={estilos.encabezado}>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
            >
              {t.titulo}
            </Text>
            {/* El corte empieza cuando el título ya entró. */}
            <CorteDiagonal retraso={movimiento.duracionRapida} />
            {cita ? (
              <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
                {t.subtitulo}
              </Text>
            ) : null}
          </View>
        </Entrada>
        {cita ? (
          <DatosCita cita={cita} barberiaId={unico(parametros.id)} />
        ) : (
          <Aviso tipo="informacion" mensaje={t.sinDetalle} testID="aviso-sin-detalle" />
        )}
        <Boton
          etiqueta={t.volverExplorar}
          alPresionar={volverExplorar}
          testID="boton-volver-explorar"
        />
      </ScrollView>
    </View>
  );
}

// La zona horaria sale del detalle de la barbería (ya en caché desde el paso 3).
function DatosCita({ cita, barberiaId }: { cita: Cita; barberiaId: string }) {
  const barberia = useBarberia(barberiaId);
  return (
    <ContenidoConsultas consultas={[barberia]} cargando={t.cargando}>
      {() => {
        const zona = barberia.data?.zonaHoraria ?? '';
        const estado = t.estados[cita.estado];
        return (
          <ListaTarjeta>
            <FilaDato key="barberia" etiqueta={t.barberia} valor={cita.barberia.nombre} />
            <FilaDato key="servicio" etiqueta={t.servicio} valor={cita.servicio.nombre} />
            <FilaDato key="barbero" etiqueta={t.barbero} valor={cita.barbero.nombreVisible} />
            <FilaDato
              key="fecha"
              etiqueta={t.fecha}
              valor={partesFecha(fechaLocal(new Date(cita.iniciaEn), zona)).completa}
            />
            <FilaDato key="hora" etiqueta={t.hora} valor={horaLocal(cita.iniciaEn, zona)} />
            <FilaDato
              key="estado"
              etiqueta={t.estado}
              valor={estado}
              contenido={
                <EtiquetaEstado
                  texto={estado}
                  tono={cita.estado === 'CONFIRMADA' ? 'exito' : 'neutro'}
                />
              }
            />
          </ListaTarjeta>
        );
      }}
    </ContenidoConsultas>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio5, paddingHorizontal: espacios.espacio4 },
  encabezado: { gap: espacios.espacio3 },
});
