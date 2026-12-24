// Avisos (antes Preferencias de notificaciones; NOT-07, RN-NOT-D, D-55, D-114, E4D.AF).
// Comparte implementación entre (cliente)/perfil/notificaciones y
// (barbero)/agenda/perfil/notificaciones. El modo sale del grupo (useSegments).
import { useSegments } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  useActualizarPreferenciasNotificaciones,
  usePreferenciasNotificaciones,
  usePreferenciasPendientes,
} from '@/api/notificaciones';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { PistaInterruptor } from '@/componentes/interruptor';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { Presionable, TonoPresion, usePresion } from '@/componentes/presion';
import { usePermisoAvisos } from '@/notificaciones/usar-permiso-avisos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo } from '@/utilidades/navegacion';

const t = textos.preferenciasNotificaciones;

const ALFA_FONDO_LATON = 0.14;
const ALFA_BORDE_LATON = 0.45;
const AREA_TACTIL_MINIMA = 44;
const TAMANO_ICONO_OPCION = 20;
const TAMANO_ICONO_CHECK = 18;

type ClavePreferencia = 'recordatorios' | 'listaEspera' | 'resenas' | 'volver';

interface OpcionAviso {
  clave: ClavePreferencia;
  icono: NombreIcono;
  titulo: string;
  descripcion: string;
  testID: string;
}

const OPCIONES: OpcionAviso[] = [
  {
    clave: 'recordatorios',
    icono: 'reloj',
    titulo: t.recordatoriosTitulo,
    descripcion: t.recordatoriosTexto,
    testID: 'switch-recordatorios',
  },
  {
    clave: 'listaEspera',
    icono: 'calendario',
    titulo: t.listaEsperaTitulo,
    descripcion: t.listaEsperaTexto,
    testID: 'switch-lista-espera',
  },
  {
    clave: 'resenas',
    icono: 'estrella',
    titulo: t.resenasTitulo,
    descripcion: t.resenasTexto,
    testID: 'switch-resenas',
  },
  {
    clave: 'volver',
    icono: 'tijera',
    titulo: t.volverTitulo,
    descripcion: t.volverTexto,
    testID: 'switch-volver',
  },
];

