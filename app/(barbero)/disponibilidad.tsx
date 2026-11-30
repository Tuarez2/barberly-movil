// Mi disponibilidad del barbero (App 2.0: 79:1206; T4.8; AGE-08, RN-26, D-41). GET
// /barberias/:id/bloqueos desde hoy: los suyos y los de toda la barbería; solo los suyos se quitan
// (DELETE). El horario semanal y la variante con permiso (79:1274) llegan con E4.D (D-44).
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
import type { Bloqueo } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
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
const ALTO_ESQUELETO = 64;
const ESQUELETOS = [0, 1];

export default function Disponibilidad() {
  const { activa } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!activa) return <PantallaCarga />;
  return <ListaBloqueos barberiaId={activa.barberia.id} barberoId={activa.barberoId} />;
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

function ListaBloqueos({
  barberiaId,
  barberoId,
}: {
  barberiaId: string;
  barberoId: string | null;
}) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const hoy = hoyLocal(useAhora());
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
          { paddingTop: margenes.top + espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo} />
        <View style={estilos.nota}>
          <Icono nombre="escudo" color={colores.colorTextoSecundario} tamano={TAMANO_NOTA} />
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{t.nota}</Text>
        </View>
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
