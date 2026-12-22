// AUT-09, D-114: el modo de la pantalla pertenece al grupo de navegación. La elección
// activa se guarda en el teléfono y se valida con el perfil actualizado.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PerfilUsuario } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Icono } from '@/componentes/icono';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import type { NavegadorConReset } from '@/reserva/navegacion-reserva';
import { ELECCION_CLIENTE, membresiasElegibles, resolverActiva } from '@/sesion/barberia-activa';
import { abrirInicioDelRol } from '@/sesion/navegacion-rol';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { esPropietario } from '@/sesion/rol';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo, volverORespaldo } from '@/utilidades/navegacion';

const t = textos.cambiarRol;

export default function CambiarRol() {
  const { perfil, activa, elegirActiva } = useSesion();
  const clienteConsultas = useQueryClient();
  const router = useRouter();
  const navegacion = useNavigation() as unknown as NavegadorConReset | undefined;
  const segmentos = useSegments();
  const desdeBarbero = segmentos[0] === '(barbero)';
  const respaldo = respaldoPerfilDeGrupo(segmentos);
  const { colores } = useTema();
  const enviando = useRef(false);

  useEffect(() => {
    void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
  }, [clienteConsultas]);

  const eleccion = useMutation({
    mutationFn: elegirActiva,
    onSuccess: (_resultado, membresiaId) => {
      haptica.exito();
      const reciente = clienteConsultas.getQueryData<PerfilUsuario>(CLAVE_PERFIL) ?? perfil;
      if (!reciente) return;
      const resuelta = resolverActiva(reciente, membresiaId ?? ELECCION_CLIENTE);
      abrirInicioDelRol(resuelta, desdeBarbero, navegacion, router);
    },
    onError: () => haptica.error(),
    onSettled: () => {
      enviando.current = false;
    },
  });

  if (!perfil || activa === undefined) return <PantallaCarga />;

  const membresias = membresiasElegibles(perfil);
  const idActiva = activa?.id ?? null;
  const clienteSeleccionado = idActiva === null;
  const elegir = (membresiaId: string | null) => {
    if (enviando.current) return;
    if (membresiaId === idActiva) {
      if (Boolean(activa) === desdeBarbero) volverORespaldo(router, respaldo);
      else abrirInicioDelRol(activa, desdeBarbero, navegacion, router);
      return;
    }
    enviando.current = true;
    eleccion.mutate(membresiaId);
  };

  const estiloTitulo = [tipografia.tituloSeccion, { color: colores.colorTinta }];

  return (
    <PantallaFormulario
      encabezado="premium"
      titulo={t.titulo}
      subtitulo={t.subtitulo}
      respaldoVolver={respaldo}
    >
      {esPropietario(perfil) ? (
        <Aviso tipo="informacion" mensaje={textos.avisoPanel} testID="aviso-panel" />
      ) : null}
      {eleccion.isError ? (
        <Aviso mensaje={mensajeDeError(eleccion.error)} testID="aviso-cambiar-rol" />
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={t.grupo} style={estilos.grupo}>
        {membresias.length > 0 ? (
          <View style={estilos.seccion}>
            <Text accessibilityRole="header" style={estiloTitulo}>
              {t.trabajar}
            </Text>
            {membresias.map(({ id, barberia }) => (
              <OpcionTarjeta
                key={id}
                titulo={barberia.nombre}
                inicial={barberia.nombre.trim().charAt(0).toLocaleUpperCase('es')}
                detalle={t.comoBarbero}
                estiloVisual="barbero"
                seleccionada={id === idActiva}
                deshabilitada={eleccion.isPending}
                alPresionar={() => elegir(id)}
                testID={`opcion-rol-${id}`}
              />
            ))}
          </View>
        ) : null}
        <View style={estilos.seccion}>
          <Text accessibilityRole="header" style={estiloTitulo}>
            {t.reservar}
          </Text>
          <OpcionTarjeta
            titulo={t.cliente}
            avatar={
              <View
                style={[
                  estilos.avatar,
                  {
                    backgroundColor: clienteSeleccionado
                      ? colores.colorPrimario
                      : colores.colorFondo,
                  },
                ]}
              >
                <Icono
                  nombre="usuario"
                  color={clienteSeleccionado ? colores.colorSobrePrimario : colores.colorTinta}
                />
              </View>
            }
            detalle={t.clienteDescripcion}
            estiloVisual="barbero"
            seleccionada={clienteSeleccionado}
            deshabilitada={eleccion.isPending}
            alPresionar={() => elegir(null)}
            testID="opcion-rol-cliente"
          />
        </View>
      </View>
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espacios.espacio5 },
  seccion: { gap: espacios.espacio3 },
  avatar: { alignItems: 'center', flex: 1, justifyContent: 'center' },
});
