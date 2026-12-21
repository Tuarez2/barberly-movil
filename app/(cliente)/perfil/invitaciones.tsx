// Invitaciones del usuario autenticado (App 2.0: nodo 76:879; T2.17; ADM-04, CU-20, D-06, D-44).
// GET /invitaciones/mias y PATCH /invitaciones/:id. Se reutiliza en (barbero)/perfil (§10.5).
// Al aceptar, useResponderInvitacion invalida GET /usuarios/yo para reflejar la membresía nueva.
import { useRouter, useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Invitacion, RespuestaInvitacion } from '@/api/contrato';
import { useMisInvitaciones, useResponderInvitacion } from '@/api/invitaciones';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { Icono } from '@/componentes/icono';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { copiarTexto } from '@/utilidades/copiar';
import { haptica } from '@/utilidades/haptica';

const t = textos.invitaciones;
const TAMANO_ATRAS = 44;
const TAMANO_ICONO = 20;
const ALTO_ESQUELETO = 132;

const RUTAS = {
  '(cliente)': {
    perfil: '/perfil',
    cambiarRol: '/(cliente)/perfil/cambiar-rol',
  },
  '(barbero)': {
    perfil: '/agenda/perfil',
    cambiarRol: '/(barbero)/agenda/perfil/cambiar-rol',
  },
} as const;

interface ResultadoRespuesta {
  respuesta: RespuestaInvitacion;
  barberia: string;
}

