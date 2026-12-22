// Pestaña Reseñas del detalle de la barbería (D-125): resumen de toda la barbería, filtro por barbero,
// la lista y el menú de la reseña propia. La reseña ya no se toca: reservar y las opciones son botones.
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, StyleSheet, Text, View } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import type { DetalleBarberia, Resena, ServicioBarberia } from '@/api/contrato';
import { formatearPromedioCorto, useEliminarResena } from '@/api/resenas';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { EstadoError } from '@/componentes/estado-error';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaHorizontalDesvanecida } from '@/componentes/fila-horizontal-desvanecida';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { useAhoraVisible } from '@/utilidades/usar-ahora-visible';

import { FilaResena } from './fila-resena';
import { HojaOpcionesResena } from './hoja-opciones-resena';
import { ResumenResenas } from './resumen-resenas';
import type { EstadoResenasDetalle } from './usar-resenas-detalle';

interface PropiedadesSeccionResenas {
  barberia: DetalleBarberia;
  // Servicios activos: una reseña solo ofrece reservar si su servicio sigue en esta lista.
  servicios: ServicioBarberia[];
  estado: EstadoResenasDetalle;
  enLinea: boolean;
  alReservarResena: (resena: Resena) => void;
}

function puedeEditar(resena: Resena, ahora: number): boolean {
  if (!resena.editableHastaEn) return false;
  const limite = Date.parse(resena.editableHastaEn);
  return !Number.isNaN(limite) && ahora <= limite;
}

