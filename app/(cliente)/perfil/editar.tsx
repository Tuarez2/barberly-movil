// Editar perfil (Figma 75:831; AUT-05, D-56, E4B.E): foto de perfil privada, nombre y teléfono;
// el correo queda bloqueado. Se reutiliza en (barbero)/agenda/perfil/editar (§10.5).
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { borrarTemporales, comprimirFoto } from '@/api/asesor';
import { ErrorApi } from '@/api/cliente';
import { esquemaNombre, NOMBRE_MAXIMO } from '@/api/contrato';
import { editarPerfil, quitarFotoPerfil, subirFotoPerfil } from '@/api/usuarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { Esqueleto } from '@/componentes/esqueleto';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { PantallaFormulario } from '@/componentes/pantalla-formulario';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { AvatarPerfil } from '@/perfil/avatar-perfil';
import { CLAVE_PERFIL, useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { erroresPorCampo, mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import {
  digitosTelefonoEcuador,
  esquemaTelefonoEcuador,
  filtrarNombre,
  filtrarTelefonoEcuador,
} from '@/utilidades/campos-acceso';
import { haptica } from '@/utilidades/haptica';

const esquemaFormularioPerfil = z.object({
  nombre: esquemaNombre,
  telefono: esquemaTelefonoEcuador,
});

type Entrada = z.input<typeof esquemaFormularioPerfil>;
type Salida = z.output<typeof esquemaFormularioPerfil>;
type Campo = 'nombre' | 'telefono';
const CAMPOS: Campo[] = ['nombre', 'telefono'];
const t = textos.editarPerfil;

export default function EditarPerfil() {
  const { perfil } = useSesion();
  if (!perfil) return <PantallaCarga />;
  return (
    <Formulario
      nombre={perfil.nombre}
      telefono={digitosTelefonoEcuador(perfil.telefono)}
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
  const { colores } = useTema();
  const clienteConsultas = useQueryClient();
  const [urlFotoLocal, setUrlFotoLocal] = useState<string | null>(urlFoto);
  const [hojaFotoAbierta, setHojaFotoAbierta] = useState(false);
  const [avisoFoto, setAvisoFoto] = useState<{
    tipo: 'error' | 'informacion';
    texto: string;
  } | null>(null);
  const eligiendoFoto = useRef(false);

  const {
    control,
    handleSubmit,
    setError,
    formState: { isDirty },
  } = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(esquemaFormularioPerfil),
    defaultValues: { nombre, telefono },
  });

  const mutacion = useMutation({
    mutationFn: editarPerfil,
    onSuccess: async () => {
      haptica.exito();
      await clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
      router.back();
    },
    onError: (error) => {
      haptica.error();
      for (const [campo, mensaje] of Object.entries(erroresPorCampo(error))) {
        if (CAMPOS.includes(campo as Campo)) setError(campo as Campo, { message: mensaje });
      }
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

  const seleccionarFoto = async (origen: 'camara' | 'galeria') => {
    if (fotoOcupada || eligiendoFoto.current) return;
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
  const enviar = handleSubmit((datos) => mutacion.mutate(datos));

  return (
    <PantallaFormulario titulo={t.titulo} subtitulo={t.subtitulo}>
      {/* Foto de perfil privada (AUT-05, D-56, T8.60): tocar abre la hoja de opciones */}
      <View
        style={[
          estilos.tarjetaFoto,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="seccion-foto-perfil"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.cambiarFoto}
          disabled={fotoOcupada}
          onPress={() => {
            haptica.toque();
            setHojaFotoAbierta(true);
          }}
          style={({ pressed }) => [estilos.filaFoto, pressed && estilos.presionado]}
          testID="boton-cambiar-foto-perfil"
        >
          <AvatarPerfil nombre={nombre} urlFoto={urlFotoLocal} tamano={76} testID="avatar-editar" />
          <View style={estilos.infoFoto}>
            <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
              {t.fotoTitulo}
            </Text>
            {fotoOcupada ? (
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={mutacionSubirFoto.isPending ? t.subiendoFoto : t.quitandoFoto}
                style={estilos.cargandoFoto}
              >
                <Esqueleto
                  ancho={espacios.espacio4}
                  alto={espacios.espacio4}
                  radio={radios.radioTotal}
                />
                <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                  {mutacionSubirFoto.isPending ? t.subiendoFoto : t.quitandoFoto}
                </Text>
              </View>
            ) : (
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {t.fotoAyuda}
              </Text>
            )}
          </View>
          <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={18} />
        </Pressable>
        {avisoFoto ? (
          <Aviso tipo={avisoFoto.tipo} mensaje={avisoFoto.texto} testID="aviso-foto-perfil" />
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
          deshabilitado={fotoOcupada}
          alPresionar={() => {
            setHojaFotoAbierta(false);
            void seleccionarFoto('galeria');
          }}
          testID="boton-elegir-foto-perfil"
        />
        <Boton
          etiqueta={t.tomarFoto}
          tipo="secundario"
          deshabilitado={fotoOcupada}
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
            deshabilitado={fotoOcupada}
            cargando={mutacionQuitarFoto.isPending}
            alPresionar={() => {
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
            autoCapitalize="words"
            autoComplete="name"
            maxLength={NOMBRE_MAXIMO}
            textContentType="name"
            value={field.value}
            onChangeText={(texto) => field.onChange(filtrarNombre(texto))}
            onBlur={field.onBlur}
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
            prefijo="+593"
            autoComplete="tel"
            keyboardType="number-pad"
            maxLength={9}
            textContentType="telephoneNumber"
            value={field.value}
            onChangeText={(texto) => field.onChange(filtrarTelefonoEcuador(texto))}
            onBlur={field.onBlur}
            onSubmitEditing={() => enviar()}
            error={fieldState.error?.message}
            testID="campo-telefono"
          />
        )}
      />
      <CampoTexto
        etiqueta={t.correo}
        value={correo}
        bloqueado
        editable={false}
        ayuda={t.correoFijo}
        accessibilityHint={t.correoFijo}
        testID="campo-correo"
      />
      <Boton
        etiqueta={t.guardar}
        deshabilitado={!isDirty}
        cargando={mutacion.isPending}
        alPresionar={enviar}
        testID="boton-guardar-perfil"
      />
    </PantallaFormulario>
  );
}

const estilos = StyleSheet.create({
  tarjetaFoto: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  filaFoto: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio4,
  },
  presionado: { opacity: 0.72 },
  infoFoto: { flex: 1, gap: espacios.espacio1 },
  cargandoFoto: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2 },
});
