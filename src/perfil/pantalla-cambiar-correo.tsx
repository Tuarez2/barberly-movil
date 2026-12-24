// Cambiar el correo de una cuenta de correo y contraseña (AUT-05, D-139). Comparte implementación
// entre (cliente)/perfil/cambiar-correo y (barbero)/agenda/perfil/cambiar-correo. La contraseña
// vive solo en esta pantalla y nunca se registra; el correo cambia solo al abrir el enlace.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ErrorApi } from '@/api/cliente';
import { esquemaCorreo } from '@/api/contrato';
import {
  CLAVE_METODOS_ACCESO,
  confirmarCorreo,
  pedirCambioCorreo,
  useMetodosAcceso,
} from '@/api/metodos-acceso';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { reautenticarParaCambiarCorreo } from '@/firebase/acceso';
import { EsperaMetodos } from '@/perfil/espera-metodos';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { erroresPorCampo, esCodigo, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo, volverORespaldo } from '@/utilidades/navegacion';

const t = textos.cambiarCorreo;

interface ErroresCampoCorreo {
  correo?: string;
  clave?: string;
}

const claveRechazada = (error: unknown) =>
  esCodigo(error, 'auth/wrong-password', 'auth/invalid-credential');

export default function PantallaCambiarCorreo() {
  const router = useRouter();
  const segmentos = useSegments();
  const respaldoVolver = respaldoPerfilDeGrupo(segmentos);
  const { perfil } = useSesion();
  const { colores } = useTema();
  const avisoBreve = useAvisoBreve();
  const clienteConsultas = useQueryClient();
  const metodos = useMetodosAcceso();

  const [correoNuevo, setCorreoNuevo] = useState('');
  const [clave, setClave] = useState('');
  const [errores, setErrores] = useState<ErroresCampoCorreo>({});
  // El correo al que se pidió el enlace: la pantalla queda esperando la confirmación.
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const ocupadoRef = useRef(false);

  const envio = useMutation({
    mutationFn: async (entrada: { correo: string; correoNuevo: string; clave: string }) => {
      const idToken = await reautenticarParaCambiarCorreo(entrada);
      await pedirCambioCorreo({ idToken, correoNuevo: entrada.correoNuevo });
    },
    gcTime: 0,
    onSettled: () => {
      ocupadoRef.current = false;
    },
  });

  const confirmacion = useMutation({
    mutationFn: async () => {
      const datos = await confirmarCorreo();
      await clienteConsultas.refetchQueries({ queryKey: CLAVE_PERFIL }, { throwOnError: true });
      return datos;
    },
    onSettled: () => {
      ocupadoRef.current = false;
    },
  });

  if (!perfil) return <PantallaCarga />;
  if (!metodos.isFetchedAfterMount) {
    return <EsperaMetodos titulo={t.tituloPantalla} respaldoVolver={respaldoVolver} />;
  }

  const enviando = envio.isPending;
  const confirmando = confirmacion.isPending;

  const enviar = (destino: string, repetido: boolean) => {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setAviso(null);
    envio.mutate(
      { correo: perfil.correo, correoNuevo: destino, clave },
      {
        onSuccess: () => {
          haptica.exito();
          setErrores({});
          setPendiente(destino);
          if (repetido) avisoBreve.mostrar(t.enviadoOtraVez);
        },
        onError: (error) => {
          haptica.error();
          // Esperando el enlace, la contraseña deja de valer con el correo viejo si ya lo abrió.
          if (repetido) {
            setAviso(claveRechazada(error) ? t.yaAbierto : mensajeDeError(error));
            return;
          }
          if (claveRechazada(error)) {
            setErrores({ clave: t.errores.claveIncorrecta });
            return;
          }
          const porCampo = error instanceof ErrorApi ? erroresPorCampo(error).correoNuevo : null;
          if (porCampo) setErrores({ correo: porCampo });
          else setAviso(mensajeDeError(error));
        },
      },
    );
  };

  const continuar = () => {
    const analisis = esquemaCorreo.safeParse(correoNuevo);
    const nuevos: ErroresCampoCorreo = {};
    if (!analisis.success) nuevos.correo = t.errores.correoInvalido;
    else if (analisis.data === perfil.correo) nuevos.correo = t.errores.mismoCorreo;
    if (!clave) nuevos.clave = t.errores.claveVacia;
    setErrores(nuevos);
    if (!analisis.success || Object.keys(nuevos).length > 0) {
      haptica.error();
      return;
    }
    enviar(analisis.data, false);
  };

  const yaLoConfirme = () => {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setAviso(null);
    confirmacion.mutate(undefined, {
      onSuccess: ({ correo, resultado }) => {
        if (correo === pendiente) {
          haptica.exito();
          avisoBreve.mostrar(t.cambiado);
          void clienteConsultas.invalidateQueries({ queryKey: CLAVE_METODOS_ACCESO });
          volverORespaldo(router, respaldoVolver);
          return;
        }
        haptica.error();
        setAviso(resultado === 'OCUPADO' ? t.ocupado : t.sinCambio);
      },
      onError: (error) => {
        haptica.error();
        setAviso(mensajeDeError(error));
      },
    });
  };

  const usarOtroCorreo = () => {
    haptica.toque();
    setPendiente(null);
    setCorreoNuevo('');
    setClave('');
    setAviso(null);
    envio.reset();
  };

  const texto = [tipografia.cuerpo, { color: colores.colorTinta }];
  const nota = [tipografia.textoChico, { color: colores.colorTextoSecundario }];

  const contenido = () => {
    if (!metodos.data) {
      return (
        <View style={estilos.bloque}>
          <Aviso mensaje={mensajeDeError(metodos.error)} testID="aviso-error-metodos" />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={metodos.isFetching}
            alPresionar={() => void metodos.refetch()}
            testID="boton-reintentar-metodos"
          />
        </View>
      );
    }
    if (metodos.data.google || !metodos.data.correo) {
      return (
        <Aviso
          tipo="informacion"
          mensaje={metodos.data.google ? t.deGoogle : t.soloCorreo}
          testID="aviso-correo-no-cambiable"
        />
      );
    }
    if (pendiente) {
      return (
        <View style={estilos.bloque} testID="espera-correo">
          {aviso ? <Aviso mensaje={aviso} testID="aviso-espera-correo" /> : null}
          <Text style={texto}>{t.enviado(pendiente)}</Text>
          <Text style={nota}>{t.mientras(perfil.correo)}</Text>
          <Text style={nota}>{t.noLlega}</Text>
          <Boton
            etiqueta={t.yaConfirme}
            cargando={confirmando}
            etiquetaEnCurso={textos.enCurso.comprobando}
            deshabilitado={enviando}
            alPresionar={yaLoConfirme}
            testID="boton-ya-confirme"
          />
          <Boton
            etiqueta={t.otraVez}
            tipo="secundario"
            cargando={enviando}
            etiquetaEnCurso={textos.enCurso.enviando}
            deshabilitado={confirmando}
            alPresionar={() => enviar(pendiente, true)}
            testID="boton-enviar-otra-vez"
          />
          <Boton
            etiqueta={t.otroCorreo}
            tipo="textoNeutro"
            deshabilitado={enviando || confirmando}
            alPresionar={usarOtroCorreo}
            testID="boton-otro-correo"
          />
        </View>
      );
    }
    return (
      <View style={estilos.bloque} testID="pantalla-cambiar-correo">
        {aviso ? <Aviso mensaje={aviso} testID="aviso-error-correo" /> : null}
        {metodos.data.correoOcupado ? (
          <Aviso mensaje={t.ocupado} testID="aviso-correo-ocupado" />
        ) : null}
        <Text style={nota}>{t.actual(perfil.correo)}</Text>
        <CampoTexto
          etiqueta={t.nuevo}
          icono="correo"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          editable={!enviando}
          value={correoNuevo}
          onChangeText={(valor) => {
            setCorreoNuevo(valor);
            setErrores((anteriores) => ({ ...anteriores, correo: undefined }));
          }}
          error={errores.correo}
          testID="campo-correo-nuevo"
        />
        <CampoTexto
          etiqueta={t.clave}
          esClave
          icono="candado"
          autoComplete="current-password"
          textContentType="password"
          editable={!enviando}
          value={clave}
          onChangeText={(valor) => {
            setClave(valor);
            setErrores((anteriores) => ({ ...anteriores, clave: undefined }));
          }}
          onSubmitEditing={continuar}
          error={errores.clave}
          testID="campo-clave-correo"
        />
        <Boton
          etiqueta={t.enviar}
          cargando={enviando}
          etiquetaEnCurso={textos.enCurso.enviando}
          alPresionar={continuar}
          testID="boton-enviar-enlace"
        />
      </View>
    );
  };

  return (
    <PantallaFormulario titulo={t.tituloPantalla} respaldoVolver={respaldoVolver}>
      {contenido()}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio4 },
});
