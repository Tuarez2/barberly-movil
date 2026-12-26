// Lista compartida de próximos bloqueos del barbero (Bloquear horario y Mi disponibilidad;
// AGE-08, D-41, D-26, D-113). Comparte el aspecto de bloqueo de AgendaLista (candado y fondo
// `colorBorde`). «Pendiente de aprobación» va en su propia línea con reloj y en `colorTinta`
// para mantener contraste en modo claro sobre ese fondo.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useEnLinea } from '@/api/conexion';
import type { Bloqueo } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { descripcionBloqueo, esBloqueoVariosDias, useBloqueos, useBorrarBloqueo } from './bloqueos';

const t = textos.disponibilidad;
const ALTO_ESQUELETO = 64;
const ESQUELETOS = [0, 1];
const TAMANO_CANDADO = 18;
const TAMANO_RELOJ = 13;

interface BloqueoSeleccionado {
  bloqueo: Bloqueo;
  cuando: string;
  variosDias: boolean;
}

interface PropiedadesListaBloqueos {
  barberiaId: string;
  barberoId: string;
  desde: string;
  zona: string;
}

export function ListaBloqueos({ barberiaId, barberoId, desde, zona }: PropiedadesListaBloqueos) {
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const avisoBreve = useAvisoBreve();
  const consulta = useBloqueos(barberiaId, barberoId, desde);
  const borrar = useBorrarBloqueo(barberiaId);
  const [seleccionado, setSeleccionado] = useState<BloqueoSeleccionado | null>(null);

  const sinConexionSinDatos =
    (consulta.isPending && consulta.fetchStatus === 'paused') || (!enLinea && !consulta.data);
  const cargando = consulta.isPending && consulta.fetchStatus !== 'paused';

  const cerrarHoja = () => {
    if (!borrar.isPending) setSeleccionado(null);
  };

  const confirmarQuitar = () => {
    if (!seleccionado || !enLinea || borrar.isPending) return;
    borrar.mutate(seleccionado.bloqueo.id, {
      onSuccess: () => {
        haptica.exito();
        avisoBreve.mostrar(textos.agenda.avisosBreves.bloqueoQuitado);
        setSeleccionado(null);
      },
      onError: () => {
        haptica.error();
        setSeleccionado(null);
      },
    });
  };

  const contenido = () => {
    if (sinConexionSinDatos) {
      return (
        <EstadoVacio
          icono="sinConexion"
          titulo={textos.sinConexion.titulo}
          mensaje={textos.sinConexion.mensaje}
          etiquetaAccion={textos.sinConexion.reintentar}
          alAccionar={() => void consulta.refetch()}
          testID="sin-conexion-bloqueos"
        />
      );
    }
    if (cargando) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-bloqueos"
        >
          {ESQUELETOS.map((indice) => (
            <Esqueleto key={indice} alto={ALTO_ESQUELETO} radio={radios.radioHora} />
          ))}
        </View>
      );
    }
    if (consulta.isError && !consulta.data) {
      return (
        <View style={estilos.lista} testID="error-bloqueos">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar-bloqueos"
          />
        </View>
      );
    }
    const listaBloqueos = consulta.data ?? [];
    if (listaBloqueos.length === 0) {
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
      <View style={estilos.lista} testID="lista-proximos-bloqueos">
        {listaBloqueos.map((bloqueo, indice) => {
          const cuando = descripcionBloqueo(bloqueo, t, zona);
          const variosDias = esBloqueoVariosDias(bloqueo, zona);
          // D-41, D-150: solo se quitan los bloqueos propios; los cierres de toda la barbería se ven pero no se borran desde la app.
          const propio = bloqueo.barberoId === barberoId;
          const detalle = [bloqueo.barberoId === null ? t.todaLaBarberia : null, bloqueo.motivo]
            .filter(Boolean)
            .join(' · ');
          return (
            <Entrada key={bloqueo.id} indice={Math.min(indice + 2, 6)}>
              <View
                style={[estilos.bloqueo, { backgroundColor: colores.colorBorde }]}
                testID={`bloqueo-${bloqueo.id}`}
              >
                <View style={estilos.iconoCandado}>
                  <Icono
                    nombre="candado"
                    color={colores.colorTextoSecundario}
                    tamano={TAMANO_CANDADO}
                  />
                </View>
                <View style={estilos.textoBloqueo}>
                  <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                    {cuando}
                  </Text>
                  {detalle ? (
                    <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                      {detalle}
                    </Text>
                  ) : null}
                  {bloqueo.estado === 'PENDIENTE' ? (
                    <View style={estilos.filaPendiente} testID={`pendiente-${bloqueo.id}`}>
                      <Icono nombre="reloj" color={colores.colorTinta} tamano={TAMANO_RELOJ} />
                      <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
                        {t.pendiente}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {propio ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      variosDias ? t.etiquetaQuitarVariosDias(cuando) : t.etiquetaQuitar(cuando)
                    }
                    accessibilityState={{ disabled: !enLinea || borrar.isPending }}
                    disabled={!enLinea || borrar.isPending}
                    hitSlop={espacios.espacio2}
                    onPress={() => {
                      haptica.toque();
                      setSeleccionado({ bloqueo, cuando, variosDias });
                    }}
                    style={[estilos.quitar, !enLinea && estilos.deshabilitado]}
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
    <View style={estilos.raiz}>
      {contenido()}
      {borrar.isError ? (
        <Aviso mensaje={mensajeDeError(borrar.error)} testID="error-quitar" />
      ) : null}
      <HojaConfirmar
        visible={seleccionado !== null}
        titulo={t.hojaQuitar.titulo}
        texto={
          seleccionado
            ? seleccionado.variosDias
              ? t.confirmarTextoVariosDias(seleccionado.cuando)
              : t.confirmarTexto(seleccionado.cuando)
            : ''
        }
        etiquetaConfirmar={t.hojaQuitar.confirmar}
        etiquetaCancelar={t.hojaQuitar.cancelar}
        destructiva
        cargando={borrar.isPending}
        deshabilitado={!enLinea}
        alConfirmar={confirmarQuitar}
        alCerrar={cerrarHoja}
        testID="hoja-quitar-bloqueo"
        ids={{
          texto: 'texto-confirmar-quitar-bloqueo',
          confirmar: 'boton-confirmar-quitar-bloqueo',
          cancelar: 'boton-cancelar-quitar-bloqueo',
        }}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espacios.espacio3 },
  lista: { gap: espacios.espacio2 },
  bloqueo: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 64,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  iconoCandado: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBloqueo: { flex: 1, gap: 2 },
  filaPendiente: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio1,
    marginTop: 2,
  },
  quitar: { justifyContent: 'center', minHeight: 44 },
  deshabilitado: { opacity: 0.45 },
});