export default function Invitaciones() {
  const router = useRouter();
  const segmentos: string[] = useSegments();
  const rutas = RUTAS[segmentos[0] === '(barbero)' ? '(barbero)' : '(cliente)'];
  const { colores } = useTema();
  const { perfil } = useSesion();
  const margenes = useSafeAreaInsets();
  const consulta = useMisInvitaciones();
  const responder = useResponderInvitacion();
  const [resultado, setResultado] = useState<ResultadoRespuesta | null>(null);
  const [correoCopiado, setCorreoCopiado] = useState(false);
  // D-105: rechazar se confirma en una hoja; aceptar no, porque es lo que la persona busca.
  const [rechazando, setRechazando] = useState<Invitacion | null>(null);

  // Freno síncrono contra el doble toque: isPending llega un render tarde.
  const enviando = useRef(false);
  const enCurso = responder.isPending ? responder.variables : null;

  const volver = () => (router.canGoBack() ? router.back() : router.replace(rutas.perfil));

  const enviar = (invitacion: Invitacion, respuesta: RespuestaInvitacion) => {
    if (enviando.current) return;
    enviando.current = true;
    setResultado(null);
    responder.mutate(
      { id: invitacion.id, respuesta },
      {
        onSettled: () => {
          enviando.current = false;
        },
        onSuccess: () => {
          haptica.exito();
          setResultado({ respuesta, barberia: invitacion.barberia.nombre });
        },
        onError: () => haptica.error(),
      },
    );
  };

  const pedirRechazo = (invitacion: Invitacion) => {
    responder.reset();
    setResultado(null);
    setRechazando(invitacion);
  };

  const confirmarRechazo = async () => {
    if (!rechazando) return;
    try {
      await responder.mutateAsync({ id: rechazando.id, respuesta: 'RECHAZAR' });
      haptica.exito();
      setResultado({ respuesta: 'RECHAZAR', barberia: rechazando.barberia.nombre });
      setRechazando(null);
    } catch {
      haptica.error();
    }
  };

  const contenido = () => {
    if (consulta.isPending) {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-invitaciones"
        >
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
          <Esqueleto alto={ALTO_ESQUELETO} radio={radios.radioTarjeta} />
        </View>
      );
    }
    if (consulta.isError && !consulta.data) {
      return (
        <View style={estilos.lista} testID="error-invitaciones">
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
    const invitaciones = consulta.data;
    return (
      <View style={estilos.lista}>
        {resultado ? (
          <View style={estilos.resultado}>
            <Aviso
              tipo="informacion"
              mensaje={
                resultado.respuesta === 'ACEPTAR'
                  ? t.aceptada(resultado.barberia)
                  : t.rechazada(resultado.barberia)
              }
              testID="aviso-resultado-invitacion"
            />
            {resultado.respuesta === 'ACEPTAR' ? (
              <Boton
                etiqueta={t.irACambiarRol}
                tipo="secundario"
                alPresionar={() => router.push(rutas.cambiarRol)}
                testID="boton-ir-cambiar-rol"
              />
            ) : null}
          </View>
        ) : null}
        {responder.isError && !rechazando ? (
          <Aviso
            mensaje={mensajeDeError(responder.error, t.mensajes)}
            testID="error-responder-invitacion"
          />
        ) : null}
        {invitaciones.length === 0 ? (
          <Entrada indice={1}>
            <View style={estilos.vacio} testID="sin-invitaciones">
              <Text
                accessibilityRole="header"
                style={[tipografia.tituloEstado, { color: colores.colorTinta }]}
              >
                {t.vacioTitulo}
              </Text>
              <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                {t.vacioTexto}
              </Text>
              {perfil?.correo ? (
                <View
                  style={[
                    estilos.tarjetaCorreo,
                    { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                  ]}
                  testID="correo-invitaciones"
                >
                  <Text selectable style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                    {perfil.correo}
                  </Text>
                  <Boton
                    etiqueta={correoCopiado ? t.correoCopiado : t.copiarCorreo}
                    tipo="secundario"
                    alPresionar={async () => {
                      haptica.toque();
                      await copiarTexto(perfil.correo);
                      setCorreoCopiado(true);
                    }}
                    testID="boton-copiar-correo"
                  />
                </View>
              ) : null}
            </View>
          </Entrada>
        ) : (
          invitaciones.map((invitacion, indice) => {
            const nombreRol = textos.perfil.rol[invitacion.rol];
            const cargandoAceptar =
              enCurso?.id === invitacion.id && enCurso.respuesta === 'ACEPTAR';
            const cargandoRechazar =
              enCurso?.id === invitacion.id && enCurso.respuesta === 'RECHAZAR';
            return (
              <Entrada key={invitacion.id} indice={indice + 1}>
                <View
                  accessibilityLabel={t.etiquetaInvitacion(invitacion.barberia.nombre, nombreRol)}
                  style={[
                    estilos.tarjeta,
                    { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                  ]}
                  testID={`invitacion-${invitacion.id}`}
                >
                  <View style={estilos.textos}>
                    <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
                      {nombreRol}
                    </Text>
                    <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                      {invitacion.barberia.nombre}
                    </Text>
                    <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
                      {t.rol(nombreRol)}
                    </Text>
                  </View>
                  <View style={estilos.botones}>
                    <View style={estilos.boton}>
                      <Boton
                        etiqueta={t.rechazar}
                        tipo="secundario"
                        cargando={cargandoRechazar}
                        deshabilitado={responder.isPending}
                        alPresionar={() => pedirRechazo(invitacion)}
                        testID={`boton-rechazar-${invitacion.id}`}
                      />
                    </View>
                    <View style={estilos.boton}>
                      <Boton
                        etiqueta={t.aceptar}
                        cargando={cargandoAceptar}
                        deshabilitado={responder.isPending}
                        alPresionar={() => enviar(invitacion, 'ACEPTAR')}
                        testID={`boton-aceptar-${invitacion.id}`}
                      />
                    </View>
                  </View>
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
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <ScrollView
        testID="pantalla-invitaciones"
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
        <HojaConfirmar
          visible={rechazando !== null}
          titulo={t.hojaRechazar.titulo}
          texto={rechazando ? t.hojaRechazar.texto(rechazando.barberia.nombre) : ''}
          etiquetaConfirmar={t.hojaRechazar.confirmar}
          etiquetaCancelar={t.hojaRechazar.cancelar}
          destructiva
          cargando={responder.isPending}
          error={responder.isError ? mensajeDeError(responder.error, t.mensajes) : null}
          alConfirmar={confirmarRechazo}
          alCerrar={() => setRechazando(null)}
          testID="hoja-rechazar-invitacion"
        />
      </ScrollView>
    </View>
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
  resultado: { gap: espacios.espacio3 },
  vacio: { gap: espacios.espacio3, paddingTop: espacios.espacio4 },
  tarjetaCorreo: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio4,
    padding: espacios.espacio4,
  },
  textos: { gap: espacios.espacioIcono },
  botones: { flexDirection: 'row', gap: espacios.espacioCompacto },
  boton: { flex: 1 },
});
