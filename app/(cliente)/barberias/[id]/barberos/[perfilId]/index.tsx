import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAtrasSinHistorial } from '@/utilidades/usar-atras-sin-historial';
import { useFreno } from '@/utilidades/freno';
import { usePerfilBarberoReserva } from '@/api/barberias';
import { ErrorApi, urlArchivo } from '@/api/cliente';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { esquemaUuid } from '@/api/contrato';
import { nombreEstiloCorte, usePortafolioBarbero } from '@/api/portafolio';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { VisorTrabajos } from '@/perfil/visor-trabajos';
import { rutaPaso } from '@/reserva/estado-reserva';
import { usePedirCuenta } from '@/sesion/pedir-cuenta';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.perfilBarberoReserva;
const TAMANO_CONTROL = 44;
const TAMANO_FOTO = 2 * espacios.espacio6;

export default function PerfilBarbero() {
  const { id, perfilId } = useLocalSearchParams<{ id: string; perfilId: string }>();
  const barberia = esquemaUuid.safeParse(id);
  const perfil = esquemaUuid.safeParse(perfilId);
  if (!barberia.success) return <Redirect href="/explorar" />;
  const barberiaId = barberia.data.toLowerCase();
  if (!perfil.success) {
    return (
      <Redirect href={{ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } }} />
    );
  }
  return <ContenidoPerfil barberiaId={barberiaId} perfilId={perfil.data.toLowerCase()} />;
}

