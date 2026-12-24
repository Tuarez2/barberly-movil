// Editar perfil Premium (Figma 75:831; AUT-05, D-56, D-114, E4B.E, E4D.AF):
// avatar centrado de 112 con insignia de cámara de 40, nota diferenciada por grupo,
// nombre, teléfono y correo bloqueado. Se reutiliza en (barbero)/agenda/perfil/editar (§10.5).
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useRouter, useSegments } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, type Resolver, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { useFreno } from '@/utilidades/freno';
import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { esquemaNombre, limpiarCelular, mostrarCelular, NOMBRE_MAXIMO } from '@/api/contrato';
import { useMetodosAcceso } from '@/api/metodos-acceso';
import { editarPerfil, quitarFotoPerfil, subirFotoPerfil } from '@/api/usuarios';
import { Aviso } from '@/componentes/aviso';
import { useAvisoBreve } from '@/componentes/aviso-breve';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { EnlaceFormulario } from '@/componentes/enlace-formulario';
import { Esqueleto } from '@/componentes/esqueleto';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { AvatarPerfil } from '@/perfil/avatar-perfil';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { esquemaTelefonoEcuador, filtrarNombre } from '@/utilidades/campos-acceso';
import { haptica } from '@/utilidades/haptica';
import { respaldoPerfilDeGrupo, volverORespaldo } from '@/utilidades/navegacion';

// D-116: quien aún no tiene teléfono puede guardar su nombre sin escribirlo; si ya tiene uno, no
// puede dejarlo vacío.
function crearEsquemaPerfil(telefonoOpcional: boolean) {
  return z.object({
    nombre: esquemaNombre,
    telefono: telefonoOpcional
      ? z.union([z.literal(''), esquemaTelefonoEcuador])
      : esquemaTelefonoEcuador,
  });
}

type Entrada = { nombre: string; telefono: string };
type Salida = { nombre: string; telefono: string };
type Campo = 'nombre' | 'telefono';
const CAMPOS: Campo[] = ['nombre', 'telefono'];
const t = textos.editarPerfil;

const TAMANO_AVATAR = 112;
const TAMANO_INSIGNIA = 40;
const BORDE_INSIGNIA = 3;
const TAMANO_ICONO_CAMARA = 18;

export default function EditarPerfil() {
  const { perfil } = useSesion();
  if (!perfil) return <PantallaCarga />;
  return (
    <Formulario
      nombre={perfil.nombre}
      telefono={mostrarCelular(perfil.telefono ?? '')}
      correo={perfil.correo}
      urlFoto={perfil.urlFoto}
    />
  );
}

