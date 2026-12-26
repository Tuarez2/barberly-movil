// «Cabello liso» aunque la IA responda «liso» o «cabello liso».
import { montoCorto, montoExacto } from '@/utilidades/precio';

function conRasgo(nombre: string, valor: string, repetido: RegExp): string {
  const limpio = valor.trim().replace(repetido, '').toLocaleLowerCase('es');
  const texto = nombre ? `${nombre} ${limpio}` : limpio;
  return texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1);
}

export const textos = {
  perfilBarberoReserva: {
    servicios: 'Servicios',
    trabajos: 'Trabajos',
    sinTrabajos: 'Aún no tiene trabajos para mostrar.',
    sinServicios: 'Por ahora no tiene servicios disponibles para reservar.',
    reservasNoDisponibles: 'Este perfil no acepta reservas por ahora.',
    reservarCon: (nombre: string) => `Reservar con ${nombre}`,
    servicioNoOfrecido:
      'Este servicio ya no está disponible con el barbero elegido. Elige otro servicio.',
    sinDias: 'Este barbero no tiene horarios libres en los próximos días para este servicio.',
    yaNoAtiende: 'Este barbero ya no atiende aquí',
    viendoFoto: (estilo: string) => `Ver trabajo de ${estilo}`,
  },
  anticipo: {
    titulo: (monto: string) => `Anticipo de $${monto}`,
    resumenPago: (monto: string, saldo: string) =>
      `Pagas $${monto} ahora y $${saldo} en la barbería`,
    resumenDevolucion: (dia: string, hora: string) =>
      `Devolución completa si cancelas hasta el ${dia}, ${hora}`,
    verCondiciones: 'Ver condiciones',
    ocultarCondiciones: 'Ocultar condiciones',
    abriendo: 'Abriendo el pago…',
    prueba: 'MODO DE PRUEBA · Se abrirá el navegador.',
    // D-143: el plazo, la casilla y el botón van en la barra inferior del detalle.
    teQuedan: (reloj: string) => `Te quedan ${reloj} para pagar`,
    faltaAceptar: 'Acepta la política para continuar',
    cambio: (monto: string) => `El anticipo cambió: ahora es $${monto}.`,
    seRequiere: (monto: string) => `Para esta cita se pide un anticipo de $${monto}.`,
    acepto: 'Acepto la política de devolución',
    aceptada: 'Política aceptada',
    pagar: (monto: string) => `Pagar $${monto} de anticipo`,
    vencido: 'Terminó el plazo de pago. Estamos consultando el estado de la cita.',
  },
  bienvenida: {
    lema: 'Reserva tu corte',
    descripcion: 'Descubre tu corte ideal con IA y reserva en tu barbería en menos de un minuto.',
    iniciarSesion: 'Iniciar sesión',
    // Enlace bajo los botones: la pregunta va en gris y solo «Crear cuenta» resalta (E4D.AG).
    crearCuentaPrefijo: '¿No tienes cuenta? ',
    crearCuentaAccion: 'Crear cuenta',
    crearCuenta: '¿No tienes cuenta? Crear cuenta',
    // D-115: enlace discreto para mirar Explorar sin cuenta.
    explorarSinCuenta: 'Explorar sin cuenta',
    // D-40: acceso con la cuenta de Google, por Firebase.
    google: 'Continuar con Google',
  },
  // D-115: hoja que pide crear la cuenta cuando el invitado toca algo que necesita sesión.
  invitado: {
    titulos: {
      // La segunda parte va destacada; juntas dan el título completo.
      reservar: ['Crea tu cuenta para ', 'reservar'],
      favoritas: ['Crea tu cuenta para ', 'guardar favoritas'],
      asesor: ['Crea tu cuenta para ', 'usar el asesor'],
      citas: ['Crea tu cuenta para ', 'ver tus citas'],
      perfil: ['Crea tu cuenta para ', 'tener tu perfil'],
    },
    texto: 'Es gratis y toma menos de un minuto.',
    crearCuenta: 'Crear cuenta',
    // Lo lee el lector de pantalla en el velo: la hoja se cierra tocando fuera, con atrás o con este cierre.
    cerrar: 'Cerrar',
  },
  inicioSesion: {
    titulo: 'Hola de nuevo',
    tituloPremium: ['Hola de ', { texto: 'nuevo', cursiva: true }] as const,
    subtitulo: 'Entra para ver tus citas y reservar en segundos.',
    correo: 'Correo',
    pistaCorreo: 'tu@correo.com',
    clave: 'Contraseña',
    pistaClave: 'Tu contraseña',
    entrar: 'Iniciar sesión',
    separadorGoogle: 'o',
    sinCuentaPrefijo: '¿No tienes cuenta? ',
    sinCuentaAccion: 'Crear cuenta',
    sinCuenta: '¿No tienes cuenta? Crear cuenta',
    olvideClave: '¿Olvidaste tu contraseña?',
  },
  // AUT-07 con Firebase (D-40): enlace por correo, sin código.
  recuperarClave: {
    titulo: 'Recupera tu contraseña',
    tituloPremium: ['Recupera tu ', { texto: 'contraseña', cursiva: true }] as const,
    subtitulo: 'Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva.',
    correo: 'Correo',
    enviar: 'Enviar enlace',
    // El mismo texto exista o no la cuenta.
    enviado:
      'Si el correo está registrado, te enviamos un enlace para crear una contraseña nueva. Revisa también tu carpeta de spam.',
    volverInicio: 'Volver a iniciar sesión',
  },
  // D-40: el canje responde CORREO_NO_VERIFICADO hasta que la persona abra el enlace.
  verificarCorreo: {
    titulo: 'Verifica tu correo',
    tituloPremium: ['Verifica tu ', { texto: 'correo', cursiva: true }] as const,
    subtitulo: (correo: string) =>
      correo
        ? `Te enviamos un enlace a ${correo}. Ábrelo y vuelve aquí para entrar.`
        : 'Te enviamos un enlace a tu correo. Ábrelo y vuelve aquí para entrar.',
    notaMasReciente: 'Abre el correo más reciente; los anteriores dejan de funcionar.',
    yaVerifique: 'Ya verifiqué',
    reenviar: 'Reenviar correo',
    reenviarEn: (segundos: number) => `Reenviar en ${segundos} s`,
    reenviado: 'Listo. Te enviamos otro enlace.',
    yaEnviadoReciente: 'Ya te enviamos un enlace hace poco.',
    errorEnvio: 'No pudimos enviarte el correo',
    sinVerificar:
      'Aún no vemos tu correo verificado. Abre el enlace del mensaje e intenta de nuevo.',
    otraCuenta: 'Usar otra cuenta',
  },
  // D-40: una cuenta creada con Firebase no tiene teléfono hasta completar su perfil.
  completarPerfil: {
    titulo: 'Completa tu perfil',
    tituloPremium: ['Completa tu ', { texto: 'perfil', cursiva: true }] as const,
    subtitulo: 'Tu barbero usa tu nombre y teléfono para confirmar tus citas.',
    // D-116: solo se pide lo que falta.
    subtituloNombre: 'Tu barbero usa tu nombre para reconocerte cuando llegues a tu cita.',
    subtituloTelefono:
      'Tu barbería usa tu teléfono para contactarte si hay un cambio en tus citas.',
    nombre: 'Nombre',
    nombreObligatorio: 'Escribe tu nombre',
    telefono: 'Teléfono',
    guardar: 'Continuar',
    salir: 'Cerrar sesión',
  },
  // D-116: sin teléfono; el teléfono se pide al confirmar la primera cita.
  registro: {
    titulo: 'Crea tu cuenta',
    // «cuenta» va en cursiva.
    tituloPremium: ['Crea tu ', { texto: 'cuenta', cursiva: true }] as const,
    subtitulo: 'Reserva sin escribir por WhatsApp y recibe recordatorios de tus citas.',
    nombre: 'Nombre',
    pistaNombre: 'Tu nombre',
    correo: 'Correo',
    telefono: 'Teléfono',
    pistaTelefono: '09XXXXXXXX',
    clave: 'Contraseña',
    pistaClave: 'Crea una contraseña',
    crear: 'Crear cuenta',
    conCuentaPrefijo: '¿Ya tienes cuenta? ',
    conCuentaAccion: 'Inicia sesión',
    conCuenta: '¿Ya tienes cuenta? Inicia sesión',
  },
  terminos: {
    etiquetaCasilla: 'Acepto los Términos de uso y la Política de privacidad',
    prefijo: 'Acepto los ',
    enlaceTerminos: 'Términos de uso',
    conjuncion: ' y la ',
    enlacePrivacidad: 'Política de privacidad',
    obligatorio: 'Debes aceptar los Términos de uso y la Política de privacidad para continuar.',
    tituloPantalla: 'Actualizamos nuestros términos',
    tituloPremium: ['Actualizamos nuestros ', { texto: 'términos', cursiva: true }] as const,
    subtituloPantalla:
      'Para seguir usando Barlis, revisa y acepta la versión vigente de nuestros Términos de uso y Política de privacidad.',
    versionVigente: (version: string) => `Versión vigente: ${version}`,
    aceptar: 'Aceptar y continuar',
  },
  comoUsaras: {
    titulo: '¿Cómo usarás Barlis?',
    tituloPremium: ['¿Cómo usarás ', { texto: 'Barlis?', cursiva: true }] as const,
    subtitulo: 'Cuéntanos qué quieres hacer primero. Siempre podrás cambiarlo desde tu perfil.',
    reservarTitulo: 'Quiero reservar',
    reservarDescripcion: 'Descubre barberías cerca de ti y agenda tu próximo corte.',
    barberoTitulo: 'Soy barbero',
    barberoDescripcion: 'Revisa las invitaciones de tu barbería para activar tu agenda.',
    barberiaTitulo: 'Tengo una barbería',
    barberiaDescripcion:
      'Administra tu barbería, tus servicios y tu equipo desde el panel web de Barlis.',
    barberiaDetalle:
      'La gestión de barberías vive en el panel web de Barlis. Ábrelo desde tu navegador o continúa en la app si también quieres reservar como cliente.',
    abrirPanel: 'Abrir panel web',
    reservarComoCliente: 'Reservar como cliente',
  },
  volver: 'Volver',
  campo: { bloqueado: 'No se puede editar' },
  navegacion: {
    etiqueta: 'Navegación principal',
    explorar: 'Explorar',
    citas: 'Mis citas',
    asesor: 'Asesor',
    perfil: 'Perfil',
    hoy: 'Hoy',
    semana: 'Semana',
    agenda: 'Agenda',
    bloquear: 'Bloquear horario',
    bloquearCorto: 'Bloquear',
  },
  horaOcupada: 'ocupada',
  horaActual: 'Actual',
  horaActualAccesible: (hora: string) => `${hora}, tu hora actual`,
  horaTuCita: 'Tu cita',
  horaTuCitaAccesible: (hora: string) => `${hora}, ya tienes una cita a esa hora`,
  // D-142: el cliente ve «Un momento…»; el barbero, lo de su agenda.
  carga: 'Un momento…',
  cargaAgenda: 'Preparando tu agenda',
  // D-140: confirmación visible de las acciones que no la tenían.
  confirmaciones: {
    avisoVolverActivado: 'Listo, te avisaremos.',
    avisoVolverRechazado: 'Listo, no te avisaremos.',
    citaCancelada: 'Cancelamos tu cita.',
    cuentaEliminada: 'Eliminamos tu cuenta.',
    reembolsoNoRecibido: 'Anotamos que no recibiste el reembolso.',
    reembolsoRecibido: 'Anotamos que recibiste el reembolso.',
    resenaBorrada: 'Borramos tu reseña.',
    resenaGuardada: 'Guardamos los cambios de tu reseña.',
    resenaPublicada: 'Publicamos tu reseña.',
  },
  // D-140: texto de un botón mientras su acción está en curso.
  enCurso: {
    abriendo: 'Abriendo…',
    abriendoPago: 'Abriendo el pago…',
    aceptando: 'Aceptando…',
    apuntandote: 'Apuntándote…',
    borrando: 'Borrando…',
    buscando: 'Buscando…',
    cancelando: 'Cancelando…',
    cargando: 'Cargando…',
    cerrandoSesion: 'Cerrando sesión…',
    comprobando: 'Comprobando…',
    creandoCuenta: 'Creando cuenta…',
    eliminando: 'Eliminando…',
    entrando: 'Entrando…',
    enviando: 'Enviando…',
    generando: 'Generando…',
    guardando: 'Guardando…',
    publicando: 'Publicando…',
    quitando: 'Quitando…',
    rechazando: 'Rechazando…',
    reintentando: 'Reintentando…',
    reprogramando: 'Reprogramando…',
    reservando: 'Reservando…',
    retirando: 'Retirando…',
    saliendo: 'Saliendo…',
    subiendo: 'Subiendo…',
  },
  sinConexion: {
    titulo: 'Sin conexión',
    mensaje: 'No pudimos conectarnos con Barlis. Revisa tu internet.',
    reintentar: 'Reintentar',
    banda: (hora: string) => `Sin conexión · datos de las ${hora}`,
    bandaSinHora: 'Sin conexión',
    explicacionAccion: 'Necesitas conexión para hacer esto.',
    explorarVacio: 'Las barberías aparecerán cuando vuelva la conexión',
  },
  avisoPanel:
    'Eres propietario: administra tu barbería, tu equipo y tus estadísticas desde el panel web de Barlis.',
  explorar: {
    saludo: (nombre: string) => `Hola, ${nombre}`,
    // D-115: el invitado no tiene nombre.
    saludoInvitado: 'Hola',
    // App 2.0 (56:24): "¿Qué corte" y, en cursiva, "te haces hoy?" con "haces" en rojo.
    titulo: ['¿Qué corte\n', 'te ', 'haces ', 'hoy?'] as const,
    seccionBarberias: 'Barberías',
    buscar: 'Buscar barbería',
    pistaBuscar: 'Busca barbería o servicio',
    borrarBusqueda: 'Borrar la búsqueda',
    filtros: 'Filtros',
    abiertaAhora: 'Abierta ahora',
    // `servicio` busca por nombre en cada barbería (busqueda.md, Duda 1): sugerencias fijas.
    servicios: ['Corte', 'Barba', 'Afeitado', 'Cejas'],
    abierta: 'Abierta',
    cerrada: 'Cerrada',
    pistaFila: 'Abre el detalle de la barbería',
    cargando: 'Cargando barberías',
    sinResultadosTitulo: 'No encontramos barberías',
    // D-144: se nombra la combinación que no dio nada.
    sinCoincidencias: (busqueda: string) =>
      `Ninguna barbería ni servicio coincide con «${busqueda}».`,
    sinCoincidenciasFiltradas: (busqueda: string) =>
      `Nada coincide con «${busqueda}» con estos filtros.`,
    sinFavoritas: 'Aún no tienes barberías favoritas.',
    sinFavoritasFiltradas: 'Ninguna de tus favoritas cumple estos filtros.',
    conCalificacion: ' con 4+',
    queOfrece: (servicio: string, plural: boolean) =>
      ` que ${plural ? 'ofrezcan' : 'ofrezca'} ${servicio}`,
    aLoSumo: (km: number) => ` a ${km} km o menos`,
    estaLibreHoy: 'está libre hoy',
    estaLibreManana: 'está libre mañana',
    estaAbierta: 'está abierta ahora',
    ningunaBarberia: (detalle: string, estado: string) => `Ninguna barbería${detalle} ${estado}.`,
    noHayBarberias: (detalle: string) => `No hay barberías${detalle}.`,
    salidas: {
      'ver-manana': 'Ver mañana',
      'cualquier-distancia': 'Cualquier distancia',
      'quitar-filtros': 'Quitar filtros',
    },
    todasLejos: 'Aún no hay barberías cerca de ti. Estas son las más próximas.',
    sinBarberias: 'Aún no hay barberías para reservar. Vuelve pronto.',
    quitarFiltros: 'Quitar filtros',
    reintentar: 'Reintentar',
    errorMas: 'No pudimos cargar más barberías.',
    // App 2.0 (56:20, D-58).
    accesos: 'Accesos rápidos',
    accesoTodo: 'Todo',
    accesoCerca: 'Cerca',
    accesoHastaKm: (km: number) => `Hasta ${km} km`,
    accesoLibreHoy: 'Libre hoy',
    accesoLibreManana: 'Libre mañana',
    accesoCuatroMas: '★ 4+',
    cuatroMasAccesible: 'Calificación 4 o más',
    accesoFavoritas: 'Favoritas',
    verTodas: 'Ver todas',
    etiquetaVerTodas: 'Ver todas las barberías',
    abrirFiltros: 'Abrir filtros',
    abrirFiltrosActivos: (n: number) =>
      `Abrir filtros, ${n} ${n === 1 ? 'filtro activo' : 'filtros activos'}`,
    tituloFiltros: 'Filtros',
    limpiarFiltros: 'Limpiar',
    distanciaFiltro: 'Distancia',
    radioKm: (km: number) => `${km} km`,
    radioCualquiera: 'Cualquiera',
    cuandoFiltro: 'Cuándo',
    cuandoCualquiera: 'Cualquier momento',
    soloMostrarFiltro: 'Solo mostrar',
    cuatroMasHoja: '★ 4 o más',
    servicioFiltro: 'Servicio',
    misFavoritas: 'Mis favoritas',
    ordenFiltro: 'Orden',
    ordenRecomendadas: 'Recomendadas',
    ordenCercanas: 'Más cercanas',
    ordenValoradas: 'Mejor valoradas',
    // Sin total todavía (cargando): «Ver barberías».
    verBarberias: (total?: number) => {
      if (total === undefined) return 'Ver barberías';
      if (total === 0) return 'Ninguna coincide';
      return total === 1 ? 'Ver 1 barbería' : `Ver ${total} barberías`;
    },
    cerrarFiltros: 'Cerrar filtros',
    libreHoyHora: (hora: string) => `Libre hoy ${hora}`,
    libreMananaHora: (hora: string) => `Libre mañana ${hora}`,
    cerradaTemporalmente: 'Cerrada temporalmente',
    // D-118: línea y estado de las tarjetas.
    distanciaMetros: (metros: number) => `A ${metros} m`,
    distanciaKm: (km: string) => `A ${km} km`,
    distanciaMuyCerca: 'A menos de 100 m',
    precioDesde: (precio: string) => `desde ${precio}`,
    abreHoy: (hora: string) => `Abre ${hora}`,
    abreManana: (hora: string) => `Abre mañana ${hora}`,
    abreDia: (dia: string, hora: string) => `Abre ${dia} ${hora}`,
    calificacionAccesible: (promedio: string, resenas: number) =>
      `${promedio} de 5, ${resenas} ${resenas === 1 ? 'reseña' : 'reseñas'}`,
    agregarFavorita: 'Agregar a favoritas',
    quitarFavorita: 'Quitar de favoritas',
    errorFavorita: 'No pudimos actualizar tus favoritas. Inténtalo de nuevo.',
    ubicacionNegada:
      'Sin tu ubicación no podemos mostrarte las cercanas. Puedes activarla en los ajustes del teléfono.',
    ubicacionNoDisponible:
      'Esta versión de la app aún no puede usar tu ubicación. Actualízala para mostrarte las cercanas.',
    ubicacionTiempo:
      'Tu ubicación está tardando demasiado. Revisa tu señal o el GPS e inténtalo otra vez.',
    ubicacionApagada:
      'La ubicación del teléfono está apagada. Actívala para mostrarte las cercanas.',
    ubicacionError: 'No pudimos ubicarte. Revisa tu señal e inténtalo otra vez.',
    buscandoUbicacion: 'Buscando tu ubicación',
    asesor: {
      titulo: '¿No sabes qué pedirte?',
      detalle: 'El asesor IA te recomienda un corte',
      etiqueta: '¿No sabes qué pedirte? El asesor IA te recomienda un corte. Abrir el asesor',
    },
    ticket: {
      etiqueta: 'Próxima cita',
      hoy: 'Hoy',
      manana: 'Mañana',
      ahora: 'Ahora',
      enMinutos: (n: number) => `en ${n} min`,
      enHoras: (n: number) => `en ${n} h`,
      enDias: (n: number) => `en ${n} d`,
      minutos: 'min',
      cuando: (dia: string, hora: string) => `${dia}, ${hora}`,
      horas: (n: number) => (n === 1 ? 'hora' : 'horas'),
      dias: (n: number) => (n === 1 ? 'día' : 'días'),
      accesible: (cuando: string, detalle: string, falta: string) =>
        `Próxima cita: ${cuando}, ${detalle}. ${falta}. Abrir la cita`,
      accesibleAhora: (cuando: string, detalle: string) =>
        `Próxima cita: ${cuando}, ${detalle}. Es ahora. Abrir la cita`,
    },
  },
  favoritas: {
    titulo: ['Tus ', 'favoritas.'] as const,
    vacioTitulo: 'Aún no tienes favoritas.',
    vacio: 'Toca el corazón de una barbería para guardarla aquí.',
    explorar: 'Explorar barberías',
  },
  verTodas: {
    titulo: ['Todas las ', 'barberías'] as const,
    atras: 'Volver a Explorar',
  },
  detalleBarberia: {
    cargando: 'Cargando barbería',
    telefono: (telefono: string) => `Teléfono ${telefono}`,
    // diaSemana: 0 = domingo a 6 = sábado (busqueda.md, Modelo).
    dias: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    rango: (desde: string, hasta: string) => `${desde} a ${hasta}`,
    diasAgrupados: (desde: string, hasta: string) => `${desde} a ${hasta.toLowerCase()}`,
    pausa: (desde: string, hasta: string) => `pausa ${desde} a ${hasta}`,
    // D-124: fila final de la tabla cuando la pausa es común a más de la mitad de los días abiertos.
    pausaComun: 'Pausa',
    diaHoy: (dia: string) => `${dia} (hoy)`,
    cierreEspecial: 'Cerrado · cierre especial',
    etiquetaDiaHoy: (dia: string) => `${dia}, hoy`,
    etiquetaCierreEspecial: 'cerrado por un cierre especial',
    etiquetaPausaComun: (desde: string, hasta: string) => `Pausa de ${desde} a ${hasta}`,
    sinPausa: 'sin pausa',
    cerradoDia: 'Cerrado',
    etiquetaDiaCerrado: (dia: string) => `${dia}, cerrado`,
    etiquetaRango: (desde: string, hasta: string, pausa?: [string, string]) =>
      pausa
        ? `de ${desde} a ${hasta}, pausa de ${pausa[0]} a ${pausa[1]}`
        : `de ${desde} a ${hasta}`,
    cierres: 'Cierres próximos',
    cierre: (fecha: string) => `Cerrado el ${fecha}`,
    cierreVariosDias: (desde: string, hasta: string) => `Cerrado del ${desde} al ${hasta}`,
    hoy: 'Hoy',
    hoyAbierto: (hora: string) => `Abierto ahora · Cierra a las ${hora}`,
    hoyEnPausa: (hora: string) => `En pausa · Vuelve a las ${hora}`,
    hoyAbre: (hora: string) => `Cerrado · Abre hoy a las ${hora}`,
    hoyAbreManana: (hora: string) => `Cerrado · Abre mañana a las ${hora}`,
    hoyAbreDia: (dia: string, hora: string) => `Cerrado · Abre el ${dia} a las ${hora}`,
    sinServicios: 'Esta barbería aún no publica servicios.',
    duracion: (minutos: number) => `${minutos} min`,
    // D-135: «$18» o «$18.50»; `precioExacto` («$18.00») solo en sumas de pago.
    precio: (precio: string) => `$${montoCorto(precio)}`,
    precioExacto: (precio: string) => `$${montoExacto(precio)}`,
    precioDuracion: (precio: string, duracion: string) => `${precio} · ${duracion}`,
    reservarServicio: 'Reservar',
    desde: 'Desde',
    abiertoCierra: (hora: string) => `Abierto · cierra ${hora}`,
    abierto: 'Abierto',
    cerradaTemporalmente: 'Cerrada temporalmente',
    cerradaTemporalmenteEstadoRegreso: (fecha: string) =>
      `Cerrada temporalmente · regresa ${fecha}`,
    cerradaTemporalmenteMensaje:
      'Cerrada temporalmente. Esta barbería no recibe citas nuevas por ahora; si ya tienes una cita agendada, sigue en pie.',
    cerradaTemporalmenteRegreso: (fecha: string) =>
      `Cerrada temporalmente. Regresa el ${fecha}. No recibe citas nuevas por ahora; si ya tienes una cita agendada, sigue en pie.`,
    cerradaAbreHoy: (hora: string) => `Cerrada · abre a las ${hora}`,
    cerradaAbreManana: (hora: string) => `Cerrada · abre mañana ${hora}`,
    cerradaAbreDia: (dia: string, hora: string) => `Cerrada · abre el ${dia} ${hora}`,
    verMas: 'Ver más',
    verMenos: 'Ver menos',
    trabajosTitulo: 'Trabajos recientes',
    comoLlegar: 'Cómo llegar',
    llamar: 'Llamar',
    whatsapp: 'WhatsApp',
    sinApp: 'No pudimos abrir esa aplicación en tu teléfono.',
    sinWhatsapp: 'No pudimos abrir WhatsApp en tu teléfono.',
    pestanas: {
      servicios: 'Servicios',
      barberos: 'Barberos',
      horario: 'Horario',
      resenas: 'Reseñas',
    },
    sinBarberos: 'Aún no hay barberos disponibles.',
    sinResenas: 'Aún no hay reseñas para esta barbería.',
    cargandoResenas: 'Cargando reseñas',
    cargarMasResenas: 'Cargar más',
    tuResena: 'Tu reseña',
    corteResena: (servicio: string, barbero: string) => `${servicio} con ${barbero}`,
    anuncioReservaServicio: (servicio: string, precio: string) =>
      `${servicio}, ${precio}. Reservar.`,
    anuncioReservaNormal: (precio?: string) =>
      precio ? `Desde ${precio}. Reservar.` : 'Reservar.',
    resumenResenas: (promedio: string, total: number) =>
      `${promedio} · ${total === 1 ? '1 reseña' : `${total} reseñas`}`,
    etiquetaCalificacion: (promedio: string, total: number) =>
      `${promedio} de 5 estrellas, ${total === 1 ? '1 reseña' : `${total} reseñas`}`,
    nueva: 'Nueva',
    barberoNuevo: 'Nuevo',
    // D-123: fila de barbero (nombre, calificación, especialidad, próximo turno y, si no ofrece el
    // servicio marcado, el motivo).
    etiquetaBarbero: (nombre: string, ...partes: (string | null | undefined)[]) =>
      [nombre, ...partes].filter(Boolean).join(', '),
    especialidad: (nombres: string[]) => {
      const [primero, segundo] = nombres;
      if (!primero) return '';
      if (!segundo) return primero;
      return `${primero} y ${segundo.charAt(0).toLowerCase()}${segundo.slice(1)}`;
    },
    turnoHoy: (hora: string) => `Hoy ${hora}`,
    turnoManana: (hora: string) => `Mañana ${hora}`,
    turnoDia: (dia: string, hora: string) => `${dia} ${hora}`,
    sinTurnos: 'Sin turnos en 7 días',
    // D-124: línea sobre la tabla del Horario; la hora va en minúscula tras los dos puntos.
    primerTurno: (turno: string) =>
      `Primer turno: ${turno.charAt(0).toLowerCase()}${turno.slice(1)}`,
    buscandoPrimerTurno: 'Buscando el primer turno',
    reservarEseTurno: 'Reservar ese turno',
    anuncioReservaTurno: (nombre: string, turno: string) =>
      `${nombre}, ${turno}. Reservar ese turno.`,
    buscandoTurno: 'Buscando el próximo turno',
    noOfrece: (servicio: string) => `No ofrece ${servicio}`,
    pistaBarbero: 'Toca para elegir a este barbero',
    con: 'Con',
    anuncioReservaBarbero: (nombre: string) => `Con ${nombre}. Reservar.`,
    anuncioBarberoQuitado: (barbero: string, servicio: string) =>
      `${barbero} no ofrece ${servicio}. Quitamos tu elección de barbero.`,
    reservar: 'Reservar',
    pistaServicio: 'Toca para elegir este servicio y reservar',
    noDisponibleTitulo: 'Esta barbería no está disponible',
    noDisponible: 'Puede que ya no reciba reservas o que el enlace no sea correcto.',
    reintentar: 'Reintentar',
    // Acceso al asesor de estilo (T5.2, IA-01).
    asesor: 'Descubre tu estilo',
    asesorDetalle: 'Un asesor con IA que te recomienda cortes.',
  },
  // Asesor de estilo (asesor.md, nodo 73:665; T5.2, IA-01, RN-28, D-39).
  asesor: {
    titulo: 'Asesor de estilo',
    ia: 'IA',
    cerrar: 'Cerrar el asesor',
    // T10.83: los avisos importantes de la cámara se leen completos en una hoja inferior.
    entendido: 'Entendido',
    // App 2.0 (73:693): "Descubre tu" y, en cursiva, "estilo."
    descubre: ['Descubre tu ', 'estilo.'] as const,
    muestraRostro: 'Rostro ovalado',
    muestraCorte: 'Textured crop · 96 %',
    descripcionMuestra: 'Ejemplo de análisis: rostro ovalado con un corte recomendado',
    // D-39, D-76: las fotos (frente, perfil y nuca) van a Google para analizarlas; no se guardan
    // ni se usan para entrenar. El mismo consentimiento cubre las tres.
    // D-102: además del análisis, se genera sola una imagen simulada con la foto (en memoria).
    privacidad:
      'Enviamos tus fotos (frente, perfil y nuca) a Google para analizarlas y, además, generamos automáticamente una imagen simulada de tu corte con tu foto. No las guardamos y no se usan para entrenar a la IA.',
    acepto: 'Acepto que una IA analice mis fotos y genere una imagen simulada.',
    pistaAcepto: 'Necesario para usar el asesor',
    tomarSelfie: 'Tomar selfie',
    elegirGaleria: 'Elegir de la galería',
    // Cámara (58:135; T5.4, IA-02) con captura guiada (D-76, D-127): de frente → de lado → nuca
    // (opcional, desde la revisión).
    poses: {
      frente: {
        nombre: 'De frente',
        camara: 'Vista previa de la cámara con la guía para la foto de frente',
      },
      perfil: {
        nombre: 'De lado',
        camara: 'Vista previa de la cámara con la guía para la foto de lado',
      },
      nuca: {
        nombre: 'Nuca',
        camara: 'Vista previa de la cámara con la guía para la foto de la nuca',
      },
    },
    pasoDe: (paso: number, nombre: string) => `Paso ${paso} de 2 · ${nombre}`,
    nucaInstruccion: 'Encuadra la nuca en la silueta',
    // Línea de apoyo bajo la instrucción (D-127).
    apoyo: {
      frente: 'Sin gorra, que se vea todo tu cabello',
      selfieLado: 'Vibrará cuando la foto esté lista',
      sinSimulaciones: 'Así vemos los lados y la nuca',
      flash: 'Toca el botón para tomarla con flash',
      sinAnalisis: 'Toca el botón para tomar la foto',
      nuca: 'Que la tome otra persona, con el cuello despejado',
      trasera: {
        frente: 'Sin gorra, que se vea todo su cabello',
        lado: 'Con esta foto verá cómo le quedaría el corte',
      },
    },
    // D-136: instrucciones de la primera vez y del «?» de la cámara.
    instrucciones: {
      titulo: ['Así salen mejor ', 'tus fotos'] as const,
      frente: 'Mira a la cámara, con todo tu cabello dentro del óvalo',
      lado: 'Gira solo un poco: debes seguir viendo la pantalla',
      nota: 'Buena luz, sin gorra y solo tú en la foto',
      abrir: 'Ver cómo tomar las fotos',
    },
    // Pantalla «Revisa tus fotos» (T10.84, D-103): el análisis se envía solo con «Analizar mis fotos».
    revision: {
      titulo: ['Revisa tus ', 'fotos.'],
      ayuda:
        'Toca una foto para verla en grande. Se analizan solo al tocar «Analizar mis fotos» y no se guardan.',
      analizar: 'Analizar mis fotos',
      repetir: 'Repetir',
      // D-136: cómo salió cada foto y para qué sirve la nuca.
      estado: {
        bien: 'Se ve bien',
        caraCortada: 'Tu cara sale cortada',
        cabelloCortado: 'Tu cabello sale cortado',
        variasPersonas: 'Se ve más de una persona',
        sinRostro: 'No vemos bien tu cara',
      },
      nucaAyuda: 'Ayuda a elegir el degradado',
      repetirFoto: (foto: string) => `Repetir ${foto.toLowerCase()}`,
      verEnGrande: (foto: string) => `${foto}. Toca para verla en grande`,
      cerrarFoto: 'Cerrar la foto',
      fotoDe: { frente: 'Foto de frente', perfil: 'Foto de lado', nuca: 'Foto de la nuca' },
      tomada: (foto: string) => `${foto} tomada`,
      agregarPerfil: '+ Agregar foto de lado (recomendado)',
      agregarNuca: '+ Agregar la nuca (opcional)',
      quitarNuca: 'Quitar la nuca',
      revisar: 'Revisar mis fotos',
      hoja: {
        titulo: ['Agregar ', 'foto.'],
        perfil: 'Escanea la foto de lado con la cámara o elige una de la galería.',
        nuca: 'Pide a otra persona que tome la nuca con la cámara trasera, o elige una foto de la galería.',
        camaraPerfil: 'Escanear con la cámara',
        camaraNuca: 'Tomar con la cámara trasera',
        galeria: 'Elegir de la galería',
        cerrar: 'Cerrar',
      },
    },
    // Escaneo guiado (D-103, D-127): instrucción según lo que ve el detector del teléfono.
    escaneo: {
      centraOvalo: 'Centra tu rostro en el óvalo',
      ubicaSilueta: 'Ubica tu rostro en la silueta',
      variosRostros: 'Que se vea solo un rostro',
      sinLuz: 'Busca más luz',
      acercar: 'Acércate un poco',
      alejar: 'Aléjate un poco',
      cabello: 'Aléjate un poco, que se vea tu cabello',
      mirarFrente: 'Mira al frente',
      girarLado: 'Gira la cabeza de lado',
      ubicaSiluetaSelfie: 'Ubica tu rostro en la silueta, sin dejar de ver la pantalla',
      girarPoco: 'Gira un poco la cabeza, sin dejar de ver la pantalla',
      giraMas: 'Gira un poco más',
      giraMenos: 'Gira un poco menos',
      enderezar: 'Endereza la cabeza',
      quieto: 'Perfecto, no te muevas',
      fotoTomada: 'Foto tomada',
      // T10.80: con la cámara trasera quien mira la pantalla es otra persona; las instrucciones van a quien
      // sostiene el teléfono.
      trasera: {
        centraOvalo: 'Centra su rostro en el óvalo',
        ubicaSilueta: 'Ubica su rostro en la silueta',
        variosRostros: 'Que se vea solo un rostro',
        sinLuz: 'Busca más luz',
        acercar: 'Acércate un poco',
        alejar: 'Aléjate un poco',
        cabello: 'Aléjate un poco, que se vea su cabello',
        mirarFrente: 'Pídele que mire al frente',
        girarLado: 'Pídele que gire la cabeza de lado',
        giraMas: 'Pídele que gire un poco más',
        giraMenos: 'Pídele que gire un poco menos',
        enderezar: 'Pídele que enderece la cabeza',
        quieto: 'Perfecto, que no se mueva',
      },
      // Se lee al lector de pantalla en lugar de la línea de apoyo corta.
      sinAnalisis:
        'Esta cámara no admite el escaneo automático. Toca el botón para tomar la foto o elige una de la galería.',
    },
    fotosNoSeGuardan: 'Tus fotos no se guardan',
    capturar: 'Tomar la foto',
    pistaCapturar: 'Toma la foto de esta pose',
    abrirGaleria: 'Elegir una foto de la galería',
    girarCamara: 'Cambiar de cámara',
    // Flash (T8.35, D-76): el del teléfono con la trasera; con la frontal, la pantalla se ilumina.
    flash: { off: 'Apagado', on: 'Encendido', auto: 'Auto' },
    flashLetraAuto: 'A',
    flashEtiqueta: (modo: string) => `Flash: ${modo.toLocaleLowerCase('es')}`,
    pistaFlash: 'Cambia entre apagado, encendido y automático',
    pistaFlashFrontal: 'Al tomar la foto, la pantalla se ilumina para alumbrar tu cara',
    permisoTitulo: ['Necesitamos tu ', 'cámara.'] as const,
    permiso: 'Para tomar la selfie, permite el acceso a la cámara. También puedes elegir una foto.',
    permitirCamara: 'Permitir cámara',
    permisoBloqueado:
      'El acceso a la cámara está bloqueado. Actívalo en los ajustes del teléfono o elige una foto de la galería.',
    errorFoto: 'No pudimos preparar la foto. Intenta con otra.',
    // Analizando (73:791; D-129). Los pasos avanzan con el tiempo: la API responde una sola vez.
    analizando: ['Analizando ', 'tu estilo'] as const,
    // A los 0, 8 y 20 s de espera.
    analizandoDemora: [
      'Esto toma unos segundos.',
      'Estamos eligiendo tus cortes.',
      'Está tardando más de lo normal.',
    ] as const,
    cancelarAnalisis: 'Cancelar',
    pasosAnalisis: (barberia: string) =>
      ['Forma del rostro', 'Tipo y largo del cabello', `Cortes de ${barberia}`] as const,
    pasosAnalisisApp: ['Forma del rostro', 'Tipo y largo del cabello', 'Estilos para ti'] as const,
    pasoCabelloYCorte: 'Tu cabello y tu corte actual',
    subtituloApp: 'Estilos para ti',
    estaBarberia: 'esta barbería',
    pasoHecho: (paso: string) => `${paso}, listo`,
    pasoEnCurso: (paso: string) => `${paso}, en curso`,
    pasoPendiente: (paso: string) => `${paso}, pendiente`,
    // Foto no válida (73:716; IMAGEN_NO_VALIDA, CU-16 A3).
    fotoNoValida:
      'No vimos un solo rostro claro. Prueba con otra foto, con buena luz. No se descontó tu consulta.',
    buenaFoto: 'Para una buena foto',
    consejosFoto: [
      'Un solo rostro, mirando al frente',
      'Buena luz, sin contraluz',
      'Sin gorra ni lentes oscuros',
    ] as const,
    // Contador de simulaciones del mes (73:694; IA-07, D-102), de GET /usuarios/yo. El análisis no
    // tiene contador visible.
    simulacionesRestantes: (cantidad: number) =>
      cantidad === 0
        ? 'Sin simulaciones este mes'
        : cantidad === 1
          ? 'Te queda 1 simulación este mes'
          : `Te quedan ${cantidad} simulaciones este mes`,
    // Tope antiabuso diario (74:726; LIMITE_IA_ALCANZADO, RN-29, D-102): se renueva a medianoche.
    limiteTitulo: ['Por hoy, ', 'es todo.'] as const,
    // D-128: con el número que envía la API.
    limite: (analisis?: number) =>
      analisis
        ? `Llegaste a tus ${analisis} análisis de hoy. Vuelve mañana.`
        : 'Llegaste a tu límite de análisis de hoy. Vuelve mañana.',
    limitesDelAsesor: (analisis: number, simulaciones: number) =>
      `${analisis} análisis al día y ${simulaciones} simulaciones al mes.`,
    limitesAnalisis: (analisis: number) => `${analisis} análisis al día.`,
    limitesUsaSimulacion: 'Cada análisis usa una simulación para mostrarte la primera opción.',
    // Sin coincidencias (74:705; RN-30).
    // D-131: sin ninguna barbería que ofrezca cortes, el asesor sin barbería no pide fotos.
    sinCortesTitulo: ['Aún no hay ', 'cortes.'] as const,
    sinCortes:
      'Todavía ninguna barbería ofrece cortes para recomendarte. Explora las barberías y reserva con la que prefieras.',
    // D-131: bajo el nombre del corte, el servicio que lo lleva.
    servicioDelCorte: (servicio: string, precioDuracion: string) =>
      `${servicio} · ${precioDuracion}`,
    sinCoincidenciasTitulo: ['Ningún corte ', 'encaja.'] as const,
    sinCoincidencias:
      'No hay un servicio de esta barbería para tu foto. Tu barbero puede ayudarte a decidir en persona.',
    sinCoincidenciasApp:
      'No encontramos un estilo claro para tu foto. Prueba con otra foto con buena luz.',
    otraFoto: 'Probar con otra foto',
    // Error del análisis (74:753; D-129). Con las fotos guardadas se reintenta con las mismas.
    errorAnalisis: {
      sinConexion: {
        titulo: ['Sin ', 'conexión.'] as const,
        mensaje: 'Revisa tu internet e inténtalo de nuevo.',
      },
      tiempo: {
        titulo: ['Tardó ', 'demasiado.'] as const,
        mensaje: 'El análisis tardó más de lo esperado. Inténtalo de nuevo.',
      },
      noDisponible: {
        titulo: ['El asesor ', 'no responde.'] as const,
        mensaje: 'No pudimos analizar tus fotos. Este intento no cuenta en tu límite de hoy.',
      },
      interno: {
        titulo: ['Algo salió ', 'mal.'] as const,
        mensaje: 'Algo falló de nuestro lado. Inténtalo de nuevo.',
      },
      ocupado: {
        titulo: ['Un ', 'momento.'] as const,
        mensaje: 'Espera un momento e inténtalo de nuevo.',
      },
      tope: {
        titulo: ['Muchos intentos ', 'seguidos.'] as const,
        mensaje: (cuando: string) => `Podrás volver a intentarlo ${cuando}.`,
      },
      hoy: (hora: string) => `a las ${hora}`,
      otroDia: (dia: string, hora: string) => `el ${dia}, a las ${hora}`,
    },
    intentarDeNuevo: 'Intentar de nuevo',
    tomarOtrasFotos: 'Tomar otras fotos',
    reservarCita: 'Reservar cita',
    volverBarberia: 'Volver a la barbería',
    explorarBarberias: 'Explorar barberías',
    // Recomendaciones (59:139; T5.5, T5.12, T5.13; IA-04, IA-05, RES-13, D-48, D-49).
    recomendacionesTitulo: 'Tu corte ideal',
    // D-128: rasgos con su nombre, sin repetirlo si la IA ya lo dice.
    rasgoRostro: (forma: string) => conRasgo('Rostro', forma, /^(forma |rostro |cara )+/i),
    rasgoCabello: (tipo: string) => conRasgo('Cabello', tipo, /^(cabello |pelo )+/i),
    rasgoLargo: (largo: string) => conRasgo('', largo, /^(largo |cabello |pelo )+/i),
    mejorOpcion: 'Mejor opción',
    orientativo:
      'Recomendación orientativa generada por IA. El resultado depende de tu cabello y de tu barbero.',
    conBarberos: (nombres: string[]) => `Con ${nombres.join(', ')}`,
    reservarEstilo: (nombre: string) => `Reservar ${nombre}`,
    dondeHacermeEstilo: (estilo: string) => `Dónde hacerme un ${estilo}`,
    sinResultadosMensaje: 'No pudimos mostrar tus resultados, intenta de nuevo.',
    volverAsesor: 'Volver al asesor',
    dondeHacerteloTitulo: ['Dónde ', 'hacértelo.'] as const,
    // D-135: cuántas lo hacen, simulación, ubicación y lejanía.
    dondeHacerteloTotal: (total: number) =>
      total === 1 ? '1 barbería hace este corte' : `${total} barberías hacen este corte`,
    asiTeQuedaria: 'Así te quedaría',
    imagenSimulada: 'Imagen simulada',
    verCercanas: 'Ver las más cercanas',
    sinCercanas: 'No hay barberías cerca que hagan este corte. Estas son las más próximas.',
    unicaBarberia: 'Es la única que hace este corte por ahora',
    unicaBarberiaLejos: 'Es la única que hace este corte por ahora y está lejos de ti',
    verOtrasOpciones: 'Ver mis otras opciones',
    masLejos: 'Más lejos',
    sinUbicacion: 'Sin ubicación registrada',
    dondeHacerteloCargando: 'Buscando barberías con este estilo',
    dondeHacerteloVacioTitulo: 'Aún no hay barberías con este estilo',
    dondeHacerteloVacioTexto:
      'Ninguna barbería publicada ofrece este estilo todavía. Prueba con otro corte o explora todas las barberías.',
    dondeHacerteloPista: 'Abre la barbería con este servicio marcado',
    trabajosConCorte: 'Trabajos de la barbería con este corte',
    servicioConCorte: (nombre: string) => `Servicio: ${nombre}`,
    reservarEn: (barberia: string) => `Reservar en ${barberia}`,
    // Tu corte ideal (D-128): la imagen simulada vive solo en memoria (RN-IA-B).
    verComoQuedaria: 'Ver cómo me quedaría',
    reintentarSimulacion: 'Reintentar',
    preparandoSimulacion: 'Preparando cómo te quedaría…',
    fotoReferencia: 'Foto de referencia',
    mantenimiento: 'Mantenimiento',
    peinado: 'Peinado',
    cadaSemanas: (semanas: number) => (semanas === 1 ? 'cada semana' : `cada ${semanas} semanas`),
    minutosPeinado: (minutos: number) => (minutos === 1 ? '1 minuto' : `${minutos} minutos`),
    dileATuBarbero: 'Dile a tu barbero',
    otrasOpciones: 'Otras opciones para ti',
    otrasOpcionesAyuda: 'Mira cómo te quedaría la que más te guste',
    pistaAbrirOpcion: 'Abre esta opción',
    pruebasAgotadas: (fecha: string, limite?: number) =>
      `Usaste tus ${limite ? `${limite} ` : ''}simulaciones de este mes. Se renuevan el ${fecha}.`,
    pruebasAgotadasSinHora: (limite?: number) =>
      `Usaste tus ${limite ? `${limite} ` : ''}simulaciones de este mes. Se renuevan el 1 del próximo mes.`,
    notaSugerida: 'Lo sugirió el asesor. Puedes cambiarlo o borrarlo',
    salirTitulo: ['¿Salir sin guardar ', 'tu simulación?'] as const,
    salirTexto: 'Si sales ahora, la imagen simulada se borra.',
    guardarYSalir: 'Guardar y salir',
    salirSinGuardar: 'Salir sin guardar',
    seguirAqui: 'Seguir aquí',
    // IA_NO_DISPONIBLE (también por saldo agotado del proveedor, D-102): aviso amable, sin descuento.
    pruebateloNoDisponible: 'La simulación no está disponible ahora. No se descontó tu prueba.',
    // DATOS_INVALIDOS en Pruébatelo: la foto no sirve; se vuelve a tomar en el asesor.
    pruebateloFotoInvalida: 'No pudimos usar esta foto. Vuelve a tomar la foto en el asesor.',
    // D-72: guardar la simulación en la galería del cliente por decisión explícita.
    guardar: 'Guardar',
    guardada: 'Guardada',
    etiquetaGuardar: 'Guardar la simulación en tu galería',
    guardadaEnGaleria: 'Imagen guardada en tu galería.',
    sinPermisoGaleria: 'Sin permiso para guardar en tu galería. Puedes activarlo en ajustes.',
    errorGuardarGaleria: 'No pudimos guardar la imagen en tu galería. Intenta de nuevo.',
    cargando: 'Cargando el asesor',
    reintentar: 'Reintentar',
    // Pestaña Asesor de NavFlotante: "Elige la barbería" (sin nodo, lista de Explorar).
    elige: ['Elige la ', 'barbería.'] as const,
    eligeSubtitulo: 'El asesor te recomienda cortes del catálogo de la barbería que elijas.',
    pistaBarberia: 'Abre el asesor de estilo con esta barbería',
  },
  reserva: {
    paso: (paso: number, total: number) => `Paso ${paso} de ${total}`,
    reintentar: 'Reintentar',
    continuar: 'Continuar',
    salir: {
      cerrar: 'Cerrar reserva',
      titulo: ['¿Salir de la ', 'reserva?'] as const,
      texto: 'Perderás lo que elegiste hasta ahora.',
      confirmar: 'Salir',
      seguir: 'Seguir reservando',
    },
    servicio: {
      // App 2.0 (69:295): "Elige tu *servicio.*".
      titulo: ['Elige tu ', 'servicio.'] as const,
      cargando: 'Cargando servicios',
      sinServicios: 'Esta barbería aún no publica servicios.',
      pista: 'Elige este servicio',
      detalle: (descripcion: string | null, duracion: string) =>
        descripcion ? `${descripcion} · ${duracion}` : duracion,
    },
    barbero: {
      // App 2.0 (69:375): "¿Quién te *atiende?*".
      titulo: ['¿Quién te ', 'atiende?'] as const,
      resumenServicio: (nombre: string, duracion: string) => `${nombre} · ${duracion}`,
      tuBarbero: 'Tu barbero',
      cargando: 'Cargando barberos',
      posicionCarrusel: (actual: number, total: number) => `${actual} / ${total}`,
      posicionAccesible: (actual: number, total: number) => `Barbero ${actual} de ${total}`,
      cualquiera: 'Cualquiera disponible',
      cualquieraDetalle: 'Te asignamos uno al confirmar.',
      susTrabajos: 'Sus trabajos',
      pista: 'Elige este barbero',
      sinBarberos: 'Ningún barbero ofrece este servicio por ahora. Elige otro.',
      servicioNoDisponible: 'Este servicio ya no está disponible. Elige otro.',
      otroServicio: 'Elegir otro servicio',
      barberoNoDisponible: 'Ese barbero ya no está disponible para este servicio. Elige otro.',
      otroBarbero: 'Elegir otro barbero',
    },
    // "Reservar de nuevo" (D-59): avisos de lo que cambió desde la cita anterior.
    deNuevo: {
      barberiaNoDisponible: 'Esta barbería ya no está disponible.',
      servicioNoDisponible: 'Ese servicio ya no está disponible. Elige otro.',
      barberoNoDisponible: 'Ese barbero ya no está disponible, elige otro',
    },
    fechaHora: {
      // App 2.0 (57:136): "¿Cuándo te / *esperamos?*".
      titulo: ['¿Cuándo te\n', 'esperamos?'] as const,
      subtitulo: (servicio: string, barbero: string, duracion: string) =>
        `${servicio} · con ${barbero} · ${duracion}`,
      servicioDuracion: (servicio: string, duracion: string) => `${servicio} · ${duracion}`,
      // D-145: la duración va con espacios que no parten y la barbería en su propia línea.
      duracionConBarbero: (duracion: string, barbero: string) =>
        `${duracion.replace(/ /g, '\u00a0')}\u00a0· con ${barbero}`,
      duracionConQuienDisponible: (duracion: string) =>
        `${duracion.replace(/ /g, '\u00a0')}\u00a0· con quien esté disponible`,
      loMasPronto: 'Lo más pronto',
      hoy: 'Hoy',
      manana: 'Mañana',
      cuandoRapido: (dia: string, hora: string) => `${dia}, ${hora}`,
      elegir: 'Elegir',
      elegida: 'Elegida',
      etiquetaElegirPronto: (dia: string, hora: string) => `Elegir ${dia} a las ${hora}`,
      cargando: 'Cargando tu reserva',
      cargandoDias: 'Cargando los días disponibles',
      cargandoHorarios: 'Cargando los horarios',
      calendario: 'Días',
      diasAnteriores: 'Días anteriores',
      masDias: 'Más días',
      diaHoyCorto: 'HOY',
      lleno: 'Lleno',
      cerrado: 'Cerrado',
      // D-145: la barbería atiende ese día, el barbero elegido no.
      noEsta: 'No está',
      barberoNoAtiendeDias: (barbero: string) => `${barbero} no atiende algunos días.`,
      elegirOtroBarbero: 'Puedes elegir otro barbero',
      diaTuCita: 'Tu cita',
      etiquetaDia: (fecha: string, disponible: boolean) =>
        disponible ? fecha : `${fecha}, sin horarios libres`,
      etiquetaDiaLibres: (fecha: string, libres: number) =>
        libres === 1 ? `${fecha}, 1 hora libre` : `${fecha}, ${libres} horas libres`,
      etiquetaDiaLleno: (fecha: string) => `${fecha}, sin horas libres`,
      etiquetaDiaTuCita: (fecha: string) => `${fecha}, ya tienes una cita`,
      etiquetaDiaCerrado: (fecha: string) => `${fecha}, cerrado`,
      etiquetaDiaBarberoAusente: (fecha: string, barbero: string) =>
        `${fecha}, ${barbero} no atiende`,
      pistaDia: 'Muestra los horarios libres de este día',
      pistaDiaSinHorarios: 'Sin horarios. Toca para unirte a la lista de espera',
      pistaDiaTuCita: 'Muestra los horarios que se cruzan con tus citas',
      horariosDe: (fecha: string) => `Horarios del ${fecha}`,
      eligeHora: 'Elige una hora',
      tuCita: 'Tu cita',
      tuCitaValor: (diaSemana: string, dia: string, mesCorto: string, hora: string) =>
        `${diaSemana} ${dia} ${mesCorto} · ${hora}`,
      continuar: 'Continuar',
      etiquetaContinuarCon: (dia: string, hora: string) => `Continuar con ${dia} a las ${hora}`,
      etiquetaContinuarSinHora: 'Continuar, elige una hora primero',
      continuarCon: (cuando: string) => `Continuar · ${cuando}`,
      diaHora: (diaSemana: string, dia: string, hora: string) => `${diaSemana} ${dia}, ${hora}`,
      leyenda: { libre: 'Libre', eleccion: 'Tu elección' },
      // Bloques por la hora local de la barbería: antes de las 12, de 12 a 18 y desde las 18.
      bloques: { manana: 'Por la mañana', tarde: 'Por la tarde', noche: 'Por la noche' },
      libresBloque: (cantidad: number) =>
        cantidad === 0 ? 'Ninguna libre' : cantidad === 1 ? '1 libre' : `${cantidad} libres`,
      zona: 'Horas de la barbería.',
      horasBarberia: 'Horas de la barbería',
      sinDias: 'No quedan horarios libres en los próximos días. Prueba con otro barbero.',
      sinHorarios: 'No hay horarios este día',
      diaLlenoTitulo: 'Este día está lleno',
      diaLlenoDetalle: (barbero: string, dia: string) =>
        `${barbero} no tiene horas libres el ${dia}.`,
      diaLlenoDetalleCualquiera: (dia: string) => `No hay horas libres el ${dia}.`,
      avisameSiSeLibera: 'Avísame si se libera un horario',
      yaEnListaEspera: 'Ya estás en la lista de espera',
      confirmacionListaEspera:
        'Te avisaremos si se libera un horario este día. El aviso no reserva: tendrás que confirmar tu cita.',
      erroresEspera: {
        FUERA_DE_HORARIO: 'La barbería no atiende ese día.',
        HORARIO_PASADO: 'Ese día ya pasó. Elige otro.',
        FECHA_DEMASIADO_LEJANA: 'Esa fecha está muy lejos para apuntarte. Elige una más cercana.',
        DATOS_INVALIDOS: 'No pudimos validar tu solicitud. Intenta de nuevo.',
      } as Record<string, string>,
      errorDias: 'No pudimos cargar los días disponibles.',
      errorHorarios: 'No pudimos cargar los horarios de este día.',
      otraHora: 'Elegir otra hora',
      // Variante "horario ocupado" (22:1589): POST /citas respondió HORARIO_OCUPADO.
      ocupado: 'Ese horario ya fue reservado. Elige otro.',
      // D-112: POST /citas o PATCH /reprogramar respondió CRUCE_DEL_CLIENTE.
      cruceCliente: 'Ya tienes otra cita en ese horario. Elige otra hora.',
      // T10.132: al cambiar servicio o barbero desde el Resumen y la hora previa ya no está libre.
      horaNoLibreServicio: 'Esa hora ya no está libre para este servicio. Elige otra.',
      horaNoLibreBarbero: (barbero: string) =>
        `Esa hora ya no está libre con ${barbero}. Elige otra.`,
      horaNoLibreCualquiera: 'Esa hora ya no está libre. Elige otra.',
    },
    resumen: {
      // App 2.0 (70:443): "Revisa tu *cita.*".
      titulo: ['Revisa tu ', 'cita.'] as const,
      servicioCon: (servicio: string, barbero: string) => `${servicio} con ${barbero}`,
      rangoHora: (desde: string, hasta: string) => `${desde} – ${hasta}`,
      hastaHora: (hora: string) => `hasta ${hora}`,
      cambiar: 'Cambiar',
      // D-116: el teléfono se pide aquí si falta; no se mencionan recordatorios (llegan como avisos).
      tuTelefono: 'Tu teléfono',
      telefonoEtiqueta: 'Teléfono',
      telefonoAyuda: 'Para que la barbería pueda contactarte si hay un cambio en tu cita.',
      telefonoInvalido: 'Escribe tu celular: 10 dígitos, empezando por 09',
      etiquetaCambiarHora: 'Cambiar fecha y hora',
      etiquetaCambiarServicio: 'Cambiar servicio',
      etiquetaCambiarBarbero: 'Cambiar barbero',
      etiquetaBarberia: (nombre: string, direccion?: string | null) =>
        direccion ? `${nombre}, ${direccion}` : nombre,
      etiquetaFechaHora: (fecha: string, desde: string, hasta: string) =>
        `${fecha}, de ${desde} a ${hasta}`,
      etiquetaServicio: (nombre: string, minutos: number) =>
        `Servicio: ${nombre}, ${minutos === 1 ? '1 minuto' : `${minutos} minutos`}`,
      etiquetaTeAtiende: (nombre: string, promedio?: string | null, totalResenas?: number) => {
        if (!totalResenas) return `Te atiende: ${nombre}, nuevo`;
        const resenas = totalResenas === 1 ? '1 reseña' : `${totalResenas} reseñas`;
        // D-123: con menos de 3 reseñas no hay promedio que anunciar.
        if (!promedio) return `Te atiende: ${nombre}, ${resenas}`;
        const calificacion = promedio.replace('.', ',');
        return `Te atiende: ${nombre}, ${calificacion} estrellas, ${resenas}`;
      },
      etiquetaTeAtiendeCualquiera: 'Te atiende: te asignamos uno al confirmar',
      etiquetaTotal: (precio: string, exacto: boolean) => {
        const monto = (exacto ? montoExacto(precio) : montoCorto(precio)).replace('.', ',');
        return `Total: ${monto} dólares`;
      },
      servicio: 'Servicio',
      teAtiende: 'Te atiende',
      teAsignamosUno: 'Te asignamos uno al confirmar',
      total: 'Total',
      paraTuBarbero: 'Para tu barbero',
      paraTuBarberoAyuda: (barbero: string) => `Opcional. ${barbero} lo verá antes de tu cita.`,
      paraTuBarberoAyudaCualquiera: 'Opcional. Tu barbero lo verá antes de tu cita.',
      notasEtiqueta: 'Notas',
      pistaNotasEjemplo: 'Ej. Bajito a los lados y sin tocar el largo de arriba.',
      fotoAgregar: 'Agregar foto de referencia',
      fotoSubtitulo: 'Un corte que te guste o tu Pruébatelo',
      fotoAdjunta: 'Foto adjunta · Se sube al confirmar',
      fecha: 'Fecha',
      hora: 'Hora',
      duracion: 'Duración',
      precio: 'Precio',
      notas: 'Notas (opcional)',
      pistaNotas: 'Cuéntale algo a tu barbero.',
      contador: (usados: number, maximo: number) => `${usados}/${maximo}`,
      etiquetaContador: (usados: number, maximo: number) => `${usados} de ${maximo} caracteres`,
      confirmar: 'Confirmar cita',
      otraHora: 'Elegir otra hora',
      sinHora: 'Falta elegir la fecha y la hora.',
      // Plazo de cancelación (RN-13, T9.13, T8.59): fecha relativa sin mencionar "gratis".
      // D-145: con menos de una hora de plazo, y cuando ya venció.
      soloPuedesCancelarHasta: (hora: string) => `Solo puedes cancelar hasta las ${hora}`,
      yaNoPodrasCancelar: 'Con esta hora ya no podrás cancelar ni cambiarla desde la app',
      barberiaLejos: (km: number) => `Esta barbería está a ${km} km de ti.`,
      puedesCancelarHoy: (hora: string) => `Puedes cancelar hasta hoy ${hora}.`,
      puedesCancelarManana: (hora: string) => `Puedes cancelar hasta mañana ${hora}.`,
      puedesCancelarHora: (hora: string) => `Puedes cancelar hasta las ${hora}.`,
      puedesCancelarDiaHora: (dia: string, hora: string) =>
        `Puedes cancelar hasta el ${dia} a las ${hora}.`,
      pagoPorConfirmar:
        'Si tu reserva requiere anticipo, verás el importe y las condiciones antes de pagar.',
      pagoEnBarberia: 'Pagas en la barbería al terminar tu corte.',
      // T10.323, D-146: con anticipo, los importes van en el ticket y hay un solo texto de plazo.
      pagasAhora: 'Pagas ahora',
      enBarberia: 'En la barbería',
      reservarYPagar: 'Reservar y pagar',
      etiquetaReservarYPagar: (monto: string) => `Reservar y pagar $${monto}`,
      tendrasMinutos: (minutos: number) =>
        minutos === 1 ? 'Tendrás 1 minuto para pagar.' : `Tendrás ${minutos} minutos para pagar.`,
      devolucionHoy: (hora: string) => `Devolución completa si cancelas hasta hoy, ${hora}`,
      devolucionManana: (hora: string) => `Devolución completa si cancelas hasta mañana, ${hora}`,
      devolucionDiaHora: (dia: string, hora: string) =>
        `Devolución completa si cancelas hasta el ${dia}, ${hora}`,
      soloDevolucionHasta: (hora: string) =>
        `Solo puedes cancelar y recuperar tu anticipo hasta las ${hora}`,
      yaNoHayDevolucion:
        'Con esta hora ya no podrás cancelar ni cambiarla desde la app, y el anticipo no se devuelve si no puedes ir.',
      calculandoPago: 'Calculando el pago',
    },
    exito: {
      // App 2.0 (70:566): "¡*Cita* lista!".
      titulo: ['¡', 'Cita', ' lista!'] as const,
      subtitulo: (barberia: string) => `Te esperamos en ${barberia}.`,
      cuando: (dia: string, hora: string) => `${dia} · ${hora}`,
      diaCorto: (diaSemana: string, dia: string, mes: string) => `${diaSemana} ${dia} ${mes}`,
      // Ticket (D-119): día de la semana completo, «Martes 22 dic».
      diaLargo: (diaSemana: string, dia: string, mes: string) => `${diaSemana} ${dia} ${mes}`,
      detalle: (servicio: string, barbero: string, duracion: string) =>
        `${servicio} con ${barbero} · ${duracion}`,
      etiquetaTicket: (estado: string, cuando: string, detalle: string) =>
        `${estado}, ${cuando}, ${detalle}`,
      cargando: 'Cargando tu cita',
      estados: {
        PENDIENTE: 'Pendiente',
        CONFIRMADA: 'Confirmada',
        COMPLETADA: 'Completada',
        CANCELADA: 'Cancelada',
        AUSENTE: 'Ausente',
      },
      // D-143: para el cliente, PENDIENTE es que falta el anticipo. El barbero sigue con `estados`.
      estadosCliente: {
        PENDIENTE: 'Falta pagar',
        CONFIRMADA: 'Confirmada',
        COMPLETADA: 'Completada',
        CANCELADA: 'Cancelada',
        AUSENTE: 'Ausente',
      },
      anadirCalendario: 'Añadir al calendario',
      sello: 'RESERVADO',
      fotoLista: 'Tu foto de referencia ya quedó adjunta a esta cita.',
      sinAnticipo: 'Al final no se te pide anticipo: pagas en la barbería.',
      verMiCita: 'Ver mi cita',
      volverExplorar: 'Volver a Explorar',
      // Sin la cita en la caché: el éxito no la pide; "Ver mi cita" abre su detalle.
      sinDetalle: 'Tu cita se creó. Pronto podrás verla en Mis citas.',
    },
  },
  // Foto de referencia de una cita (RES-14, RN-31, CU-07 A6): Resumen 70:410, Cita lista 70:556 y
  // Detalle 72:590. El recuadro vacío es 72:838; la foto elegida no tiene nodo propio.
  fotoReferencia: {
    agregar: 'Agrega una foto de referencia',
    titulo: 'Foto de referencia',
    ayuda: 'Tu barbero la verá antes de tu cita.',
    etiquetaFoto: 'Tu foto de referencia',
    cambiar: 'Cambiar',
    quitar: 'Quitar',
    // Visor de la foto completa (D-119).
    verCompleta: 'Ver foto completa',
    cerrarVisor: 'Cerrar foto',
    visorCargando: 'Cargando tu foto',
    visorError: 'No pudimos mostrar tu foto.',
    reintentar: 'Reintentar',
    subiendo: 'Subiendo tu foto',
    noSePudoPreparar: 'No pudimos abrir esa foto. Prueba con otra.',
    // Resumen: la cita se creó, pero la foto no subió (CU-07 A6).
    falloAlReservar:
      'Tu cita está reservada. Puedes volver a subir la foto desde el detalle de la cita.',
    // D-105: quitar la foto guardada se confirma (borra datos en la API).
    hojaQuitar: {
      titulo: ['Quitar ', 'foto.'] as const,
      texto: 'Tu barbero dejará de ver esta foto de referencia. Puedes subir otra cuando quieras.',
      confirmar: 'Quitar foto',
      cancelar: 'Volver',
    },
    // PUT y DELETE /citas/:id/foto-referencia: textos propios para algunos códigos.
    errores: {
      DATOS_INVALIDOS: 'Esa imagen no sirve. Usa una foto JPEG o PNG de hasta 5 MB.',
      TRANSICION_INVALIDA: 'Esta cita ya empezó o cambió de estado: no admite foto de referencia.',
      NO_ENCONTRADO: 'No encontramos esta cita. Puede que ya no exista o que no sea de tu cuenta.',
    } as Record<string, string>,
  },
  // Mis citas (App 2.0: 71:509, 71:567 y 71:657; RES-07, RES-08, HU-RES-03).
  misCitas: {
    // "Mis *citas.*"
    titulo: ['Mis ', 'citas.'] as const,
    pestanas: { proximas: 'Próximas', historial: 'Historial' },
    filtros: {
      todas: 'Todas',
      completadas: 'Completadas',
      canceladas: 'Canceladas',
      ausencias: 'Ausencias',
    },
    etiquetaFiltros: 'Filtrar el historial',
    eseMismoDia: 'Ese mismo día',
    masAdelante: 'Más adelante',
    reservarOtraCita: 'Reservar otra cita',
    pistaCita: 'Abre el detalle de la cita',
    reservarDeNuevo: 'Reservar de nuevo',
    etiquetaReservarDeNuevo: (barberia: string) => `Reservar de nuevo en ${barberia}`,
    calificaTuVisita: 'Califica tu visita',
    etiquetaCalificaTuVisita: (barberia: string) => `Califica tu visita a ${barberia}`,
    verTuResena: 'Ver tu reseña',
    etiquetaVerTuResena: (barberia: string) => `Ver tu reseña de ${barberia}`,
    faltan: (dias: number) => (dias <= 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`),
    conBarbero: (servicio: string, barbero: string) => `${servicio} con ${barbero}`,
    conHora: (texto: string, hora: string) => `${texto} · ${hora}`,
    // Historial, cita completada (D-121): «Fade alto + diseño con Kevin C. · $9.00».
    conPrecio: (texto: string, precio: string) => `${texto} · ${precio}`,
    enBarberia: (barberia: string, texto: string) => `${barberia} · ${texto}`,
    etiquetaCita: (estado: string, cuando: string, barberia: string, detalle: string) =>
      `${estado}, ${cuando}, ${barberia}, ${detalle}`,
    cargando: 'Cargando tus citas',
    reintentar: 'Reintentar',
    errorMas: 'No pudimos cargar más citas.',
    vacioTitulo: 'Aún no tienes citas.',
    vacioTexto: 'Reserva la primera: elige barbería, barbero y hora en segundos.',
    explorar: 'Explorar barberías',
    sinHistorialTitulo: 'Nada por aquí.',
    sinHistorial: {
      todas: 'Tus citas completadas, canceladas y ausencias aparecerán aquí.',
      completadas: 'Aún no tienes citas completadas.',
      canceladas: 'No tienes citas canceladas.',
      ausencias: 'No tienes ausencias.',
    },
  },
  // Contacto con la barbería fuera de plazo (T8.29).
  contactoBarberia: {
    llamar: 'Llamar',
    whatsapp: 'WhatsApp',
    sinApp: 'No pudimos abrir esa aplicación en tu teléfono.',
  },
  // Detalle de una cita (App 2.0: 72:590, hoja 72:641, fuera de plazo 72:696 y cancelada 72:751;
  // RES-09, RES-10, RN-13, HU-RES-02).
  devolucion: {
    estados: {
      EN_REVERSO: 'Procesando devolución',
      PENDIENTE: 'Reembolso pendiente',
      MARCADA: 'Reembolso enviado',
      RECIBIDA: 'Reembolso recibido',
      RECLAMADA: 'Reembolso reclamado',
      REVERTIDA: 'Anticipo devuelto',
      VENCIDA: 'Reembolso vencido',
    },
    monto: (monto: string) => `Monto: $${monto}`,
    plazo: (fecha: string) => `Plazo de la barbería: ${fecha}`,
    cobrado: (fecha: string) => `Anticipo cobrado el ${fecha}`,
    cancelada: (fecha: string) => `Cita cancelada el ${fecha}`,
    politica: (fecha: string, texto: string) => `Aceptaste la política el ${fecha}. ${texto}`,
    evento: (estado: string, fecha: string) => `${estado} · ${fecha}`,
    comprobante: (numero: string) => ` · Comprobante ${numero}`,
    automatico: ' · Cerrado por falta de respuesta',
    responderHasta: (fecha: string) => `Puedes responder hasta el ${fecha}.`,
    recibi: 'Lo recibí',
    noRecibi: 'No lo recibí',
    errores: { TRANSICION_INVALIDA: 'La devolución cambió. Revisa el estado actualizado.' },
  },
  detalleCita: {
    cargando: 'Cargando tu cita',
    reintentar: 'Reintentar',
    precio: 'Precio',
    pagasEnBarberia: 'Pagas en la barbería',
    anticipoPagado: 'Anticipo pagado',
    pagadoConAnticipo: 'Pagado con tu anticipo',
    comoLlegar: (barberia: string) => `Cómo llegar a ${barberia}`,
    llamarA: (barberia: string) => `Llamar a ${barberia}`,
    etiquetaMapa: 'Mapa',
    etiquetaLlamar: 'Llamar',
    whatsappA: (barberia: string) => `Escribir por WhatsApp a ${barberia}`,
    etiquetaWhatsapp: 'WhatsApp',
    paraTuBarbero: 'Para tu barbero',
    etiquetaCalendario: 'Calendario',
    cambiarBarbero: {
      titulo: ['Cambiar de\n', 'barbero.'] as const,
      ayuda: 'Verás el cambio antes de confirmarlo.',
      ahora: 'Ahora',
      libre: (hora: string) => `Libre a las ${hora}`,
      otraHora: (hora: string, otra: string) => `${hora} no disponible · ${otra} sí`,
      sinHoras: 'Sin horas ese día',
    },
    cambiarCita: {
      boton: 'Cambiar cita',
      titulo: ['¿Qué quieres\n', 'cambiar?'] as const,
      cerrar: 'Volver a la cita',
    },
    cambiarHora: 'Cambiar hora',
    cancelar: 'Cancelar cita',
    reprogramar: {
      tituloFechaHora: ['Elige nueva\n', 'hora.'] as const,
      cambiarBarbero: 'Cambiar barbero',
      barberoActual: 'Barbero',
      elegirBarberoTitulo: ['¿Con quién te\n', 'atiendes?'] as const,
      elegirBarberoCerrar: 'Cerrar selección de barbero',
      barberoInactivo: 'Tu barbero anterior ya no está disponible para este servicio. Elige otro.',
      tituloConfirmar: ['Confirma el\n', 'cambio.'] as const,
      antes: 'Antes',
      despues: 'Después',
      servicioConservado: (servicio: string, duracion: string, precio: string) =>
        `${servicio} · ${duracion} · ${precio}`,
      anticipoConservado: (monto: string) => `Tu anticipo de $${monto} se conserva.`,
      avisoSinCancelacion: 'Con esta hora ya no podrás cancelar ni cambiarla desde la app',
      confirmar: 'Confirmar cambio',
      otraHora: 'Elegir otra hora',
      volverCita: 'Volver a la cita',
      avisoExito: 'Cita reprogramada',
      // D-146: cambió también el servicio.
      avisoExitoServicio: 'Cita actualizada',
      servicioNoDisponible: 'Este servicio ya no está disponible.',
      // T8.29: el número va en los botones "Llamar" y "WhatsApp", no en el texto.
      fueraDePlazo: (conContacto: boolean) =>
        conContacto
          ? 'Ya pasó el límite para cambiar esta cita en línea. Comunícate con la barbería.'
          : 'Ya pasó el límite para cambiar esta cita en línea. Llama a la barbería.',
      cargando: 'Cargando el cambio de cita',
      sinHora: 'Falta elegir la nueva fecha y hora.',
    },
    fueraDePlazo: (conContacto: boolean) =>
      conContacto
        ? 'Ya pasó el límite para cancelar. Comunícate con la barbería.'
        : 'Ya pasó el límite para cancelar. Llama a la barbería.',
    // La <cita> no dice quién canceló: solo cuándo y el motivo.
    canceladaEl: (fecha: string, motivo: string | null) =>
      motivo ? `Cancelada el ${fecha} · ${motivo}` : `Cancelada el ${fecha}.`,
    fechaCorta: (dia: string, mes: string) => `${dia} ${mes}`,
    reservarDeNuevo: 'Reservar de nuevo',
    // E4B.L, D-80: la barbería canceló con menos de 2 horas; una cancelada no se reprograma (D-71).
    canceladaTardia:
      'La barbería canceló tu cita con poco aviso. Elige otra hora con el mismo servicio y barbero.',
    elegirOtraHora: 'Elegir otra hora',
    calificaTuVisita: 'Califica tu visita',
    verTuResena: 'Ver tu reseña',
    noEncontradaTitulo: 'No encontramos esta cita',
    irMisCitas: 'Ir a Mis citas',
    sinApp: 'No pudimos abrir esa aplicación en tu teléfono.',
    // Plazo (D-59): "Puedes cancelar hasta el mar 1 dic a las 08:30."
    puedesCancelarHasta: (dia: string, hora: string) =>
      `Puedes cancelar hasta el ${dia} a las ${hora}.`,
    // Cambiar servicio (O6, E4D.H, D-83, RN-CS-A, RN-CS-B).
    cambiarServicio: {
      boton: 'Cambiar servicio',
      titulo: ['Cambiar el ', 'servicio.'] as const,
      // D-143: el texto nombra al barbero.
      subtitulo: (barbero: string) => `Elige otro servicio de ${barbero}.`,
      nuevoHorario: (desde: string, hasta: string, precio: string) =>
        `De ${desde} a ${hasta} · ${precio}`,
      noCabeHora: (duracion: string, hora: string) => `Con ${duracion} no cabe a las ${hora}.`,
      cruceHora: (duracion: string, hora: string) =>
        `Con ${duracion} choca con otra cita tuya a las ${hora}.`,
      // D-146: abre Fecha y hora con el servicio elegido.
      elegirOtraHora: 'Elegir otra hora',
      cargando: 'Cargando servicios disponibles',
      reintentar: 'Reintentar',
      sinOpciones: 'Este barbero no tiene otros servicios disponibles.',
      actual: 'Actual',
      anticipoSupera: (anticipo: string) => `El anticipo pagado ($${anticipo}) supera este precio.`,
      anticipoNota: (anticipo: string) =>
        `Tu anticipo de $${anticipo} se descuenta del nuevo precio sin cobrarte otro anticipo.`,
      anticipoNotaPersonal: (anticipo: string) =>
        `El anticipo pagado de $${anticipo} se descuenta del nuevo precio.`,
      confirmar: 'Confirmar cambio',
      cancelar: 'Cancelar',
      noCabePersonal:
        'Este servicio no cabe en el horario actual porque choca con otra cita o cierre.',
      avisoExito: 'Servicio actualizado.',
      mensajes: {
        CANCELACION_TARDIA: 'Ya pasó el plazo para cambiar el servicio. Llama a la barbería.',
        TRANSICION_INVALIDA: 'Solo puedes cambiar el servicio cuando la cita está confirmada.',
        SERVICIO_NO_OFRECIDO: 'Este barbero no ofrece el servicio elegido.',
        RECURSO_INACTIVO: 'Este servicio ya no está disponible.',
        ANTICIPO_SUPERA_PRECIO: 'El anticipo pagado supera el precio del servicio elegido.',
        NO_ENCONTRADO: 'No encontramos esta cita o el servicio.',
      } as Record<string, string>,
    },
    // Agregar al calendario (D-59): evento "Cita en <barbería>".
    agregarAlCalendario: 'Agregar al calendario',
    tituloEvento: (barberia: string) => `Cita en ${barberia}`,
    notasEvento: (servicio: string, barbero: string) => `${servicio} con ${barbero}`,
    sinCalendario: 'No pudimos abrir el calendario en tu teléfono.',
    hoja: {
      // "¿Cancelar tu *cita?*" (72:684).
      titulo: ['¿Cancelar tu ', 'cita?'] as const,
      texto: 'Tu horario se libera de inmediato para que otra persona pueda reservarlo.',
      motivo: 'Motivo (opcional)',
      pistaMotivo: 'Cuéntanos qué pasó',
      confirmar: 'Sí, cancelar cita',
      mantener: 'Mantener cita',
    },
  },
  // Agenda del barbero (App 2.0: Hoy 60:151, sin citas 77:1047 y Semana 77:1120; AGE-01 a AGE-03,
  // AGE-06, AGE-11, HU-AGE-01).
  agenda: {
    premium: {
      ahora: 'Ahora',
      siguiente: 'Siguiente',
      restante: (reloj: string) => `Quedan ${reloj}`,
      empiezaEn: (reloj: string) => `En ${reloj}`,
      completar: 'Completar',
      llamar: 'Llamar',
      ficha: 'Ficha',
      ausente: 'Ausente',
      sinMarcador: 'No pudimos abrir el marcador en tu teléfono.',
      acciones: 'Acciones de agenda',
      cerrarAcciones: 'Cerrar acciones de agenda',
      pausa: 'Pausa rápida',
      progreso: (hechas: number, total: number) =>
        `${hechas} de ${total} ${total === 1 ? 'cita completada' : 'citas completadas'}`,
      fraccionCitas: (hechas: number, total: number) => `${hechas}/${total}`,
    },
    // Hoja al tocar un tramo libre de la línea de tiempo (D-107, T10.106).
    tramoLibre: {
      titulo: (desde: string, hasta: string) => `Libre de ${desde} a ${hasta}`,
      cerrar: 'Cerrar opciones del horario libre',
      registrarAqui: 'Registrar cita aquí',
    },
    // "Hoy, *Andrés*"
    titulo: (nombre: string) => ['Hoy, ', { texto: nombre }] as const,
    // Otro día abierto desde Semana: "Jueves *17*", o «Ayer» y «Mañana».
    tituloDia: (diaSemana: string, dia: string) => [`${diaSemana} `, { texto: dia }] as const,
    tituloAyer: [{ texto: 'Ayer' }] as const,
    tituloManana: [{ texto: 'Mañana' }] as const,
    volverHoy: 'Volver a hoy',
    volverHoyCorto: 'Hoy',
    miPerfil: 'Mi perfil',
    cargando: 'Cargando tu agenda',
    reintentar: 'Reintentar',
    resumen: {
      citas: (total: number) => (total === 1 ? 'cita' : 'citas'),
      citasPorAtender: (cantidad: number) =>
        `${cantidad} ${cantidad === 1 ? 'cita' : 'citas'} por atender`,
      ocupacion: 'ocupación',
    },
    etiquetaResumen: (valor: string, texto: string) => `${valor} ${texto}`,
    gananciasHoy: (cortes: number, ingresos: string) =>
      `Hoy: ${cortes === 1 ? '1 corte' : `${cortes} cortes`} · $${ingresos}`,
    gananciasDia: (cortes: number, ingresos: string) =>
      `${cortes === 1 ? '1 corte' : `${cortes} cortes`} · $${ingresos}`,
    enCurso: 'En curso',
    proxima: 'Próxima',
    marcasCliente: {
      PRIMERA_VISITA: 'Primera visita',
      FRECUENTE: 'Frecuente',
      AUSENCIAS: 'Ausencias',
      VOLVIO: 'Volvió',
    },
    cliente: 'Cliente',
    servicio: (servicio: string, minutos: number) => `${servicio} · ${minutos} min`,
    libreHasta: (hasta: string) => `Libre hasta las ${hasta}`,
    etiquetaLibre: (desde: string, hasta: string) => `Libre de ${desde} a ${hasta}`,
    pistaLibre: 'Registra una cita o bloquea este horario',
    bloqueado: (motivo: string | null) => (motivo ? `Bloqueado · ${motivo}` : 'Bloqueado'),
    etiquetaBloqueo: (desde: string, hasta: string, texto: string) =>
      `De ${desde} a ${hasta}, ${texto}`,
    etiquetaAhora: (hora: string) => `Ahora, ${hora}`,
    // Agenda en lista (D-108, T10.109). Una sola marca del cliente por cita, como palabra.
    lista: {
      abreA: (hora: string) => `Abre a las ${hora}`,
      cierre: (hora: string) => `Cierre · ${hora}`,
      libreRango: (desde: string, hasta: string) => `Libre · ${desde} – ${hasta}`,
      etiquetaLibreSinAccion: (desde: string, hasta: string) =>
        `Libre de ${desde} a ${hasta}. Sin conexión: por ahora no se puede registrar ni bloquear`,
      rangoBloqueo: (desde: string, hasta: string) => `${desde} – ${hasta}`,
      // Grupo plegado de Hoy (T10.110): todo lo que terminó antes de ahora.
      antes: (desde: string, hasta: string, citas: number) =>
        `Antes · ${desde} – ${hasta} · ${citas === 0 ? 'sin citas' : citas === 1 ? '1 cita' : `${citas} citas`}`,
      etiquetaAntes: (desde: string, hasta: string, citas: number) =>
        `Antes, de ${desde} a ${hasta}, ${citas === 0 ? 'sin citas' : citas === 1 ? '1 cita' : `${citas} citas`}`,
      // Cita confirmada que ya terminó y sigue sin cerrar (RN-20): sale del grupo «Antes».
      sinCerrar: 'Sin cerrar',
      sinCerrarAccesible: 'sin cerrar',
      pistaAntesCerrado: 'Muestra lo que ya pasó',
      pistaAntesAbierto: 'Oculta lo que ya pasó',
      marca: {
        AUSENCIAS: 'Ausencias',
        PRIMERA_VISITA: 'Nuevo',
        VOLVIO: 'Volvió',
        FRECUENTE: 'Frecuente',
      },
      marcaAccesible: {
        AUSENCIAS: 'con ausencias anteriores',
        PRIMERA_VISITA: 'cliente nuevo',
        VOLVIO: 'volvió',
        FRECUENTE: 'cliente frecuente',
      },
      estado: { COMPLETADA: 'Completada', AUSENTE: 'Ausente', PENDIENTE: 'Pendiente' },
      estadoAccesible: { COMPLETADA: 'completada', AUSENTE: 'ausente', PENDIENTE: 'pendiente' },
      destacadaAccesible: { enCurso: 'en curso', proxima: 'próxima' },
      duracionCorta: (minutos: number) => {
        if (minutos < 60) return `${minutos} min`;
        const resto = minutos % 60;
        return resto === 0 ? `${minutos / 60} h` : `${Math.floor(minutos / 60)} h ${resto} min`;
      },
      duracionAccesible: (minutos: number) => {
        const horas = Math.floor(minutos / 60);
        const resto = minutos % 60;
        const partes = [
          horas > 0 ? `${horas} ${horas === 1 ? 'hora' : 'horas'}` : null,
          resto > 0 ? `${resto} ${resto === 1 ? 'minuto' : 'minutos'}` : null,
        ];
        return partes.filter(Boolean).join(' ');
      },
    },
    vacioTitulo: 'Hoy no tienes citas',
    vacioPasado: 'Este día no tuviste citas.',
    vacioFuturo: 'Aún no hay citas este día.',
    vacioTexto: 'Si no vas a estar, bloquea tu horario para que nadie reserve.',
    diaBloqueado: 'Día bloqueado',
    bloquearHorario: 'Bloquear horario',
    pausa: 'Tomar pausa',
    registrarCita: 'Registrar cita',
    pistaRegistrarCita: 'Registra una cita para un cliente',
    semana: {
      // "Tu *semana.*"
      titulo: ['Tu ', 'semana.'] as const,
      rango: (desde: string, hasta: string) => `${desde} al ${hasta}`,
      citas: (total: number) =>
        total === 0 ? 'Sin citas' : total === 1 ? '1 cita' : `${total} citas`,
      noTrabajas: 'No trabajas',
      bloqueado: (motivo?: string | null) => (motivo ? `Bloqueado · ${motivo}` : 'Bloqueado'),
      todaBarberia: (motivo?: string | null) =>
        motivo ? `Toda la barbería · ${motivo}` : 'Toda la barbería',
      sinCerrarDia: (total: number) => `${total} sin cerrar`,
      porAtenderCorto: (total: number) => `${total} por atender`,
      tiempoLibre: (minutos: number): string | null => {
        if (minutos <= 0) return null;
        const horas = Math.floor(minutos / 60);
        const resto = minutos % 60;
        if (horas > 0 && resto > 0) return `${horas} h ${resto} min libres`;
        if (horas > 0) return `${horas} h libres`;
        return `${resto} min libres`;
      },
      horario: (inicio: string, fin: string) => `${inicio}–${fin}`,
      porcentaje: (fraccion: number) => `${Math.round(fraccion * 100)}%`,
      ocupacionResumen: (fraccion: number) => `${Math.round(fraccion * 100)} % de ocupación`,
      sinDato: '—',
      ingresosEtiqueta: 'ganado',
      ingresosValor: (ingresos: string) => `$${ingresos}`,
      etiquetaIngresos: (ingresos: string) => `$${ingresos} ganados esta semana`,
      etiquetaRelativa: (desplazamiento: number) => {
        if (desplazamiento === 0) return 'Esta semana';
        if (desplazamiento === 1) return 'Próxima semana';
        if (desplazamiento === -1) return 'Semana pasada';
        return desplazamiento > 1
          ? `En ${desplazamiento} semanas`
          : `Hace ${Math.abs(desplazamiento)} semanas`;
      },
      semanaAnterior: 'Semana anterior',
      semanaSiguiente: 'Semana siguiente',
      leyenda: {
        citas: 'Citas',
        pausaOBloqueo: 'Pausa o bloqueo',
        ahora: 'Ahora',
      },
      etiquetaDia: (
        fecha: string,
        texto: string,
        datoDerecho?: string | null,
        horario?: string | null,
      ) => {
        const partes = [fecha, ...(horario ? [horario] : []), texto];
        if (datoDerecho) partes.push(datoDerecho);
        return partes.join(', ');
      },
      pistaDia: 'Abre la agenda de ese día',
      sinCerrar: (total: number, esSemanaActual = true) => {
        const cual = esSemanaActual ? 'esta' : 'esa';
        return total === 1
          ? `Tienes 1 cita de ${cual} semana sin cerrar.`
          : `Tienes ${total} citas de ${cual} semana sin cerrar.`;
      },
    },
    pistaCita: 'Abre el detalle de la cita',
    // Frase bajo el saludo de Hoy (D-104).
    contexto: {
      proxima: (hora: string) => `Tu próxima cita es a las ${hora}`,
      atendiendo: (nombre: string) => `Estás atendiendo a ${nombre}`,
      atendiendoSinNombre: 'Estás atendiendo una cita',
      diaLibre: 'Día libre',
      jornadaTerminada: 'Jornada terminada',
    },
    // Cierre del día en Hoy (D-104, T10.92).
    cierre: {
      titulo: 'Cierre del día',
      ausentes: (cantidad: number) => `${cantidad} ${cantidad === 1 ? 'ausente' : 'ausentes'}`,
      porCerrar: 'Por cerrar',
      porCerrarTotal: (total: number) => `Por cerrar · ${total}`,
      sinPendientes: 'Todo cerrado. Buen trabajo hoy.',
      verDiaCompleto: 'Ver el día completo',
      ocultarDia: 'Ocultar el día completo',
    },
    // Tarjeta de la primera cita sin cerrar en Hoy (D-104, T10.91).
    tarjetaSinCerrar: {
      titulo: 'Sin cerrar',
      verTodas: 'Ver todas',
      etiqueta: (cliente: string, cuando: string, servicio: string) =>
        `Cita sin cerrar: ${cliente}, ${cuando}, ${servicio}`,
    },
    // Pista del acceso a Citas sin cerrar desde Semana (AGE-11, RN-20).
    pistaSinCerrar: 'Abre las citas sin cerrar',
    // Avisos breves tras confirmar acciones del barbero (D-26).
    avisosBreves: {
      citaGuardada: 'Cita guardada.',
      citaCompletada: 'Cita completada.',
      citaAusente: 'Cita marcada como ausente.',
      citaCancelada: 'Cita cancelada.',
      servicioCambiado: 'Servicio actualizado.',
      horarioBloqueado: 'Horario bloqueado.',
      // D-80: la barbería pide aprobación; el horario queda apartado mientras tanto.
      bloqueoPorAprobar: 'Enviamos tu bloqueo al dueño para que lo apruebe.',
      bloqueoQuitado: 'Bloqueo quitado.',
    },
  },
  // Citas sin cerrar (App 2.0: 79:1421; AGE-11, RN-20).
  citasSinCerrar: {
    // "Citas sin *cerrar.*"
    titulo: ['Citas sin ', 'cerrar.'] as const,
    aviso: 'Pasaron más de 24 horas. Marca qué ocurrió.',
    cargando: 'Cargando las citas sin cerrar',
    reintentar: 'Reintentar',
    vacioTitulo: 'Todo al día',
    vacioTexto: 'No tienes citas sin cerrar.',
    // "Mar 24 nov · 17:00" (en mayúsculas por el estilo)
    cuando: (dia: string, hora: string) => `${dia} · ${hora}`,
    ausente: 'Ausente',
    completar: 'Completar',
    etiquetaCita: (cliente: string, cuando: string) => `${cliente}, ${cuando}`,
    pistaCita: 'Abre el detalle de la cita',
  },
  // Detalle de una cita del barbero (App 2.0: iniciada 77:1228, futura 77:1283 y hoja de cancelar
  // 77:1330; T4.7; AGE-04, AGE-05, RN-14, RN-17, RN-19, D-41).
  citaBarbero: {
    cargando: 'Cargando la cita',
    reintentar: 'Reintentar',
    // Cita reasignada a otro barbero o que ya no es suya (ADM-09): solo lectura.
    noEncontradaTitulo: 'Esta cita ya no está en tu agenda',
    noEncontradaTexto:
      'Es posible que se haya reasignado a otro barbero o que ya no exista. No necesitas hacer nada.',
    irHoy: 'Volver a Hoy',
    cliente: 'Cliente',
    // "Vie 27 nov · 10:30 a 11:15"
    cuando: (dia: string, desde: string, hasta: string) => `${dia} · ${desde} a ${hasta}`,
    enCurso: (minutos: number) =>
      minutos <= 1 ? 'En curso · queda 1 min' : `En curso · quedan ${minutos} min`,
    sinCerrar: 'Esta cita terminó hace más de un día y sigue sin cerrar.',
    sinTelefono: 'Sin teléfono',
    llamar: 'Llamar',
    llamarA: (cliente: string, telefono: string) => `Llamar a ${cliente}, ${telefono}`,
    whatsapp: 'WhatsApp',
    whatsappA: (cliente: string, telefono: string) =>
      `Escribir por WhatsApp a ${cliente}, ${telefono}`,
    sinApp: 'No pudimos abrir el marcador en tu teléfono.',
    sinWhatsapp: 'No pudimos abrir WhatsApp en tu teléfono.',
    servicio: 'Servicio',
    duracion: 'Duración',
    precio: 'Precio',
    anticipo: 'Anticipo pagado',
    pagado: 'Pagado',
    pagadoValor: (metodo: string, monto: string) => `${metodo} · ${monto}`,
    motivoAjuste: 'Motivo del ajuste',
    motivoCancelacion: 'Motivo de la cancelación',
    // Ficha de estilo (GET /citas/:id/ficha-estilo; AGE-12, IA-06, D-38).
    fichaEstilo: 'Ficha de estilo',
    sinNotas: 'Sin notas.',
    fotoReferencia: 'Foto de referencia del cliente',
    // "Último servicio: Degradado con Andrés, 30 oct"
    ultimoServicio: (servicio: string, barbero: string, fecha: string) =>
      `Último servicio: ${servicio} con ${barbero}, ${fecha}`,
    sinUltimoServicio: 'Último servicio: ninguno registrado.',
    cargandoFicha: 'Cargando la ficha de estilo',
    errorFicha: 'No pudimos cargar la ficha de estilo.',
    completar: 'Completar',
    cambiarServicio: 'Cambiar servicio',
    marcarAusente: 'Marcar ausente',
    // Confirmación de Ausente (D-105): no se puede deshacer.
    hojaAusente: {
      // "Marcar *ausente.*"
      titulo: ['Marcar ', 'ausente.'] as const,
      texto: (cliente: string) =>
        `Se registrará la ausencia de ${cliente}. La cita queda cerrada y no se puede deshacer.`,
      confirmar: 'Marcar ausente',
      cancelar: 'Volver',
    },
    cancelar: 'Cancelar cita',
    completarDesde: (hora: string) => `Podrás completarla desde las ${hora}.`,
    sinAnticipo: 'Espera el anticipo del cliente para poder completarla.',
    hoja: {
      // "Cancelar la *cita.*" (77:1368)
      titulo: ['Cancelar la ', 'cita.'] as const,
      texto: (cliente: string | null) =>
        `El horario se libera de inmediato y avisamos a ${cliente ?? 'tu cliente'}.`,
      motivo: 'Motivo',
      pistaMotivo: 'Por qué se cancela',
      ayudaMotivo: 'Obligatorio. El cliente verá este motivo.',
      motivoVacio: 'Escribe el motivo de la cancelación.',
      motivoLargo: 'El motivo debe tener como máximo 200 caracteres.',
      confirmar: 'Sí, cancelar cita',
      mantener: 'Mantener cita',
    },
    // Códigos con un texto propio en el detalle y el pago del barbero.
    mensajes: {
      NO_ENCONTRADO:
        'No encontramos esta cita. Puede que ya no exista o que no esté asignada a ti.',
      TRANSICION_INVALIDA:
        'Esta cita ya cambió: se cerró, se canceló o ya empezó. Revisa su estado actual.',
      PAGO_YA_REGISTRADO: 'Esta cita ya tiene un pago registrado.',
      ACCESO_DENEGADO: 'Solo el barbero asignado puede cerrar esta cita.',
    },
  },
  // Registrar cita del barbero (Hueco 4, Figma 23:1981; T9.9; RES-16, D-66, D-67, RN-PNL-C).
  registrarCita: {
    // "Registrar *cita.*"
    titulo: ['Registrar ', 'cita.'] as const,
    subtitulo: 'Para un cliente con o sin cuenta.',
    servicio: 'Servicio',
    cargandoServicios: 'Cargando servicios',
    sinServicios: 'La barbería aún no tiene servicios activos.',
    fecha: 'Fecha',
    hora: 'Hora',
    cargandoHorarios: 'Cargando horarios',
    sinHorarios: 'Sin horario ese día',
    sinDiasDisponibles: 'No hay horarios disponibles en los próximos días.',
    pasos: {
      servicio: 'Servicio',
      fechaHora: ['Fecha y ', 'hora.'] as const,
      pronto: 'Lo antes posible',
      horaDeEntradaNoDisponible: 'Esa hora ya no está libre para este servicio',
      sinServiciosPropios: 'Aún no tienes servicios activos asignados.',
      cliente: 'Cliente',
      resumen: 'Resumen',
      cancelarRegistro: 'Cancelar registro',
      registrar: 'Registrar cita',
      registrada: 'Cita registrada',
      elegirCliente: 'Elige al cliente encontrado para continuar.',
      cambiar: 'Cambiar',
      cambiarBloque: (bloque: string) => `Cambiar ${bloque.toLowerCase()}`,
      sinNotas: 'Sin notas',
      servicioNoDisponible: 'Ese servicio ya no está disponible. Elige otro.',
      envioDudoso:
        'No pudimos confirmar si la cita se registró. Toca «Reintentar»: si ya existe, no se crea otra.',
      salirDudoso: {
        titulo: ['¿Salir ', 'sin confirmar?'] as const,
        texto: 'Puede que la cita ya esté registrada. Revisa Hoy antes de volver a intentarlo.',
        salir: 'Salir',
        seguir: 'Seguir aquí',
      },
      salir: {
        titulo: ['¿Descartar ', 'la cita?'] as const,
        texto: 'Se perderán los datos que ingresaste para esta cita.',
        descartar: 'Descartar',
        seguir: 'Seguir registrando',
      },
    },
    reintentar: 'Reintentar',
    zona: (zona: string) => `Horas de la barbería (${zona}).`,
    cliente: 'Cliente',
    telefono: 'Teléfono',
    placeholderTelefono: '09XXXXXXXX',
    ayudaTelefono: 'Escribe el teléfono para buscar si ya es cliente de la barbería.',
    telefonoInvalido: 'Escribe el celular del cliente: 10 dígitos, empezando por 09',
    buscando: 'Buscando cliente',
    usarCliente: (nombre: string) => `Usar ${nombre}`,
    clienteElegido: (nombre: string) => `Cliente: ${nombre}`,
    quitarCliente: 'Quitar',
    nombre: 'Nombre del cliente',
    placeholderNombre: 'Nombre y apellido',
    nombreInvalido: 'Usa entre 2 y 50 caracteres',
    notasLargas: 'Las notas deben tener como máximo 200 caracteres.',
    esperaCliente: 'Espera a que terminemos de buscar al cliente.',
    notas: 'Notas',
    placeholderNotas: 'Opcional',
    guardar: 'Guardar cita',
    // Códigos con texto propio al registrar (errores.md).
    mensajes: {
      HORARIO_OCUPADO: 'Ese horario ya fue tomado. Elige otro.',
      BARBERO_NO_DISPONIBLE: 'No estás disponible en ese horario. Elige otro.',
      HORARIO_PASADO: 'Ese horario ya pasó. Elige otro.',
      FUERA_DE_HORARIO: 'Ese horario está fuera del horario de la barbería. Elige otro.',
      DATOS_INVALIDOS: 'Revisa los datos de la cita.',
      CRUCE_DEL_CLIENTE: 'Ese cliente ya tiene una cita a esa hora.',
      SERVICIO_NO_OFRECIDO: 'No ofreces este servicio. Elige otro.',
      RECURSO_INACTIVO: 'Este servicio ya no está disponible. Elige otro.',
      NO_ENCONTRADO: 'No encontramos el servicio o el cliente. Revisa los datos.',
    } as Record<string, string>,
  },
  // Registrar pago (App 2.0: 78:1113 y con ajuste 78:1152; T4.7; AGE-13, PAG-01, RN-32, RN-33, D-46).
  registrarPago: {
    // "Registrar *pago.*"
    titulo: ['Registrar ', 'pago.'] as const,
    subtitulo: (cliente: string, servicio: string) => `${cliente} · ${servicio}`,
    montoSugerido: 'Monto sugerido',
    metodo: 'Método de pago',
    metodos: {
      EFECTIVO: 'Efectivo',
      TRANSFERENCIA: 'Transferencia',
      DEUNA: 'DeUna',
      TARJETA: 'Tarjeta',
    },
    monto: 'Monto',
    motivoAjuste: 'Motivo del ajuste',
    pistaMotivo: 'Por qué cambia el monto',
    ayudaMotivo: 'Obligatorio: el monto es distinto al sugerido.',
    cubierto: 'El anticipo cubrió el precio: completa la cita sin registrar otro pago.',
    // Servicio realizado (RN-CS-C, D-105).
    servicio: 'Servicio',
    servicioReservado: (nombre: string) => `Reservado: ${nombre}`,
    otroServicio: '¿Hiciste otro servicio?',
    hojaServicio: {
      // "¿Qué servicio *hiciste?*"
      titulo: ['¿Qué servicio ', 'hiciste?'] as const,
      subtitulo:
        'Elige el servicio que le hiciste al cliente. El precio y el monto sugerido se actualizan.',
      reservado: 'Reservado',
      menorQueAnticipo: (anticipo: string) => `Menor que el anticipo pagado ($${anticipo})`,
      usar: 'Usar este servicio',
      cerrar: 'Cerrar',
    },
    completar: 'Completar cita',
    noDisponible: 'Esta cita ya no se puede completar.',
    volver: 'Volver a la cita',
    errores: {
      metodo: 'Elige el método de pago.',
      monto: 'Escribe un monto mayor que 0, con hasta 2 decimales. Por ejemplo: 9.00.',
      motivo: 'Escribe el motivo: el monto es distinto al sugerido.',
      motivoLargo: 'El motivo debe tener como máximo 200 caracteres.',
    },
  },
  bloqueos: {
    // "Bloquea un *horario.*" (78:1200)
    titulo: ['Bloquea un ', 'horario.'] as const,
    modos: { rango: 'Por horas', dia: 'Día completo', varios: 'Varios días' },
    permisoDiaCompleto: 'Para bloquear días completos, pídele permiso al propietario.',
    fechas: 'Fechas',
    variosDias: {
      sinSeleccion: 'Toca el primer y el último día.',
      dias: (total: number) => (total === 1 ? '1 día' : `${total} días`),
      hoyDesde: (hora: string) => `Hoy se bloquea desde las ${hora}.`,
      limiteDias: 'Puedes bloquear hasta 31 días seguidos.',
      revisandoCitas: 'Revisando citas en esas fechas…',
      citasEnRango: (total: number) =>
        total === 1
          ? 'Entre esos días tienes 1 cita. Resuélvela antes de bloquear.'
          : `Entre esos días tienes ${total} citas. Resuélvelas antes de bloquear.`,
      notaVarios: 'Los clientes no podrán reservar en esos días.',
      conCitas: 'Con citas',
      maximoSeguido: 'Hasta 31 días seguidos',
      mesAnterior: 'Mes anterior',
      mesSiguiente: 'Mes siguiente',
      sinCitas: 'sin citas',
      inicioRango: 'inicio del rango',
      finRango: 'fin del rango',
      unicoDia: 'día elegido',
      enRango: 'parte del rango',
      noDisponible: 'no disponible',
      diasSemana: ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'] as const,
    },
    fecha: 'Fecha',
    etiquetaFecha: (fecha: string) => `Bloquear el ${fecha}`,
    diaTira: {
      libre: 'Libre',
      cerrado: 'Cerrado',
      bloqueado: 'Bloqueado',
      citas: (total: number) => (total === 1 ? '1 cita' : `${total} citas`),
      etiqueta: (fecha: string, estado: string) => `${fecha}, ${estado}`,
    },
    desde: 'Desde',
    hasta: 'Hasta',
    sinHora: '--:--',
    sinElegir: 'sin elegir',
    etiquetaDesde: (hora: string) => `Desde, ${hora}`,
    etiquetaHasta: (hora: string) => `Hasta, ${hora}`,
    elegirDesde: 'Elegir hora de inicio',
    elegirHasta: 'Elegir hora de fin',
    horasEtiqueta: 'Hora',
    minutosEtiqueta: 'Minutos',
    usarHora: (hora: string) => `Usar ${hora}`,
    cerrarSelector: 'Cerrar selector de hora',
    sinHorasDisponibles: 'No hay horas disponibles',
    placeholderHora: 'HH:MM',
    cargandoHoras: 'Cargando horarios del día',
    sinJornada: 'Sin horario ese día',
    jornadaTerminada: 'Ya terminó la jornada',
    sinHorasLibres: 'No te quedan horas libres este día.',
    yaBloqueado: 'Ya tienes bloqueado ese horario.',
    eligeDesdePrimero: 'Elige primero la hora de inicio.',
    duraciones: {
      min30: '30 min',
      h1: '1 h',
      h2: '2 h',
      cierre: 'Hasta el cierre',
    },
    barraDia: {
      citas: (total: number) =>
        total === 0 ? 'sin citas' : total === 1 ? '1 cita' : `${total} citas`,
      resumen: (inicio: string, fin: string, citas: string, bloqueo: string | null) =>
        bloqueo
          ? `Jornada ${inicio} a ${fin}, ${citas}, bloqueo de ${bloqueo}`
          : `Jornada ${inicio} a ${fin}, ${citas}`,
      rangoBloqueo: (desde: string, hasta: string) => `${desde} a ${hasta}`,
      leyendaCitas: 'Citas',
      leyendaNoDisponible: 'Pausa o bloqueo',
      leyendaBloqueo: 'Este bloqueo',
    },
    antes: 'Antes',
    despues: 'Después',
    sinCitasAntes: 'Sin citas antes',
    sinCitasDespues: 'Sin citas después',
    citaHasta: (nombre: string, hora: string) => `${nombre}, hasta ${hora}`,
    citaA: (nombre: string, hora: string) => `${nombre}, ${hora}`,
    loQueQuedaDeHoy: 'Lo que queda de hoy',
    subtituloLoQueQueda: (desde: string, hasta: string) =>
      `El día ya empezó: se bloquea de ${desde} a ${hasta}.`,
    subtituloHoyAntesDeAbrir: (desde: string, hasta: string) =>
      `Se bloquea de ${desde} a ${hasta}.`,
    subtituloDiaCompleto: (inicio: string, fin: string) => `Jornada de ${inicio} a ${fin}.`,
    citasPendientesHoy: (total: number) =>
      total === 1
        ? 'Te queda 1 cita. Resuélvela antes de bloquear.'
        : `Te quedan ${total} citas. Resuélvelas antes de bloquear.`,
    citasPendientesDia: (total: number) =>
      total === 1
        ? 'Tienes 1 cita este día. Resuélvela antes de bloquear.'
        : `Tienes ${total} citas este día. Resuélvelas antes de bloquear.`,
    verCitas: 'Ver citas',
    bloquearCorto: 'Bloquear',
    solicitarCorto: 'Solicitar',
    rangoBarra: (desde: string, hasta: string) => `${desde} – ${hasta}`,
    proximosBloqueos: 'Próximos bloqueos',
    motivo: 'Motivo (opcional)',
    placeholderMotivo: 'Por ejemplo: cita médica',
    placeholderMotivoDia: 'Por ejemplo: vacaciones',
    nota: 'Los clientes no podrán reservar en ese horario.',
    notaDia: 'Los clientes no podrán reservar ese día.',
    notaPendiente:
      'Quedará pendiente de aprobación del propietario. El horario se aparta mientras tanto.',
    cierreOcupado:
      '«Hasta el cierre» no está disponible porque ya tienes citas o bloqueos más tarde ese día.',
    guardar: 'Guardar bloqueo',
    guardarRango: (desde: string, hasta: string) => `Bloquear ${desde} – ${hasta}`,
    solicitar: 'Solicitar bloqueo',
    solicitarRango: (desde: string, hasta: string) => `Solicitar ${desde} – ${hasta}`,
    verBloqueos: 'Ver mis bloqueos',
    errores: {
      hora: 'Usa el formato HH:MM, por ejemplo 16:00.',
      bloque: 'Usa horas en bloques de 15 minutos (:00, :15, :30 o :45).',
      orden: 'La hora final debe ser posterior a la inicial.',
      motivo: 'El motivo debe tener como máximo 200 caracteres.',
    },
    // Códigos con un texto propio en esta pantalla.
    mensajes: {
      HORARIO_PASADO: 'Ese horario ya pasó. Elige uno desde ahora.',
      ACCESO_DENEGADO: 'No tienes permiso para bloquear días completos. Pídeselo al propietario.',
      BLOQUEO_REPETIDO: 'Ya tienes bloqueado ese horario.',
    },
    // Conflicto (78:1277, D-42)
    conflicto: (total: number) =>
      total === 1
        ? 'Hay 1 cita en este rango. Resuélvela antes de bloquear.'
        : `Hay ${total} citas en este rango. Resuélvelas antes de bloquear.`,
    rango: 'Rango',
    rangoValor: (desde: string, hasta: string) => `${desde} a ${hasta}`,
    diaCompleto: 'Día completo',
    citaSinDatos: 'Cita reservada',
    duracion: (minutos: number) => `${minutos} min`,
    elegirOtro: 'Elegir otro rango',
    // Hoja para cancelar las citas en conflicto (78:1316, RN-14, RN-17).
    cancelarConflicto: (total: number) =>
      total === 1 ? 'Cancelar esa cita' : 'Cancelar esas citas',
    hojaConflicto: {
      // "Cancelar *2 citas.*"
      titulo: (total: number) =>
        ['Cancelar ', total === 1 ? '1 cita.' : `${total} citas.`] as const,
      texto: (total: number) =>
        total === 1
          ? 'El horario se libera de inmediato y avisamos al cliente.'
          : 'Los horarios se liberan de inmediato y avisamos a los clientes.',
      pistaMotivo: (total: number) => (total === 1 ? 'Por qué se cancela' : 'Por qué se cancelan'),
      ayudaMotivo: (total: number) =>
        total === 1
          ? 'Obligatorio. El cliente verá este motivo.'
          : 'Obligatorio. Los clientes verán este motivo.',
      confirmar: (total: number) => (total === 1 ? 'Sí, cancelar cita' : 'Sí, cancelar citas'),
      mantener: (total: number) => (total === 1 ? 'Mantener cita' : 'Mantener citas'),
      progreso: (procesadas: number, total: number) =>
        `Cancelando ${procesadas} de ${total} citas…`,
      anuncioInicio: (total: number) =>
        total === 1 ? 'Cancelando 1 cita.' : `Cancelando ${total} citas.`,
      anuncioFinError:
        'No se pudieron cancelar todas las citas. Puedes reintentar con las pendientes.',
    },
    // Pausa rápida desde Hoy (E4D.A, T10.4, RN-10, D-42).
    pausaRapida: {
      // "Tomar una *pausa.*"
      titulo: ['Tomar una ', 'pausa.'] as const,
      subtitulo: 'Bloquea este tiempo en tu agenda para que nadie reserve.',
      duracion: (minutos: number) => `${minutos} min`,
      rango: (desde: string, hasta: string) => `De ${desde} a ${hasta}`,
      motivo: 'Pausa',
      sinJornada: 'Hoy no tienes jornada activa para tomar una pausa.',
      fueraDeJornada: (inicio: string, fin: string) =>
        `Esta pausa queda fuera de tu jornada de hoy (${inicio}–${fin}). Prueba una duración más corta.`,
      conflicto: (total: number) =>
        total === 1
          ? 'No puedes pausar en este horario porque choca con esta cita:'
          : 'No puedes pausar en este horario porque choca con estas citas:',
      confirmar: 'Confirmar pausa',
      confirmarConDuracion: (minutos: number) => `Tomar pausa · ${minutos} min`,
      cerrar: 'Cancelar',
      creada: (desde: string, hasta: string) => `Pausa creada de ${desde} a ${hasta}.`,
      porAprobar: (desde: string, hasta: string) =>
        `Pausa de ${desde} a ${hasta} enviada al dueño para que la apruebe.`,
    },
  },
  disponibilidad: {
    // "Mi *disponibilidad.*" (79:1206 y con permiso 79:1274)
    titulo: ['Mi ', 'disponibilidad.'] as const,
    nota: 'Tu horario lo define el propietario.',
    notaConPermiso: 'Tienes permiso para editar tu horario semanal.',
    horarioSemanal: 'Mi horario semanal',
    resumenSemanal: (horas: string, dias: number) =>
      `${horas} · ${dias === 1 ? '1 día' : `${dias} días`}`,
    hoy: 'Hoy',
    cargandoHorario: 'Cargando tu horario semanal',
    cerrado: 'No trabajas',
    sinPausa: 'Sin pausa',
    barberiaNoAbre: 'La barbería no abre este día',
    fueraDeHorario: 'Fuera del horario de la barbería',
    rango: (desde: string, hasta: string) => `${desde} – ${hasta}`,
    pausa: (desde: string, hasta: string) => `Pausa ${desde} – ${hasta}`,
    etiquetaDia: (dia: string, resumen: string) => `${dia}, ${resumen}`,
    etiquetaDiaHoy: (dia: string, resumen: string) => `${dia}, hoy, ${resumen}`,
    etiquetaCitaAfectada: (hora: string, fecha: string, servicio: string) =>
      `${hora}, ${fecha}, ${servicio}`,
    pistaEditarDia: 'Edita tu horario de este día',
    guardado: (dia: string) => `Guardamos tu horario del ${dia.toLocaleLowerCase('es')}.`,
    citasAfectadasTitulo: 'Citas fuera de tu nuevo horario',
    citasAfectadasTexto:
      'Tu horario se guardó, pero estas citas ya reservadas quedaron fuera. No se cancelaron: revísalas en tu agenda.',
    bloqueos: 'Bloqueos',
    cargando: 'Cargando tus bloqueos',
    vacio: 'No tienes bloqueos próximos.',
    reintentar: 'Reintentar',
    cuando: (fecha: string, desde: string, hasta: string) => `${fecha} · ${desde} a ${hasta}`,
    diaCompleto: (fecha: string) => `${fecha} · Día completo`,
    todaLaBarberia: 'Toda la barbería',
    // D-80: el horario ya está apartado; el dueño puede aprobarlo o rechazarlo.
    pendiente: 'Pendiente de aprobación',
    quitar: 'Quitar',
    etiquetaQuitar: (cuando: string) => `Quitar el bloqueo del ${cuando}`,
    etiquetaQuitarVariosDias: (cuando: string) => `Quitar el bloqueo de ${cuando}`,
    hojaQuitar: {
      // "Quitar *bloqueo.*"
      titulo: ['Quitar ', 'bloqueo.'] as const,
      confirmar: 'Quitar bloqueo',
      cancelar: 'Mantener bloqueo',
    },
    confirmarTitulo: 'Quitar bloqueo',
    confirmarTexto: (cuando: string) => `Los clientes podrán volver a reservar el ${cuando}.`,
    confirmarTextoVariosDias: (cuando: string) =>
      `Los clientes podrán volver a reservar en esas fechas (${cuando}).`,
    cancelar: 'No',
    confirmar: 'Quitar',
    bloquearHorario: 'Bloquear horario',
  },
  // Editar mi día (App 2.0: 79:1363; T2.18; ADM-06, RN-05, RN-10, RN-24, D-44).
  editarMiDia: {
    // "Editar *lunes.*"
    titulo: (dia: string) => ['Editar ', `${dia.toLocaleLowerCase('es')}.`] as const,
    tituloGenerico: ['Editar ', 'mi día.'] as const,
    cargando: 'Cargando el horario del día',
    reintentar: 'Reintentar',
    diaInvalido: 'No encontramos ese día de la semana.',
    sinPermiso: 'No tienes permiso para editar tu horario. Pídeselo al propietario.',
    referenciaGeneral: (resumen: string) => `Horario de la barbería: ${resumen}`,
    atiendeDe: (apertura: string, cierre: string) =>
      `La barbería atiende de ${apertura} a ${cierre}.`,
    atiendeConPausa: (apertura: string, cierre: string, inicioPausa: string, finPausa: string) =>
      `La barbería atiende de ${apertura} a ${cierre} (pausa ${inicioPausa} – ${finPausa}).`,
    barberiaCerrada: 'La barbería no atiende este día.',
    barberiaCerradaNoActivar:
      'La barbería no atiende este día, así que no puedes activar tu horario.',
    barberiaCerradaApagar:
      'La barbería ya no atiende este día. Apaga este interruptor para poder guardar.',
    fueraDelGeneral: (apertura: string, cierre: string) =>
      `Tu horario de este día queda fuera del de la barbería (${apertura} a ${cierre}). Ajústalo para guardar.`,
    leyendaHorario: 'Tu horario',
    leyendaPausa: 'Pausa',
    resumenFranja: (dia: string, detalle: string) => `Horario del ${dia}: ${detalle}`,
    trabaja: 'Trabajo este día',
    ayudaTrabaja: 'Si lo apagas, no recibirás citas este día.',
    apertura: 'Entrada',
    cierre: 'Salida',
    elegirEntrada: 'Elegir hora de entrada',
    elegirSalida: 'Elegir hora de salida',
    etiquetaEntrada: (hora: string) => `Entrada, ${hora}`,
    etiquetaSalida: (hora: string) => `Salida, ${hora}`,
    conPausa: 'Pausa o almuerzo',
    ayudaPausa: 'No se ofrecerán citas durante la pausa.',
    inicioPausa: 'Inicio',
    finPausa: 'Fin',
    elegirInicioPausa: 'Elegir inicio de pausa',
    elegirFinPausa: 'Elegir fin de pausa',
    etiquetaInicioPausa: (hora: string) => `Inicio de pausa, ${hora}`,
    etiquetaFinPausa: (hora: string) => `Fin de pausa, ${hora}`,
    ayudaBloques: 'El horario va en bloques de 15 minutos.',
    guardar: 'Guardar horario',
    hojaAjustarOtros: {
      titulo: ['Ajustar otros ', 'días.'] as const,
      texto: 'Para guardar, estos días también deben ajustarse al horario actual de la barbería:',
      confirmar: 'Ajustar y guardar',
      cancelar: 'Volver',
      recortado: (dia: string, apertura: string, cierre: string) =>
        `${dia}: ${apertura} – ${cierre}`,
      recortadoSinPausa: (dia: string, apertura: string, cierre: string) =>
        `${dia}: ${apertura} – ${cierre} (sin pausa)`,
      noTrabajas: (dia: string) => `${dia}: No trabajas`,
    },
    fueraDeHorarioUnDia: (dia: string) =>
      `Tu horario del ${dia} queda fuera del horario de la barbería.`,
    fueraDeHorarioVariosDias: (dias: string[]) => {
      const lista =
        dias.length === 2
          ? `${dias[0]} y ${dias[1]}`
          : `${dias.slice(0, -1).join(', ')} y ${dias.at(-1)}`;
      return `Tu horario de ${lista} queda fuera del horario de la barbería.`;
    },
    errores: {
      ordenPausa: 'El fin de la pausa debe ser posterior al inicio.',
      pausaFuera: 'La pausa debe quedar dentro de tu horario.',
    },
    mensajes: {
      FUERA_DE_HORARIO: 'Tu horario debe estar dentro del horario general de la barbería.',
      ACCESO_DENEGADO: 'No tienes permiso para editar tu horario. Pídeselo al propietario.',
      NO_ENCONTRADO: 'No encontramos tu perfil de barbero en esta barbería.',
    },
  },
  // «Mi enlace para reservar» en el Perfil del barbero (E4D.AA, T10.117, D-109).
  enlaceBarbero: {
    tituloPantalla: ['Mi ', { texto: 'enlace.' }] as const,
    descripcion: 'Comparte este enlace o código QR para que tus clientes reserven directo contigo.',
    altQr: (nombre: string) => `Código QR para reservar con ${nombre}`,
    altQrSinNombre: 'Código QR para reservar conmigo',
    sinPerfil: 'Tu perfil de barbero todavía no está disponible en esta barbería.',
    copiar: 'Copiar enlace',
    copiado: 'Enlace copiado.',
    errorCopiar: 'No pudimos copiar el enlace. Inténtalo de nuevo.',
    compartir: 'Compartir',
    mensajeCompartir: (nombre: string, enlace: string) =>
      `Reserva con ${nombre} en Barlis: ${enlace}`,
    mensajeCompartirSinNombre: (enlace: string) => `Reserva conmigo en Barlis: ${enlace}`,
    asuntoCompartir: 'Mi enlace para reservar en Barlis',
    errorCompartir: 'No pudimos abrir la hoja para compartir. Inténtalo de nuevo.',
    guardar: 'Guardar QR',
    guardado: 'QR guardado en tu galería.',
    sinPermiso: 'Sin permiso para guardar en tu galería. Puedes activarlo en ajustes.',
    errorGuardar: 'No pudimos guardar el QR. Inténtalo de nuevo.',
    sinConfiguracion:
      'Este enlace aún no está disponible porque falta configurar la dirección pública de Barlis. Avisa al equipo de Barlis.',
  },
  perfil: {
    titulo: 'Mi perfil',
    correo: 'Correo',
    telefono: 'Teléfono',
    rol: { PROPIETARIO: 'Propietario', BARBERO: 'Barbero' },
    secciones: {
      cuenta: 'Cuenta',
      apariencia: 'Apariencia',
      notificaciones: 'Notificaciones',
      asesor: 'Asesor de estilo',
      ayudaPrivacidad: 'Ayuda y privacidad',
      legal: 'Legal',
    },
    apariencia: {
      etiqueta: 'Tema de la app',
      claro: 'Claro',
      oscuro: 'Oscuro',
      sistema: 'Sistema',
    },
    tarjetaRol: {
      comoBarbero: 'Trabajas como barbero en',
      comoCliente: 'Usas Barlis como',
      cliente: 'Cliente',
      cambiar: 'Cambiar',
      etiquetaBarbero: (barberia: string) => `Trabajas como barbero en ${barberia}. Cambiar`,
      etiquetaCliente: 'Usas Barlis como cliente. Cambiar',
    },
    accesos: {
      favoritasTitulo: 'Favoritas',
      favoritasSubtitulo: 'Tus barberías',
      listaEsperaTitulo: 'Lista de espera',
      listaEsperaSubtitulo: 'Días que esperas',
      disponibilidadTitulo: 'Mi disponibilidad',
      disponibilidadSubtitulo: 'Horario y bloqueos',
      enlaceTitulo: 'Mi enlace',
      enlaceSubtitulo: 'QR para reservar',
      trabajosTitulo: 'Mis trabajos',
      trabajosSubtitulo: 'Tu portafolio',
      redesTitulo: 'Mis redes',
      redesSubtitulo: 'Enlaces públicos',
      // D-138: datos de cada acceso del cliente.
      favoritasTotal: (total: number) => (total === 1 ? '1 barbería' : `${total} barberías`),
      favoritasVacio: 'Guarda las que te gusten',
      esperaDias: (total: number) => (total === 1 ? '1 día' : `${total} días`),
      esperaVacio: 'Sin días en espera',
      // «vie 26», «vie 26 y sáb 27» o «vie 26, sáb 27 y 2 más».
      esperaDetalle: (primeros: readonly string[], restantes: number) =>
        restantes > 0 ? `${primeros.join(', ')} y ${restantes} más` : primeros.join(' y '),
    },
    // D-138: cabecera y «Tu última visita» del cliente.
    visitas: (total: number) =>
      total === 1 ? '1 visita con Barlis' : `${total} visitas con Barlis`,
    ultimaVisita: {
      titulo: 'Tu última visita',
      con: (barbero: string, barberia: string) => `con ${barbero} · ${barberia}`,
      reservarDeNuevo: 'Reservar de nuevo',
      abrir: 'Abre el detalle de la cita',
      hoy: 'hoy',
      ayer: 'ayer',
      haceDias: (dias: number) => `hace ${dias} días`,
      haceSemanas: (semanas: number) =>
        semanas === 1 ? 'hace 1 semana' : `hace ${semanas} semanas`,
      haceMeses: (meses: number) => (meses === 1 ? 'hace 1 mes' : `hace ${meses} meses`),
      haceAnios: (anios: number) => (anios === 1 ? 'hace 1 año' : `hace ${anios} años`),
    },
    avisosActivados: 'Activados',
    avisosDesactivados: 'Desactivados',
    invitacionesPendientes: (cantidad: number) =>
      cantidad === 1 ? '1 pendiente' : `${cantidad} pendientes`,
    hojaApariencia: { titulo: ['Elige la ', 'apariencia.'] as const, cerrar: 'Cerrar' },
    panelWeb: {
      administraUna: (barberia: string) => `Administra ${barberia}`,
      variasTitulo: 'Tus barberías',
    },
    editar: 'Editar perfil',
    cambiarClave: 'Cambiar contraseña',
    contrasena: 'Contraseña',
    entrasConGoogle: 'Entras con Google',
    avisos: 'Avisos',
    listaEspera: 'Mi lista de espera',
    invitaciones: 'Invitaciones',
    cambiarRol: 'Cambiar de barbería o rol',
    ayuda: 'Ayuda y preguntas frecuentes',
    terminos: 'Términos de uso',
    privacidad: 'Política de privacidad',
    tengoBarberiaTitulo: '¿Tienes una barbería?',
    tengoBarberiaTexto: 'Adminístrala desde el panel web.',
    tengoBarberiaPista: 'Abre el panel web en el navegador',
    cerrarSesion: 'Cerrar sesión',
    eliminarCuenta: 'Eliminar mi cuenta',
    version: (version: string) => `Barlis · Versión ${version}`,
    etiquetaAvatar: (nombre: string) => `Foto de perfil de ${nombre}`,
    etiquetaInvitacionesPendientes: (cantidad: number) =>
      cantidad === 1 ? 'Invitaciones, 1 pendiente' : `Invitaciones, ${cantidad} pendientes`,
    // Retirar el consentimiento del asesor (hoja 75:894; IA-01, RN-28).
    asesor: 'Asesor de estilo',
    permisoAsesor: 'Permiso del asesor',
    permisoActivado: 'Activado',
    hojaSalir: {
      titulo: ['Cerrar ', 'sesión.'] as const,
      texto: 'Para volver a entrar tendrás que iniciar sesión de nuevo.',
      confirmar: 'Cerrar sesión',
      cancelar: 'Volver',
    },
    hojaRetirar: {
      titulo: ['Retirar ', 'consentimiento.'] as const,
      texto:
        'El asesor dejará de analizar tus fotos. Para volver a usarlo deberás aceptar de nuevo.',
      confirmar: 'Retirar consentimiento',
      mantener: 'Mantener',
      retirado: 'Listo. Retiraste tu consentimiento para el asesor de estilo.',
    },
  },
  notificaciones: {
    // Nombre del canal de Android que ve el usuario en los ajustes del teléfono.
    canal: 'Citas',
    // Campana en Explorar y Hoy (E4B.D, D-54).
    campanaEtiqueta: (noLeidas: number) =>
      noLeidas > 0
        ? `Notificaciones, ${noLeidas === 1 ? '1 sin leer' : `${noLeidas} sin leer`}`
        : 'Notificaciones',
    // Bandeja compartida cliente y barbero (E4B.D, D-54, D-114).
    titulo: ['Tus ', 'notificaciones.'] as const,
    ajustesAvisos: 'Elegir mis avisos',
    contadorSinLeer: (cantidad: number) => (cantidad === 1 ? '1 sin leer' : `${cantidad} sin leer`),
    // Barra superior (E4D.AR, D-126): el texto visible es corto y la etiqueta accesible, completa.
    marcarLeidas: 'Marcar leídas',
    marcarTodas: 'Marcar todas como leídas',
    todoLeido: 'Todo leído',
    // Hora de la derecha: hoy «17:00», ayer «Ayer», antes «15 dic» (con año solo si es otro).
    ayer: 'Ayer',
    mesesCortos: [
      'ene',
      'feb',
      'mar',
      'abr',
      'may',
      'jun',
      'jul',
      'ago',
      'sep',
      'oct',
      'nov',
      'dic',
    ] as const,
    cargando: 'Cargando tus notificaciones',
    cargarMas: 'Cargar más',
    reintentar: 'Reintentar',
    vacioTitulo: 'Estás al día.',
    vacioTexto: 'Aquí verás los avisos de tus citas y los horarios que se liberen.',
    vacioTextoBarbero:
      'Aquí verás las citas nuevas, las canceladas y las respuestas a tus bloqueos.',
    sinLeer: 'Sin leer',
    acciones: {
      verHorarios: 'Ver horarios',
      verAgenda: 'Ver agenda',
      calificarVisita: 'Calificar visita',
      abrirResena: 'Abrir reseña',
      reservarDeNuevo: 'Reservar de nuevo',
    },
    // E4B.L: la cita del aviso ya no existe (o ya no es tuya).
    destinoNoExiste: 'Ese aviso ya no tiene a dónde llevarte.',
    grupos: {
      hoy: 'Hoy',
      estaSemana: 'Esta semana',
      anteriores: 'Anteriores',
    },
    hojaVolver: {
      // "¿Te avisamos cuando *te toque volver?*" (E4D.B, D-68)
      titulo: ['¿Te avisamos cuando ', 'te toque volver?'] as const,
      texto:
        'Calculamos cada cuánto te cortas y te enviamos un recordatorio para reservar en un toque. Puedes cambiarlo cuando quieras en Perfil → Avisos.',
      aceptar: 'Sí, avísame',
      rechazar: 'Ahora no',
      cerrar: 'Cerrar sin responder',
    },
  },
  // Lista de espera del cliente (NOT-04, D-52, D-114, T4.13, T10.149).
  listaEspera: {
    // "Tu lista de *espera.*"
    titulo: ['Tu lista de ', 'espera.'] as const,
    subtitulo: 'Te avisamos si se libera un horario. El aviso no reserva por ti.',
    cargando: 'Cargando tu lista de espera',
    reintentar: 'Reintentar',
    conBarberoLinea: (barbero: string) => `con ${barbero}`,
    conCualquieraLinea: 'con cualquiera disponible',
    etiquetaInscripcion: (barberia: string, servicio: string, barbero: string, fecha: string) =>
      `${barberia}, ${servicio} con ${barbero}, ${fecha}`,
    salir: 'Salir de la lista',
    verHorarios: 'Ver horarios',
    etiquetaSalir: (barberia: string, fecha: string) =>
      `Salir de la lista de espera en ${barberia} para el ${fecha}`,
    etiquetaVerHorarios: (barberia: string, fecha: string) =>
      `Ver horarios en ${barberia} para el ${fecha}`,
    vacioTitulo: 'No estás en ninguna lista de espera',
    vacioTexto:
      'Cuando un día no tenga horarios libres, podrás pedir que te avisemos si se libera uno.',
    explorar: 'Explorar barberías',
    salio: (barberia: string) => `Saliste de la lista de espera de ${barberia}.`,
    // D-105: salir pierde el lugar en la lista, así que se confirma.
    hojaSalir: {
      titulo: ['Salir de la ', 'lista.'] as const,
      texto: (barberia: string, fecha: string) =>
        `Dejarás de recibir avisos de ${barberia} para el ${fecha}. Para volver tendrás que anotarte de nuevo.`,
      confirmar: 'Salir de la lista',
      cancelar: 'Volver',
    },
    mensajes: {
      NO_ENCONTRADO: 'Esa inscripción ya no estaba en tu lista de espera.',
    },
  },
  // Invitaciones a una barbería (App 2.0: 76:879; T2.17; ADM-04, CU-20, D-06).
  invitaciones: {
    // "Tus *invitaciones.*"
    titulo: ['Tus ', { texto: 'invitaciones.' }] as const,
    cargando: 'Cargando tus invitaciones',
    reintentar: 'Reintentar',
    porRol: {
      BARBERO: {
        titulo: 'Te invitan como barbero',
        explicacion:
          'Al aceptar verás tu agenda y podrás recibir citas en esta barbería. Tu cuenta de cliente sigue igual.',
        aceptada: (barberia: string) =>
          `Ya eres parte de ${barberia}. Puedes cambiar a tu rol de barbero desde tu perfil.`,
      },
      PROPIETARIO: {
        titulo: 'Te invitan como propietario',
        explicacion:
          'Al aceptar podrás administrar esta barbería desde el panel web. Tu cuenta de cliente sigue igual.',
        aceptada: (barberia: string) =>
          `Ya eres parte de ${barberia}. Adminístrala desde el panel web.`,
      },
    },
    aceptar: 'Aceptar',
    rechazar: 'Rechazar',
    // D-105: rechazar avisa a la barbería y no se puede deshacer, así que se confirma.
    hojaRechazar: {
      titulo: ['Rechazar ', 'invitación.'] as const,
      texto: (barberia: string) =>
        `Rechazarás la invitación de ${barberia}. Si cambias de idea, tendrá que invitarte de nuevo.`,
      confirmar: 'Rechazar invitación',
      cancelar: 'Volver',
    },
    etiquetaInvitacion: (titulo: string, barberia: string, explicacion: string) =>
      `${titulo} en ${barberia}. ${explicacion}`,
    aceptarEn: (barberia: string) => `Aceptar invitación de ${barberia}`,
    rechazarEn: (barberia: string) => `Rechazar invitación de ${barberia}`,
    vacioTitulo: 'No tienes invitaciones.',
    vacioTexto: 'Para que una barbería te sume a su equipo, dale este correo:',
    copiarCorreo: 'Copiar',
    correoCopiado: 'Copiado',
    errorCopiarCorreo: 'No pudimos copiar el correo.',
    rechazada: (barberia: string) => `Rechazaste la invitación de ${barberia}.`,
    irACambiarRol: 'Cambiar de barbería o rol',
    mensajes: {
      NO_ENCONTRADO:
        'Esta invitación ya no está disponible. Puede que ya la hayas respondido o que la hayan cancelado.',
    },
  },
  cambiarRol: {
    titulo: ['¿Cómo entras ', { texto: 'ahora?' }] as const,
    subtitulo: 'Puedes volver a cambiar cuando quieras.',
    grupo: 'Modo de uso',
    trabajar: 'Trabajar como barbero',
    reservar: 'Reservar para ti',
    comoBarbero: 'Tu agenda en esta barbería',
    cliente: 'Cliente',
    clienteDescripcion: 'Reserva y gestiona tus propias citas',
  },
  editarPerfil: {
    tituloPantalla: ['Edita tu ', { texto: 'perfil.' }] as const,
    notaCliente: 'Tu barbero ve tu nombre y teléfono en tus citas.',
    notaBarbero: 'El nombre que ven tus clientes lo cambia el propietario desde el panel.',
    soloTuVesFoto: 'Solo tú ves tu foto de perfil.',
    nombre: 'Nombre',
    telefono: 'Teléfono',
    correo: 'Correo',
    cambiarCorreo: 'Cambiar',
    correoDeGoogle: 'Este correo viene de tu cuenta de Google.',
    guardar: 'Guardar cambios',
    guardado: 'Guardamos tus cambios.',
    cambiarFoto: 'Cambiar foto de perfil',
    hojaFotoTitulo: ['Foto de ', 'perfil.'] as const,
    tomarFoto: 'Tomar foto',
    elegirGaleria: 'Elegir foto',
    quitarFoto: 'Quitar foto',
    subiendoFoto: 'Subiendo tu foto…',
    quitandoFoto: 'Quitando tu foto…',
    fotoActualizada: 'Actualizamos tu foto de perfil.',
    fotoEliminada: 'Quitamos tu foto de perfil.',
    errorFoto: 'No pudimos preparar la foto. Prueba con otra imagen.',
    permisoCamaraDenegado:
      'El acceso a la cámara está bloqueado. Actívalo en los ajustes del teléfono o elige una foto de tu galería.',
  },
  cambiarCorreo: {
    tituloPantalla: ['Cambia tu ', { texto: 'correo.' }] as const,
    actual: (correo: string) => `Ahora entras con ${correo}.`,
    nuevo: 'Correo nuevo',
    clave: 'Contraseña actual',
    enviar: 'Enviar enlace',
    enviado: (correo: string) =>
      `Si ${correo} se puede usar, te llegará un enlace. Ábrelo y vuelve aquí.`,
    mientras: (correo: string) => `Mientras no lo abras, sigues entrando con ${correo}.`,
    noLlega:
      'Si no te llega en unos minutos, revisa el correo no deseado. Si ese correo ya tiene una cuenta en Barlis, no te llegará: usa otro.',
    yaConfirme: 'Ya lo confirmé',
    otraVez: 'Enviar otra vez',
    otroCorreo: 'Usar otro correo',
    enviadoOtraVez: 'Listo. Revisa tu correo.',
    yaAbierto: 'Si ya abriste el enlace, toca «Ya lo confirmé».',
    sinCambio: 'Todavía no vemos el cambio. Abre el enlace del correo y vuelve a tocar el botón.',
    cambiado: 'Listo. Tu correo quedó cambiado.',
    ocupado: 'Ese correo ya se usa en otra cuenta. Sigues con el anterior.',
    deGoogle: 'Este correo viene de tu cuenta de Google.',
    soloCorreo: 'Solo las cuentas con correo y contraseña pueden cambiarlo.',
    reintentar: 'Reintentar',
    errores: {
      correoInvalido: 'Escribe un correo válido',
      mismoCorreo: 'Ese ya es tu correo',
      claveVacia: 'Escribe tu contraseña actual.',
      claveIncorrecta: 'Esa no es tu contraseña actual.',
    },
  },
  cambiarClave: {
    tituloPantalla: ['Cambia tu ', { texto: 'contraseña.' }] as const,
    actual: 'Contraseña actual',
    nueva: 'Nueva contraseña',
    confirmar: 'Repite la nueva contraseña',
    guardar: 'Actualizar contraseña',
    olvide: '¿Olvidaste tu contraseña?',
    enviandoEnlace: 'Enviando enlace…',
    enlaceEnviado: 'Si esa cuenta usa correo y contraseña, te enviamos un enlace a tu correo.',
    actualizada: 'Contraseña actualizada. Cerramos tu sesión en los demás dispositivos.',
    cierreFallido:
      'Tu contraseña se actualizó, pero no pudimos cerrar tu sesión en los demás dispositivos.',
    cierreTokenVencido:
      'Tu contraseña se actualizó, pero tu confirmación venció antes de cerrar las demás sesiones. Si quieres cerrarlas, vuelve a iniciar sesión o cambia tu contraseña.',
    reintentarCierre: 'Reintentar',
    reintentandoCierre: 'Cerrando sesiones…',
    soloCorreo:
      'Tu sesión actual no usa contraseña de correo. Si entraste con Google, administra tu clave desde tu cuenta de Google.',
    requisitos: {
      minimoCaracteres: '8 caracteres o más',
      letraYNumero: 'Una letra y un número',
      coinciden: 'Las dos coinciden',
      cumplido: (texto: string) => `Cumplido: ${texto}`,
      pendiente: (texto: string) => `Pendiente: ${texto}`,
    },
    errores: {
      actualVacia: 'Escribe tu contraseña actual.',
      actualIncorrecta: 'Esa no es tu contraseña actual.',
      nuevaCorta: 'Usa al menos 8 caracteres.',
      nuevaFormato: 'Incluye al menos una letra y un número.',
      nuevaLarga: 'Usa como máximo 72 caracteres.',
      nuevaDemasiadoLarga: 'La contraseña es demasiado larga.',
      noCoincide: 'Las contraseñas nuevas no coinciden.',
    },
  },
  preferenciasNotificaciones: {
    tituloPantalla: ['Elige tus ', { texto: 'avisos.' }] as const,
    subtitulo: 'Llegan a tu teléfono y a tu bandeja.',
    cargando: 'Cargando tus avisos',
    reintentar: 'Reintentar',
    tuDecidesTitulo: 'Tú decides',
    siempreTitulo: 'Siempre te llegan',
    comoClienteTitulo: 'Cuando reservas como cliente',
    comoClienteNota: 'No cambian los avisos de tu agenda.',
    recordatoriosTitulo: 'Recordatorios de citas',
    recordatoriosTexto: 'Antes de que empiece tu cita.',
    listaEsperaTitulo: 'Lista de espera',
    listaEsperaTexto: 'Si se libera un horario en tus días.',
    resenasTitulo: 'Reseñas',
    resenasTexto: 'Para calificar tu corte al terminar.',
    volverTitulo: 'Recordatorios para volver',
    volverTexto: 'Cuando se acerque tu próximo corte.',
    siempreCliente: ['Confirmación de tus citas', 'Citas canceladas'] as const,
    siempreBarbero: [
      'Citas nuevas en tu agenda',
      'Citas canceladas',
      'Bloqueos que no se aprueban',
    ] as const,
    permiso: {
      titulo: 'Tu teléfono tiene los avisos apagados',
      texto: 'Hasta que los actives, solo los verás en tu bandeja.',
      activar: 'Activar avisos',
      abrirAjustes: 'Abrir ajustes del teléfono',
      errorActivar: 'No pudimos pedir el permiso de avisos. Inténtalo de nuevo.',
      errorAjustes: 'No pudimos abrir los ajustes del teléfono.',
    },
  },
  ayuda: {
    titulo: ['¿En qué te ', { texto: 'ayudamos?' }] as const,
    contactoTitulo: 'Escríbenos',
    correo: { titulo: 'Correo', descripcion: 'Abre tu correo' },
    whatsapp: { titulo: 'WhatsApp', descripcion: 'Abre el chat' },
    errorContacto: 'No pudimos abrir este canal de soporte.',
    preguntas: {
      cliente: [
        {
          pregunta: '¿Cómo cancelo o cambio una cita?',
          respuesta:
            'En Mis citas, abre tu cita y toca Cambiar cita o Cancelar cita. Puedes hacerlo mientras estés dentro del plazo de la barbería.',
        },
        {
          pregunta: '¿Cómo funciona la lista de espera?',
          respuesta:
            'Si un día está lleno y la barbería la ofrece, toca Avísame si se libera un horario. Te avisamos para que reserves; el aviso no reserva por ti.',
        },
        {
          pregunta: '¿Quién puede ver mi foto de perfil o mis fotos del asesor?',
          respuesta:
            'Tu foto de perfil solo la ves tú. Las fotos del asesor se envían a Google para analizarlas y crear una simulación de tu corte. No las guardamos ni se usan para entrenar a la IA. Tú decides si guardas la simulación o la adjuntas a una cita.',
        },
        {
          pregunta: '¿Cómo recibo una invitación para trabajar como barbero?',
          respuesta:
            'Pide al propietario que te invite con el correo que usas en Barlis. Luego acéptala desde Perfil → Invitaciones.',
        },
        {
          pregunta: '¿Cómo elimino mi cuenta?',
          respuesta:
            'Desde Perfil → Eliminar mi cuenta. Si tienes citas futuras como cliente, se cancelarán.',
        },
      ],
      barbero: [
        {
          pregunta: '¿Cómo bloqueo un horario?',
          respuesta:
            'Toca Agenda en el menú y elige Bloquear horario. También puedes hacerlo desde Perfil → Mi disponibilidad.',
        },
        {
          pregunta: '¿Por qué no puedo editar mi horario?',
          respuesta:
            'El propietario decide quién puede editar su horario. Pídele que active ese permiso desde el panel web.',
        },
        {
          pregunta: '¿Cómo comparto mi enlace para reservar?',
          respuesta:
            'En Perfil → Mi enlace puedes ver tu código QR y copiar o compartir tu enlace.',
        },
        {
          pregunta: '¿Cómo reservo una cita para mí?',
          respuesta: 'En Perfil toca Cambiar y elige Cliente. Vuelves a tu agenda cuando quieras.',
        },
        {
          pregunta: '¿Cómo elimino mi cuenta?',
          respuesta:
            'Desde Perfil → Eliminar mi cuenta. Si tienes citas futuras asignadas, primero debes resolverlas.',
        },
      ],
    },
  },
  eliminarCuenta: {
    tituloPantalla: ['Eliminar mi ', { texto: 'cuenta.' }] as const,
    subtitulo: 'Esta acción es permanente y no se puede deshacer.',
    quePasaTitulo: '¿Qué pasa al eliminar tu cuenta?',
    seBorra:
      'Se eliminan tus datos personales, foto de perfil, lista de espera, dispositivos push, notificaciones y preferencias. Si tienes citas futuras como cliente, se cancelarán y avisaremos a la barbería.',
    seConserva:
      'El historial de citas pasadas, los pagos y los registros de auditoría se conservan de forma anónima, sin tu nombre, correo ni teléfono.',
    condiciones:
      'Si eres propietario activo de una barbería activa, primero debes cerrar la barbería o transferir la propiedad a otro propietario desde Barbería en el panel web. Si cierras la barbería y luego eliminas tu cuenta sin que quede otro propietario activo, no se podrá reabrir. Si eres barbero con citas futuras asignadas, primero deben completarse, reasignarse o cancelarse con aviso a los clientes.',
    confirmacionEtiqueta: 'Escribe ELIMINAR para confirmar',
    confirmacionAyuda: 'Debe coincidir exactamente en mayúsculas.',
    confirmacionError: 'Escribe ELIMINAR en mayúsculas para continuar.',
    claveEtiqueta: 'Confirma con tu contraseña',
    claveAyuda: 'Necesitamos confirmar tu identidad recientemente.',
    claveError: 'Escribe tu contraseña para confirmar tu identidad.',
    botonCorreo: 'Eliminar mi cuenta',
    botonGoogle: 'Confirmar con Google y eliminar',
    separadorGoogle: 'O si entraste con Google',
    soloEnLaApp: 'Entraste con Google: confírmalo desde la app instalada para eliminar tu cuenta.',
    cargando: 'Eliminando tu cuenta…',
  },
  // Pestaña Reseñas del detalle de la barbería (E4D.AQ, D-125).
  resenasDetalle: {
    hoy: 'Hoy',
    ayer: 'Ayer',
    haceDias: (dias: number) => `hace ${dias} días`,
    // Así llama la API al autor de una cuenta eliminada.
    autorEliminado: 'Cliente de Barlis',
    verificadas: 'Todas son de citas completadas en Barlis',
    filaDistribucion: (estrellas: number, cantidad: number) =>
      `${estrellas === 1 ? '1 estrella' : `${estrellas} estrellas`}, ${cantidad === 1 ? '1 reseña' : `${cantidad} reseñas`}`,
    filtroEtiqueta: 'Filtrar reseñas por barbero',
    filtroTodas: 'Todas',
    sinResenasFiltro: 'Este barbero aún no tiene reseñas.',
    reservarEsteCorte: 'Reservar este corte',
    etiquetaReservar: (servicio: string, barbero: string) =>
      `Reservar este corte, ${servicio} con ${barbero}`,
    etiquetaResena: (
      autor: string,
      estrellas: number,
      servicio: string,
      barbero: string,
      fecha: string,
      propia: boolean,
      comentario: string | null,
    ) =>
      [
        `Reseña de ${autor}`,
        estrellas === 1 ? '1 estrella' : `${estrellas} estrellas`,
        `${servicio} con ${barbero}`,
        fecha,
        propia ? 'Tu reseña' : null,
        comentario,
      ]
        .filter(Boolean)
        .join(', '),
    opciones: 'Opciones de tu reseña',
    editar: 'Editar reseña',
    eliminar: 'Eliminar reseña',
    cerrarOpciones: 'Cerrar',
    hojaEliminar: {
      titulo: ['Eliminar ', 'tu reseña.'] as const,
      texto: 'Se borrará de la barbería y no se puede deshacer.',
      confirmar: 'Eliminar reseña',
      cancelar: 'Mantener reseña',
    },
    eliminada: 'Reseña eliminada.',
  },
  // Reseñas (E4B.F, T8.16, D-57, RN-RES-A a RN-RES-C).
  resenar: {
    tituloCrear: ['Califica ', 'tu visita.'] as const,
    tituloEditar: ['Edita ', 'tu reseña.'] as const,
    tituloVer: ['Tu ', 'reseña.'] as const,
    subtitulo: (servicio: string, barbero: string) => `${servicio} con ${barbero}`,
    calificacionEtiqueta: '¿Cómo estuvo tu corte?',
    estrellaEtiqueta: (n: number) => `${n} de 5 estrellas`,
    estrellaRequerida: 'Elige una calificación de 1 a 5 estrellas.',
    comentarioEtiqueta: 'Comentario (opcional)',
    comentarioPista: 'Cuéntanos qué te gustó o qué se puede mejorar.',
    contador: (usados: number, maximo: number) => `${usados}/${maximo}`,
    etiquetaContador: (usados: number, maximo: number) => `${usados} de ${maximo} caracteres`,
    publicar: 'Publicar reseña',
    guardarCambios: 'Guardar cambios',
    borrarResena: 'Borrar reseña',
    soloLecturaAviso:
      'Pasaron 7 días desde que publicaste esta reseña. Ya no se puede editar, pero puedes borrarla.',
    sinComentario: 'Sin comentario.',
    noDisponibleTitulo: 'No puedes reseñar esta cita',
    noDisponibleTexto:
      'Solo se pueden calificar citas completadas dentro de los 30 días posteriores a la visita.',
    volverCita: 'Volver a la cita',
    cargando: 'Cargando tu cita',
    reintentar: 'Reintentar',
    hojaBorrar: {
      titulo: ['¿Borrar ', 'tu reseña?'] as const,
      advertencia: 'Si ya pasaron 30 días desde tu visita, no podrás volver a calificarla.',
      confirmar: 'Borrar reseña',
      cancelar: 'Mantener reseña',
    },
  },
  // Portafolio por barbero (E4D.F, D-74).
  portafolio: {
    tituloBarbero: ['Mis ', 'trabajos.'] as const,
    contador: (actual: number, maximo: number) => `${actual} de ${maximo}`,
    agregar: 'Agregar',
    agregarTrabajo: 'Agregar trabajo',
    limiteAlcanzado: 'Llegaste al máximo de 30 fotos. Borra alguna para subir una nueva.',
    cargando: 'Cargando trabajos',
    reintentar: 'Reintentar',
    cargarMas: 'Ver más fotos',
    todosEstilos: 'Todos',
    vacioBarberoTitulo: 'Aún no tienes fotos en tu portafolio',
    vacioBarberoTexto: 'Muestra tus mejores cortes para que los clientes elijan su estilo contigo.',
    vacioClienteTitulo: 'Sin trabajos todavía',
    vacioClienteTexto: 'Este barbero aún no ha publicado fotos de cortes.',
    vacioFiltroTexto: 'No hay fotos con este estilo todavía.',
    verTrabajos: (cantidad: number) => `Trabajos (${cantidad})`,
    trabajosDeEstilo: (cantidad: number, estilo: string) =>
      cantidad === 1 ? `1 trabajo de ${estilo}` : `${cantidad} trabajos de ${estilo}`,
    subidaExito: 'Foto agregada a tu portafolio.',
    editadaExito: 'Cambios guardados.',
    borradaExito: 'Foto eliminada de tu portafolio.',
    galeriaTitulo: (nombre: string) => `Trabajos de ${nombre}`,
    // D-131: hoja para elegir uno de los cortes.
    hojaEstilo: {
      buscar: 'Buscar corte o apodo',
      sugerido: 'Sugerido por la IA',
      populares: 'Los más pedidos',
      sinResultados: 'No hay cortes con ese nombre.',
      cerrar: 'Cerrar la lista de cortes',
    },
    hojaAgregar: {
      titulo: ['Agregar ', 'trabajo.'] as const,
      sugerenciaSinRostro: 'Mejor de lado o de espalda, sin rostro',
      avisoRostroFrontal: 'Se ve la cara: mejor de lado o de espalda',
      elegirFoto: 'Foto del corte',
      camara: 'Cámara',
      galeria: 'Galería',
      cambiarFoto: 'Cambiar foto',
      permisoCamaraDenegado: 'Activa el permiso de cámara en tu teléfono para tomar la foto.',
      errorFoto: 'No pudimos cargar esa imagen. Prueba con otra foto JPEG o PNG.',
      estilo: 'Estilo de corte',
      elegirEstilo: 'Elegir estilo',
      pistaElegirEstilo: 'Abre la lista de cortes',
      analizandoFoto: 'Analizando foto…',
      descripcion: 'Descripción (opcional)',
      placeholderDescripcion: 'Ej. Fade bajo con textura en la parte superior',
      contadorDescripcion: (usados: number, maximo: number) => `${usados}/${maximo}`,
      consentimiento: 'Tengo el permiso de la persona para publicar esta foto',
      publicar: 'Publicar foto',
      publicando: 'Publicando…',
    },
    hojaBorrar: {
      titulo: ['¿Borrar ', 'esta foto?'] as const,
      texto: 'La foto se eliminará de tu portafolio y ya no será visible para los clientes.',
      confirmar: 'Borrar foto',
      cancelar: 'Cancelar',
    },
    visor: {
      abrir: (estilo: string) => `Ver foto de ${estilo}`,
      volver: 'Volver a Mis trabajos',
      posicion: (actual: number, total: number) => `Foto ${actual} de ${total}`,
      anterior: 'Foto anterior',
      siguiente: 'Foto siguiente',
      editar: 'Editar',
      eliminar: 'Eliminar',
    },
    hojaEditar: {
      titulo: ['Editar ', 'trabajo.'] as const,
      guardar: 'Guardar cambios',
    },
    seleccion: {
      iniciar: 'Seleccionar',
      cancelar: 'Cancelar',
      cantidad: (total: number) => (total === 1 ? '1 seleccionada' : `${total} seleccionadas`),
      eliminar: (total: number) => `Eliminar (${total})`,
      tituloBorrar: (total: number) => ['¿Borrar ', `${total} fotos?`] as const,
      confirmarBorrar: (total: number) => `Borrar ${total} fotos`,
      textoBorrar:
        'Las fotos se eliminarán de tu portafolio y ya no serán visibles para los clientes.',
      borradas: (total: number) => `${total} fotos eliminadas de tu portafolio.`,
    },
    altFoto: (estilo: string) => `Trabajo de corte ${estilo}`,
    altMiniatura: (estilo: string) => `Muestra de ${estilo}`,
  },
  proximamente: 'Esta pantalla llega en la siguiente fase.',
  marca: 'Barlis',
} as const;
