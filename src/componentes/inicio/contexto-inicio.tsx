// Coordinación del arranque animado ("El corte") entre el layout raíz, Inicio y las pantallas
// destino (Bienvenida / Explorar / otras). Fuera de ProveedorInicio (p. ej. en pruebas aisladas)
// todo se comporta como ya terminado para no afectar ningún test existente.
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';

export type DestinoInicio = 'pendiente' | 'bienvenida' | 'explorar' | 'otro';

export interface MarcoVentana {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

interface ValorContextoInicio {
  // True mientras el overlay de "El corte" siga montado (cubre la pantalla en arranque en frío).
  splashActivo: boolean;
  // True cuando las fuentes del layout raíz ya cargaron (requisito para medir el logo destino).
  fuentesListas: boolean;
  // True cuando fuentes, tema y sesión/ruta inicial ya están resueltos.
  appLista: boolean;
  // Destino resuelto para elegir si el wordmark aterriza en Bienvenida o se desvanece en Explorar.
  destino: DestinoInicio;
  // Señal para que Bienvenida y Explorar disparen su entrada escalonada (60 ms) en fase 5.
  contenidoListoParaEntrar: boolean;
  // True mientras el wordmark animado vuela hacia <LogoBarberly /> para evitar verlo duplicado.
  ocultarLogoDestino: boolean;
  // Coordenadas en ventana medidas de <LogoBarberly /> en Bienvenida (solo tras cargar fuentes).
  marcoLogoDestino: MarcoVentana | null;
  reportarSesionResuelta: (destino: Exclude<DestinoInicio, 'pendiente'>) => void;
  registrarMarcoLogo: (marco: MarcoVentana) => void;
  iniciarFaseTransicion: () => void;
  finalizarSplash: () => void;
}

const CONTEXTO_POR_DEFECTO: ValorContextoInicio = {
  splashActivo: false,
  fuentesListas: true,
  appLista: true,
  destino: 'otro',
  contenidoListoParaEntrar: true,
  ocultarLogoDestino: false,
  marcoLogoDestino: null,
  reportarSesionResuelta: () => undefined,
  registrarMarcoLogo: () => undefined,
  iniciarFaseTransicion: () => undefined,
  finalizarSplash: () => undefined,
};

const ContextoInicio = createContext<ValorContextoInicio>(CONTEXTO_POR_DEFECTO);

interface PropiedadesProveedorInicio {
  fuentesListas: boolean;
  temaListo: boolean;
  children: ReactNode;
}

export function ProveedorInicio({
  fuentesListas,
  temaListo,
  children,
}: PropiedadesProveedorInicio) {
  const [splashActivo, setSplashActivo] = useState(true);
  const [destino, setDestino] = useState<DestinoInicio>('pendiente');
  const [contenidoListoParaEntrar, setContenidoListoParaEntrar] = useState(false);
  const [marcoLogoDestino, setMarcoLogoDestino] = useState<MarcoVentana | null>(null);

  const reportarSesionResuelta = useCallback(
    (nuevoDestino: Exclude<DestinoInicio, 'pendiente'>) => {
      setDestino((actual) => (actual === 'pendiente' ? nuevoDestino : actual));
    },
    [],
  );

  const registrarMarcoLogo = useCallback((marco: MarcoVentana) => {
    setMarcoLogoDestino((actual) => {
      if (
        actual &&
        Math.abs(actual.x - marco.x) < 0.5 &&
        Math.abs(actual.y - marco.y) < 0.5 &&
        Math.abs(actual.ancho - marco.ancho) < 0.5 &&
        Math.abs(actual.alto - marco.alto) < 0.5
      ) {
        return actual;
      }
      return marco;
    });
  }, []);

  const iniciarFaseTransicion = useCallback(() => {
    setContenidoListoParaEntrar(true);
  }, []);

  const finalizarSplash = useCallback(() => {
    setContenidoListoParaEntrar(true);
    setSplashActivo(false);
  }, []);

  const appLista = fuentesListas && temaListo && destino !== 'pendiente';
  const ocultarLogoDestino = splashActivo && destino === 'bienvenida';

  const valor = useMemo<ValorContextoInicio>(
    () => ({
      splashActivo,
      fuentesListas,
      appLista,
      destino,
      contenidoListoParaEntrar,
      ocultarLogoDestino,
      marcoLogoDestino,
      reportarSesionResuelta,
      registrarMarcoLogo,
      iniciarFaseTransicion,
      finalizarSplash,
    }),
    [
      splashActivo,
      fuentesListas,
      appLista,
      destino,
      contenidoListoParaEntrar,
      ocultarLogoDestino,
      marcoLogoDestino,
      reportarSesionResuelta,
      registrarMarcoLogo,
      iniciarFaseTransicion,
      finalizarSplash,
    ],
  );

  return <ContextoInicio.Provider value={valor}>{children}</ContextoInicio.Provider>;
}

export function useInicio(): ValorContextoInicio {
  return useContext(ContextoInicio);
}
