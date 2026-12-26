// Estado de la sesion de la app (AUT-02 a AUT-04, AUT-08, AUT-09, HU-AUT-02, D-73).
import { useIsRestoring, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { almacenSesion } from '@/api/almacen-sesion';
import { cerrarSesion, consultarPerfil } from '@/api/autenticacion';
import { olvidarSimulacionRecordada } from '@/asesor/bandera-simulacion';
import { descartarFlujoAsesor } from '@/asesor/flujo-asesor';
import { reiniciarFiltros } from '@/explorar/filtros';
import { limpiarDestinoPendiente } from './destino-pendiente';
import { debeElegirUso } from './perfil-requerido';
import { CLAVE_PERFIL } from '@/api/claves-sesion';
import {
  ErrorApi,
  escucharBarberiaNoEncontrada,
  escucharSesionInvalida,
  escucharTerminosPendientes,
  renovarSesion,
} from '@/api/cliente';
import {
  fijarRenovacionPendiente,
  marcarEnLinea,
  registrarAntesDeReconectar,
  reportarSinConexion,
  useEnLinea,
} from '@/api/conexion';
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
  // D-115: «Explorar sin cuenta». Solo en memoria: no se guarda y al reabrir la app vuelve la
  // Bienvenida. Es verdadero solo sin sesión; entrar, salir o invalidarse la sesión lo limpian.
  invitado: boolean;
  entrarComoInvitado: () => void;
  // D-116: al llegar a la Bienvenida termina el modo invitado (cuando (cliente) ya no está montado).
  terminarInvitado: () => void;
  // AUT-09: undefined mientras carga; null = rol cliente; si no, la membresía BARBERO elegida.
  activa: MembresiaActiva | undefined;
  // D-44, ADM-12: verdadero solo si la membresía BARBERO activa puede editar su horario.
  puedeEditarHorario: boolean;
  // D-53: verdadero mientras el primer registro en este teléfono no elige en "¿Cómo usarás
  // Barlis?" y la cuenta no tiene membresías; Inicio la retoma al reabrir la app.
  eleccionUsoPendiente: boolean;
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

// D-140: lo que se espera al servidor al cerrar sesión.
export const ESPERA_MAXIMA_CERRAR_MS = 5_000;

// La petición ya enviada puede terminar por detrás: al ser de la sesión que se está cerrando, su
// respuesta tardía no borra ni cambia nada.
async function avisarCierre(tokenRenovacion: string): Promise<void> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<void>((resolver) => {
    temporizador = setTimeout(resolver, ESPERA_MAXIMA_CERRAR_MS);
  });
  try {
    await Promise.race([cerrarSesion(tokenRenovacion).catch(() => undefined), limite]);
  } finally {
    clearTimeout(temporizador);
  }
}

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const clienteConsultas = useQueryClient();
  const estaRestaurando = useIsRestoring();
  const enLinea = useEnLinea();
  const [estado, setEstado] = useState<EstadoSesion>('cargando');
  const [intento, setIntento] = useState(0);
  const [invitadoActivo, setInvitadoActivo] = useState(false);
  // Elección guardada en expo-secure-store; undefined mientras se lee.
  const [guardada, setGuardada] = useState<string | null | undefined>(undefined);
  // D-73: verdadero si se arrancó sin red con el perfil guardado y falta renovar el token.
  const renovacionPendienteRef = useRef(false);
  // D-153 (T10.351): evita recargas repetidas si varias consultas devuelven 404 al perder membresia.
  const recuperandoBarberiaRef = useRef<Set<string>>(new Set());

  // HU-AUT-02, D-73: con una sesion vigente, al reabrir la app sigue dentro. Si renovarSesion no
  // pudo saberlo (red, tiempo agotado, 429 o 500; D-140) pero hay token y perfil guardado de ese
  // usuario, entra en modo sin conexión con ese perfil y su membresía guardada; sin perfil, ofrece
  // reintentar. La sesión solo termina si la API la rechaza.
  useEffect(() => {
    if (estaRestaurando) return;
    let activo = true;
    (async () => {
      try {
        const hayToken = Boolean(await almacenSesion.tokenRenovacion());
        // AUT-09: sin sesion, una eleccion que quedo guardada no es de nadie.
        if (!hayToken) {
          await almacenSesion.olvidarMembresiaActiva().catch(() => undefined);
          if (activo) setEstado('sin-sesion');
          return;
        }
        const renovada = await renovarSesion();
        if (!activo) return;
        if (renovada) {
          renovacionPendienteRef.current = false;
          fijarRenovacionPendiente(false);
          marcarEnLinea();
          setEstado('con-sesion');
        } else {
          setEstado('sin-sesion');
        }
      } catch (error) {
        if (!activo) return;
        if (error instanceof ErrorApi) {
          reportarSinConexion();
          const usuarioGuardado = await almacenSesion.usuarioId().catch(() => null);
          const perfilGuardado = clienteConsultas.getQueryData<PerfilUsuario>(CLAVE_PERFIL);
          if (usuarioGuardado && perfilGuardado && perfilGuardado.id === usuarioGuardado) {
            renovacionPendienteRef.current = true;
            fijarRenovacionPendiente(true);
            setEstado('con-sesion');
            return;
          }
          setEstado('sin-conexion');
          return;
        }
        setEstado('sin-sesion');
      }
    })();
    return () => {
      activo = false;
    };
  }, [intento, estaRestaurando, clienteConsultas]);

  // D-73: al volver la red, renueva la sesión ANTES de pasar onlineManager a true y refrescar
  // consultas, para no lanzar peticiones con un token vencido. Si la sesión ya no es válida,
  // renovarSesion dispara alSesionInvalida (borra caché, archivo y vuelve a sin-sesion).
  useEffect(() => {
    registrarAntesDeReconectar(async () => {
      const hayToken = Boolean(await almacenSesion.tokenRenovacion().catch(() => null));
      if (!hayToken) {
        return { continuar: true, refrescar: false };
      }
      if (!renovacionPendienteRef.current && almacenSesion.tokenAcceso()) {
        return { continuar: true, refrescar: true };
      }
      try {
        const renovada = await renovarSesion();
        if (renovada) {
          renovacionPendienteRef.current = false;
          fijarRenovacionPendiente(false);
          setEstado('con-sesion');
          return { continuar: true, refrescar: true };
        }
        // Sesión inválida: renovarSesion ya limpió tokens y disparó alSesionInvalida.
        renovacionPendienteRef.current = false;
        fijarRenovacionPendiente(false);
        return { continuar: true, refrescar: false };
      } catch {
        // No se pudo renovar: sigue sin conexión y lo intenta en la siguiente comprobación.
        return { continuar: false, refrescar: false };
      }
    });
    return () => {
      registrarAntesDeReconectar(undefined);
    };
  }, []);

  // D-02: si la renovacion falla en cualquier momento, se vuelve a pedir el inicio de sesion.
  // D-53: ante TERMINOS_PENDIENTES (403), marca terminosVigentes=false e invalida el perfil para
  // que las guardias lleven a /aceptar-terminos sin mostrar el error ni cerrar sesion.
  useEffect(() => {
    escucharSesionInvalida(() => {
      const idActual = obtenerUsuarioCache();
      renovacionPendienteRef.current = false;
      fijarRenovacionPendiente(false);
      fijarUsuarioCache(null);
      clienteConsultas.clear();
      // D-103: lo que el asesor guarda en memoria (foto, simulaciones) se va con la sesión.
      descartarFlujoAsesor();
      olvidarSimulacionRecordada();
      // D-118, RN-BUS-A: la ubicación en memoria también.
      reiniciarFiltros();
      void borrarCacheUsuario(idActual);
      setGuardada(undefined);
      // D-115: una sesión vencida lleva a la Bienvenida, nunca al modo invitado.
      setInvitadoActivo(false);
      setEstado('sin-sesion');
    });
    escucharTerminosPendientes(() => {
      clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (anterior) =>
        anterior ? { ...anterior, terminosVigentes: false } : anterior,
      );
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    });
    escucharBarberiaNoEncontrada((barberiaId) => {
      const perfilActual = clienteConsultas.getQueryData<PerfilUsuario>(CLAVE_PERFIL);
      const teniaMembresia = perfilActual?.membresias.some(
        (m) => m.barberia.id.toLowerCase() === barberiaId,
      );
      if (!teniaMembresia || recuperandoBarberiaRef.current.has(barberiaId)) return;
      recuperandoBarberiaRef.current.add(barberiaId);
      void clienteConsultas
        .fetchQuery({
          queryKey: CLAVE_PERFIL,
          queryFn: consultarPerfil,
          staleTime: 0,
        })
        .then((actualizado) => {
          const sigueActiva = actualizado.membresias.some(
            (m) => m.barberia.id.toLowerCase() === barberiaId,
          );
          if (!sigueActiva) {
            clienteConsultas.removeQueries({
              predicate: (consulta) =>
                Array.isArray(consulta.queryKey) && consulta.queryKey.includes(barberiaId),
            });
            const algunaBarbero = actualizado.membresias.some((m) => m.barberoId !== null);
            if (!algunaBarbero) {
              void almacenSesion.olvidarMembresiaActiva().catch(() => undefined);
              setGuardada(null);
            }
          }
        })
        .catch(() => undefined)
        .finally(() => {
          recuperandoBarberiaRef.current.delete(barberiaId);
        });
    });
    return () => {
      escucharSesionInvalida(undefined);
      escucharTerminosPendientes(undefined);
      escucharBarberiaNoEncontrada(undefined);
    };
  }, [clienteConsultas]);

  // NOT-03: con la sesión abierta y con conexión (tras renovar) registra el token push.
  useEffect(() => {
    if (estado === 'con-sesion' && enLinea && !renovacionPendienteRef.current) {
      void registrarDispositivo();
    }
  }, [estado, enLinea]);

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

  // D-53, D-116: con el perfil se lee si este usuario ya vio «¿Cómo usarás Barlis?». La marca se
  // guarda en el teléfono al elegir, así que sigue pendiente aunque se cierre la app.
  const [usoVisto, setUsoVisto] = useState<{ usuarioId: string; visto: boolean } | undefined>(
    undefined,
  );
  useEffect(() => {
    if (!usuarioId) return;
    let activo = true;
    almacenSesion
      .bienvenidaUsoVista(usuarioId)
      .catch(() => false)
      .then((visto) => {
        // Si mientras tanto terminó la elección de este usuario, gana ese valor.
        if (activo) {
          setUsoVisto((actual) =>
            actual?.usuarioId === usuarioId ? actual : { usuarioId, visto },
          );
        }
      });
    return () => {
      activo = false;
    };
  }, [usuarioId]);
  const usoLeido = usoVisto?.usuarioId === usuarioId ? usoVisto?.visto : undefined;
  // Sin membresías ni teléfono (cuenta nueva) y sin haberla visto; las cuentas antiguas con
  // teléfono y quien tiene una membresía (aceptó una invitación) no ven nada que elegir.
  const eleccionUsoPendiente =
    perfil !== undefined && usoLeido !== undefined && debeElegirUso(perfil, usoLeido);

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

  const terminarEleccionUso = useCallback(async (id: string) => {
    await almacenSesion.marcarBienvenidaUsoVista(id);
    setUsoVisto({ usuarioId: id, visto: true });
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
      // D-116: quien entra desde «Explorar sin cuenta» (sin usuario anterior) solo trae datos públicos
      // en la caché. Se marcan vencidos y se piden de nuevo con la sesión, sin vaciarla: la barbería
      // que está viendo no vuelve al esqueleto ni parpadea.
      const desdeInvitado = anterior === null;
      if (anterior !== datos.usuario.id) {
        if (!desdeInvitado) clienteConsultas.clear();
        descartarFlujoAsesor();
        olvidarSimulacionRecordada();
        // La ubicación de otra cuenta no pasa a esta (el invitado que se registra conserva la suya).
        if (!desdeInvitado) reiniciarFiltros();
      }
      // AUT-09: la eleccion guardada puede ser de otra cuenta; esta empieza por la automatica.
      await almacenSesion.olvidarMembresiaActiva().catch(() => undefined);
      setGuardada(undefined);
      await almacenSesion.guardar(datos);
      fijarUsuarioCache(datos.usuario.id);
      renovacionPendienteRef.current = false;
      fijarRenovacionPendiente(false);
      marcarEnLinea();
      if (desdeInvitado) {
        void clienteConsultas.invalidateQueries({
          predicate: (consulta) => consulta.queryKey[0] !== CLAVE_PERFIL[0],
        });
      }
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      setInvitadoActivo(false);
      setEstado('con-sesion');
    },
    [clienteConsultas],
  );

  // AUT-03: revoca esta sesion en el servidor; si no hay conexion, igual se borra en el telefono.
  // NOT-03: antes borra el token push (espera un registro en curso, maximo 3 s); si falla, igual.
  // D-140: al aviso de cierre tampoco se le espera más de ESPERA_MAXIMA_CERRAR_MS.
  const salir = useCallback(async () => {
    const idActual = obtenerUsuarioCache() ?? (await almacenSesion.usuarioId().catch(() => null));
    await olvidarDispositivo();
    const tokenRenovacion = await almacenSesion.tokenRenovacion();
    if (tokenRenovacion) await avisarCierre(tokenRenovacion);
    fijarUsuarioCache(null);
    limpiarDestinoPendiente();
    renovacionPendienteRef.current = false;
    fijarRenovacionPendiente(false);
    await almacenSesion.limpiar();
    clienteConsultas.clear();
    // D-103: al cerrar sesión se descartan la foto y las simulaciones del asesor (RN-27).
    descartarFlujoAsesor();
    olvidarSimulacionRecordada();
    // D-118, RN-BUS-A: y los filtros de Explorar con la ubicación que guardan en memoria.
    reiniciarFiltros();
    await borrarCacheUsuario(idActual);
    setGuardada(undefined);
    // D-115: cerrar sesión lleva siempre a la Bienvenida, nunca al modo invitado.
    setInvitadoActivo(false);
    setEstado('sin-sesion');
  }, [clienteConsultas]);

  // D-115: solo se puede explorar sin cuenta cuando no hay sesión; no toca almacenamiento ni red.
  const entrarComoInvitado = useCallback(() => {
    setInvitadoActivo(true);
  }, []);

  const terminarInvitado = useCallback(() => {
    setInvitadoActivo(false);
  }, []);

  const reintentar = useCallback(() => {
    setEstado('cargando');
    setIntento((valor) => valor + 1);
  }, []);

  const valor = useMemo<Sesion>(
    () => ({
      estado,
      perfil,
      errorPerfil: consultaPerfil.error,
      invitado: invitadoActivo && estado === 'sin-sesion',
      entrarComoInvitado,
      terminarInvitado,
      activa,
      puedeEditarHorario,
      eleccionUsoPendiente,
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
      invitadoActivo,
      entrarComoInvitado,
      terminarInvitado,
      activa,
      puedeEditarHorario,
      eleccionUsoPendiente,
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
