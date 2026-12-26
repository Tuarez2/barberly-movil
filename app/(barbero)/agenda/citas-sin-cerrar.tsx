// Citas sin cerrar del barbero (App 2.0: 79:1421; T4.7; AGE-11, RN-20, AGE-05, D-41). La agenda
// propia de los últimos 31 días (GET /barberias/:id/agenda) filtrada por `pendienteDeCierre`: citas
// CONFIRMADA que terminaron hace 24 h o más y siguen sin cerrar. Cada una se marca ausente aquí
// (PATCH /citas/:id/estado), se completa en Registrar pago o, con un toque, abre su detalle.
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { duracionMinutos, hoyLocal, useAhora } from '@/agenda/agenda';
import { ConZona } from '@/agenda/con-zona';
import { cuandoCita } from '@/agenda/cuando-cita';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { useCambiarEstadoCita, useCitasSinCerrar } from '@/api/citas';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type { CitaAgenda } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion, NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.citasSinCerrar;
const ALTO_ESQUELETO = 140;

export default function CitasSinCerrar() {
  const { activa } = useSesion();
  // El layout ya exige una membresía de barbero con barberoId (AUT-09, D-150).
  if (!activa || !activa.barberoId) return <PantallaCarga mensaje={textos.cargaAgenda} />;
  const barberoId = activa.barberoId;
  // T8.45: fechas y horas en la zonaHoraria de la barbería; sin ella, carga o error (sin suponerla).
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <ListaSinCerrar barberiaId={activa.barberia.id} barberoId={barberoId} zona={zona} />
      )}
    </ConZona>
  );
}

function ListaSinCerrar({
  barberiaId,
  barberoId,
  zona,
}: {
  barberiaId: string;
  barberoId: string;
  zona: string;
}) {
  const router = useRouter();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const margenes = useSafeAreaInsets();
  const hoy = hoyLocal(useAhora(), zona);
  const { consulta, citas } = useCitasSinCerrar(barberiaId, barberoId, hoy);
  const ausente = useCambiarEstadoCita();
  const marcando = ausente.isPending ? ausente.variables.id : null;

  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);

  const marcarAusente = (cita: CitaAgenda) => {
    if (enviando.current) return;
    enviando.current = true;
    ausente.mutate(
      { id: cita.id, barberiaId, entrada: { estado: 'AUSENTE' } },
      {
        onSettled: () => {
          enviando.current = false;
        },
        onSuccess: () => {
          haptica.exito();
          avisoBreve.mostrar(textos.agenda.avisosBreves.citaAusente);
        },
        onError: () => haptica.error(),
      },
    );
  };

  const contenido = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-sin-cerrar"
        >
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioCita} />
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioCita} />
        </View>
      );
    }
    if (consulta.isError && !consulta.data) {
      return (
        <View style={estilos.lista} testID="error-sin-cerrar">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void reintentarConRed(() => consulta.refetch())}
            testID="boton-reintentar"
          />
        </View>
      );
    }
    if (citas.length === 0) {
      return (
        <Entrada indice={1}>
          <View style={estilos.vacio} testID="sin-citas-sin-cerrar">
            <Text
              accessibilityRole="header"
              style={[tipografia.titulo, { color: colores.colorTinta }]}
            >
              {t.vacioTitulo}
            </Text>
            <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
              {t.vacioTexto}
            </Text>
          </View>
        </Entrada>
      );
    }
    return (
      <View style={estilos.lista}>
        <BandaSinConexion />
        <NotaSinConexion />
        <Entrada indice={1}>
          <Aviso tipo="espera" mensaje={t.aviso} testID="aviso-sin-cerrar" />
        </Entrada>
        {ausente.isError ? (
          <Aviso
            mensaje={mensajeDeError(ausente.error, textos.citaBarbero.mensajes)}
            testID="error-ausente"
          />
        ) : null}
        {citas.map((cita, indice) => {
          const nombre = cita.cliente.nombre?.trim() || textos.citaBarbero.cliente;
          const cuando = cuandoCita(cita, zona);
          return (
            <Entrada key={cita.id} indice={indice + 2}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.etiquetaCita(nombre, cuando)}
                accessibilityHint={t.pistaCita}
                onPress={() => {
                  haptica.toque();
                  router.push({
                    pathname: '/(barbero)/agenda/citas/[id]',
                    params: { id: cita.id },
                  });
                }}
                style={[estilos.tarjeta, { backgroundColor: colores.colorSuperficie }]}
                testID={`cita-sin-cerrar-${cita.id}`}
              >
                <View style={estilos.textos}>
                  <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
                    {cuando}
                  </Text>
                  <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                    {nombre}
                  </Text>
                  <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                    {textos.agenda.servicio(cita.servicio.nombre, duracionMinutos(cita))}
                  </Text>
                </View>
                <View style={estilos.botones}>
                  <View style={estilos.boton}>
                    <Boton
                      etiqueta={t.ausente}
                      tipo="secundario"
                      cargando={marcando === cita.id}
                      deshabilitado={!enLinea || ausente.isPending}
                      alPresionar={() => marcarAusente(cita)}
                      testID={`boton-ausente-${cita.id}`}
                    />
                  </View>
                  <View style={estilos.boton}>
                    <Boton
                      etiqueta={t.completar}
                      deshabilitado={!enLinea || ausente.isPending}
                      alPresionar={() =>
                        router.push({
                          pathname: '/(barbero)/agenda/citas/[id]/pago',
                          params: { id: cita.id },
                        })
                      }
                      testID={`boton-completar-${cita.id}`}
                    />
                  </View>
                </View>
              </Pressable>
            </Entrada>
          );
        })}
        {consulta.isRefetchError ? (
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
        ) : null}
      </View>
    );
  };

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <ScrollView
        testID="pantalla-sin-cerrar"
        style={estilos.raiz}
        refreshControl={
          <RefreshControl
            refreshing={consulta.isRefetching}
            onRefresh={() => void consulta.refetch()}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenes.bottom + espacios.espacio5,
          },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo} />
        {contenido()}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  lista: { gap: espacios.espacioOpcion },
  vacio: { gap: espacios.espacio2, paddingTop: espacios.espacio5 },
  tarjeta: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  textos: { gap: espacios.espacioIcono },
  botones: { flexDirection: 'row', gap: espacios.espacioCompacto },
  boton: { flex: 1 },
});
