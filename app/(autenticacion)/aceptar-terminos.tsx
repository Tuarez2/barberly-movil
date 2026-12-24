// Aceptar terminos vigentes (D-53, RN-CTA-A): cuando cambia VERSION_TERMINOS_VIGENTE o la API
// responde TERMINOS_PENDIENTES (403) para un usuario con perfil completo.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { VERSION_TERMINOS_VIGENTE } from '@/api/contrato';
import { aceptarTerminos } from '@/api/usuarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CasillaTerminos } from '@/componentes/casilla-terminos';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.terminos;

export default function AceptarTerminos() {
  const router = useRouter();
  const { colores } = useTema();
  const { estado, perfil, salir } = useSesion();
  const clienteConsultas = useQueryClient();
  const [marcado, setMarcado] = useState(false);
  const [errorCasilla, setErrorCasilla] = useState<string | undefined>();

  const version = perfil?.versionTerminosVigente ?? VERSION_TERMINOS_VIGENTE;

  const mutacion = useMutation({
    mutationFn: () => aceptarTerminos(version),
    onSuccess: async () => {
      haptica.exito();
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      router.replace('/');
    },
    onError: () => {
      haptica.error();
    },
  });

  if (estado === 'sin-sesion') return <Redirect href="/bienvenida" />;
  if (!perfil) return <PantallaCarga />;
  if (perfil.terminosVigentes) return <Redirect href="/" />;

  const enviar = () => {
    if (!marcado) {
      setErrorCasilla(t.obligatorio);
      return;
    }
    setErrorCasilla(undefined);
    mutacion.mutate();
  };

  return (
    <PantallaFormulario titulo={t.tituloPremium} subtitulo={t.subtituloPantalla} ocultarVolver>
      {mutacion.isError ? (
        <Aviso mensaje={mensajeDeError(mutacion.error)} testID="aviso-aceptar-terminos" />
      ) : null}
      <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
        {t.versionVigente(version)}
      </Text>
      <CasillaTerminos
        marcado={marcado}
        alCambiar={(valor) => {
          setMarcado(valor);
          if (valor) setErrorCasilla(undefined);
        }}
        error={errorCasilla}
        deshabilitado={mutacion.isPending}
      />
      <Boton
        etiqueta={t.aceptar}
        cargando={mutacion.isPending}
        etiquetaEnCurso={textos.enCurso.guardando}
        alPresionar={enviar}
        testID="boton-aceptar-terminos"
      />
      <Boton
        etiqueta={textos.completarPerfil.salir}
        tipo="texto"
        alPresionar={() => void salir()}
        testID="boton-salir-terminos"
      />
    </PantallaFormulario>
  );
}
