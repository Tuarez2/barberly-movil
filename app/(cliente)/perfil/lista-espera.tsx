// Mi lista de espera del cliente (App 2.0; T4.13; NOT-04, D-52).
// GET /lista-espera/mias y DELETE /lista-espera/:id. Solo vive en el grupo (cliente).
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reintentarConRed } from '@/api/conexion';
import type { InscripcionEspera } from '@/api/contrato';
import { useEliminarListaEspera, useMiListaEspera } from '@/api/lista-espera';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { mayuscula, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.listaEspera;
const TAMANO_ATRAS = 44;
const TAMANO_ICONO = 20;
const ALTO_ESQUELETO = 132;

export default function MiListaEspera() {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const consulta = useMiListaEspera();
  const eliminar = useEliminarListaEspera();
  const [salioDe, setSalioDe] = useState<string | null>(null);

  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const idEnCurso = eliminar.isPending ? eliminar.variables : null;

  const volver = () => (router.canGoBack() ? router.back() : router.replace('/perfil'));

  const salir = (inscripcion: InscripcionEspera) => {
    if (enviando.current) return;
    enviando.current = true;
    setSalioDe(null);
    eliminar.mutate(inscripcion.id, {
      onSettled: () => {
        enviando.current = false;
      },
      onSuccess: () => {
        haptica.exito();
        setSalioDe(inscripcion.barberia.nombre);
      },
      onError: () => haptica.error(),
    });
  };

  const contenido = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-lista-espera"
        >
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
        </View>
      );
    }
    if (consulta.isError && !consulta.data) {
      return (
        <View style={estilos.lista} testID="error-lista-espera">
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
    const inscripciones = consulta.data;
    return (
      <View style={estilos.lista}>
        {salioDe ? (
          <Aviso
            tipo="informacion"
            mensaje={t.salio(salioDe)}
            testID="aviso-resultado-lista-espera"
          />
        ) : null}
        {eliminar.isError ? (
          <Aviso
            mensaje={mensajeDeError(eliminar.error, t.mensajes)}
            testID="error-salir-lista-espera"
          />
        ) : null}
        {inscripciones.length === 0 ? (
          <Entrada indice={1}>
            <View style={estilos.vacio} testID="sin-lista-espera">
              <Text
                accessibilityRole="header"
                style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
              >
                {t.vacioTitulo}
              </Text>
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                {t.vacioTexto}
              </Text>
            </View>
          </Entrada>
        ) : (
          inscripciones.map((inscripcion, indice) => {
            const nombreBarbero =
              inscripcion.barbero?.nombreVisible ?? textos.reserva.barbero.cualquiera;
            const fechaLegible = mayuscula(partesFecha(inscripcion.fecha).completa);
            const cargando = idEnCurso === inscripcion.id;
            return (
              <Entrada key={inscripcion.id} indice={indice + 1}>
                <View
                  accessibilityLabel={t.etiquetaInscripcion(
                    inscripcion.barberia.nombre,
                    inscripcion.servicio.nombre,
                    nombreBarbero,
                    fechaLegible,
                  )}
                  style={[
                    estilos.tarjeta,
                    { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                  ]}
                  testID={`inscripcion-${inscripcion.id}`}
                >
                  <View style={estilos.textos}>
                    <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
                      {fechaLegible}
                    </Text>
                    <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                      {inscripcion.barberia.nombre}
                    </Text>
                    <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                      {t.conBarbero(inscripcion.servicio.nombre, nombreBarbero)}
                    </Text>
                  </View>
                  <Boton
                    etiqueta={t.salir}
                    tipo="secundario"
                    cargando={cargando}
                    deshabilitado={eliminar.isPending}
                    alPresionar={() => salir(inscripcion)}
                    testID={`boton-salir-${inscripcion.id}`}
                  />
                </View>
              </Entrada>
            );
          })
        )}
        {consulta.isRefetchError ? (
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView
      testID="pantalla-lista-espera"
      style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}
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
          paddingTop: margenes.top + espacios.espacio5,
          paddingBottom: margenes.bottom + espacios.espacio5,
        },
      ]}
    >
      <View style={estilos.encabezado}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          testID="boton-volver"
          onPress={() => {
            haptica.toque();
            volver();
          }}
          style={[estilos.atras, { backgroundColor: colores.colorSuperficie }]}
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={TAMANO_ICONO} />
        </Pressable>
        <Entrada indice={0}>
          <View style={estilos.cabeceraTexto}>
            <TituloDestacado
              tramos={[t.titulo[0], { texto: t.titulo[1] }]}
              testID="titulo-pantalla"
            />
            <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
              {t.subtitulo}
            </Text>
          </View>
        </Entrada>
      </View>
      {contenido()}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio5, paddingHorizontal: espacios.espacio5 },
  encabezado: { gap: espacios.espacio5 },
  cabeceraTexto: { gap: espacios.espacio2 },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  lista: { gap: espacios.espacioOpcion },
  vacio: { gap: espacios.espacio2, paddingTop: espacios.espacio4 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio4,
    padding: espacios.espacio4,
  },
  textos: { gap: espacios.espacioIcono },
});
