// Cita lista (App 2.0, nodo 70:556; RES-06, T3.8 y T3.10, D-26): pantalla oscura con el sello, los
// corte de 9° como confirmación (identidad visual §6) y el ticket de la cita creada con el barbero
// asignado (también con Cualquiera disponible), la fecha y la hora en la zona de la barbería y su
// estado. El ticket usa solo la cita que dejó POST /citas en la caché (sin ella, un aviso propio):
// el detalle completo lo pide GET /citas/:id en /citas/<id>, que abre "Ver mi cita" (T3.9). Ambos
// botones (y el atrás de Android) cierran toda la pila de la reserva; desde el detalle, atrás vuelve
// a Explorar. Si la foto de referencia no se pudo subir en el Resumen, aquí solo se informa.
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { BackHandler, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarberia } from '@/api/barberias';
import { type CitaEnCache, useCitaEnCache } from '@/api/citas';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { TicketConfirmado } from '@/reserva/ticket-confirmado';
import { textos } from '@/textos';
import { espacios, ForzarModo, tipografia, useTema } from '@/tema';
import { agregarAlCalendario } from '@/utilidades/calendario';
import { fechaLocal, horaLocal, partesFecha } from '@/utilidades/fechas';

const t = textos.reserva.exito;
const EXPLORAR = '/explorar';

function unico(valor: string | string[] | undefined): string {
  return (Array.isArray(valor) ? valor[0] : valor) ?? '';
}

export default function ReservaExito() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <Contenido />
    </ForzarModo>
  );
}

function Contenido() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const parametros = useLocalSearchParams<{ id: string; citaId: string; foto?: string }>();
  const barberiaId = unico(parametros.id);
  const cita = useCitaEnCache(unico(parametros.citaId));
  const falloFoto = unico(parametros.foto) === 'fallo';

  const citaId = unico(parametros.citaId);
  const volverExplorar = () => router.dismissTo(EXPLORAR);
  const verMiCita = () => {
    router.dismissTo(EXPLORAR);
    router.push(`/citas/${citaId}`);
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
      <ScrollView
        testID="reserva-exito"
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: margenes.top + espacios.espacio5,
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
            <DetalleCitaConfirmada cita={cita} barberiaId={barberiaId} falloFoto={falloFoto} />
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
}: {
  cita: CitaEnCache;
  barberiaId: string;
  falloFoto: boolean;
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

  const compartirCita = async () => {
    const partes = partesFecha(fechaLocal(new Date(cita.iniciaEn), zona));
    const cuando = t.cuando(
      t.diaCorto(partes.diaSemana, partes.dia, partes.mesCorto),
      horaLocal(cita.iniciaEn, zona),
    );
    const direccion = barberia.data?.direccion ?? '';
    // Solo barbería, fecha, hora y dirección: nunca datos del cliente (E4B.P, T8.59).
    await Share.share({
      message: t.mensajeCompartir(cita.barberia.nombre, cuando, direccion).trim(),
    }).catch(() => undefined);
  };

  return (
    <View style={estilos.cita}>
      <TicketConfirmado cita={cita} zona={zona} />
      <Entrada indice={2}>
        <View style={estilos.accionesTicket}>
          <View style={estilos.accionTicket}>
            <Boton
              etiqueta={t.anadirCalendario}
              tipo="secundario"
              iconoIzquierdo={<Icono nombre="calendario" color={colores.colorTinta} tamano={18} />}
              alPresionar={() => void agregarCalendario()}
              testID="boton-calendario-exito"
            />
          </View>
          <View style={estilos.accionTicket}>
            <Boton
              etiqueta={t.compartir}
              tipo="secundario"
              iconoIzquierdo={<Icono nombre="compartir" color={colores.colorTinta} tamano={18} />}
              alPresionar={() => void compartirCita()}
              testID="boton-compartir-exito"
            />
          </View>
        </View>
      </Entrada>
      {sinCalendario ? (
        <Aviso
          tipo="informacion"
          mensaje={textos.detalleCita.sinCalendario}
          testID="aviso-sin-calendario-exito"
        />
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
  accionesTicket: {
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  accionTicket: { flex: 1 },
  // Figma 70:580: "Ver mi cita" sobre "Volver a Explorar", 12 px entre ambos.
  acciones: {
    flex: 1,
    gap: espacios.espacio3,
    justifyContent: 'flex-end',
    paddingHorizontal: espacios.espacio4,
  },
});
