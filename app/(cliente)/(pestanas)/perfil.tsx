// Perfil 2.0 (Figma 75:745; AUT-03, AUT-05, AUT-08, AUT-09, IA-01, NOT-07, RNF-22, D-55, D-56).
// Compartido entre (cliente)/(pestanas)/perfil y (barbero)/agenda/(pestanas)/perfil (§10.5).
// Nota: la foto de perfil es privada del propio usuario (URL temporal); no incluye historial IA-08.
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { type Href, useRouter, useSegments } from 'expo-router';
import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCambiarConsentimientoIa } from '@/api/asesor';
import { useMisInvitaciones } from '@/api/invitaciones';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { FilaOpcion } from '@/componentes/fila-opcion';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { MARGEN_NAV_BARBERO } from '@/componentes/marco-nav-barbero';
import { MARGEN_NAV_FLOTANTE } from '@/componentes/marco-nav-cliente';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { Tarjeta } from '@/componentes/tarjeta';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { tieneProveedorCorreo } from '@/firebase/acceso';
import { AvatarPerfil } from '@/perfil/avatar-perfil';
import { ofreceCambio } from '@/sesion/barberia-activa';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import {
  colores as paleta,
  espacios,
  type PreferenciaTema,
  radios,
  tipografia,
  useTema,
} from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { abrirEnlacePanel, urlPanel } from '@/utilidades/panel-web';

const t = textos.perfil;
const tHoja = textos.perfil.hojaRetirar;

// Cada ruta repetida entre grupos se enlaza con su grupo (docs/pantallas.md).
const RUTAS = {
  '(cliente)': {
    editar: '/(cliente)/perfil/editar',
    cambiarClave: '/(cliente)/perfil/cambiar-clave',
    notificaciones: '/(cliente)/perfil/notificaciones',
    invitaciones: '/(cliente)/perfil/invitaciones',
    cambiarRol: '/(cliente)/perfil/cambiar-rol',
    ayuda: '/(cliente)/perfil/ayuda',
    eliminarCuenta: '/(cliente)/perfil/eliminar-cuenta',
  },
  '(barbero)': {
    editar: '/(barbero)/agenda/perfil/editar',
    cambiarClave: '/(barbero)/agenda/perfil/cambiar-clave',
    notificaciones: '/(barbero)/agenda/perfil/notificaciones',
    invitaciones: '/(barbero)/agenda/perfil/invitaciones',
    cambiarRol: '/(barbero)/agenda/perfil/cambiar-rol',
    ayuda: '/(barbero)/agenda/perfil/ayuda',
    eliminarCuenta: '/(barbero)/agenda/perfil/eliminar-cuenta',
  },
} as const;

const OPCIONES_TEMA: readonly {
  valor: PreferenciaTema;
  etiqueta: string;
  icono: NombreIcono;
}[] = [
  { valor: 'claro', etiqueta: t.apariencia.claro, icono: 'sol' },
  { valor: 'oscuro', etiqueta: t.apariencia.oscuro, icono: 'luna' },
  { valor: 'sistema', etiqueta: t.apariencia.sistema, icono: 'sistema' },
];

