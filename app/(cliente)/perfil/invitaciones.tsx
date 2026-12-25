// Invitaciones del usuario autenticado (App 2.0: nodo 76:879; T2.17; ADM-04, CU-20, D-06, D-44).
// GET /invitaciones/mias y PATCH /invitaciones/:id. Se reutiliza en (barbero)/perfil (§10.5).
// Al aceptar, useResponderInvitacion invalida GET /usuarios/yo para reflejar la membresía nueva.
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import type { Invitacion, InvitacionRespondida } from '@/api/contrato';
import { useMisInvitaciones, useResponderInvitacion } from '@/api/invitaciones';
import { Aviso } from '@/componentes/aviso';
import { DURACION_AVISO_BREVE_MS, useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { EncabezadoPantalla } from '@/componentes/encabezado-pantalla';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { HojaConfirmar } from '@/componentes/hoja-confirmar';
import { esMembresiaBarbero } from '@/sesion/barberia-activa';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { copiarTexto } from '@/utilidades/copiar';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo } from '@/utilidades/navegacion';

const t = textos.invitaciones;
const ALTO_ESQUELETO = 132;
const ALFA_LATON_SUAVE = 0.14;

export default function Invitaciones() {
  const router = useRouter();
  const frenar = useFreno();
  const segmentos = useSegments();
  const rutaCambiarRol =
    segmentos[0] === '(barbero)'
      ? '/(barbero)/agenda/perfil/cambiar-rol'
      : '/(cliente)/perfil/cambiar-rol';
  const { colores } = useTema();
  const { perfil } = useSesion();
  const margenes = useSafeAreaInsets();
  const consulta = useMisInvitaciones();
  const responder = useResponderInvitacion();
  const avisoBreve = useAvisoBreve();
  const [aceptada, setAceptada] = useState<InvitacionRespondida | null>(null);
  const [correoCopiado, setCorreoCopiado] = useState(false);
  // D-105: el rechazo se confirma en una hoja.
  const [rechazando, setRechazando] = useState<Invitacion | null>(null);
  const temporizadorCopia = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const montada = useRef(false);
  const copiando = useRef(false);

  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
      clearTimeout(temporizadorCopia.current);
    };
  }, []);

  // isPending llega un render tarde. El mismo freno protege ambas respuestas.
  const enviando = useRef(false);
  const enCurso = responder.isPending ? responder.variables : null;

  const copiarCorreo = async (correo: string) => {
    if (copiando.current) return;
    copiando.current = true;
    clearTimeout(temporizadorCopia.current);
    setCorreoCopiado(false);
    try {
      const resultado = await copiarTexto(correo);
      if (montada.current && resultado === 'copiado') {
        setCorreoCopiado(true);
        temporizadorCopia.current = setTimeout(
          () => setCorreoCopiado(false),
          DURACION_AVISO_BREVE_MS,
        );
      }
    } catch {
      if (montada.current) avisoBreve.mostrar(t.errorCopiarCorreo);
    } finally {
      copiando.current = false;
    }
  };

  const aceptar = async (invitacion: Invitacion) => {
    if (enviando.current) return;
    enviando.current = true;
    setAceptada(null);
    try {
      const resultado = await responder.mutateAsync({ id: invitacion.id, respuesta: 'ACEPTAR' });
      haptica.exito();
      setAceptada(resultado);
    } catch {
      haptica.error();
    } finally {
      enviando.current = false;
    }
  };

  const pedirRechazo = (invitacion: Invitacion) => {
    if (enviando.current) return;
    responder.reset();
    setAceptada(null);
    setRechazando(invitacion);
  };

  const confirmarRechazo = async () => {
    if (!rechazando || enviando.current) return;
    enviando.current = true;
    try {
      await responder.mutateAsync({ id: rechazando.id, respuesta: 'RECHAZAR' });
      haptica.exito();
      setRechazando(null);
      avisoBreve.mostrar(t.rechazada(rechazando.barberia.nombre));
    } catch {
      haptica.error();
    } finally {
      enviando.current = false;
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
        {aceptada ? (
          <View style={estilos.resultado}>
            <Aviso
              tipo="informacion"
              mensaje={t.porRol[aceptada.rol].aceptada(aceptada.barberia.nombre)}
              testID="aviso-resultado-invitacion"
            />
            {esMembresiaBarbero(aceptada) ? (
              <Boton
                etiqueta={t.irACambiarRol}
                tipo="secundario"
                alPresionar={() => frenar(() => router.push(rutaCambiarRol))}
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
                    alPresionar={() => void copiarCorreo(perfil.correo)}
                    testID="boton-copiar-correo"
                  />
                </View>
              ) : null}
            </View>
          </Entrada>
        ) : (
          invitaciones.map((invitacion, indice) => {
            const { titulo, explicacion } = t.porRol[invitacion.rol];
            const nombre = invitacion.barberia.nombre;
            const cargandoAceptar =
              enCurso?.id === invitacion.id && enCurso.respuesta === 'ACEPTAR';
            const cargandoRechazar =
              enCurso?.id === invitacion.id && enCurso.respuesta === 'RECHAZAR';
            return (
              <Entrada key={invitacion.id} indice={indice + 1}>
                <View
                  style={[
                    estilos.tarjeta,
                    { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
                  ]}
                  testID={`invitacion-${invitacion.id}`}
                >
                  <View
                    accessible
                    accessibilityLabel={t.etiquetaInvitacion(titulo, nombre, explicacion)}
                    style={estilos.informacion}
                  >
                    <View style={estilos.identidad}>
                      <View
                        style={[
                          estilos.inicial,
                          { backgroundColor: conAlfa(colores.colorAcento, ALFA_LATON_SUAVE) },
                        ]}
                      >
                        <Text style={[tipografia.inicial, { color: colores.colorAcentoTexto }]}>
                          {nombre.trim().charAt(0).toLocaleUpperCase('es')}
                        </Text>
                      </View>
                      <View style={estilos.textos}>
                        <Text
                          style={[tipografia.textoChicoFuerte, { color: colores.colorAcentoTexto }]}
                        >
                          {titulo}
                        </Text>
                        <Text style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
                          {nombre}
                        </Text>
                      </View>
                    </View>
                    <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
                      {explicacion}
                    </Text>
                  </View>
                  <View style={estilos.botones}>
                    <View style={estilos.boton}>
                      <Boton
                        etiqueta={t.rechazar}
                        etiquetaAccesible={t.rechazarEn(nombre)}
                        tipo="secundario"
                        cargando={cargandoRechazar}
                        etiquetaEnCurso={textos.enCurso.rechazando}
                        deshabilitado={responder.isPending}
                        alPresionar={() => pedirRechazo(invitacion)}
                        testID={`boton-rechazar-${invitacion.id}`}
                      />
                    </View>
                    <View style={estilos.boton}>
                      <Boton
                        etiqueta={t.aceptar}
                        etiquetaAccesible={t.aceptarEn(nombre)}
                        cargando={cargandoAceptar}
                        etiquetaEnCurso={textos.enCurso.aceptando}
                        deshabilitado={responder.isPending}
                        alPresionar={() => void aceptar(invitacion)}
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
        <EncabezadoPantalla tramos={t.titulo} respaldoVolver={respaldoPerfilDeGrupo(segmentos)} />
        {contenido()}
        <HojaConfirmar
          visible={rechazando !== null}
          titulo={t.hojaRechazar.titulo}
          texto={rechazando ? t.hojaRechazar.texto(rechazando.barberia.nombre) : ''}
          etiquetaConfirmar={t.hojaRechazar.confirmar}
          etiquetaCancelar={t.hojaRechazar.cancelar}
          destructiva
          cargando={responder.isPending}
          etiquetaEnCurso={textos.enCurso.rechazando}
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
  contenido: {
    flexGrow: 1,
    gap: espacios.separacionEncabezadoPremium,
    paddingHorizontal: espacios.espacio5,
  },
  lista: { gap: espacios.espacioOpcion },
  resultado: { gap: espacios.espacio3 },
  vacio: { gap: espacios.espacio3 },
  tarjetaCorreo: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  tarjeta: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    gap: espacios.espacio4,
    padding: espacios.espacio4,
  },
  informacion: { gap: espacios.espacio3 },
  identidad: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  inicial: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    height: espacios.espacio7,
    justifyContent: 'center',
    width: espacios.espacio7,
  },
  textos: { flex: 1, gap: espacios.espacioIcono },
  botones: { flexDirection: 'row', gap: espacios.espacioCompacto },
  boton: { flex: 1 },
});
