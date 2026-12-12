// Lista compartida de próximos bloqueos del barbero (Bloquear horario y Mi disponibilidad;
// AGE-08, D-41, D-26). Permite quitar los bloqueos propios con confirmación en HojaInferior
// (mismo patrón que borrar reseña), háptica de éxito y aviso breve.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Bloqueo } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { ZONA_AGENDA } from './agenda';
import { descripcionBloqueo, useBloqueos, useBorrarBloqueo } from './bloqueos';

const t = textos.disponibilidad;
const ALTO_ESQUELETO = 64;
const ESQUELETOS = [0, 1];

interface BloqueoSeleccionado {
  bloqueo: Bloqueo;
  cuando: string;
}

interface PropiedadesListaBloqueos {
  barberiaId: string;
  barberoId: string | null;
  desde: string;
  zona?: string;
}

export function ListaBloqueos({
  barberiaId,
  barberoId,
  desde,
  zona = ZONA_AGENDA,
}: PropiedadesListaBloqueos) {
  const { colores } = useTema();
  const avisoBreve = useAvisoBreve();
  const consulta = useBloqueos(barberiaId, desde);
  const borrar = useBorrarBloqueo(barberiaId);
  const [seleccionado, setSeleccionado] = useState<BloqueoSeleccionado | null>(null);

  const cerrarHoja = () => {
    if (!borrar.isPending) setSeleccionado(null);
  };

  const confirmarQuitar = () => {
    if (!seleccionado || borrar.isPending) return;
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
            testID="boton-reintentar-bloqueos"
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
      <View style={estilos.lista} testID="lista-proximos-bloqueos">
        {consulta.data.map((bloqueo, indice) => {
          const cuando = descripcionBloqueo(bloqueo, t, zona);
          // D-41: el barbero solo quita los suyos; los cierres de toda la barbería son del dueño.
          const propio = barberoId !== null && bloqueo.barberoId === barberoId;
          const detalle = [bloqueo.barberoId === null ? t.todaLaBarberia : null, bloqueo.motivo]
            .filter(Boolean)
            .join(' · ');
          return (
            <Entrada key={bloqueo.id} indice={Math.min(indice + 2, 6)}>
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
                  {bloqueo.estado === 'PENDIENTE' ? (
                    <Text
                      style={[tipografia.detalleFuerte, { color: colores.colorAcentoTexto }]}
                      testID={`pendiente-${bloqueo.id}`}
                    >
                      {t.pendiente}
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
                      setSeleccionado({ bloqueo, cuando });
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
    <View style={estilos.raiz}>
      {contenido()}
      {borrar.isError ? (
        <Aviso mensaje={mensajeDeError(borrar.error)} testID="error-quitar" />
      ) : null}
      <HojaInferior
        visible={seleccionado !== null}
        alCerrar={cerrarHoja}
        etiquetaCerrar={t.hojaQuitar.cancelar}
        testID="hoja-quitar-bloqueo"
      >
        <View style={estilos.hojaContenido}>
          <TituloDestacado
            tramos={[t.hojaQuitar.titulo[0], { texto: t.hojaQuitar.titulo[1] }]}
            estilo={tipografia.tituloHoja}
          />
          {seleccionado ? (
            <Text
              style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}
              testID="texto-confirmar-quitar-bloqueo"
            >
              {t.confirmarTexto(seleccionado.cuando)}
            </Text>
          ) : null}
          <Boton
            etiqueta={t.hojaQuitar.confirmar}
            tipo="peligro"
            cargando={borrar.isPending}
            alPresionar={confirmarQuitar}
            testID="boton-confirmar-quitar-bloqueo"
          />
          <Boton
            etiqueta={t.hojaQuitar.cancelar}
            tipo="secundario"
            deshabilitado={borrar.isPending}
            alPresionar={cerrarHoja}
            testID="boton-cancelar-quitar-bloqueo"
          />
        </View>
      </HojaInferior>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espacios.espacio3 },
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
  hojaContenido: { gap: espacios.espacio4 },
});
