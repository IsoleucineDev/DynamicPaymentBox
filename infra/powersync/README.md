# PowerSync (motor de sincronización)

La configuración real (`sync-rules.yaml`, credenciales del servicio, y el
"upload connector" del lado del backend) se implementa en la **Fase 3**, una
vez que el modelo de datos y la API de negocio (Fases 1 y 2) estén
funcionando y probadas.

Este directorio queda reservado para:

- `sync-rules.yaml` — qué filas de cada tabla se replican a cada cliente
  según su rol (ej. la jefa ve todo, un cajero solo lo necesario para
  operar el POS).
- Configuración del servicio de PowerSync (autoalojado o su nube gestionada
  — se decide en la Fase 3 con el trade-off de costo/operación).
