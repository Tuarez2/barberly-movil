// Cambiar contraseña (E4B.E, D-56): solo para sesiones con proveedor de correo en Firebase.
// Comparte implementación entre (cliente)/perfil/cambiar-clave y (barbero)/agenda/perfil/cambiar-clave.
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { cambiarClaveConCorreo, recuperarClave, tieneProveedorCorreo } from '@/firebase/acceso';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.cambiarClave;

function validarNuevaClave(clave: string): string | null {
  if (clave.length < 8) return t.errores.nuevaCorta;
  if (!/[A-Za-z]/.test(clave) || !/\d/.test(clave)) return t.errores.nuevaFormato;
  return null;
}

export default function PantallaCambiarClave() {
  const { perfil } = useSesion();
  const [claveActual, setClaveActual] = useState('');
  const [claveNueva, setClaveNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [erroresCampo, setErroresCampo] = useState<{
    actual?: string;
    nueva?: string;
    confirmar?: string;
  }>({});
  const [exito, setExito] = useState(false);
  const [enlaceEnviado, setEnlaceEnviado] = useState(false);

  const mutacion = useMutation({
    mutationFn: cambiarClaveConCorreo,
    onSuccess: () => {
      haptica.exito();
      setExito(true);
      setClaveActual('');
      setClaveNueva('');
      setConfirmacion('');
    },
    onError: () => {
      haptica.error();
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
  });

  if (!perfil) return <PantallaCarga />;

  const conCorreo = tieneProveedorCorreo();

  const enviar = () => {
    setExito(false);
    mutacion.reset();
    const errores: { actual?: string; nueva?: string; confirmar?: string } = {};
    if (!claveActual) errores.actual = t.errores.actualVacia;
    const errorNueva = validarNuevaClave(claveNueva);
    if (errorNueva) errores.nueva = errorNueva;
    if (claveNueva !== confirmacion) errores.confirmar = t.errores.noCoincide;
    setErroresCampo(errores);
    if (Object.keys(errores).length > 0) {
      haptica.error();
      return;
    }
    mutacion.mutate({ correo: perfil.correo, claveActual, claveNueva });
  };

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo}>
      {!conCorreo ? (
        <Aviso tipo="informacion" mensaje={t.soloCorreo} testID="aviso-solo-correo" />
      ) : (
        <View style={estilos.bloque}>
          {exito ? (
            <Aviso tipo="informacion" mensaje={t.actualizada} testID="aviso-clave-actualizada" />
          ) : null}
          {mutacion.isError ? (
            <Aviso mensaje={mensajeDeError(mutacion.error)} testID="aviso-error-clave" />
          ) : null}
          {enlaceEnviado ? (
            <Aviso tipo="informacion" mensaje={t.enlaceEnviado} testID="aviso-enlace-recuperar" />
          ) : null}
          {recuperacion.isError ? (
            <Aviso mensaje={mensajeDeError(recuperacion.error)} testID="aviso-error-recuperar" />
          ) : null}
          <CampoTexto
            etiqueta={t.actual}
            esClave
            icono="candado"
            autoComplete="current-password"
            textContentType="password"
            value={claveActual}
            onChangeText={(valor) => {
              setClaveActual(valor);
              setErroresCampo((prev) => ({ ...prev, actual: undefined }));
            }}
            error={erroresCampo.actual}
            testID="campo-clave-actual"
          />
          <CampoTexto
            etiqueta={t.nueva}
            esClave
            icono="candado"
            autoComplete="new-password"
            textContentType="newPassword"
            value={claveNueva}
            onChangeText={(valor) => {
              setClaveNueva(valor);
              setErroresCampo((prev) => ({ ...prev, nueva: undefined }));
            }}
            error={erroresCampo.nueva}
            testID="campo-clave-nueva"
          />
          <CampoTexto
            etiqueta={t.confirmar}
            esClave
            icono="candado"
            autoComplete="new-password"
            textContentType="newPassword"
            value={confirmacion}
            onChangeText={(valor) => {
              setConfirmacion(valor);
              setErroresCampo((prev) => ({ ...prev, confirmar: undefined }));
            }}
            onSubmitEditing={enviar}
            error={erroresCampo.confirmar}
            testID="campo-clave-confirmar"
          />
          <Boton
            etiqueta={t.guardar}
            cargando={mutacion.isPending}
            alPresionar={enviar}
            testID="boton-guardar-clave"
          />
          <Boton
            etiqueta={t.olvide}
            tipo="texto"
            cargando={recuperacion.isPending}
            alPresionar={() => {
              setEnlaceEnviado(false);
              recuperacion.mutate(perfil.correo);
            }}
            testID="boton-olvide-clave"
          />
        </View>
      )}
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espacios.espacio4 },
});