function Formulario({
  nombre,
  telefono,
  correo,
  urlFoto,
}: {
  nombre: string;
  telefono: string;
  correo: string;
  urlFoto: string | null;
}) {
  const router = useRouter();
  const frenar = useFreno();
  const segmentos: string[] = useSegments();
  const esBarbero = segmentos[0] === '(barbero)';
  const respaldoVolver = respaldoPerfilDeGrupo(segmentos);
  const { colores } = useTema();
  const avisoBreve = useAvisoBreve();
  const clienteConsultas = useQueryClient();
  // D-139: «Cambiar» solo en cuentas de correo y contraseña; si la consulta falla, también, y la
  // pantalla ofrece «Reintentar».
  const metodos = useMetodosAcceso();
  const correoDeGoogle = metodos.data?.google === true;
  const puedeCambiarCorreo = metodos.data
    ? metodos.data.correo && !metodos.data.google
    : metodos.isError;

  const [urlFotoLocal, setUrlFotoLocal] = useState<string | null>(urlFoto);
  const [hojaFotoAbierta, setHojaFotoAbierta] = useState(false);
  const [avisoFoto, setAvisoFoto] = useState<{
    tipo: 'error' | 'informacion';
    texto: string;
  } | null>(null);
  const eligiendoFoto = useRef(false);
  const enviandoRef = useRef(false);

  const {
    control,
    handleSubmit,
    setError,
    formState: { isDirty },
  } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(crearEsquemaPerfil(telefono === '')) as unknown as Resolver<
      Entrada,
      unknown,
      Salida
    >,
    defaultValues: { nombre, telefono },
  });

  const mutacion = useMutation({
    mutationFn: editarPerfil,
    onSuccess: async () => {
      haptica.exito();
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      avisoBreve.mostrar(t.guardado);
    },
    onError: () => {
      haptica.error();
    },
    onSettled: () => {
      enviandoRef.current = false;
    },
  });

  const mutacionSubirFoto = useMutation({
    mutationFn: subirFotoPerfil,
    gcTime: 0,
    onSuccess: async ({ urlFoto: nuevaUrl }) => {
      setUrlFotoLocal(nuevaUrl);
      setAvisoFoto({ tipo: 'informacion', texto: t.fotoActualizada });
      haptica.exito();
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
    onError: (error) => {
      haptica.error();
      setAvisoFoto({ tipo: 'error', texto: mensajeDeError(error) });
    },
  });

  const mutacionQuitarFoto = useMutation({
    mutationFn: quitarFotoPerfil,
    onSuccess: async () => {
      setUrlFotoLocal(null);
      setAvisoFoto({ tipo: 'informacion', texto: t.fotoEliminada });
      haptica.exito();
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
    onError: (error) => {
      haptica.error();
      setAvisoFoto({ tipo: 'error', texto: mensajeDeError(error) });
    },
  });

  const fotoOcupada = mutacionSubirFoto.isPending || mutacionQuitarFoto.isPending;
  const guardando = mutacion.isPending;
  const fotoDeshabilitada = fotoOcupada || guardando;

  const seleccionarFoto = async (origen: 'camara' | 'galeria') => {
    if (fotoDeshabilitada || eligiendoFoto.current) return;
    eligiendoFoto.current = true;
    setAvisoFoto(null);
    const temporales: string[] = [];
    try {
      if (origen === 'camara') {
        const permiso = await ImagePicker.requestCameraPermissionsAsync();
        if (!permiso.granted) {
          haptica.error();
          setAvisoFoto({ tipo: 'error', texto: t.permisoCamaraDenegado });
          return;
        }
      }
      const resultado =
        origen === 'camara'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 1,
              exif: false,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 1,
              exif: false,
            });
      const imagen = resultado.canceled ? undefined : resultado.assets[0];
      if (!imagen) return;
      temporales.push(imagen.uri);
      const { uri } = await comprimirFoto(imagen.uri, temporales);
      await mutacionSubirFoto.mutateAsync(uri);
    } catch (error) {
      if (!mutacionSubirFoto.isError) {
        haptica.error();
        setAvisoFoto({
          tipo: 'error',
          texto: error instanceof ErrorApi ? mensajeDeError(error) : t.errorFoto,
        });
      }
    } finally {
      borrarTemporales(temporales);
      eligiendoFoto.current = false;
    }
  };

  // DATOS_INVALIDOS se marca en sus campos; si no marca ninguno de esta pantalla, o es otro error
  // (sin conexión, sesión...), va en el aviso.
  const porCampo =
    mutacion.error instanceof ErrorApi &&
    mutacion.error.codigo === 'DATOS_INVALIDOS' &&
    Object.keys(erroresPorCampo(mutacion.error)).some((campo) => CAMPOS.includes(campo as Campo));
  const errorGeneral = mutacion.isError && !porCampo ? mensajeDeError(mutacion.error) : null;

  const enviar = () => {
    if (enviandoRef.current || guardando || fotoOcupada || !isDirty) return;
    enviandoRef.current = true;
    void handleSubmit(
      (datos) => {
        // Sin teléfono escrito solo se envía el nombre.
        const entrada = datos.telefono === '' ? { nombre: datos.nombre } : datos;
        mutacion.mutate(entrada, {
          onSuccess: () => {
            volverORespaldo(router, respaldoVolver);
          },
          onError: (error) => {
            for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
              if (CAMPOS.includes(campo as Campo)) {
                setError(campo as Campo, { message: mensaje });
              }
            }
          },
        });
      },
      () => {
        enviandoRef.current = false;
      },
    )();
  };

  return (
    <PantallaFormulario titulo={t.tituloPantalla} respaldoVolver={respaldoVolver}>
      {/* Foto de perfil privada (AUT-05, D-56, D-114): avatar 112 + insignia de cámara 40 */}
      <View style={estilos.bloqueFoto} testID="seccion-foto-perfil">
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={t.cambiarFoto}
          accessibilityState={{ disabled: fotoDeshabilitada, busy: fotoOcupada }}
          disabled={fotoDeshabilitada}
          onPress={() => {
            haptica.toque();
            setHojaFotoAbierta(true);
          }}
          style={({ pressed }) => [
            estilos.botonAvatar,
            pressed && !fotoDeshabilitada && estilos.presionado,
          ]}
          testID="boton-cambiar-foto-perfil"
        >
          <AvatarPerfil
            nombre={nombre}
            urlFoto={urlFotoLocal}
            tamano={TAMANO_AVATAR}
            decorativo
            testID="avatar-editar"
          />
          <View
            style={[
              estilos.insigniaCamara,
              {
                backgroundColor: colores.colorTinta,
                borderColor: colores.colorFondo,
              },
            ]}
            testID="insignia-camara-editar"
          >
            <Icono nombre="camara" color={colores.colorFondo} tamano={TAMANO_ICONO_CAMARA} />
          </View>
        </Pressable>

        <View style={estilos.pieFoto}>
          {fotoOcupada ? (
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={mutacionSubirFoto.isPending ? t.subiendoFoto : t.quitandoFoto}
              style={estilos.cargandoFoto}
              testID="progreso-foto-perfil"
            >
              <Esqueleto
                ancho={espacios.espacio4}
                alto={espacios.espacio4}
                radio={radios.radioTotal}
              />
              <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                {mutacionSubirFoto.isPending ? t.subiendoFoto : t.quitandoFoto}
              </Text>
            </View>
          ) : (
            <Text
              style={[
                tipografia.textoChico,
                estilos.notaFoto,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {t.soloTuVesFoto}
            </Text>
          )}
        </View>

        {avisoFoto ? (
          <View style={estilos.avisoFoto}>
            <Aviso tipo={avisoFoto.tipo} mensaje={avisoFoto.texto} testID="aviso-foto-perfil" />
          </View>
        ) : null}
      </View>

      <HojaInferior
        visible={hojaFotoAbierta}
        alCerrar={() => setHojaFotoAbierta(false)}
        etiquetaCerrar={textos.volver}
        testID="hoja-foto-perfil"
      >
        <TituloDestacado
          tramos={[t.hojaFotoTitulo[0], { texto: t.hojaFotoTitulo[1] }]}
          estilo={tipografia.tituloHoja}
        />
        <Boton
          etiqueta={t.elegirGaleria}
          tipo="secundario"
          deshabilitado={fotoDeshabilitada}
          alPresionar={() => {
            setHojaFotoAbierta(false);
            void seleccionarFoto('galeria');
          }}
          testID="boton-elegir-foto-perfil"
        />
        <Boton
          etiqueta={t.tomarFoto}
          tipo="secundario"
          deshabilitado={fotoDeshabilitada}
          alPresionar={() => {
            setHojaFotoAbierta(false);
            void seleccionarFoto('camara');
          }}
          testID="boton-tomar-foto-perfil"
        />
        {urlFotoLocal ? (
          <Boton
            etiqueta={t.quitarFoto}
            tipo="peligro"
            deshabilitado={fotoDeshabilitada}
            cargando={mutacionQuitarFoto.isPending}
            etiquetaEnCurso={textos.enCurso.quitando}
            alPresionar={() => {
              if (fotoDeshabilitada) return;
              setHojaFotoAbierta(false);
              setAvisoFoto(null);
              mutacionQuitarFoto.mutate();
            }}
            testID="boton-quitar-foto-perfil"
          />
        ) : null}
      </HojaInferior>

      {errorGeneral ? <Aviso mensaje={errorGeneral} testID="aviso-editar-perfil" /> : null}

      <Controller
        control={control}
        name="nombre"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.nombre}
            icono="usuario"
            autoCapitalize="words"
            autoComplete="name"
            editable={!guardando}
            maxLength={NOMBRE_MAXIMO}
            textContentType="name"
            value={field.value}
            onChangeText={(texto) => field.onChange(filtrarNombre(texto))}
            onBlur={field.onBlur}
            onSubmitEditing={enviar}
            ayuda={esBarbero ? t.notaBarbero : undefined}
            error={fieldState.error?.message}
            testID="campo-nombre"
          />
        )}
      />

      <Controller
        control={control}
        name="telefono"
        render={({ field, fieldState }) => (
          <CampoTexto
            etiqueta={t.telefono}
            icono="telefono"
            autoComplete="tel"
            editable={!guardando}
            keyboardType="number-pad"
            textContentType="telephoneNumber"
            value={field.value}
            onChangeText={(texto) => field.onChange(limpiarCelular(texto))}
            onBlur={field.onBlur}
            onSubmitEditing={enviar}
            ayuda={!esBarbero ? t.notaCliente : undefined}
            error={fieldState.error?.message}
            testID="campo-telefono"
          />
        )}
      />

      <View style={estilos.grupoCorreo}>
        <CampoTexto
          etiqueta={t.correo}
          icono="correo"
          value={correo}
          bloqueado
          editable={false}
          ayuda={correoDeGoogle ? t.correoDeGoogle : undefined}
          accessibilityHint={correoDeGoogle ? t.correoDeGoogle : undefined}
          testID="campo-correo"
        />
        {puedeCambiarCorreo ? (
          <EnlaceFormulario
            etiqueta={t.cambiarCorreo}
            alPresionar={() =>
              frenar(() =>
                router.push(
                  esBarbero
                    ? '/(barbero)/agenda/perfil/cambiar-correo'
                    : '/(cliente)/perfil/cambiar-correo',
                ),
              )
            }
            testID="boton-cambiar-correo"
          />
        ) : null}
      </View>

      <Boton
        etiqueta={t.guardar}
        deshabilitado={!isDirty || fotoOcupada}
        cargando={guardando}
        etiquetaEnCurso={textos.enCurso.guardando}
        alPresionar={enviar}
        testID="boton-guardar-perfil"
      />
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  bloqueFoto: {
    alignItems: 'center',
    gap: espacios.espacio3,
  },
  botonAvatar: {
    height: TAMANO_AVATAR,
    position: 'relative',
    width: TAMANO_AVATAR,
  },
  presionado: { opacity: 0.78 },
  grupoCorreo: { gap: espacios.espacio2 },
  insigniaCamara: {
    alignItems: 'center',
    borderRadius: TAMANO_INSIGNIA / 2,
    borderWidth: BORDE_INSIGNIA,
    bottom: 0,
    height: TAMANO_INSIGNIA,
    justifyContent: 'center',
    position: 'absolute',
    right: 0,
    width: TAMANO_INSIGNIA,
  },
  pieFoto: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: tipografia.textoChico.lineHeight,
    width: '100%',
  },
  notaFoto: { textAlign: 'center' },
  cargandoFoto: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
  },
  avisoFoto: { width: '100%' },
});
