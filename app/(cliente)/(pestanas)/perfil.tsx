// Perfil (nodos 11:579 y 16:1052): datos, barberías, editar, cambiar contraseña, cambiar de
// barbería o rol si es barbero (AUT-09) y cerrar sesión (AUT-03, AUT-05, AUT-06, AUT-08). Con el
// consentimiento del asesor dado, lo retira desde la hoja 75:894 (T5.2, IA-01, RN-28).
// El barbero reutiliza esta pantalla en (barbero)/perfil (§10.5); su foto
// (PUT y DELETE /barberias/:id/barberos/:barberoId/foto) llega con su propia tarea.
import { useMutation } from '@tanstack/react-query';
import { useRouter, useSegments } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCambiarConsentimientoIa } from '@/api/asesor';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { Entrada } from '@/componentes/entrada';
import { HojaInferior } from '@/componentes/hoja-inferior';
import { MARGEN_NAV_BARBERO } from '@/componentes/marco-nav-barbero';
import { MARGEN_NAV_FLOTANTE } from '@/componentes/marco-nav-cliente';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { ofreceCambio } from '@/sesion/barberia-activa';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const tHoja = textos.perfil.hojaRetirar;

// Una ruta repetida entre grupos se enlaza con su grupo (docs/pantallas.md).
const RUTAS = {
  '(cliente)': {
    editar: '/(cliente)/perfil/editar',
    invitaciones: '/(cliente)/perfil/invitaciones',
    cambiarRol: '/(cliente)/perfil/cambiar-rol',
  },
  '(barbero)': {
    editar: '/(barbero)/agenda/perfil/editar',
    invitaciones: '/(barbero)/agenda/perfil/invitaciones',
    cambiarRol: '/(barbero)/agenda/perfil/cambiar-rol',
  },
} as const;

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
  const [hojaAbierta, setHojaAbierta] = useState(false);

  if (!perfil) return <PantallaCarga />;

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

  const fila = (etiqueta: string, valor: string) => (
    <View style={estilos.fila}>
      <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>{etiqueta}</Text>
      <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>{valor}</Text>
    </View>
  );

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
            paddingTop: margenes.top + espacios.espacio6,
            paddingBottom: margenes.bottom + (esBarbero ? MARGEN_NAV_BARBERO : MARGEN_NAV_FLOTANTE),
          },
        ]}
      >
        <Entrada indice={0}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloGrande, { color: colores.colorTinta }]}
          >
            {perfil.nombre}
          </Text>
        </Entrada>
        <CorteDiagonal ancho={72} retraso={120} />
        <Entrada indice={2}>
          <View
            style={[
              estilos.tarjeta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            {fila(textos.perfil.correo, perfil.correo)}
            {fila(textos.perfil.telefono, perfil.telefono ?? '')}
          </View>
        </Entrada>
        {perfil.membresias.length > 0 ? (
          <Entrada indice={3}>
            <View
              style={[
                estilos.tarjeta,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
            >
              <Text style={[tipografia.subtitulo, { color: colores.colorTinta }]}>
                {textos.perfil.barberias}
              </Text>
              {perfil.membresias.map((membresia) => (
                <View key={membresia.id} style={estilos.membresia}>
                  <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>
                    {membresia.barberia.nombre}
                  </Text>
                  <Text style={[tipografia.etiqueta, { color: colores.colorAcentoTexto }]}>
                    {textos.perfil.rol[membresia.rol]}
                  </Text>
                </View>
              ))}
            </View>
          </Entrada>
        ) : null}
        <Entrada indice={4}>
          <View style={estilos.acciones}>
            <Boton
              etiqueta={textos.perfil.editar}
              tipo="secundario"
              alPresionar={() => router.push(rutas.editar)}
              testID="boton-editar-perfil"
            />
            {!esBarbero ? (
              <Boton
                etiqueta={textos.perfil.listaEspera}
                tipo="secundario"
                alPresionar={() => router.push('/(cliente)/perfil/lista-espera')}
                testID="boton-abrir-lista-espera"
              />
            ) : null}
            <Boton
              etiqueta={textos.perfil.invitaciones}
              tipo="secundario"
              alPresionar={() => router.push(rutas.invitaciones)}
              testID="boton-abrir-invitaciones"
            />
            {ofreceCambio(perfil) ? (
              <Boton
                etiqueta={textos.perfil.cambiarRol}
                tipo="secundario"
                alPresionar={() => router.push(rutas.cambiarRol)}
                testID="boton-abrir-cambiar-rol"
              />
            ) : null}
          </View>
        </Entrada>
        {perfil.consentimientoIaEn ? (
          <Entrada indice={5}>
            <View
              style={[
                estilos.tarjeta,
                { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
              ]}
              testID="seccion-asesor"
            >
              <Text style={[tipografia.subtitulo, { color: colores.colorTinta }]}>
                {textos.perfil.asesor}
              </Text>
              <Boton
                etiqueta={textos.perfil.retirarConsentimiento}
                tipo="secundario"
                alPresionar={abrirHoja}
                testID="boton-abrir-retirar-consentimiento"
              />
            </View>
          </Entrada>
        ) : null}
        {consentimiento.isSuccess && !perfil.consentimientoIaEn ? (
          <Aviso
            tipo="informacion"
            mensaje={tHoja.retirado}
            testID="aviso-consentimiento-retirado"
          />
        ) : null}
        <Entrada indice={6}>
          <Boton
            etiqueta={textos.perfil.cerrarSesion}
            tipo="texto"
            cargando={cierre.isPending}
            alPresionar={() => cierre.mutate()}
            testID="boton-cerrar-sesion"
          />
        </Entrada>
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
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio4,
    padding: espacios.espacio5,
  },
  fila: { gap: espacios.espacio1 },
  acciones: { gap: espacios.espacio3 },
  cabeceraHoja: { gap: espacios.espacioIcono },
  membresia: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
});
