// Mi disponibilidad del barbero (App 2.0: 79:1206 y con permiso 79:1274; T4.8 y T2.18; AGE-08,
// ADM-06, RN-24, RN-26, D-41, D-44). Muestra su horario semanal (GET /barberias/:id/horarios: solo
// lectura si !puedeEditarHorario, editable por día si puedeEditarHorario), el aviso de citas
// afectadas tras guardar (RN-24) y sus bloqueos desde hoy (GET/DELETE /barberias/:id/bloqueos).
import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { hoyLocal, useAhora, ZONA_AGENDA } from '@/agenda/agenda';
import {
  esDiaCompleto,
  fechaCorta,
  rutaBloquear,
  useBloqueos,
  useBorrarBloqueo,
} from '@/agenda/bloqueos';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import { DIAS, horarioDeBarbero, resumenDia, rutaEditarDia } from '@/agenda/horarios';
import type { Bloqueo, CitaAfectada } from '@/api/contrato';
import { useHorariosBarbero, useResultadoHorario } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal, rangoLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.disponibilidad;
const TAMANO_NOTA = 14;
const TAMANO_FLECHA = 16;
const ALTO_ESQUELETO = 64;
const ALTO_ESQUELETO_DIA = 52;
const ESQUELETOS = [0, 1];
const ESQUELETOS_HORARIO = [0, 1, 2];

export default function Disponibilidad() {
  const { activa, puedeEditarHorario } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!activa) return <PantallaCarga />;
  return (
    <ContenidoDisponibilidad
      barberiaId={activa.barberia.id}
      barberoId={activa.barberoId}
      puedeEditarHorario={puedeEditarHorario}
    />
  );
}

// "Vie 27 nov · 13:00 a 14:00"; un día completo o un rango de varios días se dicen distinto.
function cuandoBloqueo(bloqueo: Bloqueo): string {
  const fecha = fechaCorta(fechaLocal(new Date(bloqueo.iniciaEn), ZONA_AGENDA));
  if (esDiaCompleto(bloqueo)) {
    const ultimo = fechaLocal(new Date(Date.parse(bloqueo.terminaEn) - 1), ZONA_AGENDA);
    const fechaFin = fechaCorta(ultimo);
    return fechaFin === fecha ? t.diaCompleto(fecha) : `${fecha} a ${fechaFin}`;
  }
  const [desde, hasta] = rangoLocal(bloqueo.iniciaEn, bloqueo.terminaEn, ZONA_AGENDA);
  // `rangoLocal` da solo la hora final ("14:00" o "24:00") cuando termina el mismo día.
  const mismoDia = !hasta.includes(',');
  return mismoDia
    ? t.cuando(fecha, horaLocal(bloqueo.iniciaEn, ZONA_AGENDA), hasta)
    : `${desde} a ${hasta}`;
}

function cuandoCitaAfectada(cita: CitaAfectada): string {
  const fecha = fechaCorta(fechaLocal(new Date(cita.iniciaEn), ZONA_AGENDA));
  return t.cuando(
    fecha,
    horaLocal(cita.iniciaEn, ZONA_AGENDA),
    horaLocal(cita.terminaEn, ZONA_AGENDA),
  );
}

