import { useRouter } from 'expo-router';
import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useState,
} from 'react';
import type { EntradaRegistrarCita } from '@/api/contrato';
import type { ClaveIntento, ClienteEncontrado } from '@/api/registrar-cita';

export const RUTAS_REGISTRAR_CITA = {
  entrada: '/(barbero)/agenda/citas/nueva',
  servicio: '/(barbero)/agenda/citas/nueva/servicio',
  fechaHora: '/(barbero)/agenda/citas/nueva/fecha-hora',
  cliente: '/(barbero)/agenda/citas/nueva/cliente',
  resumen: '/(barbero)/agenda/citas/nueva/resumen',
  hoy: '/(barbero)/agenda/(pestanas)/hoy',
} as const;

interface HorarioDeEntrada {
  fecha: string | null;
  hora: string | null;
}

// Lo que el ticket muestra del servicio enviado: se guarda con la entrada para que un catálogo que se
// recargue durante la duda no vacíe el ticket.
export interface ResumenServicioEnviado {
  nombre: string;
  duracionMinutos: number;
  precio: string;
}

export interface EnvioDudoso {
  entrada: EntradaRegistrarCita;
  servicio: ResumenServicioEnviado;
}

export interface BorradorCita {
  servicioId: string | null;
  fecha: string | null;
  iniciaEn: string | null;
  horarioDeEntrada: HorarioDeEntrada | null;
  cliente: { telefono: string; nombre: string; vinculado: ClienteEncontrado | null };
  notas: string;
  intento: ClaveIntento | null;
  horarioOcupado: boolean;
}

interface CitaRegistrada {
  cita: string;
  fecha: string;
}

interface ContextoRegistrarCita {
  barberiaId: string;
  barberoId: string;
  borrador: BorradorCita;
  setBorrador: Dispatch<SetStateAction<BorradorCita>>;
  enviando: boolean;
  setEnviando: Dispatch<SetStateAction<boolean>>;
  registrada: CitaRegistrada | null;
  setRegistrada: Dispatch<SetStateAction<CitaRegistrada | null>>;
  // Un envío sin respuesta (corte de red, tiempo agotado, 5xx): la cita pudo crearse. Guarda la
  // entrada exacta enviada, que es lo único que se reenvía hasta que un reintento con la misma
  // clave dé una respuesta definitiva: nada de lo que cambie debajo (horas, catálogo) la altera (D2).
  envioDudoso: EnvioDudoso | null;
  setEnvioDudoso: Dispatch<SetStateAction<EnvioDudoso | null>>;
  // El barbero confirmó salir aun con un envío dudoso: ya no se protege la salida.
  abandonar: boolean;
  setAbandonar: Dispatch<SetStateAction<boolean>>;
}

const Contexto = createContext<ContextoRegistrarCita | null>(null);

// D-107: los datos del cliente y la clave viven en el Stack, en el alcance de la barbería activa.
export function ProveedorRegistrarCita({
  barberiaId,
  barberoId,
  children,
}: {
  barberiaId: string;
  barberoId: string;
  children: ReactNode;
}) {
  const [borrador, setBorrador] = useState<BorradorCita>({
    servicioId: null,
    fecha: null,
    iniciaEn: null,
    horarioDeEntrada: null,
    cliente: { telefono: '', nombre: '', vinculado: null },
    notas: '',
    intento: null,
    horarioOcupado: false,
  });
  const [enviando, setEnviando] = useState(false);
  const [registrada, setRegistrada] = useState<CitaRegistrada | null>(null);
  const [envioDudoso, setEnvioDudoso] = useState<EnvioDudoso | null>(null);
  const [abandonar, setAbandonar] = useState(false);

  return (
    <Contexto
      value={{
        barberiaId,
        barberoId,
        borrador,
        setBorrador,
        enviando,
        setEnviando,
        envioDudoso,
        setEnvioDudoso,
        abandonar,
        setAbandonar,
        registrada,
        setRegistrada,
      }}
    >
      {children}
    </Contexto>
  );
}

export function useRegistrarCitaEnPasos() {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('Falta el proveedor de Registrar cita');
  return contexto;
}

// La X de cada paso (D-107, T10.108): sale del flujo por la misma puerta que Atrás en el primer paso.
// El layout decide: con datos pide «¿Descartar la cita?»; sin datos sale directo a Hoy; con un envío
// en curso no deja salir (y la X va deshabilitada, igual que Atrás).
export function useCancelarRegistroCita() {
  const router = useRouter();
  return () => router.dismissTo(RUTAS_REGISTRAR_CITA.hoy);
}
