// Verifica tu correo (D-40, D-81). Sin nodo en Figma: se arma con los componentes base. Llega tras
// un CORREO_NO_VERIFICADO del canje; el usuario de Firebase sigue en memoria para "Ya verifiqué"
// (reload + ID token nuevo + canje), para la autocomprobación al volver al primer plano (AppState
// con intervalo mínimo de 5 s y en silencio si sigue sin verificar) y para "Reenviar correo".
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Text } from 'react-native';

import { useFreno } from '@/utilidades/freno';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import {
  abandonarVerificacion,
  comprobarVerificacion,
  hayVerificacionPendiente,
  reenviarVerificacion,
} from '@/firebase/acceso';
import { useAcceso } from '@/firebase/usar-acceso';
import { tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { esDemasiadosIntentos, MENSAJES_ACCESO, mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

const t = textos.verificarCorreo;

export const INTERVALO_AUTO_COMPROBACION_MS = 5_000;
export const ESPERA_REENVIO_SEGUNDOS = 60;

function calcularEsperaHasta(envio?: string, ultimoEnvioEn?: string): number {
  if (envio === 'fallo') return 0;
  const marca = Number(ultimoEnvioEn);
  if (Number.isFinite(marca) && marca > 0) {
    const vence = marca + ESPERA_REENVIO_SEGUNDOS * 1_000;
    return vence > Date.now() ? vence : 0;
  }
  return envio === 'enviado' ? Date.now() + ESPERA_REENVIO_SEGUNDOS * 1_000 : 0;
}

function segundosDesde(esperaHasta: number): number {
  if (esperaHasta <= 0) return 0;
  const restanteMs = esperaHasta - Date.now();
  return restanteMs > 0 ? Math.min(ESPERA_REENVIO_SEGUNDOS, Math.ceil(restanteMs / 1_000)) : 0;
}

export default function VerificarCorreo() {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const { correo, envio, ultimoEnvioEn } = useLocalSearchParams<{
    correo?: string;
    envio?: string;
    ultimoEnvioEn?: string;
  }>();
  const [sinVerificar, setSinVerificar] = useState(false);
  const [envioInicialFallido, setEnvioInicialFallido] = useState(envio === 'fallo');
  const [esperaHasta, setEsperaHasta] = useState(() => calcularEsperaHasta(envio, ultimoEnvioEn));
  const [segundosRestantes, setSegundosRestantes] = useState(() => segundosDesde(esperaHasta));
  const esAutomaticaRef = useRef(false);
  const ultimaComprobacionRef = useRef(0);
  const estadoAppRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    const actualizar = () => {
      const restantes = segundosDesde(esperaHasta);
      setSegundosRestantes(restantes);
      if (restantes === 0 && esperaHasta > 0) setEsperaHasta(0);
    };
    actualizar();
    if (esperaHasta <= 0) return;
    const intervalo = setInterval(actualizar, 1_000);
    return () => clearInterval(intervalo);
  }, [esperaHasta]);

  const reenvio = useMutation({
    mutationFn: reenviarVerificacion,
    onSuccess: () => {
      setEnvioInicialFallido(false);
      setEsperaHasta(Date.now() + ESPERA_REENVIO_SEGUNDOS * 1_000);
      haptica.exito();
    },
    onError: (error) => {
      if (esDemasiadosIntentos(error)) {
        setEsperaHasta((actual) =>
          actual > Date.now() ? actual : Date.now() + ESPERA_REENVIO_SEGUNDOS * 1_000,
        );
      }
      haptica.error();
    },
  });
  const comprobacion = useAcceso(comprobarVerificacion, {
    alFaltarVerificacion: () => {
      if (esAutomaticaRef.current) return;
      haptica.error();
      setSinVerificar(true);
    },
  });

  const ocupado = comprobacion.isPending || reenvio.isPending;
  const ocupadoRef = useRef(ocupado);
  const mutarComprobacionRef = useRef(comprobacion.mutate);
  useEffect(() => {
    ocupadoRef.current = ocupado;
    mutarComprobacionRef.current = comprobacion.mutate;
  }, [comprobacion.mutate, ocupado]);

  // D-81: al volver la app al primer plano comprueba sola (reload + getIdToken(true)) con cooldown
  // de 5 s y sin mostrar aviso ni vibración si todavía falta verificar.
  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      const anterior = estadoAppRef.current;
      estadoAppRef.current = siguiente;
      if (siguiente !== 'active' || (anterior !== 'background' && anterior !== 'inactive')) {
        return;
      }
      if (ocupadoRef.current || !hayVerificacionPendiente()) return;
      const ahora = Date.now();
      if (ahora - ultimaComprobacionRef.current < INTERVALO_AUTO_COMPROBACION_MS) return;
      ultimaComprobacionRef.current = ahora;
      esAutomaticaRef.current = true;
      mutarComprobacionRef.current();
    });
    return () => suscripcion?.remove();
  }, []);

  const ultimoError = comprobacion.error ?? reenvio.error;
  const aviso = ultimoError ? (
    <Aviso
      tipo={esDemasiadosIntentos(ultimoError) ? 'espera' : 'error'}
      mensaje={mensajeDeError(ultimoError, MENSAJES_ACCESO)}
      testID="aviso-verificar-correo"
    />
  ) : envioInicialFallido ? (
    <Aviso tipo="error" mensaje={t.errorEnvio} testID="aviso-envio-fallido" />
  ) : sinVerificar ? (
    <Aviso mensaje={t.sinVerificar} testID="aviso-sin-verificar" />
  ) : reenvio.isSuccess ? (
    <Aviso tipo="informacion" mensaje={t.reenviado} testID="aviso-reenviado" />
  ) : envio === 'reciente' ? (
    <Aviso tipo="informacion" mensaje={t.yaEnviadoReciente} testID="aviso-ya-enviado" />
  ) : null;

  return (
    <PantallaFormulario
      titulo={t.tituloPremium}
      subtitulo={t.subtitulo(correo ?? '')}
      respaldoVolver="/bienvenida"
    >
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
        etiquetaEnCurso={textos.enCurso.comprobando}
        alPresionar={() => {
          ultimaComprobacionRef.current = Date.now();
          esAutomaticaRef.current = false;
          setSinVerificar(false);
          reenvio.reset();
          comprobacion.mutate();
        }}
        testID="boton-ya-verifique"
      />
      <Boton
        etiqueta={segundosRestantes > 0 ? t.reenviarEn(segundosRestantes) : t.reenviar}
        tipo="secundario"
        deshabilitado={ocupado || segundosRestantes > 0}
        cargando={reenvio.isPending}
        etiquetaEnCurso={textos.enCurso.enviando}
        alPresionar={() => {
          setSinVerificar(false);
          setEnvioInicialFallido(false);
          comprobacion.reset();
          reenvio.mutate();
        }}
        testID="boton-reenviar"
      />
      <Boton
        etiqueta={t.otraCuenta}
        tipo="texto"
        deshabilitado={ocupado}
        alPresionar={async () => {
          await abandonarVerificacion();
          frenar(() => router.replace('/iniciar-sesion'));
        }}
        testID="boton-otra-cuenta"
      />
    </PantallaFormulario>
  );
}