function ContenidoPerfil({ barberiaId, perfilId }: { barberiaId: string; perfilId: string }) {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const pedirCuenta = usePedirCuenta();
  const [fotoElegida, setFotoElegida] = useState<string | null>(null);
  const perfil = usePerfilBarberoReserva(barberiaId, perfilId);
  const datos = perfil.data;
  const noEncontrado = perfil.error instanceof ErrorApi && perfil.error.codigo === 'NO_ENCONTRADO';
  const portafolio = usePortafolioBarbero(
    barberiaId,
    perfilId,
    undefined,
    Boolean(datos) && !noEncontrado,
  );
  const fotos = portafolio.data?.pages.flatMap(({ datos: trabajos }) => trabajos) ?? [];
  const indiceFoto = fotos.findIndex(({ id }) => id === fotoElegida);
  const visorAbierto = indiceFoto >= 0;

  const rutaBarberia = {
    pathname: '/(cliente)/barberias/[id]',
    params: { id: barberiaId },
  } as const;
  const volver = () =>
    frenar(() => (router.canGoBack() ? router.back() : router.replace(rutaBarberia)));
  useAtrasSinHistorial(volver);

  if (noEncontrado) {
    return (
      <Redirect
        href={{
          ...rutaBarberia,
          params: { ...rutaBarberia.params, aviso: 'barbero-no-disponible' },
        }}
      />
    );
  }

  return (
    <View
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="perfil-barbero-reserva"
    >
      <FondoBarraEstado />
      <ScrollView
        accessibilityElementsHidden={visorAbierto}
        importantForAccessibility={visorAbierto ? 'no-hide-descendants' : 'auto'}
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio3,
            paddingBottom: margenes.bottom + espacios.espacio5,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          onPress={volver}
          style={[estilos.volver, { backgroundColor: colores.colorSuperficie }]}
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>

        {datos ? (
          <>
            <View style={estilos.identidad}>
              <View style={[estilos.fotoPerfil, { backgroundColor: colores.colorSuperficie }]}>
                {datos.urlFoto ? (
                  <Image
                    source={{ uri: urlArchivo(datos.urlFoto) }}
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                  />
                ) : (
                  <Icono nombre="usuario" color={colores.colorTextoSecundario} tamano={28} />
                )}
              </View>
              <Text
                accessibilityRole="header"
                style={[tipografia.titulo, { color: colores.colorTinta }]}
              >
                {datos.nombreVisible}
              </Text>
              <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
                {datos.barberia.nombre}
              </Text>
            </View>
            <BandaSinConexion actualizadoEn={perfil.dataUpdatedAt} />
            {perfil.isError && enLinea ? <Aviso mensaje={mensajeDeError(perfil.error)} /> : null}

            <View style={estilos.seccion}>
              <Text
                accessibilityRole="header"
                style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
              >
                {t.servicios}
              </Text>
              {datos.servicios.length === 0 ? (
                <Aviso tipo="informacion" mensaje={t.sinServicios} />
              ) : (
                datos.servicios.map((servicio) => (
                  <View
                    key={servicio.id}
                    style={[estilos.servicio, { backgroundColor: colores.colorSuperficie }]}
                  >
                    <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>
                      {servicio.nombre}
                    </Text>
                  </View>
                ))
              )}
              {!datos.aceptaReservas && datos.servicios.length > 0 ? (
                <Aviso tipo="informacion" mensaje={t.reservasNoDisponibles} />
              ) : null}
              {datos.aceptaReservas && datos.servicios.length > 0 ? (
                <Boton
                  etiqueta={t.reservarCon(datos.nombreVisible)}
                  deshabilitado={!enLinea || perfil.isError}
                  alPresionar={() => {
                    if (pedirCuenta('reservar')) return;
                    frenar(() =>
                      router.push(
                        rutaPaso('servicio', {
                          barberiaId,
                          servicioId: null,
                          barberoId: perfilId,
                          barberoFijo: true,
                        }),
                      ),
                    );
                  }}
                />
              ) : null}
            </View>

            <View style={estilos.seccion}>
              <Text
                accessibilityRole="header"
                style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
              >
                {t.trabajos}
              </Text>
              {fotos.length > 0 ? (
                <View style={estilos.cuadricula}>
                  {fotos.map((foto) => (
                    <Pressable
                      key={foto.id}
                      accessibilityRole="button"
                      accessibilityLabel={t.viendoFoto(nombreEstiloCorte(foto.estilo))}
                      onPress={() => setFotoElegida(foto.id)}
                      style={[estilos.miniatura, { backgroundColor: colores.colorSuperficie }]}
                    >
                      <Image
                        source={{ uri: urlArchivo(foto.url) }}
                        cachePolicy="disk"
                        contentFit="cover"
                        style={StyleSheet.absoluteFill}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {portafolio.isError ? <Aviso mensaje={mensajeDeError(portafolio.error)} /> : null}
              {portafolio.isPending && enLinea ? <Esqueleto alto={espacios.espacio7} /> : null}
              {portafolio.isSuccess && fotos.length === 0 ? (
                <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
                  {t.sinTrabajos}
                </Text>
              ) : null}
              {portafolio.isError || portafolio.hasNextPage ? (
                <Boton
                  etiqueta={
                    portafolio.isError ? textos.sinConexion.reintentar : textos.portafolio.cargarMas
                  }
                  tipo="secundario"
                  cargando={portafolio.isFetching}
                  deshabilitado={!enLinea}
                  alPresionar={() => {
                    if (portafolio.isFetchNextPageError || !portafolio.isError)
                      void portafolio.fetchNextPage();
                    else void portafolio.refetch();
                  }}
                />
              ) : null}
            </View>
          </>
        ) : perfil.isError || !enLinea ? (
          <EstadoVacio
            icono={!enLinea ? 'sinConexion' : undefined}
            titulo={!enLinea ? textos.sinConexion.titulo : undefined}
            mensaje={!enLinea ? textos.sinConexion.mensaje : mensajeDeError(perfil.error)}
            etiquetaAccion={textos.sinConexion.reintentar}
            alAccionar={() => void reintentarConRed(() => perfil.refetch())}
            tipoAccion="secundario"
          />
        ) : (
          <Esqueleto alto={espacios.espacio7} />
        )}
      </ScrollView>

      {visorAbierto ? (
        <VisorTrabajos
          fotos={fotos}
          indice={indiceFoto}
          enLinea={enLinea}
          alCambiar={(foto) => setFotoElegida(foto.id)}
          alCerrar={() => setFotoElegida(null)}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { paddingHorizontal: espacios.espacio5, gap: espacios.espacio5 },
  volver: {
    width: TAMANO_CONTROL,
    height: TAMANO_CONTROL,
    borderRadius: TAMANO_CONTROL / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identidad: { gap: espacios.espacio3 },
  fotoPerfil: {
    width: TAMANO_FOTO,
    aspectRatio: 1,
    borderRadius: TAMANO_FOTO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  seccion: { gap: espacios.espacio3 },
  servicio: { padding: espacios.espacio3, borderRadius: radios.radioTarjeta },
  cuadricula: { flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  miniatura: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: radios.radioTarjeta,
    overflow: 'hidden',
  },
});
