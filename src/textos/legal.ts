// Textos legales resumidos desde api/docs/especificaciones/legal-lopdp.md (D-53, T5).
// BORRADOR: mantiene todos los marcadores [entre corchetes] visibles hasta tener revisión legal;
// nunca inventa datos legales (razón social, RUC, dirección ni correos reales).
export type TipoDocumentoLegal = 'terminos' | 'privacidad';

export interface SeccionLegal {
  titulo: string;
  parrafos: readonly string[];
}

export interface DocumentoLegal {
  titulo: string;
  subtitulo: string;
  introduccion?: string;
  secciones: readonly SeccionLegal[];
  otroDocumento: TipoDocumentoLegal;
  etiquetaOtroDocumento: string;
}

export const textosLegal = {
  avisoBorrador:
    'BORRADOR: requiere revisión legal. Los datos entre [corchetes] se completarán antes de publicar en producción.',
  versionVigente: (version: string) => `Versión vigente: ${version}`,
  documentos: {
    terminos: {
      titulo: 'Términos de uso',
      subtitulo: 'Condiciones de uso de la plataforma Barlis.',
      otroDocumento: 'privacidad',
      etiquetaOtroDocumento: 'Ver Política de privacidad',
      secciones: [
        {
          titulo: '1. Identificación del servicio',
          parrafos: [
            'Barlis es una plataforma tecnológica operada por [Nombre o razón social del titular], con RUC [RUC] y domicilio en [Ciudad, provincia, Ecuador], correo de contacto [correo@dominio.ec]. Permite descubrir barberías, agendar citas, recibir avisos y usar el asesor de estilo con IA, y a barberías administrar su agenda, servicios y personal.',
          ],
        },
        {
          titulo: '2. Aceptación y cambios de versión',
          parrafos: [
            'Al marcar la casilla al crear tu cuenta o completar tu perfil aceptas estos Términos y la Política de privacidad. Guardamos la fecha y la versión aceptada. Si hacemos cambios sustanciales, te pediremos aceptar la nueva versión para continuar.',
          ],
        },
        {
          titulo: '3. Cuenta y veracidad de datos',
          parrafos: [
            'Debes ser mayor de 18 años (o contar con autorización de tu representante legal) y dar información veraz (nombre, correo verificado y teléfono). Eres responsable de la seguridad de tu cuenta. Barlis puede suspender o desactivar cuentas ante incumplimientos o uso abusivo.',
          ],
        },
        {
          titulo: '4. Reservas, cancelaciones y reseñas',
          parrafos: [
            'Las barberías son responsables directas de sus servicios, precios, horarios y atención; Barlis actúa como intermediario tecnológico. Cada barbería define su plazo mínimo de cancelación y, cuando aplique, las condiciones de anticipo mostradas antes de confirmar.',
            'Las reseñas solo pueden publicarse tras una cita completada, deben ser genuinas, sin enlaces ni datos de terceros, y pueden reportarse para revisión manual.',
          ],
        },
        {
          titulo: '5. Asesor de estilo con inteligencia artificial',
          parrafos: [
            'Las recomendaciones de corte y las simulaciones de "Pruébatelo" son orientativas y no garantizan un resultado idéntico al corte físico.',
          ],
        },
        {
          titulo: '6. Limitación de responsabilidad y ley aplicable',
          parrafos: [
            'Barlis se ofrece "tal cual" y no garantiza disponibilidad ininterrumpida por fallas de red o de terceros. Estos Términos se rigen por las leyes de la República del Ecuador, ante los jueces competentes de [Ciudad, Ecuador].',
          ],
        },
      ],
    },
    privacidad: {
      titulo: 'Política de privacidad',
      subtitulo: 'Tratamiento de datos personales conforme a la LOPDP del Ecuador.',
      introduccion:
        'Esta Política explica cómo [Nombre o razón social del titular] trata tus datos personales conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador (LOPDP) y su reglamento.',
      otroDocumento: 'terminos',
      etiquetaOtroDocumento: 'Ver Términos de uso',
      secciones: [
        {
          titulo: '1. Responsable del tratamiento y contacto',
          parrafos: [
            'Responsable: [Nombre o razón social del titular] · RUC [RUC].',
            'Domicilio: [Dirección, ciudad, Ecuador].',
            'Correo para derechos de datos personales (LOPDP): [privacidad@dominio.ec].',
          ],
        },
        {
          titulo: '2. Datos personales que tratamos',
          parrafos: [
            'Cuenta y perfil: nombre, correo electrónico, teléfono, identificador de Firebase y foto de perfil opcional.',
            'Citas y actividad: barbería, servicio, barbero, fecha y hora, notas, historial, reseñas, favoritas, lista de espera, preferencias de aviso y foto de referencia opcional.',
            'Asesor de estilo con IA (opcional, con consentimiento explícito): la foto de tu rostro se procesa únicamente en memoria mediante Google Gemini (plan sin entrenamiento) y nunca se guarda en servidores, discos ni en tu teléfono. Solo guardamos los rasgos textuales, la recomendación y tu consentimiento revocable.',
            'Notificaciones push y ubicación opcional: token del dispositivo para avisos; tu ubicación se pide solo al tocar "Cerca de ti", se usa en memoria para calcular distancia y nunca se almacena.',
            'Clientes sin cuenta (pendiente de revisión legal): la barbería puede registrar nombre y teléfono únicamente para gestionar su cita (solicitudes de eliminación a la barbería o a [privacidad@dominio.ec]).',
            'Portafolio de barberos (pendiente de revisión legal): requiere confirmación de permiso de la persona fotografiada; cualquier retiro puede pedirse a la barbería o a [soporte@dominio.ec].',
          ],
        },
        {
          titulo: '3. Finalidades y bases de legitimación (art. 7 LOPDP)',
          parrafos: [
            'Ejecución contractual (cuenta, reservas, avisos esenciales y operación de barberías), consentimiento explícito (asesor IA, avisos opcionales, fotos y ubicación) y obligaciones legales o interés legítimo (conservación anonimizada contable y de auditoría).',
          ],
        },
        {
          titulo: '4. Encargados y transferencias internacionales',
          parrafos: [
            'Usamos Google Firebase Authentication, Google Gemini API (plan de pago sin entrenamiento), Expo Push Service / FCM / APNs y el proveedor de infraestructura y almacenamiento [Proveedor hosting / S3].',
          ],
        },
        {
          titulo: '5. Plazos de conservación',
          parrafos: [
            'Foto del rostro del asesor y ubicación: 0 segundos tras la consulta. Foto de referencia de cita: eliminada al completarse, cancelarse o quedar ausente la cita. Bandeja de notificaciones: purgada a los 60 días.',
            'Cuenta y perfil: mientras tu cuenta esté activa. Al eliminarla desde Perfil → Eliminar mi cuenta (o desde tu cuenta en el panel web), tus datos identificativos se anonimizan y tus datos auxiliares se borran de inmediato. Si eres propietario activo de una barbería activa, primero debes cerrar la barbería o transferir la propiedad a otro propietario desde Barbería en el panel web; si cierras la barbería y luego eliminas tu cuenta sin que quede otro propietario activo, no se podrá reabrir.',
          ],
        },
        {
          titulo: '6. Derechos del titular (LOPDP)',
          parrafos: [
            'Puedes ejercer acceso, rectificación, eliminación, oposición, suspensión, portabilidad y revocación desde la app o escribiendo a [privacidad@dominio.ec] (plazo legal de 15 días), o acudir ante la Superintendencia de Protección de Datos Personales del Ecuador.',
          ],
        },
      ],
    },
  } satisfies Record<TipoDocumentoLegal, DocumentoLegal>,
} as const;
