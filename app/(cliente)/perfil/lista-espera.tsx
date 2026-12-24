// Mi lista de espera Premium del cliente (T4.13, T10.149, NOT-04, D-52, D-114).
// GET /lista-espera/mias y DELETE /lista-espera/:id. Solo vive en el grupo (cliente).
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { reintentarConRed } from '@/api/conexion';
import type { InscripcionEspera } from '@/api/contrato';
import { useEliminarListaEspera, useMiListaEspera } from '@/api/lista-espera';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { EncabezadoPantalla } from '@/componentes/encabezado-pantalla';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { TarjetaListaEspera } from '@/perfil/tarjeta-lista-espera';
import { irAExplorarSinDuplicar } from '@/reserva/ir-a-explorar';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import { rutaFechaHora } from '@/reserva/ruta-fecha-hora';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { mayuscula, partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.listaEspera;
const ALTO_ESQUELETO = 148;
const RESPALDO_PERFIL = '/(cliente)/(pestanas)/perfil' as const;

export default function MiListaEspera() {
  const router = useRouter();
  const navegacion = useNavigation();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const avisoBreve = useAvisoBreve();
  const consulta = useMiListaEspera();
  const eliminar = useEliminarListaEspera();

  // D-105: salir se confirma en una hoja; el error de la API se ve dentro de ella.
  const [saliendoDe, setSaliendoDe] = useState<InscripcionEspera | null>(null);
  const abriendoHorariosRef = useRef(false);
  const navegandoExplorarRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      abriendoHorariosRef.current = false;
      navegandoExplorarRef.current = false;
    }, []),
  );

  const pedirSalir = (inscripcion: InscripcionEspera) => {
    if (eliminar.isPending) return;
    eliminar.reset();
    setSaliendoDe(inscripcion);
  };

  const confirmarSalir = async () => {
    if (!saliendoDe) return;
    const nombreBarberia = saliendoDe.barberia.nombre;
    try {
      await eliminar.mutateAsync(saliendoDe.id);
      haptica.exito();
      // Primero se cierra la hoja y después se muestra el aviso breve para que no quede tapado.
      setSaliendoDe(null);
      avisoBreve.mostrar(t.salio(nombreBarberia));
    } catch {
      haptica.error();
    }
  };

  const verHorarios = (inscripcion: InscripcionEspera) => {
    if (eliminar.isPending || abriendoHorariosRef.current) return;
    abriendoHorariosRef.current = true;
    router.push(
      rutaFechaHora({
        barberiaId: inscripcion.barberia.id,
        servicioId: inscripcion.servicio.id,
        fecha: inscripcion.fecha,
        barberoId: inscripcion.barbero?.id,
      }),
    );
  };

  const abrirExplorar = () => {
    if (navegandoExplorarRef.current) return;
    navegandoExplorarRef.current = true;
    irAExplorarSinDuplicar(navegacion as unknown as NavegadorConReset, router);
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
              <Boton etiqueta={t.explorar} alPresionar={abrirExplorar} testID="boton-explorar" />
            </View>
          </Entrada>
        ) : (
          inscripciones.map((inscripcion, indice) => (
            <Entrada key={inscripcion.id} indice={indice + 1}>
              <TarjetaListaEspera
                inscripcion={inscripcion}
                bloqueado={eliminar.isPending}
                alSalir={pedirSalir}
                alVerHorarios={verHorarios}
              />
            </Entrada>
          ))
        )}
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
        testID="pantalla-lista-espera"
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
        <EncabezadoPantalla
          tramos={[t.titulo[0], { texto: t.titulo[1] }]}
          subtitulo={t.subtitulo}
          respaldoVolver={RESPALDO_PERFIL}
        />
        {contenido()}
        <HojaConfirmar
          visible={saliendoDe !== null}
          titulo={t.hojaSalir.titulo}
          texto={
            saliendoDe
              ? t.hojaSalir.texto(
                  saliendoDe.barberia.nombre,
                  mayuscula(partesFecha(saliendoDe.fecha).completa),
                )
              : ''
          }
          etiquetaConfirmar={t.hojaSalir.confirmar}
          etiquetaCancelar={t.hojaSalir.cancelar}
          destructiva
          cargando={eliminar.isPending}
          etiquetaEnCurso={textos.enCurso.saliendo}
          error={eliminar.isError ? mensajeDeError(eliminar.error, t.mensajes) : null}
          alConfirmar={confirmarSalir}
          alCerrar={() => setSaliendoDe(null)}
          testID="hoja-salir-lista-espera"
        />
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: {
    flexGrow: 1,
    gap: espacios.separacionEncabezadoPremium,
    paddingHorizontal: espacios.espacio5,
  },
  lista: { gap: espacios.espacioOpcion },
  vacio: { gap: espacios.espacio4, paddingTop: espacios.espacio4 },
});