export function SeccionResenas({
  barberia,
  servicios,
  estado,
  enLinea,
  alReservarResena,
}: PropiedadesSeccionResenas) {
  const { colores } = useTema();
  const router = useRouter();
  const t = textos.detalleBarberia;
  const nota = textos.resenasDetalle;
  const ahora = useAhoraVisible();
  const eliminar = useEliminarResena();
  const [opciones, setOpciones] = useState<{ resena: Resena; editable: boolean } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const refFoco = useRef<ComponentRef<typeof Text>>(null);
  const { consulta, resenas, meta, filtro } = estado;

  const idsServicios = new Set(servicios.map((servicio) => servicio.id));
  const pausada = !barberia.visibleParaClientes;
  const totalResumen = meta?.totalResenas ?? barberia.totalResenas;
  const promedioResumen = formatearPromedioCorto(meta?.promedio ?? barberia.calificacionPromedio);

  const cerrarTodo = () => {
    setConfirmando(false);
    setOpciones(null);
    setErrorEliminar(null);
  };
  const abrirOpciones = (resena: Resena) => {
    setErrorEliminar(null);
    setOpciones({ resena, editable: puedeEditar(resena, Date.now()) });
  };
  const editar = () => {
    if (!opciones) return;
    const { citaId } = opciones.resena;
    setOpciones(null);
    router.push(`/citas/${encodeURIComponent(citaId)}/resenar`);
  };
  // El foco del lector vuelve al resumen (o al texto vacío) cuando la fila borrada ya no está.
  const devolverFoco = () => {
    const nodo = findNodeHandle(refFoco.current);
    if (nodo) AccessibilityInfo.setAccessibilityFocus(nodo);
  };
  const borrar = async () => {
    if (!opciones) return;
    const { resena } = opciones;
    setErrorEliminar(null);
    try {
      await eliminar.mutateAsync({ citaId: resena.citaId, resenaId: resena.id });
      haptica.exito();
      cerrarTodo();
      AccessibilityInfo.announceForAccessibility(nota.eliminada);
      devolverFoco();
    } catch (fallo) {
      // Ya no existe (la borraron desde otro lado): se cierra y la lista se recarga sola.
      if (fallo instanceof ErrorApi && fallo.codigo === 'NO_ENCONTRADO') {
        cerrarTodo();
        devolverFoco();
        return;
      }
      haptica.error();
      setErrorEliminar(mensajeDeError(fallo));
    }
  };

  const vacio = (
    <Text
      ref={refFoco}
      style={[tipografia.textoChico, estilos.filaSimple, { color: colores.colorTextoSecundario }]}
      testID="sin-resenas"
    >
      {filtro ? nota.sinResenasFiltro : t.sinResenas}
    </Text>
  );

  return (
    <View style={estilos.seccion} testID="seccion-resenas">
      {totalResumen > 0 ? (
        <ResumenResenas
          promedio={promedioResumen}
          total={totalResumen}
          distribucion={meta?.distribucion}
          refPromedio={refFoco}
        />
      ) : null}
      {estado.mostrarFiltro ? (
        <FilaHorizontalDesvanecida
          accessibilityLabel={nota.filtroEtiqueta}
          contentContainerStyle={estilos.filtro}
          testID="filtro-resenas"
        >
          <Chip
            etiqueta={nota.filtroTodas}
            seleccionado={filtro === null}
            alPresionar={() => estado.elegirFiltro(null)}
            testID="filtro-resenas-todas"
          />
          {estado.barberos.map((barbero) => (
            <Chip
              key={barbero.barberoId}
              etiqueta={barbero.nombreVisible}
              seleccionado={filtro === barbero.barberoId}
              alPresionar={() => estado.elegirFiltro(barbero.barberoId)}
              testID={`filtro-resenas-${barbero.barberoId}`}
            />
          ))}
        </FilaHorizontalDesvanecida>
      ) : null}
      {consulta.isPending ? (
        <View
          accessibilityLabel={t.cargandoResenas}
          accessibilityRole="progressbar"
          style={estilos.seccion}
          testID="esqueleto-resenas"
        >
          <Esqueleto alto={84} radio={radios.radioTarjeta} />
          <Esqueleto alto={84} radio={radios.radioTarjeta} />
        </View>
      ) : consulta.isError && resenas.length === 0 ? (
        <EstadoError
          mensaje={mensajeDeError(consulta.error)}
          etiquetaReintentar={t.reintentar}
          cargando={consulta.isFetching}
          alReintentar={() => void consulta.refetch()}
          testID="error-resenas"
          testIDReintentar="boton-reintentar-resenas"
        />
      ) : resenas.length === 0 ? (
        vacio
      ) : (
        <>
          <View testID="lista-resenas">
            {resenas.map((resena) => (
              <View
                key={resena.id}
                style={[estilos.separada, { borderTopColor: colores.colorBorde }]}
              >
                <FilaResena
                  resena={resena}
                  zona={barberia.zonaHoraria}
                  ahora={ahora}
                  puedeReservar={!pausada && idsServicios.has(resena.servicio.id)}
                  enLinea={enLinea}
                  alReservar={alReservarResena}
                  alAbrirOpciones={abrirOpciones}
                />
              </View>
            ))}
          </View>
          {consulta.hasNextPage ? (
            <Boton
              etiqueta={t.cargarMasResenas}
              tipo="secundario"
              cargando={consulta.isFetchingNextPage}
              alPresionar={() => void consulta.fetchNextPage()}
              testID="boton-cargar-mas-resenas"
            />
          ) : null}
        </>
      )}
      <HojaOpcionesResena
        visible={opciones !== null}
        editable={opciones?.editable ?? false}
        alEditar={editar}
        alEliminar={() => {
          setErrorEliminar(null);
          setConfirmando(true);
        }}
        alCerrar={cerrarTodo}
      />
      <HojaConfirmar
        visible={confirmando}
        titulo={nota.hojaEliminar.titulo}
        texto={nota.hojaEliminar.texto}
        etiquetaConfirmar={nota.hojaEliminar.confirmar}
        etiquetaCancelar={nota.hojaEliminar.cancelar}
        destructiva
        cargando={eliminar.isPending}
        error={errorEliminar}
        alConfirmar={borrar}
        alCerrar={() => {
          setConfirmando(false);
          setErrorEliminar(null);
        }}
        testID="hoja-eliminar-resena"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espacios.espacio3 },
  filtro: { gap: espacios.espacio2, paddingRight: espacios.espacio5 },
  separada: { borderTopWidth: 1 },
  filaSimple: { paddingVertical: espacios.espacio3 },
});