function ContenidoDisponibilidad({
  barberiaId,
  barberoId,
  puedeEditarHorario,
}: {
  barberiaId: string;
  barberoId: string | null;
  puedeEditarHorario: boolean;
}) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const hoy = hoyLocal(useAhora());
  const consultaHorarios = useHorariosBarbero(barberiaId);
  const resultadoHorario = useResultadoHorario(barberiaId).data;
  const consulta = useBloqueos(barberiaId, hoy);
  const borrar = useBorrarBloqueo(barberiaId);

  const quitar = (bloqueo: Bloqueo, cuando: string) => {
    Alert.alert(t.confirmarTitulo, t.confirmarTexto(cuando), [
      { text: t.cancelar, style: 'cancel' },
      {
        text: t.confirmar,
        style: 'destructive',
        onPress: () =>
          borrar.mutate(bloqueo.id, {
            onSuccess: () => haptica.exito(),
            onError: () => haptica.error(),
          }),
      },
    ]);
  };

  const seccionHorario = () => {
    if (consultaHorarios.isPending) {
      return (
        <View
          accessibilityLabel={t.cargandoHorario}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-horario"
        >
          {ESQUELETOS_HORARIO.map((indice) => (
            <Esqueleto key={indice} alto={ALTO_ESQUELETO_DIA} radio={radios.radioTarjeta} />
          ))}
        </View>
      );
    }
    if (consultaHorarios.isError) {
      return (
        <View style={estilos.lista} testID="error-horario">
          <Aviso mensaje={mensajeDeError(consultaHorarios.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consultaHorarios.isFetching}
            alPresionar={() => void consultaHorarios.refetch()}
            testID="boton-reintentar-horario"
          />
        </View>
      );
    }
    const propias = barberoId ? horarioDeBarbero(consultaHorarios.data, barberoId) : [];
    return (
      <View style={estilos.listaHorario} testID="lista-horario-semanal">
        {DIAS.map((dia) => {
          const fila = propias.find((otra) => otra.diaSemana === dia.numero);
          const resumen = resumenDia(fila);
          const contenidoFila = (
            <>
              <View style={estilos.textoDia}>
                <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                  {dia.nombre}
                </Text>
                <Text
                  style={[
                    tipografia.detalle,
                    estilos.horasTexto,
                    { color: fila ? colores.colorTinta : colores.colorTextoSecundario },
                  ]}
                >
                  {resumen}
                </Text>
              </View>
              {puedeEditarHorario ? (
                <Icono
                  nombre="siguiente"
                  color={colores.colorTextoSecundario}
                  tamano={TAMANO_FLECHA}
                />
              ) : null}
            </>
          );

          if (!puedeEditarHorario) {
            return (
              <View
                key={dia.slug}
                accessibilityLabel={t.etiquetaDia(dia.nombre, resumen)}
                style={[
                  estilos.filaDia,
                  { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                ]}
                testID={`dia-horario-${dia.slug}`}
              >
                {contenidoFila}
              </View>
            );
          }

          return (
            <FilaPresionable
              key={dia.slug}
              etiqueta={t.etiquetaDia(dia.nombre, resumen)}
              pista={t.pistaEditarDia}
              alPresionar={() => router.push(rutaEditarDia(dia.slug))}
              estilo={[
                estilos.filaDia,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID={`dia-horario-${dia.slug}`}
            >
              {contenidoFila}
            </FilaPresionable>
          );
        })}
      </View>
    );
  };

  const lista = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-bloqueos"
        >
          {ESQUELETOS.map((indice) => (
            <Esqueleto key={indice} alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
          ))}
        </View>
      );
    }
    if (consulta.isError) {
      return (
        <View style={estilos.lista} testID="error-bloqueos">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar"
          />
        </View>
      );
    }
    if (consulta.data.length === 0) {
      return (
        <Text
          style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}
          testID="sin-bloqueos"
        >
          {t.vacio}
        </Text>
      );
    }
    return (
      <View style={estilos.lista}>
        {consulta.data.map((bloqueo, indice) => {
          const cuando = cuandoBloqueo(bloqueo);
          // D-41: el barbero solo quita los suyos; los cierres de toda la barbería son del dueño.
          const propio = barberoId !== null && bloqueo.barberoId === barberoId;
          const detalle = [bloqueo.barberoId === null ? t.todaLaBarberia : null, bloqueo.motivo]
            .filter(Boolean)
            .join(' · ');
          return (
            <Entrada key={bloqueo.id} indice={indice + 2}>
              <View
                style={[estilos.bloqueo, { borderColor: colores.colorBorde }]}
                testID={`bloqueo-${bloqueo.id}`}
              >
                <View style={estilos.textoBloqueo}>
                  <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                    {cuando}
                  </Text>
                  {detalle ? (
                    <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                      {detalle}
                    </Text>
                  ) : null}
                </View>
                {propio ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.etiquetaQuitar(cuando)}
                    disabled={borrar.isPending}
                    hitSlop={espacios.espacio2}
                    onPress={() => {
                      haptica.toque();
                      quitar(bloqueo, cuando);
                    }}
                    style={estilos.quitar}
                    testID={`quitar-${bloqueo.id}`}
                  >
                    <Text style={[tipografia.detalleFuerte, { color: colores.colorError }]}>
                      {t.quitar}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Entrada>
          );
        })}
      </View>
    );
  };

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <ScrollView
        testID="pantalla-disponibilidad"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top + espacios.espacio5, paddingBottom: espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo} />
        <View style={estilos.nota}>
          <Icono nombre="escudo" color={colores.colorTextoSecundario} tamano={TAMANO_NOTA} />
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {puedeEditarHorario ? t.notaConPermiso : t.nota}
          </Text>
        </View>
        {resultadoHorario && resultadoHorario.citasAfectadas.length === 0 ? (
          <Aviso
            tipo="informacion"
            mensaje={t.guardado(resultadoHorario.diaNombre)}
            testID="aviso-horario-guardado"
          />
        ) : null}
        {resultadoHorario && resultadoHorario.citasAfectadas.length > 0 ? (
          <View
            style={[
              estilos.afectadas,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorAviso },
            ]}
            testID="aviso-citas-afectadas"
          >
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorAviso }]}>
              {t.citasAfectadasTitulo}
            </Text>
            <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
              {t.citasAfectadasTexto}
            </Text>
            {resultadoHorario.citasAfectadas.map((cita) => (
              <Pressable
                key={cita.id}
                accessibilityRole="button"
                accessibilityLabel={`${cuandoCitaAfectada(cita)}, ${cita.servicio.nombre}`}
                onPress={() => {
                  haptica.toque();
                  router.push({
                    pathname: '/(barbero)/agenda/citas/[id]',
                    params: { id: cita.id },
                  });
                }}
                style={[estilos.citaAfectada, { borderTopColor: colores.colorBorde }]}
                testID={`cita-afectada-${cita.id}`}
              >
                <View style={estilos.textoDia}>
                  <Text
                    style={[
                      tipografia.detalleFuerte,
                      estilos.horasTexto,
                      { color: colores.colorTinta },
                    ]}
                  >
                    {cuandoCitaAfectada(cita)}
                  </Text>
                  <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                    {cita.servicio.nombre}
                  </Text>
                </View>
                <Icono
                  nombre="siguiente"
                  color={colores.colorTextoSecundario}
                  tamano={TAMANO_FLECHA}
                />
              </Pressable>
            ))}
          </View>
        ) : null}
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
        >
          {t.horarioSemanal}
        </Text>
        {seccionHorario()}
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
        >
          {t.bloqueos}
        </Text>
        {lista()}
        {borrar.isError ? (
          <Aviso mensaje={mensajeDeError(borrar.error)} testID="error-quitar" />
        ) : null}
      </ScrollView>
      <View style={[estilos.pie, { paddingBottom: margenes.bottom + espacios.espacio4 }]}>
        <Boton
          etiqueta={t.bloquearHorario}
          alPresionar={() => router.push(rutaBloquear())}
          testID="boton-bloquear-horario"
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  lista: { gap: espacios.espacio3 },
  listaHorario: { gap: espacios.espacio2 },
  filaDia: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 56,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textoDia: { flex: 1, gap: 2 },
  horasTexto: { fontVariant: ['tabular-nums'] },
  afectadas: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio2,
    padding: espacios.espacio4,
  },
  citaAfectada: {
    alignItems: 'center',
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 44,
    paddingTop: espacios.espacio2,
  },
  bloqueo: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderStyle: 'dashed',
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textoBloqueo: { flex: 1, gap: 2 },
  quitar: { justifyContent: 'center', minHeight: 44 },
  pie: { paddingHorizontal: espacios.espacio4, paddingTop: espacios.espacio3 },
});
