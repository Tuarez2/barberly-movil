import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';

import {
  RUTAS_REGISTRAR_CITA,
  useCancelarRegistroCita,
  useRegistrarCitaEnPasos,
} from '@/agenda/registrar-cita/estado-registrar-cita';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import {
  esquemaNombre,
  esquemaRegistrarCita,
  MAXIMO_NOTAS_CITA,
  NOMBRE_MAXIMO,
} from '@/api/contrato';
import { telefonoEcuador, useClientePorTelefono } from '@/api/registrar-cita';
import { NotaSinConexion } from '@/componentes/banda-sin-conexion';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CampoTexto } from '@/componentes/campo-texto';
import { EstadoError } from '@/componentes/estado-error';
import { MarcoPantallaPaso } from '@/reserva/pantalla-paso';
import { espacios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { filtrarNombre } from '@/utilidades/campos-acceso';
import { haptica } from '@/utilidades/haptica';

const t = textos.registrarCita;
type ErroresCliente = Partial<Record<'telefono' | 'nombre' | 'notas', string>>;

export default function RegistrarCitaCliente() {
  const router = useRouter();
  const cancelarRegistro = useCancelarRegistroCita();
  const { colores } = useTema();
  const enLinea = useEnLinea();
  const { barberiaId, borrador, setBorrador } = useRegistrarCitaEnPasos();
  const { cliente, notas } = borrador;
  const telefono = telefonoEcuador(cliente.telefono);
  const busqueda = useClientePorTelefono(barberiaId, telefono);
  const [errores, setErrores] = useState<ErroresCliente>({});

  if (!borrador.servicioId) return <Redirect href={RUTAS_REGISTRAR_CITA.servicio} />;
  if (!borrador.iniciaEn) return <Redirect href={RUTAS_REGISTRAR_CITA.fechaHora} />;

  const limpiarError = (campo: keyof ErroresCliente) =>
    setErrores((anteriores) => ({ ...anteriores, [campo]: undefined }));
  const cambiarTelefono = (valor: string) => {
    setBorrador((anterior) => {
      const conservaCliente = telefonoEcuador(anterior.cliente.telefono) === telefonoEcuador(valor);
      return {
        ...anterior,
        cliente: conservaCliente
          ? { ...anterior.cliente, telefono: valor }
          : { telefono: valor, nombre: '', vinculado: null },
      };
    });
    setErrores((anteriores) => ({ ...anteriores, telefono: undefined, nombre: undefined }));
  };

  const continuar = () => {
    if (!enLinea) return;
    const nuevos: ErroresCliente = {};
    const nombre = esquemaNombre.safeParse(cliente.nombre);
    const notasValidadas = esquemaRegistrarCita.shape.notas.safeParse(notas);
    if (telefono === null) nuevos.telefono = t.telefonoInvalido;
    else if (!cliente.vinculado) {
      if (!busqueda.isSuccess) nuevos.telefono = t.esperaCliente;
      else if (busqueda.data) nuevos.telefono = t.pasos.elegirCliente;
      else if (!nombre.success) nuevos.nombre = nombre.error.issues[0]?.message ?? t.nombreInvalido;
    }
    if (!notasValidadas.success)
      nuevos.notas = notasValidadas.error.issues[0]?.message ?? t.notasLargas;
    if (Object.keys(nuevos).length) {
      haptica.error();
      setErrores(nuevos);
      return;
    }

    setBorrador((anterior) => ({
      ...anterior,
      cliente: { ...anterior.cliente, nombre: nombre.success ? nombre.data : '' },
      notas: notasValidadas.data ?? '',
    }));
    setErrores({});
    router.push(RUTAS_REGISTRAR_CITA.resumen);
  };

  return (
    <KeyboardAvoidingView
      style={estilos.pantalla}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <MarcoPantallaPaso
        paso={3}
        titulo={[t.pasos.cliente]}
        alVolver={() => router.dismissTo(RUTAS_REGISTRAR_CITA.fechaHora)}
        alCerrar={cancelarRegistro}
        etiquetaCerrar={t.pasos.cancelarRegistro}
        testID="registrar-cita-cliente"
        pie={
          <BarraInferior nota={!enLinea ? <NotaSinConexion /> : undefined}>
            <Boton
              etiqueta={textos.reserva.continuar}
              deshabilitado={!enLinea}
              alPresionar={continuar}
              testID="boton-continuar"
            />
          </BarraInferior>
        }
      >
        <CampoTexto
          etiqueta={t.telefono}
          placeholder={t.placeholderTelefono}
          ayuda={t.ayudaTelefono}
          keyboardType="phone-pad"
          maxLength={16}
          value={cliente.telefono}
          onChangeText={cambiarTelefono}
          error={
            errores.telefono ??
            (cliente.telefono.trim() && !telefono ? t.telefonoInvalido : undefined)
          }
          testID="campo-telefono"
        />
        {telefono && busqueda.isPending ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}
            testID="buscando-cliente"
          >
            {t.buscando}
          </Text>
        ) : null}
        {busqueda.isError ? (
          <EstadoError
            mensaje={mensajeDeError(busqueda.error)}
            cargando={busqueda.isFetching}
            alReintentar={() => void reintentarConRed(() => busqueda.refetch())}
            testID="error-cliente"
          />
        ) : null}
        {cliente.vinculado ? (
          <View style={estilos.fila}>
            <Text
              style={[tipografia.cuerpoFuerte, estilos.nombre, { color: colores.colorTinta }]}
              testID="cliente-vinculado"
            >
              {t.clienteElegido(cliente.vinculado.nombre)}
            </Text>
            <Boton
              etiqueta={t.quitarCliente}
              tipo="texto"
              alPresionar={() =>
                setBorrador((anterior) => ({
                  ...anterior,
                  cliente: { ...anterior.cliente, vinculado: null },
                }))
              }
              testID="boton-quitar-cliente"
            />
          </View>
        ) : busqueda.data ? (
          <Boton
            etiqueta={t.usarCliente(busqueda.data.nombre)}
            tipo="secundario"
            alPresionar={() => {
              const encontrado = busqueda.data;
              if (!encontrado) return;
              setBorrador((anterior) => ({
                ...anterior,
                cliente: { ...anterior.cliente, vinculado: encontrado },
              }));
              limpiarError('telefono');
            }}
            testID="chip-usar-cliente"
          />
        ) : telefono && busqueda.isSuccess && busqueda.data === null ? (
          <CampoTexto
            etiqueta={t.nombre}
            placeholder={t.placeholderNombre}
            autoCapitalize="words"
            maxLength={NOMBRE_MAXIMO}
            value={cliente.nombre}
            onChangeText={(nombre) => {
              setBorrador((anterior) => ({
                ...anterior,
                cliente: { ...anterior.cliente, nombre: filtrarNombre(nombre) },
              }));
              limpiarError('nombre');
            }}
            error={errores.nombre}
            testID="campo-nombre"
          />
        ) : null}

        <CampoTexto
          etiqueta={t.notas}
          placeholder={t.placeholderNotas}
          maxLength={MAXIMO_NOTAS_CITA}
          value={notas}
          onChangeText={(valor) => {
            setBorrador((anterior) => ({ ...anterior, notas: valor }));
            limpiarError('notas');
          }}
          error={errores.notas}
          testID="campo-notas"
        />
      </MarcoPantallaPaso>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  fila: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  nombre: { flexShrink: 1 },
});
