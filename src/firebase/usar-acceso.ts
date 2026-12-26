// Termina un acceso con Firebase (D-40): con sesión entra y va al inicio (que lleva al rol o a
// Completa tu perfil); con el correo sin verificar, a Verifica tu correo.
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { useAvisoBreve } from '@/componentes/aviso-breve';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { esCodigo } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';

import { CODIGOS_ACCESO, type ResultadoAcceso } from './acceso';

interface OpcionesAcceso {
  // En Verifica tu correo, un nuevo CORREO_NO_VERIFICADO se queda en la pantalla.
  alFaltarVerificacion?: (correo: string) => void;
  // D-116: desde la hoja del invitado, la pantalla en que está (la barbería) decide a dónde seguir;
  // con false no se navega a «/» tras entrar.
  irAlInicio?: boolean;
}

export function useAcceso<Variables = void>(
  accion: (variables: Variables) => Promise<ResultadoAcceso>,
  opciones: OpcionesAcceso = {},
) {
  const router = useRouter();
  const { entrar } = useSesion();
  const avisoBreve = useAvisoBreve();
  return useMutation({
    mutationFn: accion,
    onSuccess: async (resultado) => {
      if (resultado.tipo === 'verificar-correo') {
        if (opciones.alFaltarVerificacion) {
          opciones.alFaltarVerificacion(resultado.correo);
          return;
        }
        router.push({
          pathname: '/verificar-correo',
          params: {
            correo: resultado.correo,
            ...(resultado.envio ? { envio: resultado.envio } : {}),
            ...(resultado.ultimoEnvioEn ? { ultimoEnvioEn: String(resultado.ultimoEnvioEn) } : {}),
          },
        });
        return;
      }
      haptica.exito();
      await entrar(resultado.datos);
      // D-139: el correo nuevo ya era de otra cuenta; se entra con el anterior.
      if (resultado.datos.correoOcupado) avisoBreve.mostrar(textos.cambiarCorreo.ocupado);
      if (opciones.irAlInicio !== false) router.replace('/');
    },
    onError: (error) => {
      // Cancelar en la ventana de Google no es un error de la persona.
      if (!esCodigo(error, CODIGOS_ACCESO.googleCancelado)) haptica.error();
    },
  });
}
