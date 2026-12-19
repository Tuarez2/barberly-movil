import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useState,
} from 'react';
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

  return (
    <Contexto
      value={{
        barberiaId,
        barberoId,
        borrador,
        setBorrador,
        enviando,
        setEnviando,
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