// D-141: toda la fila es el interruptor y se anuncia como uno solo.
function FilaAviso({
  opcion,
  activo,
  primera,
  alCambiar,
}: {
  opcion: OpcionAviso;
  activo: boolean;
  primera: boolean;
  alCambiar: (valor: boolean) => void;
}) {
  const { colores } = useTema();
  const presion = usePresion();
  return (
    <Presionable
      accessibilityRole="switch"
      accessibilityLabel={`${opcion.titulo}. ${opcion.descripcion}`}
      accessibilityState={{ checked: activo }}
      onPress={() => alCambiar(!activo)}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      estilo={[estilos.fila, !primera && { borderTopColor: colores.colorBorde, borderTopWidth: 1 }]}
      estiloPresion={presion.estilo}
      testID={opcion.testID}
    >
      <TonoPresion presion={presion} />
      <View style={estilos.iconoFijo}>
        <Icono
          nombre={opcion.icono}
          color={colores.colorTextoSecundario}
          tamano={TAMANO_ICONO_OPCION}
        />
      </View>
      <View style={estilos.textos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
          {opcion.titulo}
        </Text>
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {opcion.descripcion}
        </Text>
      </View>
      <View style={estilos.interruptor}>
        <PistaInterruptor encendido={activo} testID={`${opcion.testID}-pista`} />
      </View>
    </Presionable>
  );
}

export default function PantallaPreferenciasNotificaciones() {
  const { colores } = useTema();
  const segmentos: string[] = useSegments();
  const esBarbero = segmentos[0] === '(barbero)';
  const respaldoVolver = respaldoPerfilDeGrupo(segmentos);

  const permiso = usePermisoAvisos();
  const consulta = usePreferenciasNotificaciones();
  const actualizacion = useActualizarPreferenciasNotificaciones();
  const pendientes = usePreferenciasPendientes();
  // Aparte del estado de la mutación: con dos cambios seguidos, el fallo del primero también se dice.
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);

  const cambiar = (clave: ClavePreferencia, valor: boolean) => {
    haptica.toque();
    setErrorGuardar(null);
    actualizacion.mutateAsync({ [clave]: valor }).catch((error: unknown) => {
      haptica.error();
      setErrorGuardar(mensajeDeError(error));
    });
  };

  const mostrarTarjetaPermiso =
    permiso.estado === 'se-puede-pedir' || permiso.estado === 'solo-ajustes';
  const etiquetaBotonPermiso =
    permiso.estado === 'se-puede-pedir' ? t.permiso.activar : t.permiso.abrirAjustes;
  const mensajeErrorPermiso =
    permiso.error === 'activar'
      ? t.permiso.errorActivar
      : permiso.error === 'ajustes'
        ? t.permiso.errorAjustes
        : null;

  const avisosSiempre = esBarbero ? t.siempreBarbero : t.siempreCliente;

  const bloqueSiempre = (
    <View style={estilos.seccion} testID="nota-notificaciones-obligatorias">
      <Text
        accessibilityRole="header"
        style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
      >
        {t.siempreTitulo}
      </Text>
      <View style={estilos.listaSiempre}>
        {avisosSiempre.map((texto) => (
          <View key={texto} style={estilos.filaSiempre}>
            <View style={estilos.iconoFijo}>
              <Icono nombre="check" color={colores.colorExito} tamano={TAMANO_ICONO_CHECK} />
            </View>
            <Text style={[tipografia.cuerpo, estilos.textoFlexible, { color: colores.colorTinta }]}>
              {texto}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  const bloqueOpcionales = (
    <View style={estilos.seccion} testID="seccion-avisos-opcionales">
      <View style={estilos.encabezadoSeccion}>
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
        >
          {esBarbero ? t.comoClienteTitulo : t.tuDecidesTitulo}
        </Text>
        {esBarbero ? (
          <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
            {t.comoClienteNota}
          </Text>
        ) : null}
      </View>

      {consulta.isPending ? (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={[
            estilos.tarjeta,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
          testID="preferencias-cargando"
        >
          {OPCIONES.map((opcion, indice) => (
            <View
              key={opcion.clave}
              style={[
                estilos.fila,
                indice > 0 && { borderTopColor: colores.colorBorde, borderTopWidth: 1 },
              ]}
            >
              <Esqueleto
                ancho={TAMANO_ICONO_OPCION}
                alto={TAMANO_ICONO_OPCION}
                radio={radios.radioTotal}
              />
              <View style={estilos.textos}>
                <Esqueleto ancho="55%" alto={tipografia.cuerpoFuerte.lineHeight} />
                <Esqueleto ancho="85%" alto={tipografia.textoChico.lineHeight} />
              </View>
              <Esqueleto
                ancho={espacios.espacio7}
                alto={espacios.espacio5}
                radio={radios.radioTotal}
              />
            </View>
          ))}
        </View>
      ) : consulta.isError && !consulta.data ? (
        <View style={estilos.errorBloque}>
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="aviso-error-preferencias" />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            alPresionar={() => void consulta.refetch()}
            testID="boton-reintentar-preferencias"
          />
        </View>
      ) : (
        <View style={estilos.bloqueOpcionales}>
          {consulta.isRefetchError ? (
            <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco-avisos" />
          ) : null}
          {errorGuardar ? (
            <Aviso mensaje={errorGuardar} testID="aviso-error-guardar-preferencias" />
          ) : null}
          <View
            style={[
              estilos.tarjeta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            {OPCIONES.map((opcion, indice) => {
              const pendiente = pendientes[opcion.clave];
              const activo =
                typeof pendiente === 'boolean' ? pendiente : consulta.data[opcion.clave] === true;
              return (
                <FilaAviso
                  key={opcion.clave}
                  opcion={opcion}
                  activo={activo}
                  primera={indice === 0}
                  alCambiar={(valor) => cambiar(opcion.clave, valor)}
                />
              );
            })}
          </View>
        </View>
      )}
    </View>
  );

  return (
    <PantallaFormulario
      titulo={t.tituloPantalla}
      subtitulo={t.subtitulo}
      respaldoVolver={respaldoVolver}
    >
      <View style={estilos.contenido} testID="pantalla-avisos">
        {mostrarTarjetaPermiso ? (
          <View style={estilos.bloquePermiso}>
            <View
              style={[
                estilos.tarjetaPermiso,
                {
                  backgroundColor: conAlfa(colores.colorAcento, ALFA_FONDO_LATON),
                  borderColor: conAlfa(colores.colorAcento, ALFA_BORDE_LATON),
                },
              ]}
              testID="tarjeta-permiso-avisos"
            >
              <Text style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}>
                {t.permiso.titulo}
              </Text>
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                {t.permiso.texto}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={etiquetaBotonPermiso}
                accessibilityState={{ disabled: permiso.procesando, busy: permiso.procesando }}
                disabled={permiso.procesando}
                onPress={() => {
                  haptica.toque();
                  if (permiso.estado === 'se-puede-pedir') {
                    void permiso.activar();
                  } else {
                    void permiso.abrirAjustes();
                  }
                }}
                style={({ pressed }) => [
                  estilos.botonPermiso,
                  pressed && !permiso.procesando && estilos.botonPermisoPresionado,
                ]}
                testID="boton-permiso-avisos"
              >
                <Text
                  style={[
                    tipografia.enlace,
                    estilos.textoBotonPermiso,
                    { color: colores.colorTinta },
                  ]}
                >
                  {etiquetaBotonPermiso}
                </Text>
              </Pressable>
            </View>
            {mensajeErrorPermiso ? (
              <Aviso mensaje={mensajeErrorPermiso} testID="aviso-error-permiso-avisos" />
            ) : null}
          </View>
        ) : null}

        {esBarbero ? (
          <>
            {bloqueSiempre}
            {bloqueOpcionales}
          </>
        ) : (
          <>
            {bloqueOpcionales}
            {bloqueSiempre}
          </>
        )}
      </View>
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espacios.espacio6 },
  bloquePermiso: { gap: espacios.espacio3 },
  tarjetaPermiso: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio4,
    paddingBottom: espacios.espacio2,
  },
  botonPermiso: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: AREA_TACTIL_MINIMA,
  },
  botonPermisoPresionado: { opacity: 0.72 },
  textoBotonPermiso: { textDecorationLine: 'underline' },
  seccion: { gap: espacios.espacio3 },
  encabezadoSeccion: { gap: espacios.espacio1 },
  bloqueOpcionales: { gap: espacios.espacio3 },
  errorBloque: { gap: espacios.espacio3 },
  tarjeta: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    justifyContent: 'space-between',
    minHeight: espacios.espacio7 + espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  iconoFijo: { flexShrink: 0 },
  textos: { flex: 1, gap: espacios.espacio1, minWidth: 0 },
  interruptor: { flexShrink: 0 },
  listaSiempre: { gap: espacios.espacio3 },
  filaSiempre: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  textoFlexible: { flex: 1, minWidth: 0 },
});
