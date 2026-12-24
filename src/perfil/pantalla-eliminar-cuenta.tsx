// Eliminar mi cuenta (E4B.E, RNF-22, RN-CTA-B, RN-CTA-C, D-56).
// 1) Explica qué se borra y qué se conserva anonimizado.
// 2) Exige escribir ELIMINAR y reautenticación reciente en Firebase (correo o Google).
// 3) Llama a DELETE /usuarios/yo. Si responde 204, intenta deleteUser en Firebase (si falla,
//    se registra en desarrollo sin impedir cerrar la sesión) y cierra sesión local.
// Comparte implementación entre (cliente)/perfil/eliminar-cuenta y
// (barbero)/agenda/perfil/eliminar-cuenta.
import { useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { consultarPerfil } from '@/api/autenticacion';
import { ErrorApi } from '@/api/cliente';
import { CONFIRMACION_ELIMINAR_CUENTA } from '@/api/contrato';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { useEliminarCuenta } from '@/api/usuarios';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import {
  googleNativoDisponible,
  reautenticarConCorreoParaEliminar,
  reautenticarConGoogleParaEliminar,
  type ReautenticacionEliminar,
} from '@/firebase/acceso';
import { EsperaMetodos } from '@/perfil/espera-metodos';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo } from '@/utilidades/navegacion';

const t = textos.eliminarCuenta;

// La API deja de reconocer la sesión de una cuenta eliminada.
async function cuentaYaEliminada(): Promise<boolean> {
  try {
    await consultarPerfil();
    return false;
  } catch (error) {
    return error instanceof ErrorApi && error.codigo === 'AUTENTICACION_REQUERIDA';
  }
}

