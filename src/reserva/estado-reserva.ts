// Estado de la reserva compartido entre los pasos (T3.7): viaja en los parámetros de la ruta, así
// sobrevive a Volver y a abrir un paso directo (BUS-10). Los objetos se resuelven desde la caché de
// TanStack Query (servicios y barberos de la barbería), sin otra fuente de verdad.
import { useLocalSearchParams } from 'expo-router';

import { esCodigoEstiloCorte, type CodigoEstiloCorte } from '@/api/contrato';

export const TOTAL_PASOS = 4;

export interface EstadoReserva {
  barberiaId: string;
  servicioId: string | null;
  // null = Cualquiera disponible (RES-02): POST /citas sin barberoId (CU-07 A3).
  barberoId: string | null;
  // Inicio elegido en el paso 3 (T3.8), ISO 8601 UTC; solo lo usa el resumen (o preselección al
  // volver con «Cambiar» hora/barbero, D-110).
  iniciaEn?: string | null;
  // Fecha local AAAA-MM-DD conservada al volver desde el Resumen con «Cambiar» (D-110) o desde el
  // aviso HORARIO_LIBERADO (NOT-04).
  fecha?: string | null;
  // Flujo de edición iniciado desde los enlaces «Cambiar» del Resumen (D-110).
  cambiar?: 'servicio' | 'barbero' | null;
  // Consulta del asesor que llevó a esta reserva (RES-13, IA-05). Solo vale con su servicio: si se
  // cambia el servicio se descarta. El resumen la envía en POST /citas (T5.8, D-37).
  consultaEstiloId?: string | null;
  // Estilo del asesor (D-74): prioriza barberos con trabajos de ese estilo en Elegir barbero.
  estilo?: CodigoEstiloCorte | null;
  // Modo reprogramar (E4D.C, RES-11, D-71): cita que el cliente está cambiando de hora/barbero.
  reprogramarCitaId?: string | null;
  // Llegó con un servicio ya elegido (desde detalle, asesor o reservar de nuevo): el flujo pasa
  // a 3 pasos y Atrás desde barbero vuelve al origen sin un paso 1 vacío (E4B.P, T8.59).
  sinPasoServicio?: boolean;
  // D-109: al entrar por el perfil, Servicio lleva directamente a Fecha y hora con ese barbero.
  barberoFijo?: boolean;
  // T10.87: desde una reseña se puede seguir con Cualquiera disponible si cambió el catálogo.
  desdeResena?: boolean;
  // D-124: llegó desde «Reservar ese turno» del detalle; Fecha y hora comprueba esa hora antes de dejar
  // continuar. Quien llega con `iniciaEn` desde el Resumen, reprogramar o un aviso no lo trae.
  desdeTurno?: boolean;
}

export function progresoPaso(
  pasoBase: 1 | 2 | 3 | 4,
  sinPasoServicio?: boolean,
  barberoFijo?: boolean,
): { paso: number; totalPasos: number } {
  if (barberoFijo) {
    return { paso: pasoBase > 2 ? pasoBase - 1 : pasoBase, totalPasos: TOTAL_PASOS - 1 };
  }
  if (sinPasoServicio && pasoBase >= 2) {
    return { paso: pasoBase - 1, totalPasos: TOTAL_PASOS - 1 };
  }
  return { paso: pasoBase, totalPasos: TOTAL_PASOS };
}

// Aviso que un paso muestra al llegar desde "Reservar de nuevo" (D-59): lo elegido ya no está.
export type AvisoReserva = 'servicio-no-disponible' | 'barbero-no-disponible';

export function useAvisoReserva(): AvisoReserva | null {
  const { aviso } = useLocalSearchParams<{ aviso?: string }>();
  const valor = unico(aviso);
  return valor === 'servicio-no-disponible' || valor === 'barbero-no-disponible' ? valor : null;
}

export type PasoReserva = 'servicio' | 'barbero' | 'fecha-hora' | 'resumen';

