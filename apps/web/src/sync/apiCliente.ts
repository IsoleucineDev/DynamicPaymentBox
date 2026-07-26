const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export class ErrorApi extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface OpcionesLlamada {
  cuerpo?: unknown;
  // JWT de la sesión de Supabase Auth — el backend lo verifica para saber
  // quién hace la llamada y con qué rol (ver src/api/dependencias.py).
  token: string;
  // 'local': esta llamada viene de reenviar algo que se creó sin conexión.
  // 'cloud' (default): llamada interactiva normal, hecha en línea.
  origen?: 'local' | 'cloud';
}

export async function llamarApi(ruta: string, opciones: OpcionesLlamada): Promise<unknown> {
  const respuesta = await fetch(`${API_URL}${ruta}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${opciones.token}`,
      'X-Origen': opciones.origen ?? 'local',
    },
    body: JSON.stringify(opciones.cuerpo ?? {}),
  });

  if (!respuesta.ok) {
    const cuerpo = await respuesta.text();
    throw new ErrorApi(cuerpo || respuesta.statusText, respuesta.status);
  }
  if (respuesta.status === 204) return null;
  return respuesta.json();
}
