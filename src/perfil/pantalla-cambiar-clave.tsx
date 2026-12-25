// Cambiar contraseña Premium (E4B.E, E4D.AF, E4D.BP, D-56, D-114, D-149): solo para sesiones con
// proveedor de correo en Firebase. Comparte implementación entre (cliente)/perfil/cambiar-clave y
// (barbero)/agenda/perfil/cambiar-clave. Tras cambiar la contraseña obtiene un idToken reciente,
// llama a POST /usuarios/yo/sesiones/cerrar-otras y vuelve a registrar este dispositivo push.
// Nunca registra contraseñas en logs ni las retiene en caché.
import { useMutation } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cerrarOtrasSesiones } from '@/api/autenticacion';
import { ErrorApi } from '@/api/cliente';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { EnlaceFormulario } from '@/componentes/enlace-formulario';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { RequisitosClave } from '@/componentes/requisitos-clave';
import { cambiarClaveConCorreo, recuperarClave } from '@/firebase/acceso';
import { registrarDispositivo } from '@/notificaciones/push';
import { EsperaMetodos } from '@/perfil/espera-metodos';
import { useSesion } from '@/sesion/proveedor-sesion';
import { espacios } from '@/tema';
import { textos } from '@/textos';
import { esCodigo, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo, volverORespaldo } from '@/utilidades/navegacion';

import { listaRequisitosClave, revisarClaveNueva } from './clave-nueva';

const t = textos.cambiarClave;

interface ErroresCampoClave {
  actual?: string;
  nueva?: string;
  confirmar?: string;
}

type EstadoCierrePendiente = {
  idToken: string | null;
  tokenVencido: boolean;
} | null;

type ResultadoCambio =
  { cerradas: true } | { cerradas: false; idToken: string | null; tokenVencido: boolean };

function esReautenticacionVencida(error: unknown): boolean {
  return error instanceof ErrorApi && error.codigo === 'REAUTENTICACION_REQUERIDA';
}

