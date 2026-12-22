// Estado del permiso push del teléfono para la pantalla de Avisos (E4D.AF, T10.147, D-114).
// Nunca muestra el diálogo al entrar; reconsulta al enfocar y al volver a primer plano, descarta
// respuestas viejas y registra el dispositivo una sola vez por cada transición a concedido.
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { asegurarCanalPushAndroid, registrarDispositivo } from './push';

export type EstadoPermisoAvisos =
  'desconocido' | 'no-aplica' | 'concedido' | 'se-puede-pedir' | 'solo-ajustes';

export type ErrorPermisoAvisos = 'activar' | 'ajustes';

export interface ResultadoPermisoAvisos {
  estado: EstadoPermisoAvisos;
  procesando: boolean;
  error: ErrorPermisoAvisos | null;
  activar: () => Promise<void>;
  abrirAjustes: () => Promise<void>;
}

const API_ANDROID_DIALOGO_AVISOS = 33;

function dispositivoAplica(): boolean {
  return Device.isDevice && (Platform.OS === 'android' || Platform.OS === 'ios');
}

function admiteDialogoSistema(): boolean {
  if (Platform.OS === 'ios') return true;
  if (Platform.OS === 'android') return Number(Platform.Version) >= API_ANDROID_DIALOGO_AVISOS;
  return false;
}

function clasificarPermiso(permiso: {
  granted: boolean;
  canAskAgain?: boolean;
}): EstadoPermisoAvisos {
  if (permiso.granted) return 'concedido';
  if (admiteDialogoSistema() && permiso.canAskAgain === true) return 'se-puede-pedir';
  return 'solo-ajustes';
}

export function usePermisoAvisos(): ResultadoPermisoAvisos {
  const [estado, setEstado] = useState<EstadoPermisoAvisos>(() =>
    dispositivoAplica() ? 'desconocido' : 'no-aplica',
  );
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<ErrorPermisoAvisos | null>(null);

  const montadoRef = useRef(true);
  const consultaSeqRef = useRef(0);
  const activandoRef = useRef(false);
  const ocupadoRef = useRef(false);
  const vioSinPermisoRef = useRef(false);
  const primerEnfoqueRef = useRef(true);

  const aplicarPermiso = useCallback(
    (seq: number, permiso: { granted: boolean; canAskAgain?: boolean }) => {
      if (!montadoRef.current || seq !== consultaSeqRef.current) return;
      const siguiente = clasificarPermiso(permiso);
      if (siguiente === 'concedido') {
        setEstado('concedido');
        setError(null);
        if (vioSinPermisoRef.current) {
          vioSinPermisoRef.current = false;
          void registrarDispositivo();
        }
      } else {
        vioSinPermisoRef.current = true;
        setEstado(siguiente);
      }
    },
    [],
  );

  const consultar = useCallback(async () => {
    if (!dispositivoAplica()) return;
    const seq = ++consultaSeqRef.current;
    try {
      const permiso = await Notifications.getPermissionsAsync();
      aplicarPermiso(seq, permiso);
    } catch {
      // Si ya había un estado conocido se conserva; si nunca hubo respuesta queda en 'desconocido'.
    }
  }, [aplicarPermiso]);

  useEffect(() => {
    montadoRef.current = true;
    if (!dispositivoAplica()) {
      return () => {
        montadoRef.current = false;
      };
    }

    const seqInicial = ++consultaSeqRef.current;
    void Notifications.getPermissionsAsync()
      .then((permiso) => aplicarPermiso(seqInicial, permiso))
      .catch(() => undefined);

    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente === 'active' && !activandoRef.current) {
        void consultar();
      }
    });

    return () => {
      montadoRef.current = false;
      suscripcion.remove();
    };
  }, [aplicarPermiso, consultar]);

  useFocusEffect(
    useCallback(() => {
      if (primerEnfoqueRef.current) {
        primerEnfoqueRef.current = false;
        return;
      }
      if (!activandoRef.current && dispositivoAplica()) {
        void consultar();
      }
    }, [consultar]),
  );

  const activar = useCallback(async () => {
    if (ocupadoRef.current || !dispositivoAplica()) return;
    ocupadoRef.current = true;
    activandoRef.current = true;
    // Invalida cualquier consulta previa en curso para que no pise el resultado del diálogo.
    consultaSeqRef.current += 1;
    if (montadoRef.current) {
      setProcesando(true);
      setError(null);
    }
    try {
      await asegurarCanalPushAndroid();
      await Notifications.requestPermissionsAsync();
      await consultar();
    } catch {
      if (montadoRef.current) setError('activar');
    } finally {
      activandoRef.current = false;
      ocupadoRef.current = false;
      if (montadoRef.current) setProcesando(false);
    }
  }, [consultar]);

  const abrirAjustes = useCallback(async () => {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    if (montadoRef.current) {
      setProcesando(true);
      setError(null);
    }
    try {
      await Linking.openSettings();
    } catch {
      if (montadoRef.current) setError('ajustes');
    } finally {
      ocupadoRef.current = false;
      if (montadoRef.current) setProcesando(false);
    }
  }, []);

  return { estado, procesando, error, activar, abrirAjustes };
}
