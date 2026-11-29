// Recomendaciones del asesor (App 2.0, nodo 59:139; T5.5, IA-04, IA-05, RES-13, HU-IA-02). Muestra
// los rasgos, hasta 3 cortes del catálogo con motivo, precio, duración y barberos, y el aviso de que
// es orientativo. Lee el resultado que dejó el asesor en la caché, sin la foto (RN-27); si no hay
// (p. ej., tras recargar la app), vuelve al asesor. "Reservar este corte" abre la reserva en el
// paso 2 con el servicio elegido y la consulta (consultaEstiloId, que el resumen envía en POST /citas, T5.8).
// El comparador de Pruébatelo (T5.7) y "Guardar en mi perfil" quedan fuera. Siempre oscura.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type RecomendacionEstilo, useResultadoAsesor } from '@/api/asesor';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { FilaDato } from '@/componentes/fila-dato';
import { Icono } from '@/componentes/icono';
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { espacios, ForzarModo, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.asesor;
const tDetalle = textos.detalleBarberia;
const TAMANO_VOLVER = 44;
const MAXIMO_RECOMENDACIONES = 3;
// Borde de la tarjeta (59:173 elegida, 59:177 sin elegir); el relleno lo compensa para no saltar.
const BORDE_ELEGIDA = 2;
const BORDE_NORMAL = 1;

export default function Recomendaciones() {
  return (
    <ForzarModo modo="oscuro">
      <StatusBar style="light" />
      <ContenidoRecomendaciones />
    </ForzarModo>
  );
}

function ContenidoRecomendaciones() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const { data: resultado } = useResultadoAsesor(id);
  const recomendaciones = resultado?.recomendaciones.slice(0, MAXIMO_RECOMENDACIONES) ?? [];
  const [elegidoId, setElegidoId] = useState<string | null>(null);
  const elegida =
    recomendaciones.find((recomendacion) => recomendacion.servicio.id === elegidoId) ??
    recomendaciones[0];
  const sinResultado = recomendaciones.length === 0;

  useEffect(() => {
    if (sinResultado) {
      router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });
    }
  }, [sinResultado, router, id]);

  const volver = () => {
    haptica.toque();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });
  };

  const reservar = () => {
    if (!elegida || !resultado) return;
    router.push(
      rutaPaso('barbero', {
        barberiaId: id,
        servicioId: elegida.servicio.id,
        barberoId: null,
        consultaEstiloId: resultado.consultaId,
      }),
    );
  };

  if (sinResultado || !resultado || !elegida) {
    return (
      <View
        style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
        testID="recomendaciones-sin-resultado"
      />
    );
  }

  const { rasgos } = resultado;

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="asesor-recomendaciones"
    >
      <View style={[estilos.cabecera, { paddingTop: margenes.top + espacios.espacio3 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
          testID="boton-volver-recomendaciones"
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <View style={estilos.titulo}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.recomendacionesTitulo}
          </Text>
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {t.resumenRasgos(rasgos.formaRostro, rasgos.tipoCabello)}
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={estilos.contenido}>
        <Entrada indice={0}>
          <View
            style={[estilos.rasgos, { backgroundColor: colores.colorSuperficie }]}
            testID="rasgos-asesor"
          >
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
              {t.tusRasgos}
            </Text>
            <FilaDato etiqueta={t.formaRostro} valor={rasgos.formaRostro} />
            <FilaDato etiqueta={t.tipoCabello} valor={rasgos.tipoCabello} />
            <FilaDato etiqueta={t.largoCabello} valor={rasgos.largoCabello} />
            {rasgos.notas ? <FilaDato etiqueta={t.notas} valor={rasgos.notas} /> : null}
          </View>
        </Entrada>
        <Entrada indice={1}>
          <View style={estilos.orientativo} testID="aviso-orientativo">
            <Icono nombre="alerta" color={colores.colorAcento} tamano={16} />
            <Text
              style={[
                tipografia.ayuda,
                estilos.textoOrientativo,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {t.orientativo}
            </Text>
          </View>
        </Entrada>
        <Entrada indice={2}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.teRecomendamos}
          </Text>
        </Entrada>
        <View accessibilityRole="radiogroup" style={estilos.lista}>
          {recomendaciones.map((recomendacion, indice) => (
            <Entrada key={recomendacion.servicio.id} indice={indice + 3}>
              <TarjetaRecomendacion
                recomendacion={recomendacion}
                elegida={recomendacion.servicio.id === elegida.servicio.id}
                alElegir={() => {
                  haptica.toque();
                  setElegidoId(recomendacion.servicio.id);
                }}
              />
            </Entrada>
          ))}
        </View>
      </ScrollView>
      <View
        style={[
          estilos.pie,
          {
            backgroundColor: colores.colorFondo,
            paddingBottom: margenes.bottom + espacios.espacio4,
          },
        ]}
      >
        <Boton etiqueta={t.reservarCorte} alPresionar={reservar} testID="boton-reservar-corte" />
      </View>
    </View>
  );
}

interface PropiedadesTarjeta {
  recomendacion: RecomendacionEstilo;
  elegida: boolean;
  alElegir: () => void;
}

// Tarjeta de un corte recomendado (59:173): la elegida lleva el borde y el precio en latón.
function TarjetaRecomendacion({ recomendacion, elegida, alElegir }: PropiedadesTarjeta) {
  const { colores } = useTema();
  const { servicio, motivo, barberos } = recomendacion;
  const borde = elegida ? BORDE_ELEGIDA : BORDE_NORMAL;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      accessibilityHint={t.pistaRecomendacion}
      onPress={alElegir}
      style={[
        estilos.tarjeta,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: elegida ? colores.colorAcento : colores.colorBorde,
          borderWidth: borde,
          paddingHorizontal: espacios.espacioOpcion - borde,
          paddingVertical: espacios.espacio3 - borde,
        },
      ]}
      testID={`recomendacion-${servicio.id}`}
    >
      <Text style={[tipografia.opcion, { color: colores.colorTinta }]}>{servicio.nombre}</Text>
      <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>{motivo}</Text>
      <Text
        style={[
          tipografia.detalleFuerte,
          estilos.numeros,
          { color: elegida ? colores.colorAcentoTexto : colores.colorTinta },
        ]}
      >
        {tDetalle.precioDuracion(
          tDetalle.precio(servicio.precio),
          tDetalle.duracion(servicio.duracionMinutos),
        )}
      </Text>
      {barberos.length ? (
        <View style={estilos.barberos}>
          <Icono nombre="usuario" color={colores.colorTextoSecundario} tamano={14} />
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {t.conBarberos(barberos.map((barbero) => barbero.nombreVisible))}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  cabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
  },
  volver: {
    alignItems: 'center',
    borderRadius: TAMANO_VOLVER / 2,
    height: TAMANO_VOLVER,
    justifyContent: 'center',
    width: TAMANO_VOLVER,
  },
  titulo: { flexShrink: 1 },
  contenido: {
    gap: espacios.espacioOpcion,
    paddingBottom: espacios.espacio5,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio4,
  },
  rasgos: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  orientativo: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio1,
  },
  textoOrientativo: { flex: 1 },
  lista: { gap: espacios.espacioCompacto },
  tarjeta: {
    borderRadius: radios.radioCita,
    gap: espacios.espacio1,
  },
  numeros: { fontVariant: ['tabular-nums'] },
  barberos: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioIcono,
  },
  pie: {
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
});