export default function PantallaCambiarClave() {
  const router = useRouter();
  const segmentos = useSegments();
  const respaldoVolver = respaldoPerfilDeGrupo(segmentos);
  const { perfil } = useSesion();
  const avisoBreve = useAvisoBreve();
  const metodos = useMetodosAcceso();

  const [claveActual, setClaveActual] = useState('');
  const [claveNueva, setClaveNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [erroresCampo, setErroresCampo] = useState<ErroresCampoClave>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [cierrePendiente, setCierrePendiente] = useState<EstadoCierrePendiente>(null);
  const [enlaceEnviado, setEnlaceEnviado] = useState(false);
  // Al vaciar los campos tras guardar no se anuncian los requisitos.
  const [silenciarRequisitos, setSilenciarRequisitos] = useState(false);

  const enviandoRef = useRef(false);
  const enviandoCierreRef = useRef(false);
  const enviandoRecuperacionRef = useRef(false);

  const mutacionCierre = useMutation({
    mutationFn: (idToken: string) => cerrarOtrasSesiones(idToken),
    gcTime: 0,
    onSuccess: () => {
      void registrarDispositivo();
      haptica.exito();
      avisoBreve.mostrar(t.actualizada);
    },
    onError: () => {
      haptica.error();
    },
    onSettled: () => {
      enviandoCierreRef.current = false;
    },
  });

  const mutacion = useMutation({
    mutationFn: async (entrada: {
      correo: string;
      claveActual: string;
      claveNueva: string;
    }): Promise<ResultadoCambio> => {
      const { idToken } = await cambiarClaveConCorreo(entrada);
      if (!idToken) {
        return { cerradas: false, idToken: null, tokenVencido: false };
      }
      try {
        await cerrarOtrasSesiones(idToken);
        return { cerradas: true };
      } catch (error) {
        const tokenVencido = esReautenticacionVencida(error);
        return { cerradas: false, idToken: tokenVencido ? null : idToken, tokenVencido };
      }
    },
    gcTime: 0,
    onSuccess: (resultado) => {
      if (resultado.cerradas) {
        void registrarDispositivo();
        haptica.exito();
        avisoBreve.mostrar(t.actualizada);
      } else {
        haptica.error();
      }
    },
    onError: () => {
      haptica.error();
    },
    onSettled: () => {
      enviandoRef.current = false;
    },
  });

  const recuperacion = useMutation({
    mutationFn: recuperarClave,
    onSuccess: () => {
      haptica.exito();
      setEnlaceEnviado(true);
    },
    onError: () => {
      haptica.error();
    },
    onSettled: () => {
      enviandoRecuperacionRef.current = false;
    },
  });

  // D-139: se espera la respuesta de ahora, que puede traer un correo recien confirmado.
  if (!perfil) return <PantallaCarga />;
  if (!metodos.isFetchedAfterMount) {
    return <EsperaMetodos titulo={t.tituloPantalla} respaldoVolver={respaldoVolver} />;
  }

  const revision = revisarClaveNueva(claveNueva, confirmacion);
  const guardando = mutacion.isPending;
  const cerrandoOtras = mutacionCierre.isPending;
  const ocupado = guardando || cerrandoOtras;
  const etiquetaOlvide = recuperacion.isPending ? t.enviandoEnlace : t.olvide;

  const cambiarClaveNueva = (valor: string) => {
    setSilenciarRequisitos(false);
    setClaveNueva(valor);
    setErroresCampo((prev) => ({ ...prev, nueva: undefined, confirmar: undefined }));
  };

  const cambiarConfirmacion = (valor: string) => {
    setSilenciarRequisitos(false);
    setConfirmacion(valor);
    setErroresCampo((prev) => ({ ...prev, confirmar: undefined }));
  };

  const enviar = () => {
    if (enviandoRef.current || ocupado) return;
    enviandoRef.current = true;
    setErrorGeneral(null);
    setCierrePendiente(null);
    mutacion.reset();
    mutacionCierre.reset();

    const errores: ErroresCampoClave = {};
    if (!claveActual) errores.actual = t.errores.actualVacia;
    if (revision.errorNueva) errores.nueva = revision.errorNueva;
    if (revision.errorConfirmar) errores.confirmar = revision.errorConfirmar;
    setErroresCampo(errores);

    if (Object.keys(errores).length > 0) {
      haptica.error();
      enviandoRef.current = false;
      return;
    }

    mutacion.mutate(
      { correo: perfil.correo, claveActual, claveNueva },
      {
        onSuccess: (resultado) => {
          setSilenciarRequisitos(true);
          setClaveActual('');
          setClaveNueva('');
          setConfirmacion('');
          setErroresCampo({});
          mutacion.reset();
          if (resultado.cerradas) {
            setCierrePendiente(null);
            volverORespaldo(router, respaldoVolver);
          } else {
            setCierrePendiente({
              idToken: resultado.idToken,
              tokenVencido: resultado.tokenVencido,
            });
          }
        },
        onError: (error) => {
          mutacion.reset();
          if (esCodigo(error, 'auth/wrong-password', 'auth/invalid-credential')) {
            setErroresCampo((prev) => ({ ...prev, actual: t.errores.actualIncorrecta }));
            setErrorGeneral(null);
            return;
          }
          if (esCodigo(error, 'auth/weak-password')) {
            setErroresCampo((prev) => ({ ...prev, nueva: mensajeDeError(error) }));
            setErrorGeneral(null);
            return;
          }
          setErrorGeneral(mensajeDeError(error));
        },
      },
    );
  };

  const reintentarCierreSesiones = () => {
    const token = cierrePendiente?.idToken;
    if (!token || enviandoCierreRef.current || cerrandoOtras) return;
    enviandoCierreRef.current = true;
    mutacionCierre.mutate(token, {
      onSuccess: () => {
        setCierrePendiente(null);
        mutacionCierre.reset();
        volverORespaldo(router, respaldoVolver);
      },
      onError: (error) => {
        const tokenVencido = esReautenticacionVencida(error);
        setCierrePendiente({
          idToken: tokenVencido ? null : token,
          tokenVencido,
        });
      },
    });
  };

  const solicitarEnlace = () => {
    if (enviandoRecuperacionRef.current || recuperacion.isPending || ocupado) return;
    enviandoRecuperacionRef.current = true;
    haptica.toque();
    setEnlaceEnviado(false);
    recuperacion.reset();
    recuperacion.mutate(perfil.correo);
  };

  return (
    <PantallaFormulario titulo={t.tituloPantalla} respaldoVolver={respaldoVolver}>
      {metodos.data?.correoOcupado ? (
        <Aviso mensaje={textos.cambiarCorreo.ocupado} testID="aviso-correo-ocupado" />
      ) : null}
      {!metodos.data ? (
        <View style={estilos.bloque}>
          <Aviso mensaje={mensajeDeError(metodos.error)} testID="aviso-error-metodos" />
          <Boton
            etiqueta={textos.cambiarCorreo.reintentar}
            tipo="secundario"
            cargando={metodos.isFetching}
            alPresionar={() => void metodos.refetch()}
            testID="boton-reintentar-metodos"
          />
        </View>
      ) : !metodos.data.correo ? (
        <Aviso tipo="informacion" mensaje={t.soloCorreo} testID="aviso-solo-correo" />
      ) : (
        <View style={estilos.bloque} testID="pantalla-cambiar-clave">
          {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-error-clave" /> : null}
          {cierrePendiente ? (
            <View style={estilos.bloqueCierre} testID="aviso-cierre-pendiente">
              <Aviso
                mensaje={cierrePendiente.tokenVencido ? t.cierreTokenVencido : t.cierreFallido}
                testID="aviso-error-cierre-sesiones"
              />
              {cierrePendiente.idToken ? (
                <Boton
                  etiqueta={t.reintentarCierre}
                  tipo="secundario"
                  cargando={cerrandoOtras}
                  etiquetaEnCurso={t.reintentandoCierre}
                  alPresionar={reintentarCierreSesiones}
                  testID="boton-reintentar-cierre"
                />
              ) : null}
            </View>
          ) : null}

          <View style={estilos.grupoActual}>
            <CampoTexto
              etiqueta={t.actual}
              esClave
              icono="candado"
              autoComplete="current-password"
              textContentType="password"
              editable={!ocupado}
              value={claveActual}
              onChangeText={(valor) => {
                setClaveActual(valor);
                setErroresCampo((prev) => ({ ...prev, actual: undefined }));
              }}
              error={erroresCampo.actual}
              testID="campo-clave-actual"
            />
            <EnlaceFormulario
              etiqueta={etiquetaOlvide}
              deshabilitado={recuperacion.isPending || ocupado}
              ocupado={recuperacion.isPending}
              alPresionar={solicitarEnlace}
              testID="boton-olvide-clave"
            />
            {enlaceEnviado ? (
              <Aviso tipo="informacion" mensaje={t.enlaceEnviado} testID="aviso-enlace-recuperar" />
            ) : null}
            {recuperacion.isError ? (
              <Aviso mensaje={mensajeDeError(recuperacion.error)} testID="aviso-error-recuperar" />
            ) : null}
          </View>

          <CampoTexto
            etiqueta={t.nueva}
            esClave
            icono="candado"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={!ocupado}
            value={claveNueva}
            onChangeText={cambiarClaveNueva}
            error={erroresCampo.nueva}
            testID="campo-clave-nueva"
          />

          <CampoTexto
            etiqueta={t.confirmar}
            esClave
            icono="candado"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={!ocupado}
            value={confirmacion}
            onChangeText={cambiarConfirmacion}
            onSubmitEditing={enviar}
            error={erroresCampo.confirmar}
            testID="campo-clave-confirmar"
          />

          <RequisitosClave
            requisitos={listaRequisitosClave(revision.requisitos)}
            silenciar={silenciarRequisitos}
          />

          <Boton
            etiqueta={t.guardar}
            cargando={guardando}
            etiquetaEnCurso={textos.enCurso.guardando}
            deshabilitado={cerrandoOtras}
            alPresionar={enviar}
            testID="boton-guardar-clave"
          />
        </View>
      )}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio4 },
  bloqueCierre: { gap: espacios.espacio3 },
  grupoActual: { gap: espacios.espacio2 },
});
