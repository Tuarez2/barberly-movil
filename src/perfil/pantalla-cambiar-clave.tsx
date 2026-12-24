// Cambiar contraseña Premium (E4B.E, E4D.AF, D-56, D-114): solo para sesiones con proveedor
// de correo en Firebase. Comparte implementación entre (cliente)/perfil/cambiar-clave y
// (barbero)/agenda/perfil/cambiar-clave. Nunca registra contraseñas en logs ni las retiene en caché.
import { useMutation } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
  const [enlaceEnviado, setEnlaceEnviado] = useState(false);
  // Al vaciar los campos tras guardar no se anuncian los requisitos.
  const [silenciarRequisitos, setSilenciarRequisitos] = useState(false);

  const enviandoRef = useRef(false);
  const enviandoRecuperacionRef = useRef(false);

  const mutacion = useMutation({
    mutationFn: cambiarClaveConCorreo,
    gcTime: 0,
    onSuccess: () => {
      haptica.exito();
      avisoBreve.mostrar(t.actualizada);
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
    if (enviandoRef.current || guardando) return;
    enviandoRef.current = true;
    setErrorGeneral(null);
    mutacion.reset();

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
        onSuccess: () => {
          setSilenciarRequisitos(true);
          setClaveActual('');
          setClaveNueva('');
          setConfirmacion('');
          setErroresCampo({});
          mutacion.reset();
          volverORespaldo(router, respaldoVolver);
        },
        onError: (error) => {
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

  const solicitarEnlace = () => {
    if (enviandoRecuperacionRef.current || recuperacion.isPending || guardando) return;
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

          <View style={estilos.grupoActual}>
            <CampoTexto
              etiqueta={t.actual}
              esClave
              icono="candado"
              autoComplete="current-password"
              textContentType="password"
              editable={!guardando}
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
              deshabilitado={recuperacion.isPending || guardando}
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
            editable={!guardando}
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
            editable={!guardando}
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
  grupoActual: { gap: espacios.espacio2 },
});
