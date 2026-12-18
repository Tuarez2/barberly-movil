// Simulador de `expo-file-system` fiel a la API real que usa la cámara del escaneo: `move` es
// ASÍNCRONO y rechaza si el destino ya existe (o si el origen no existe). Sistema de archivos en
// memoria. Se usa con `jest.mock('expo-file-system', () => require('./archivos-simulados').modulo)`.

export const sistema = {
  archivos: new Set<string>(),
  // Fuerza que cualquier movimiento falle (disco lleno, sin permisos).
  fallarMover: false,
  borrados: [] as string[],
  reiniciar() {
    this.archivos.clear();
    this.fallarMover = false;
    this.borrados.length = 0;
  },
};

const CACHE = 'file:///data/user/0/app.barlis/cache/';

class Directory {
  uri: string;
  constructor(uri: string) {
    this.uri = uri.endsWith('/') ? uri : `${uri}/`;
  }
}

class File {
  uri: string;
  // Como la clase real: el primer argumento puede ser un Directory (o un texto) y el resto se une.
  constructor(...partes: (string | File | Directory)[]) {
    const [primero, ...resto] = partes;
    const base = typeof primero === 'string' ? primero : (primero?.uri ?? '');
    this.uri = resto.length ? `${base.replace(/\/?$/, '/')}${resto.join('/')}` : base;
  }
  get exists() {
    return sistema.archivos.has(this.uri);
  }
  async move(destino: File | Directory) {
    await Promise.resolve();
    const objetivo =
      destino instanceof Directory ? `${destino.uri}${this.uri.split('/').pop()}` : destino.uri;
    if (sistema.fallarMover) throw new Error('Call to function rejected → Caused by: disco lleno');
    if (!this.exists) throw new Error("Call to function 'FileSystemFile.move' has been rejected.");
    if (sistema.archivos.has(objetivo)) {
      throw new Error(
        "Call to function 'FileSystemFile.move' has been rejected. → Caused by: Destination already exists",
      );
    }
    sistema.archivos.delete(this.uri);
    sistema.archivos.add(objetivo);
    this.uri = objetivo;
  }
  delete() {
    if (!this.exists) throw new Error('Call to function delete has been rejected.');
    sistema.archivos.delete(this.uri);
    sistema.borrados.push(this.uri);
  }
}

export const modulo = { File, Directory, Paths: { cache: new Directory(CACHE) } };
export const URI_CACHE = CACHE;