const RUTAS = {
  servicio: '/(cliente)/barberias/[id]/reserva/servicio',
  barbero: '/(cliente)/barberias/[id]/reserva/barbero',
  'fecha-hora': '/(cliente)/barberias/[id]/reserva/fecha-hora',
  resumen: '/(cliente)/barberias/[id]/reserva/resumen',
} as const;

type Parametro = string | string[] | undefined;

function unico(valor: Parametro): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return texto ? texto : null;
}

export function useEstadoReserva(): EstadoReserva {
  const parametros = useLocalSearchParams<{
    id: string;
    servicioId?: string;
    barberoId?: string;
    iniciaEn?: string;
    fecha?: string;
    cambiar?: string;
    consultaEstiloId?: string;
    estilo?: string;
    reprogramarCitaId?: string;
    sinPasoServicio?: string;
    barberoFijo?: string;
    desdeResena?: string;
    desdeTurno?: string;
  }>();
  const estiloCrudo = unico(parametros.estilo);
  const cambiarCrudo = unico(parametros.cambiar);
  const barberoFijo = unico(parametros.barberoFijo) === '1';
  return {
    barberiaId: unico(parametros.id) ?? '',
    servicioId: unico(parametros.servicioId),
    barberoId: unico(parametros.barberoId),
    iniciaEn: unico(parametros.iniciaEn),
    fecha: unico(parametros.fecha),
    cambiar: cambiarCrudo === 'servicio' || cambiarCrudo === 'barbero' ? cambiarCrudo : null,
    consultaEstiloId: unico(parametros.consultaEstiloId),
    estilo: estiloCrudo && esCodigoEstiloCorte(estiloCrudo) ? estiloCrudo : null,
    reprogramarCitaId: barberoFijo ? null : unico(parametros.reprogramarCitaId),
    sinPasoServicio: !barberoFijo && unico(parametros.sinPasoServicio) === '1',
    barberoFijo,
    desdeResena: !barberoFijo && unico(parametros.desdeResena) === '1',
    desdeTurno: !barberoFijo && unico(parametros.desdeTurno) === '1',
  };
}

// Ruta tipada de un paso con lo elegido hasta ahí; lo que falta no se envía. La consulta del asesor
// solo viaja junto a su servicio.
export function rutaPaso(paso: PasoReserva, estado: EstadoReserva, aviso?: AvisoReserva) {
  const params: {
    id: string;
    servicioId?: string;
    barberoId?: string;
    iniciaEn?: string;
    fecha?: string;
    cambiar?: 'servicio' | 'barbero';
    consultaEstiloId?: string;
    estilo?: CodigoEstiloCorte;
    reprogramarCitaId?: string;
    sinPasoServicio?: '1';
    barberoFijo?: '1';
    desdeResena?: '1';
    desdeTurno?: '1';
    aviso?: AvisoReserva;
  } = { id: estado.barberiaId };
  if (estado.servicioId) params.servicioId = estado.servicioId;
  if (estado.servicioId && estado.consultaEstiloId) {
    params.consultaEstiloId = estado.consultaEstiloId;
  }
  if (estado.servicioId && estado.estilo) {
    params.estilo = estado.estilo;
  }
  if (estado.barberoId) params.barberoId = estado.barberoId;
  if (estado.iniciaEn) params.iniciaEn = estado.iniciaEn;
  if (estado.fecha && paso !== 'resumen') params.fecha = estado.fecha;
  if (estado.cambiar && (paso === 'servicio' || paso === 'barbero'))
    params.cambiar = estado.cambiar;
  if (estado.reprogramarCitaId) params.reprogramarCitaId = estado.reprogramarCitaId;
  if (estado.barberoFijo) params.barberoFijo = '1';
  else if (estado.sinPasoServicio && paso !== 'servicio') params.sinPasoServicio = '1';
  if (estado.desdeResena && paso === 'fecha-hora') params.desdeResena = '1';
  if (estado.desdeTurno && paso === 'fecha-hora') params.desdeTurno = '1';
  if (aviso) params.aviso = aviso;
  return { pathname: RUTAS[paso], params };
}
