// Cita lista (70:556, RES-06, D-100): sello, corte de 9° (identidad visual §6) y ticket con el barbero
// asignado (también con Cualquiera disponible), la fecha y la hora en la zona de la barbería y su
// estado. El ticket usa solo la cita que dejó POST /citas en la caché (sin ella, un aviso propio):
// el detalle completo lo pide GET /citas/:id en /citas/<id>, que abre "Ver mi cita" (T3.9). Ambos
// botones (y el atrás de Android) cierran toda la pila de la reserva; desde el detalle, atrás vuelve
// a Explorar. Si la foto de referencia no se pudo subir en el Resumen, aquí solo se informa.
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { useBarberia } from '@/api/barberias';
import { type CitaEnCache, useCitaEnCache } from '@/api/citas';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import {
  type NavegadorConReset,
  resetearPilaAtomica,
  rutaPestanasEnExplorar,
} from '@/reserva/navegacion-reserva';
import { TicketConfirmado } from '@/reserva/ticket-confirmado';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';
import { agregarAlCalendario } from '@/utilidades/calendario';

const t = textos.reserva.exito;
const EXPLORAR = '/explorar';

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

export default function ReservaExito() {
  const router = useRouter();
  const frenar = useFreno();
  const navegacion = useNavigation();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{
    id: string;
    citaId: string;
    foto?: string;
    sinAnticipo?: string;
  }>();
  const barberiaId = unico(parametros.id);
  const cita = useCitaEnCache(unico(parametros.citaId));
  const falloFoto = unico(parametros.foto) === 'fallo';
  // D-146: el Resumen anunció un anticipo y la cita quedó confirmada sin pedirlo.
  const sinAnticipo = unico(parametros.sinAnticipo) === '1';

  const citaId = unico(parametros.citaId);
  const volverExplorar = () => frenar(() => router.dismissTo(EXPLORAR));
  // T10.131: una sola acción atómica en el Stack de (cliente) deja Explorar → Detalle de la cita,
  // reutilizando la ruta (pestanas) existente (misma key y estado interno) para que Explorar no se
  // remonte ni pierda filtros/scroll, sin carreras entre dismissTo y push.
  const verMiCita = () => {
    const padre = navegacion.getParent?.() as NavegadorConReset | undefined;
    const rutasPadre = padre?.getState?.()?.routes;
    const rutaPestanas = rutaPestanasEnExplorar(rutasPadre);
    const reseteado = resetearPilaAtomica(
      padre,
      [rutaPestanas, { name: 'citas/[id]/index', params: { id: citaId } }],
      1,
    );
    if (!reseteado) {
      frenar(() => router.replace({ pathname: '/(cliente)/citas/[id]', params: { id: citaId } }));
    }
  };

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
      <FondoBarraEstado />
      <ScrollView
        testID="reserva-exito"
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenes.bottom + espacios.espacio5,
          },
        ]}
      >
        <Entrada indice={1}>
          <View style={estilos.titulo}>
            <TituloDestacado
              tramos={[t.titulo[0], { texto: t.titulo[1] }, t.titulo[2]]}
              estilo={estilos.textoTitulo}
            />
            {cita ? (
              <Text
                style={[
                  tipografia.cuerpoMedio,
                  estilos.centro,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {t.subtitulo(cita.barberia.nombre)}
              </Text>
            ) : null}
          </View>
        </Entrada>
        <View style={estilos.margen}>
          {cita ? (
            <DetalleCitaConfirmada
              cita={cita}
              barberiaId={barberiaId}
              falloFoto={falloFoto}
              sinAnticipo={sinAnticipo}
            />
          ) : (
            <Aviso tipo="informacion" mensaje={t.sinDetalle} testID="aviso-sin-detalle" />
          )}
        </View>
        <View style={estilos.acciones}>
          {citaId ? (
            <Boton etiqueta={t.verMiCita} alPresionar={verMiCita} testID="boton-ver-mi-cita" />
          ) : null}
          <Boton
            etiqueta={t.volverExplorar}
            tipo={citaId ? 'secundario' : 'primario'}
            alPresionar={volverExplorar}
            testID="boton-volver-explorar"
          />
        </View>
      </ScrollView>
    </View>
  );
}

function DetalleCitaConfirmada({
  cita,
  barberiaId,
  falloFoto,
  sinAnticipo,
}: {
  cita: CitaEnCache;
  barberiaId: string;
  falloFoto: boolean;
  sinAnticipo: boolean;
}) {
  const { colores } = useTema();
  const barberia = useBarberia(barberiaId);
  const [sinCalendario, setSinCalendario] = useState(false);
  const calendarioAbierto = useRef(false);
  const zona = barberia.data?.zonaHoraria ?? 'America/Guayaquil';

  const agregarCalendario = async () => {
    if (calendarioAbierto.current) return;
    calendarioAbierto.current = true;
    setSinCalendario(false);
    try {
      const resultado = await agregarAlCalendario({
        titulo: textos.detalleCita.tituloEvento(cita.barberia.nombre),
        inicia: cita.iniciaEn,
        termina: cita.terminaEn,
        zonaHoraria: zona,
        ubicacion: barberia.data?.direccion ?? '',
        notas: textos.detalleCita.notasEvento(cita.servicio.nombre, cita.barbero.nombreVisible),
      });
      if (resultado === 'no-disponible') setSinCalendario(true);
    } finally {
      calendarioAbierto.current = false;
    }
  };

  return (
    <View style={estilos.cita}>
      <TicketConfirmado cita={cita} zona={zona} />
      <Entrada indice={2}>
        <Boton
          etiqueta={t.anadirCalendario}
          tipo="secundario"
          unaLinea
          iconoIzquierdo={<Icono nombre="calendario" color={colores.colorTinta} tamano={18} />}
          alPresionar={() => void agregarCalendario()}
          testID="boton-calendario-exito"
        />
      </Entrada>
      {sinCalendario ? (
        <Aviso
          tipo="informacion"
          mensaje={textos.detalleCita.sinCalendario}
          testID="aviso-sin-calendario-exito"
        />
      ) : null}
      {sinAnticipo ? (
        <Aviso tipo="informacion" mensaje={t.sinAnticipo} testID="aviso-sin-anticipo" />
      ) : null}
      {falloFoto ? (
        <Aviso tipo="informacion" mensaje={textos.fotoReferencia.falloAlReservar} />
      ) : cita.urlFotoReferencia ? (
        <Text
          style={[tipografia.ayuda, estilos.centro, { color: colores.colorTextoSecundario }]}
          testID="foto-referencia-lista"
        >
          {t.fotoLista}
        </Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5 },
  margen: { paddingHorizontal: espacios.espacio5 },
  cita: { gap: espacios.espacioOpcion },
  titulo: { alignItems: 'center', gap: espacios.espacio2, paddingHorizontal: espacios.espacio5 },
  textoTitulo: { ...tipografia.tituloCelebracion, textAlign: 'center' },
  centro: { textAlign: 'center' },
  // Figma 70:580: "Ver mi cita" sobre "Volver a Explorar", 12 px entre ambos.
  acciones: {
    flex: 1,
    gap: espacios.espacio3,
    justifyContent: 'flex-end',
    paddingHorizontal: espacios.espacio4,
  },
});