function SelectorApariencia() {
  const { colores, preferencia, cambiarPreferencia } = useTema();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t.apariencia.etiqueta}
      style={estilos.selectorTema}
      testID="selector-apariencia"
    >
      {OPCIONES_TEMA.map((opcion) => {
        const seleccionada = preferencia === opcion.valor;
        return (
          <Pressable
            key={opcion.valor}
            accessibilityRole="radio"
            accessibilityLabel={opcion.etiqueta}
            accessibilityState={{ selected: seleccionada, checked: seleccionada }}
            onPress={() => {
              haptica.toque();
              cambiarPreferencia(opcion.valor);
            }}
            style={[
              estilos.opcionTema,
              seleccionada
                ? {
                    backgroundColor: colores.colorFondo,
                    borderColor: colores.colorTinta,
                    borderWidth: 1.5,
                  }
                : {
                    backgroundColor: colores.colorSuperficie,
                    borderColor: colores.colorBorde,
                    borderWidth: 1,
                  },
            ]}
            testID={`tema-${opcion.valor}`}
          >
            <Icono
              nombre={opcion.icono}
              color={seleccionada ? colores.colorTinta : colores.colorTextoSecundario}
              tamano={18}
            />
            <Text
              style={[
                seleccionada ? tipografia.textoChicoFuerte : tipografia.textoChico,
                { color: seleccionada ? colores.colorTinta : colores.colorTextoSecundario },
              ]}
            >
              {opcion.etiqueta}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function GrupoPerfil({
  titulo,
  testID,
  children,
}: {
  titulo: string;
  testID?: string;
  children: ReactNode;
}) {
  const { colores } = useTema();
  return (
    <View style={estilos.grupo} testID={testID}>
      <Text
        accessibilityRole="header"
        style={[tipografia.bloque, { color: colores.colorTextoSecundario }]}
      >
        {titulo}
      </Text>
      <Tarjeta relleno="ninguno">{children}</Tarjeta>
    </View>
  );
}

export default function Perfil() {
  const { perfil, salir } = useSesion();
  const router = useRouter();
  const segmentos: string[] = useSegments();
  const esBarbero = segmentos[0] === '(barbero)';
  const rutas = RUTAS[esBarbero ? '(barbero)' : '(cliente)'];
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const cierre = useMutation({ mutationFn: salir });
  const consentimiento = useCambiarConsentimientoIa();
  const invitaciones = useMisInvitaciones();
  const [hojaAbierta, setHojaAbierta] = useState(false);

  if (!perfil) return <PantallaCarga />;

  const conCorreo = tieneProveedorCorreo();
  const hayPanel = Boolean(urlPanel());
  const invitacionesPendientes = invitaciones.data?.length ?? 0;
  const versionApp = Constants.expoConfig?.version ?? '1.0.0';

  const abrirHoja = () => {
    consentimiento.reset();
    setHojaAbierta(true);
  };
  const cerrarHoja = () => {
    if (!consentimiento.isPending) setHojaAbierta(false);
  };
  // RN-28: PUT con false deja consentimientoIaEn en null; el asesor vuelve a pedirlo.
  const retirar = () =>
    consentimiento.mutate(false, {
      onSuccess: () => {
        haptica.exito();
        setHojaAbierta(false);
      },
      onError: () => haptica.error(),
    });

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="pantalla-perfil"
        style={{ backgroundColor: colores.colorFondo }}
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: margenes.top + espacios.espacio4,
            paddingBottom: margenes.bottom + (esBarbero ? MARGEN_NAV_BARBERO : MARGEN_NAV_FLOTANTE),
          },
        ]}
      >
        {/* Tarjeta oscura superior (75:745) con filo rojo en la esquina superior derecha */}
        <Entrada indice={0}>
          <View
            style={[
              estilos.cabeceraOscura,
              {
                backgroundColor: paleta.claro.colorTinta,
                borderColor: paleta.oscuro.colorBorde,
              },
            ]}
            testID="cabecera-perfil"
          >
            <View
              aria-hidden
              style={[estilos.filoRojo, { backgroundColor: paleta.claro.colorPrimario }]}
            />
            <View style={estilos.filaCabecera}>
              <AvatarPerfil nombre={perfil.nombre} urlFoto={perfil.urlFoto} tamano={64} />
              <View style={estilos.datosCabecera}>
                <Text
                  accessibilityRole="header"
                  style={[tipografia.titulo, { color: paleta.oscuro.colorTinta }]}
                >
                  {perfil.nombre}
                </Text>
                <Text
                  style={[tipografia.textoChico, { color: paleta.oscuro.colorTextoSecundario }]}
                >
                  {perfil.correo}
                </Text>
                {perfil.telefono ? (
                  <Text
                    style={[tipografia.textoChico, { color: paleta.oscuro.colorTextoSecundario }]}
                  >
                    {perfil.telefono}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        </Entrada>

        {/* CUENTA */}
        <Entrada indice={1}>
          <GrupoPerfil titulo={t.secciones.cuenta}>
            <FilaOpcion
              primera
              icono="usuario"
              etiqueta={t.editar}
              alPresionar={() => router.push(rutas.editar)}
              testID="boton-editar-perfil"
            />
            {conCorreo ? (
              <FilaOpcion
                icono="llave"
                etiqueta={t.cambiarClave}
                alPresionar={() => router.push(rutas.cambiarClave)}
                testID="boton-abrir-cambiar-clave"
              />
            ) : null}
          </GrupoPerfil>
        </Entrada>

        {/* NOTIFICACIONES */}
        <Entrada indice={2}>
          <GrupoPerfil titulo={t.secciones.notificaciones}>
            <FilaOpcion
              primera
              icono="campana"
              etiqueta={t.preferenciasNotificaciones}
              alPresionar={() => router.push(rutas.notificaciones)}
              testID="boton-abrir-preferencias-notificaciones"
            />
          </GrupoPerfil>
        </Entrada>

        {/* APARIENCIA (C3, D-79): Claro, Oscuro o Sistema guardado localmente en barberly.tema */}
        <Entrada indice={2}>
          <GrupoPerfil titulo={t.secciones.apariencia} testID="seccion-apariencia">
            <SelectorApariencia />
          </GrupoPerfil>
        </Entrada>

        {/* ASESOR DE ESTILO: solo retirar consentimiento si fue otorgado; sin historial IA-08 */}
        {!esBarbero && perfil.consentimientoIaEn ? (
          <Entrada indice={3}>
            <GrupoPerfil titulo={t.secciones.asesor} testID="seccion-asesor">
              <FilaOpcion
                primera
                icono="destello"
                etiqueta={t.retirarConsentimiento}
                alPresionar={abrirHoja}
                testID="boton-abrir-retirar-consentimiento"
              />
            </GrupoPerfil>
          </Entrada>
        ) : null}

        {consentimiento.isSuccess && !perfil.consentimientoIaEn ? (
          <Aviso
            tipo="informacion"
            mensaje={tHoja.retirado}
            testID="aviso-consentimiento-retirado"
          />
        ) : null}

        {/* BARBERÍAS */}
        <Entrada indice={4}>
          <GrupoPerfil titulo={t.secciones.barberias}>
            {esBarbero ? (
              <FilaOpcion
                primera
                icono="imagen"
                etiqueta={textos.portafolio.perfilFila}
                alPresionar={() => router.push('/(barbero)/agenda/perfil/trabajos')}
                testID="boton-abrir-mis-trabajos"
              />
            ) : (
              <>
                <FilaOpcion
                  primera
                  icono="reloj"
                  etiqueta={t.listaEspera}
                  alPresionar={() => router.push('/(cliente)/perfil/lista-espera')}
                  testID="boton-abrir-lista-espera"
                />
                <FilaOpcion
                  icono="corazon"
                  etiqueta={textos.favoritas.perfilFila}
                  alPresionar={() => router.push('/(cliente)/perfil/favoritas')}
                  testID="boton-abrir-favoritas"
                />
              </>
            )}
            <FilaOpcion
              icono="correo"
              etiqueta={t.invitaciones}
              contador={invitacionesPendientes}
              testIDContador="badge-invitaciones"
              etiquetaAccesible={
                invitacionesPendientes > 0
                  ? t.etiquetaInvitacionesPendientes(invitacionesPendientes)
                  : t.invitaciones
              }
              alPresionar={() => router.push(rutas.invitaciones)}
              testID="boton-abrir-invitaciones"
            />
            {ofreceCambio(perfil) ? (
              <FilaOpcion
                icono="intercambio"
                etiqueta={t.cambiarRol}
                alPresionar={() => router.push(rutas.cambiarRol)}
                testID="boton-abrir-cambiar-rol"
              />
            ) : null}
          </GrupoPerfil>
        </Entrada>

        {/* Resumen de membresías activas si pertenece a alguna barbería */}
        {perfil.membresias.length > 0 ? (
          <Entrada indice={5}>
            <View
              style={[
                estilos.tarjetaMembresias,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
            >
              <Text style={[tipografia.detalleFuerte, { color: colores.colorTextoSecundario }]}>
                {t.barberias}
              </Text>
              {perfil.membresias.map((membresia) => (
                <View key={membresia.id} style={estilos.membresia}>
                  <Text
                    style={[tipografia.cuerpo, estilos.textoFlex, { color: colores.colorTinta }]}
                  >
                    {membresia.barberia.nombre}
                  </Text>
                  <Text style={[tipografia.etiqueta, { color: colores.colorAcentoTexto }]}>
                    {t.rol[membresia.rol]}
                  </Text>
                </View>
              ))}
            </View>
          </Entrada>
        ) : null}

        {/* AYUDA */}
        <Entrada indice={6}>
          <GrupoPerfil titulo={t.secciones.ayuda}>
            <FilaOpcion
              primera
              icono="ayuda"
              etiqueta={t.ayuda}
              alPresionar={() => router.push(rutas.ayuda)}
              testID="boton-abrir-ayuda"
            />
          </GrupoPerfil>
        </Entrada>

        {/* LEGAL (pantalla interna en la app, T5) */}
        <Entrada indice={7}>
          <GrupoPerfil titulo={t.secciones.legal} testID="seccion-legal">
            <FilaOpcion
              primera
              icono="documento"
              etiqueta={t.terminos}
              alPresionar={() => router.push('/legal/terminos' as Href)}
              testID="boton-abrir-terminos"
            />
            <FilaOpcion
              icono="escudo"
              etiqueta={t.privacidad}
              alPresionar={() => router.push('/legal/privacidad' as Href)}
              testID="boton-abrir-privacidad"
            />
          </GrupoPerfil>
        </Entrada>

        {/* Tarjeta "¿Tienes una barbería?" (75:745) */}
        {hayPanel ? (
          <Entrada indice={8}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t.tengoBarberiaTitulo} ${t.tengoBarberiaTexto}`}
              accessibilityHint={t.tengoBarberiaPista}
              onPress={() => {
                haptica.toque();
                void abrirEnlacePanel();
              }}
              style={({ pressed }) => [
                estilos.tarjetaPropietario,
                {
                  backgroundColor: colores.colorSuperficie,
                  borderColor: colores.colorAcento,
                },
                pressed && { opacity: 0.9 },
              ]}
              testID="tarjeta-tengo-barberia"
            >
              <Icono nombre="tienda" color={colores.colorAcentoTexto} tamano={22} />
              <View style={estilos.textoFlex}>
                <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                  {t.tengoBarberiaTitulo}
                </Text>
                <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                  {t.tengoBarberiaTexto}
                </Text>
              </View>
              <Icono nombre="enlaceExterno" color={colores.colorAcentoTexto} tamano={18} />
            </Pressable>
          </Entrada>
        ) : null}

        {/* Cerrar sesión */}
        <Entrada indice={9}>
          <Boton
            etiqueta={t.cerrarSesion}
            tipo="texto"
            cargando={cierre.isPending}
            alPresionar={() => cierre.mutate()}
            testID="boton-cerrar-sesion"
          />
        </Entrada>

        {/* Versión de la app */}
        <Text
          style={[tipografia.ayuda, estilos.version, { color: colores.colorTextoSecundario }]}
          testID="version-app"
        >
          {t.version(versionApp)}
        </Text>

        {/* Eliminar mi cuenta separado al final en rojo (75:745) */}
        <View style={[estilos.zonaPeligro, { borderTopColor: colores.colorBorde }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.eliminarCuenta}
            onPress={() => {
              haptica.toque();
              router.push(rutas.eliminarCuenta);
            }}
            style={({ pressed }) => [estilos.botonEliminar, pressed && { opacity: 0.7 }]}
            testID="boton-abrir-eliminar-cuenta"
          >
            <Icono nombre="basura" color={colores.colorError} tamano={18} />
            <Text style={[tipografia.textoChicoFuerte, { color: colores.colorError }]}>
              {t.eliminarCuenta}
            </Text>
          </Pressable>
        </View>

        <HojaInferior
          visible={hojaAbierta}
          alCerrar={cerrarHoja}
          etiquetaCerrar={tHoja.mantener}
          testID="hoja-retirar-consentimiento"
        >
          <View style={estilos.cabeceraHoja}>
            <TituloDestacado
              tramos={[tHoja.titulo[0], { texto: tHoja.titulo[1] }]}
              estilo={tipografia.tituloHoja}
            />
            <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
              {tHoja.texto}
            </Text>
          </View>
          {consentimiento.isError ? (
            <Aviso mensaje={mensajeDeError(consentimiento.error)} testID="aviso-retirar" />
          ) : null}
          <Boton
            etiqueta={tHoja.confirmar}
            tipo="peligro"
            cargando={consentimiento.isPending}
            alPresionar={retirar}
            testID="boton-confirmar-retirar"
          />
          <Boton
            etiqueta={tHoja.mantener}
            tipo="secundario"
            deshabilitado={consentimiento.isPending}
            alPresionar={cerrarHoja}
            testID="boton-mantener-consentimiento"
          />
        </HojaInferior>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio4, paddingHorizontal: espacios.espacio4 },
  cabeceraOscura: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
    padding: espacios.espacio5,
  },
  filoRojo: {
    height: 4,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 84,
  },
  filaCabecera: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio4,
  },
  datosCabecera: { flex: 1, gap: espacios.espacio1 },
  grupo: { gap: espacios.espacio2 },
  selectorTema: {
    flexDirection: 'row',
    gap: espacios.espacio2,
    padding: espacios.espacio3,
  },
  opcionTema: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    flex: 1,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    justifyContent: 'center',
    minHeight: espacios.espacio7,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio2,
  },
  textoFlex: { flex: 1 },
  tarjetaMembresias: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio3,
    padding: espacios.espacio4,
  },
  membresia: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  tarjetaPropietario: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: espacios.espacio7 + espacios.espacio4,
    padding: espacios.espacio4,
  },
  version: { textAlign: 'center' },
  zonaPeligro: {
    alignItems: 'center',
    borderTopWidth: 1,
    marginTop: espacios.espacio2,
    paddingTop: espacios.espacio4,
  },
  botonEliminar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
    minHeight: espacios.espacio7,
    paddingHorizontal: espacios.espacio4,
  },
  cabeceraHoja: { gap: espacios.espacioIcono },
});