export default function PantallaEliminarCuenta() {
  const segmentos = useSegments();
  const respaldoVolver = respaldoPerfilDeGrupo(segmentos);
  const { perfil, salir } = useSesion();
  const avisoBreve = useAvisoBreve();
  const { colores } = useTema();
  const eliminacion = useEliminarCuenta();
  const metodos = useMetodosAcceso();
  const eliminandoRef = useRef(false);
  const [confirmacion, setConfirmacion] = useState('');
  const [clave, setClave] = useState('');
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | undefined>();
  const [errorClave, setErrorClave] = useState<string | undefined>();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [procesando, setProcesando] = useState<'correo' | 'google' | null>(null);

  if (!perfil) return <PantallaCarga />;
  if (!metodos.isFetchedAfterMount) {
    return (
      <EsperaMetodos
        titulo={t.tituloPantalla}
        subtitulo={t.subtitulo}
        respaldoVolver={respaldoVolver}
      />
    );
  }

  // D-139: solo las formas que la cuenta tiene; sin respuesta, las dos.
  const formas = metodos.data;
  const mostrarCorreo = formas ? formas.correo || !formas.google : true;
  const mostrarGoogle = (formas ? formas.google : true) && googleNativoDisponible();
  const ocupado = procesando !== null || eliminacion.isPending;

  const validarConfirmacion = (): boolean => {
    if (confirmacion.trim() !== CONFIRMACION_ELIMINAR_CUENTA) {
      setErrorConfirmacion(t.confirmacionError);
      haptica.error();
      return false;
    }
    setErrorConfirmacion(undefined);
    return true;
  };

  const ejecutarEliminacion = async (
    modo: 'correo' | 'google',
    reautenticar: () => Promise<ReautenticacionEliminar>,
  ) => {
    if (ocupado || eliminandoRef.current) return;
    eliminandoRef.current = true;
    setErrorGeneral(null);
    setProcesando(modo);
    let sesionFirebase: ReautenticacionEliminar | null = null;
    try {
      sesionFirebase = await reautenticar();
      await eliminacion
        .mutateAsync({
          confirmacion: CONFIRMACION_ELIMINAR_CUENTA,
          idToken: sesionFirebase.idToken,
        })
        .catch(async (fallo: unknown) => {
          // D-140: sin respuesta a tiempo se comprueba; si ya se eliminó, se termina como siempre.
          const sinConfirmar = fallo instanceof ErrorApi && fallo.codigo === 'SIN_CONFIRMACION';
          if (!sinConfirmar || !(await cuentaYaEliminada())) throw fallo;
        });
      // D-56: si la API ya anonimizó la cuenta (204), un error en deleteUser no bloquea el cierre.
      await sesionFirebase.eliminarEnFirebase().catch((errorFirebase: unknown) => {
        if (__DEV__) {
          const nombre = errorFirebase instanceof Error ? errorFirebase.name : 'Error';
          console.warn('No se pudo eliminar el usuario en Firebase:', nombre);
        }
      });
      haptica.exito();
      await salir();
      // El aviso vive en el layout raíz: se ve ya en la Bienvenida.
      avisoBreve.mostrar(textos.confirmaciones.cuentaEliminada);
    } catch (error) {
      if (sesionFirebase) {
        await sesionFirebase.cerrarSesionFirebase().catch(() => undefined);
      }
      haptica.error();
      setErrorGeneral(mensajeDeError(error));
    } finally {
      eliminandoRef.current = false;
      setProcesando(null);
    }
  };

  const eliminarConCorreo = () => {
    if (!validarConfirmacion()) return;
    if (!clave) {
      setErrorClave(t.claveError);
      haptica.error();
      return;
    }
    setErrorClave(undefined);
    void ejecutarEliminacion('correo', () =>
      reautenticarConCorreoParaEliminar({ correo: perfil.correo, clave }),
    );
  };

  const eliminarConGoogle = () => {
    if (!validarConfirmacion()) return;
    void ejecutarEliminacion('google', () => reautenticarConGoogleParaEliminar());
  };

  return (
    <PantallaFormulario
      titulo={t.tituloPantalla}
      subtitulo={t.subtitulo}
      respaldoVolver={respaldoVolver}
    >
      <View
        style={[
          estilos.tarjetaInfo,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        <Text
          accessibilityRole="header"
          style={[tipografia.subtitulo, { color: colores.colorTinta }]}
        >
          {t.quePasaTitulo}
        </Text>
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.seBorra}
        </Text>
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.seConserva}
        </Text>
        <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
          {t.condiciones}
        </Text>
      </View>

      {formas?.correoOcupado ? (
        <Aviso mensaje={textos.cambiarCorreo.ocupado} testID="aviso-correo-ocupado" />
      ) : null}
      {!mostrarCorreo && !mostrarGoogle ? (
        <Aviso tipo="informacion" mensaje={t.soloEnLaApp} testID="aviso-google-no-disponible" />
      ) : null}
      {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-error-eliminar-cuenta" /> : null}

      <CampoTexto
        etiqueta={t.confirmacionEtiqueta}
        ayuda={t.confirmacionAyuda}
        autoCapitalize="characters"
        autoCorrect={false}
        value={confirmacion}
        onChangeText={(valor) => {
          setConfirmacion(valor);
          setErrorConfirmacion(undefined);
        }}
        error={errorConfirmacion}
        editable={!ocupado}
        testID="campo-confirmacion-eliminar"
      />

      {mostrarCorreo ? (
        <>
          <CampoTexto
            etiqueta={t.claveEtiqueta}
            ayuda={t.claveAyuda}
            esClave
            icono="candado"
            autoComplete="current-password"
            textContentType="password"
            value={clave}
            onChangeText={(valor) => {
              setClave(valor);
              setErrorClave(undefined);
            }}
            error={errorClave}
            editable={!ocupado}
            onSubmitEditing={eliminarConCorreo}
            testID="campo-clave-eliminar"
          />

          <Boton
            etiqueta={t.botonCorreo}
            tipo="peligro"
            cargando={procesando === 'correo'}
            etiquetaEnCurso={textos.enCurso.eliminando}
            deshabilitado={ocupado && procesando !== 'correo'}
            alPresionar={eliminarConCorreo}
            testID="boton-confirmar-eliminar-correo"
          />
        </>
      ) : null}

      {mostrarGoogle ? (
        <View style={estilos.bloqueGoogle}>
          {mostrarCorreo ? (
            <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
              {t.separadorGoogle}
            </Text>
          ) : null}
          <Boton
            etiqueta={t.botonGoogle}
            tipo="secundario"
            cargando={procesando === 'google'}
            etiquetaEnCurso={textos.enCurso.eliminando}
            deshabilitado={ocupado && procesando !== 'google'}
            alPresionar={eliminarConGoogle}
            testID="boton-confirmar-eliminar-google"
          />
        </View>
      ) : null}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  tarjetaInfo: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  bloqueGoogle: { gap: espacios.espacio2 },
});
