interface OpcionesRegistro {
  immediate?: boolean;
}

type Registrar = (opciones?: OpcionesRegistro) => unknown;

export function registrarServiceWorkerEnProduccion(
  esProduccion: boolean,
  registrar: Registrar,
): boolean {
  if (!esProduccion) {
    return false;
  }

  registrar({ immediate: true });
  return true;
}
