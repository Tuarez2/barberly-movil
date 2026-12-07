// Estado de la sesion de la app (AUT-02 a AUT-04, AUT-08, AUT-09, HU-AUT-02).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { almacenSesion } from '@/api/almacen-sesion';
import { cerrarSesion, consultarPerfil } from '@/api/autenticacion';
import { CLAVE_PERFIL } from '@/api/claves-sesion';
import {
  ErrorApi,
  escucharSesionInvalida,
  escucharTerminosPendientes,
  renovarSesion,
} from '@/api/cliente';
import type { DatosSesion, PerfilUsuario } from '@/api/contrato';
import {
  borrarCacheUsuario,
  fijarUsuarioCache,
  obtenerUsuarioCache,
} from '@/api/persistencia-cache';
import { olvidarDispositivo, registrarDispositivo } from '@/notificaciones/push';

import { ELECCION_CLIENTE, type MembresiaActiva, resolverActiva } from './barberia-activa';

export type EstadoSesion = 'cargando' | 'sin-conexion' | 'sin-sesion' | 'con-sesion';

interface Sesion {
  estado: EstadoSesion;
  perfil: PerfilUsuario | undefined;
  errorPerfil: unknown;
  // AUT-09: undefined mientras carga; null = rol cliente; si no, la membresía BARBERO elegida.
  activa: MembresiaActiva | undefined;
  // D-44, ADM-12: verdadero solo si la membresía BARBERO activa puede editar su horario.
  puedeEditarHorario: boolean;
  // D-53: verdadero mientras el primer registro en este teléfono no elige en "¿Cómo usarás
  // Barberly?" y la cuenta no tiene membresías; Inicio la retoma al reabrir la app.
  eleccionUsoPendiente: boolean;
  iniciarEleccionUso: (usuarioId: string) => Promise<void>;
  terminarEleccionUso: (usuarioId: string) => Promise<void>;
  elegirActiva: (membresiaId: string | null) => Promise<void>;
  entrar: (datos: DatosSesion) => Promise<void>;
  salir: () => Promise<void>;
  reintentar: () => void;
}

export { CLAVE_PERFIL };

// D-04: texto informativo que identifica la sesion en el servidor.
export const nombreDispositivo = (Device.modelName ?? 'Teléfono').slice(0, 100);

