// Perfil del usuario autenticado (DERCAS §10.2, AUT-05, D-40, D-53, D-56, T8.14).
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { CLAVE_PERFIL } from '@/sesion/proveedor-sesion';

import { asegurarTokenVigente, pedir } from './cliente';
import type {
  DatosTerminosAceptados,
  EntradaEdicionPerfil,
  EntradaEliminarCuenta,
  FotoPerfil,
  PerfilUsuario,
  UsuarioSesion,
} from './contrato';
import { crearFormularioImagen } from './subida-archivo';

// AUT-05: responde los datos de la cuenta; el correo no cambia en el MVP. También completa el
// perfil de una cuenta creada con Firebase (D-40).
export async function editarPerfil(entrada: EntradaEdicionPerfil): Promise<UsuarioSesion> {
  const { datos } = await pedir<UsuarioSesion>('/usuarios/yo', {
    metodo: 'PATCH',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

// D-53, RN-CTA-A: registra la aceptacion de la version vigente de Terminos y Politica de privacidad.
export async function aceptarTerminos(version: string): Promise<DatosTerminosAceptados> {
  const { datos } = await pedir<DatosTerminosAceptados>('/usuarios/yo/aceptar-terminos', {
    metodo: 'POST',
    cuerpo: { version },
    autenticado: true,
  });
  return datos;
}

// E4B.E (AUT-05, D-56): sube o reemplaza la foto de perfil privada del propio usuario.
// Renueva el token antes de construir el multipart y usa `crearFormularioImagen` (`File` de
// `expo-file-system`), nunca `{ uri, name, type }`.
export async function subirFotoPerfil(uri: string): Promise<FotoPerfil> {
  await asegurarTokenVigente();
  const formulario = crearFormularioImagen(uri, 'foto-perfil.jpg');
  const { datos } = await pedir<FotoPerfil>('/usuarios/yo/foto', {
    metodo: 'PUT',
    cuerpo: formulario,
    autenticado: true,
  });
  return datos;
}

// 204 también si el usuario no tenía foto de perfil.
export async function quitarFotoPerfil(): Promise<void> {
  await pedir<void>('/usuarios/yo/foto', {
    metodo: 'DELETE',
    autenticado: true,
  });
}

// E4B.E (RNF-22, RN-CTA-B, RN-CTA-C, D-56): eliminación y anonimización de cuenta.
// Incluida en la lista blanca de TERMINOS_PENDIENTES (D-53).
export async function eliminarCuenta(entrada: EntradaEliminarCuenta): Promise<void> {
  await pedir<void>('/usuarios/yo', {
    metodo: 'DELETE',
    cuerpo: entrada,
    autenticado: true,
    ignorarTerminosPendientes: true,
  });
}

// gcTime 0: la mutación no conserva la URI del archivo temporal en caché.
export function useSubirFotoPerfil() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: subirFotoPerfil,
    gcTime: 0,
    onSuccess: ({ urlFoto }) => {
      clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (anterior) =>
        anterior ? { ...anterior, urlFoto } : anterior,
      );
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
  });
}

export function useQuitarFotoPerfil() {
  const clienteConsultas = useQueryClient();
  return useMutation({
    mutationFn: quitarFotoPerfil,
    onSuccess: () => {
      clienteConsultas.setQueryData<PerfilUsuario>(CLAVE_PERFIL, (anterior) =>
        anterior ? { ...anterior, urlFoto: null } : anterior,
      );
      void clienteConsultas.invalidateQueries({ queryKey: CLAVE_PERFIL });
    },
  });
}

export function useEliminarCuenta() {
  return useMutation({
    mutationFn: eliminarCuenta,
    gcTime: 0,
  });
}
