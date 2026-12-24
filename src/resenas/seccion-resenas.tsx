// Pestaña Reseñas del detalle de la barbería (D-125): resumen de toda la barbería, filtro por barbero,
// la lista y el menú de la reseña propia. La reseña ya no se toca: reservar y las opciones son botones.
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { useFreno } from '@/utilidades/freno';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed } from '@/api/conexion';
import type { DetalleBarberia, Resena, ServicioBarberia } from '@/api/contrato';
import { formatearPromedioCorto, useEliminarResena } from '@/api/resenas';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Chip } from '@/componentes/chip';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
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
  const frenar = useFreno();
  const t = textos.detalleBarberia;
  const nota = textos.resenasDetalle;
  const ahora = useAhoraVisible();
  const eliminar = useEliminarResena();
  const avisoBreve = useAvisoBreve();
  // Una sola hoja a la vez: del menú se pasa a la confirmación cuando el menú ya bajó. La reseña elegida
  // y lo que muestran las hojas se conservan mientras bajan, para que su contenido no cambie.
  const [elegida, setElegida] = useState<{ resena: Resena; editable: boolean } | null>(null);
  const [hoja, setHoja] = useState<'ninguna' | 'opciones' | 'confirmar'>('ninguna');
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);
  // Lo que sigue cuando una hoja termina de cerrarse (abrir la confirmación o devolver el foco).
  const alTerminarCierre = useRef<(() => void) | null>(null);
  const refFoco = useRef<ComponentRef<typeof Text>>(null);
  const { consulta, resenas, meta, filtro } = estado;

  const idsServicios = new Set(servicios.map((servicio) => servicio.id));
  const pausada = !barberia.visibleParaClientes;
  const totalResumen = meta?.totalResenas ?? barberia.totalResenas;
  const promedioResumen = formatearPromedioCorto(meta?.promedio ?? barberia.calificacionPromedio);
  // Sin red y sin datos la consulta queda en pausa: no es una carga, es un estado sin conexión.
  const sinConexionSinDatos = consulta.isPending && consulta.fetchStatus === 'paused';
  const cargando = consulta.isPending && consulta.fetchStatus !== 'paused';

  // El foco del lector vuelve al resumen (o al texto vacío) cuando la hoja ya se cerró y la fila
  // borrada ya no está.
  const devolverFoco = () => {
    if (refFoco.current) AccessibilityInfo.sendAccessibilityEvent(refFoco.current, 'focus');
  };
  const cerrarHoja = (despues: (() => void) | null = devolverFoco) => {
    alTerminarCierre.current = despues;
    setHoja('ninguna');
  };
  const abrirOpciones = (resena: Resena) => {
    setElegida({ resena, editable: puedeEditar(resena, Date.now()) });
    setHoja('opciones');
  };
  const editar = () => {
    if (!elegida) return;
    const { citaId } = elegida.resena;
    cerrarHoja(null);
    frenar(() => router.push(`/citas/${encodeURIComponent(citaId)}/resenar`));
  };
  const pedirConfirmacion = () => {
    // El menú baja primero; la confirmación sube cuando ya no está, así nunca hay dos velos.
    cerrarHoja(() => {
      setErrorEliminar(null);
      setHoja('confirmar');
    });
  };
  const cuandoSeCerro = () => {
    // La confirmación ya bajó: el botón deja de girar solo ahora para no cambiar mientras baja.
    setBorrando(false);
    const siguiente = alTerminarCierre.current;
    alTerminarCierre.current = null;
    siguiente?.();
  };
  const borrar = async () => {
    if (!elegida) return;
    const { resena } = elegida;
    setErrorEliminar(null);
    setBorrando(true);
    try {
      await eliminar.mutateAsync({ citaId: resena.citaId, resenaId: resena.id });
      haptica.exito();
      cerrarHoja();
      avisoBreve.mostrar(nota.eliminada);
    } catch (fallo) {
      // Ya no existe (la borraron desde otro lado): se cierra y la lista se recarga sola.
      if (fallo instanceof ErrorApi && fallo.codigo === 'NO_ENCONTRADO') {
        cerrarHoja();
        return;
      }
      haptica.error();
      setBorrando(false);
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
      {sinConexionSinDatos ? (
        <EstadoVacio
          icono="sinConexion"
          titulo={textos.sinConexion.titulo}
          mensaje={textos.sinConexion.mensaje}
          etiquetaAccion={textos.sinConexion.reintentar}
          alAccionar={() => void reintentarConRed(() => consulta.refetch())}
          testID="sin-conexion-resenas"
        />
      ) : cargando ? (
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
              etiquetaEnCurso={textos.enCurso.cargando}
              alPresionar={() => void consulta.fetchNextPage()}
              testID="boton-cargar-mas-resenas"
            />
          ) : null}
        </>
      )}
      <HojaOpcionesResena
        visible={hoja === 'opciones'}
        editable={elegida?.editable ?? false}
        alEditar={editar}
        alEliminar={pedirConfirmacion}
        alCerrar={() => cerrarHoja()}
        alCerrada={cuandoSeCerro}
      />
      <HojaConfirmar
        visible={hoja === 'confirmar'}
        titulo={nota.hojaEliminar.titulo}
        texto={nota.hojaEliminar.texto}
        etiquetaConfirmar={nota.hojaEliminar.confirmar}
        etiquetaCancelar={nota.hojaEliminar.cancelar}
        destructiva
        cargando={borrando}
        etiquetaEnCurso={textos.enCurso.borrando}
        error={errorEliminar}
        alConfirmar={borrar}
        alCerrar={() => cerrarHoja()}
        alCerrada={cuandoSeCerro}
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