const ContextoSesion = createContext<Sesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const clienteConsultas = useQueryClient();
  const [estado, setEstado] = useState<EstadoSesion>('cargando');
  const [intento, setIntento] = useState(0);
  // Elección guardada en expo-secure-store; undefined mientras se lee.
  const [guardada, setGuardada] = useState<string | null | undefined>(undefined);

  // HU-AUT-02: con una sesion vigente, al reabrir la app sigue dentro.
  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const hayToken = Boolean(await almacenSesion.tokenRenovacion());
        // AUT-09: sin sesion, una eleccion que quedo guardada no es de nadie.
        if (!hayToken) await almacenSesion.olvidarMembresiaActiva().catch(() => undefined);
        const renovada = hayToken && (await renovarSesion());
        if (activo) setEstado(renovada ? 'con-sesion' : 'sin-sesion');
      } catch (error) {
        const sinConexion = error instanceof ErrorApi && error.codigo === 'SIN_CONEXION';
        if (activo) setEstado(sinConexion ? 'sin-conexion' : 'sin-sesion');
      }
    })();
    return () => {
      activo = false;
    };
  }, [intento]);

  // D-02: si la renovacion falla en cualquier momento, se vuelve a pedir el inicio de sesion.
  // D-53: ante TERMINOS_PENDIENTES (403), marca terminosVigentes=false e invalida el perfil para
  // que las guardias lleven a /aceptar-terminos sin mostrar el error ni cerrar sesion.
  useEffect(() => {
    escucharSesionInvalida(() => {
      const idActual = obtenerUsuarioCache();
      fijarUsuarioCache(null);
      clienteConsultas.clear();
      void borrarCacheUsuario(idActual);
      setGuardada(undefined);
      setEstado('sin-sesion');
    });
    escucharTerminosPendientes(() => {
      clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (anterior) =>
        anterior ? { ...anterior, terminosVigentes: false } : anterior,
      );
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    });
    return () => {
      escucharSesionInvalida(undefined);
      escucharTerminosPendientes(undefined);
    };
  }, [clienteConsultas]);

  // NOT-03: con la sesión abierta (al entrar o al reabrir la app) registra el token push.
  useEffect(() => {
    if (estado === 'con-sesion') void registrarDispositivo();
  }, [estado]);

  const consultaPerfil = useQuery({
    queryKey: CLAVE_PERFIL,
    queryFn: consultarPerfil,
    enabled: estado === 'con-sesion',
  });

  // AUT-09: con la sesion abierta se lee la membresia elegida la ultima vez.
  useEffect(() => {
    if (estado !== 'con-sesion') return;
    let activo = true;
    almacenSesion
      .membresiaActiva()
      .catch(() => null)
      .then((valor) => {
        if (activo) setGuardada(valor);
      });
    return () => {
      activo = false;
    };
  }, [estado]);

  const perfil = consultaPerfil.data;
  const usuarioId = perfil?.id;

  // D-73: asegura usuarioId guardado para futuras aperturas sin conexión (incluso si la sesión
  // venía de una versión anterior sin esta clave).
  useEffect(() => {
    if (!usuarioId) return;
    if (obtenerUsuarioCache() !== usuarioId) {
      fijarUsuarioCache(usuarioId);
    }
    void almacenSesion.guardarUsuarioId(usuarioId).catch(() => undefined);
  }, [usuarioId]);

  // D-53: con el perfil se lee si este usuario dejó pendiente la elección de uso.
  const [usoPendiente, setUsoPendiente] = useState<
    { usuarioId: string; pendiente: boolean } | undefined
  >(undefined);
  useEffect(() => {
    if (!usuarioId) return;
    let activo = true;
    almacenSesion
      .eleccionUsoPendiente(usuarioId)
      .catch(() => false)
      .then((pendiente) => {
        // Si mientras tanto se inició o terminó la elección de este usuario, gana ese valor.
        if (activo) {
          setUsoPendiente((actual) =>
            actual?.usuarioId === usuarioId ? actual : { usuarioId, pendiente },
          );
        }
      });
    return () => {
      activo = false;
    };
  }, [usuarioId]);
  const usoLeido = usoPendiente?.usuarioId === usuarioId ? usoPendiente?.pendiente : undefined;
  // Con una membresía (aceptó una invitación o administra una barbería) ya no hay nada que elegir.
  const eleccionUsoPendiente = usoLeido === true && perfil?.membresias.length === 0;

  // Se recalcula con cada GET /usuarios/yo: si la guardada ya no aparece, se usa el respaldo.
  // Espera también a saber si la elección de uso sigue pendiente, para no entrar antes de tiempo.
  const activa = useMemo(
    () =>
      perfil && guardada !== undefined && usoLeido !== undefined
        ? resolverActiva(perfil, guardada)
        : undefined,
    [perfil, guardada, usoLeido],
  );
  // D-44, ADM-12: el permiso viene de GET /usuarios/yo en la membresía BARBERO activa.
  const puedeEditarHorario = activa?.puedeEditarHorario === true;

  const iniciarEleccionUso = useCallback(async (id: string) => {
    await almacenSesion.marcarEleccionUsoPendiente(id);
    setUsoPendiente({ usuarioId: id, pendiente: true });
  }, []);

  const terminarEleccionUso = useCallback(async (id: string) => {
    await almacenSesion.marcarBienvenidaUsoVista(id);
    setUsoPendiente({ usuarioId: id, pendiente: false });
  }, []);

  const elegirActiva = useCallback(async (membresiaId: string | null) => {
    const eleccion = membresiaId ?? ELECCION_CLIENTE;
    await almacenSesion.guardarMembresiaActiva(eleccion);
    setGuardada(eleccion);
  }, []);

  const entrar = useCallback(
    async (datos: DatosSesion) => {
      // D-73: si había caché de otra cuenta, borrarla ANTES de activar al nuevo usuario.
      const anterior = obtenerUsuarioCache() ?? (await almacenSesion.usuarioId().catch(() => null));
      if (anterior && anterior !== datos.usuario.id) {
        fijarUsuarioCache(null);
        await borrarCacheUsuario(anterior);
      }
      if (anterior !== datos.usuario.id) {
        clienteConsultas.clear();
      }
      // AUT-09: la eleccion guardada puede ser de otra cuenta; esta empieza por la automatica.
      await almacenSesion.olvidarMembresiaActiva().catch(() => undefined);
      setGuardada(undefined);
      await almacenSesion.guardar(datos);
      fijarUsuarioCache(datos.usuario.id);
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      setEstado('con-sesion');
    },
    [clienteConsultas],
  );

  // AUT-03: revoca esta sesion en el servidor; si no hay conexion, igual se borra en el telefono.
  // NOT-03: antes borra el token push (espera un registro en curso, maximo 3 s); si falla, igual.
  const salir = useCallback(async () => {
    const idActual = obtenerUsuarioCache() ?? (await almacenSesion.usuarioId().catch(() => null));
    await olvidarDispositivo();
    const tokenRenovacion = await almacenSesion.tokenRenovacion();
    if (tokenRenovacion) await cerrarSesion(tokenRenovacion).catch(() => undefined);
    fijarUsuarioCache(null);
    await almacenSesion.limpiar();
    clienteConsultas.clear();
    await borrarCacheUsuario(idActual);
    setGuardada(undefined);
    setEstado('sin-sesion');
  }, [clienteConsultas]);

  const reintentar = useCallback(() => {
    setEstado('cargando');
    setIntento((valor) => valor + 1);
  }, []);

  const valor = useMemo<Sesion>(
    () => ({
      estado,
      perfil,
      errorPerfil: consultaPerfil.error,
      activa,
      puedeEditarHorario,
      eleccionUsoPendiente,
      iniciarEleccionUso,
      terminarEleccionUso,
      elegirActiva,
      entrar,
      salir,
      reintentar,
    }),
    [
      estado,
      perfil,
      consultaPerfil.error,
      activa,
      puedeEditarHorario,
      eleccionUsoPendiente,
      iniciarEleccionUso,
      terminarEleccionUso,
      elegirActiva,
      entrar,
      salir,
      reintentar,
    ],
  );

  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

export function useSesion(): Sesion {
  const sesion = useContext(ContextoSesion);
  if (!sesion) throw new Error('useSesion va dentro de ProveedorSesion');
  return sesion;
}
