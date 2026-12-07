// Verifica tu correo (D-40). Sin nodo en Figma: se arma con los componentes base. Llega tras un
// CORREO_NO_VERIFICADO del canje; el usuario de Firebase sigue en memoria para "Ya verifiqué"
// (reload + ID token nuevo + canje) y para "Reenviar correo".
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import {
  abandonarVerificacion,
  comprobarVerificacion,
  reenviarVerificacion,
} from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

const t = textos.verificarCorreo;

export default function VerificarCorreo() {
  const router = useRouter();
  const { colores } = useTema();
  const { correo } = useLocalSearchParams<{ correo?: string }>();
  const [sinVerificar, setSinVerificar] = useState(false);

  const reenvio = useMutation({
    mutationFn: reenviarVerificacion,
    onSuccess: () => haptica.exito(),
    onError: () => haptica.error(),
  });
  const comprobacion = useAcceso(comprobarVerificacion, {
    alFaltarVerificacion: () => {
      haptica.error();
      setSinVerificar(true);
    },
  });

  const ultimoError = comprobacion.error ?? reenvio.error;
  const aviso = ultimoError ? (
    <Aviso
      tipo={esDemasiadosIntentos(ultimoError) ? 'espera' : 'error'}
      mensaje={mensajeDeError(ultimoError, MENSAJES_ACCESO)}
      testID="aviso-verificar-correo"
    />
  ) : sinVerificar ? (
    <Aviso mensaje={t.sinVerificar} testID="aviso-sin-verificar" />
  ) : reenvio.isSuccess ? (
    <Aviso tipo="informacion" mensaje={t.reenviado} testID="aviso-reenviado" />
  ) : null;

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo(correo ?? '')}>
      <Text
        style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
        testID="nota-correo-mas-reciente"
      >
        {t.notaMasReciente}
      </Text>
      {aviso}
      <Boton
        etiqueta={t.yaVerifique}
        cargando={comprobacion.isPending}
        alPresionar={() => {
          setSinVerificar(false);
          reenvio.reset();
          comprobacion.mutate();
        }}
        testID="boton-ya-verifique"
      />
      <Boton
        etiqueta={t.reenviar}
        tipo="secundario"
        cargando={reenvio.isPending}
        alPresionar={() => {
          setSinVerificar(false);
          comprobacion.reset();
          reenvio.mutate();
        }}
        testID="boton-reenviar"
      />
      <Boton
        etiqueta={t.otraCuenta}
        tipo="texto"
        alPresionar={async () => {
          await abandonarVerificacion();
          router.replace('/iniciar-sesion');
        }}
        testID="boton-otra-cuenta"
      />
    </PantallaFormulario>
  );
}
