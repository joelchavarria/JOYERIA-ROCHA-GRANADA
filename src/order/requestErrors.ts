/** Do not echo backend/database messages or discard an uncertain saved request. */
export function orderFailureMessage(status?: number, retryAfter?: string | null): string {
  if (status === 429) {
    const seconds = Number(retryAfter);
    const wait = retryAfter && Number.isFinite(seconds) && seconds > 0 && seconds <= 86400
      ? `Espera ${Math.ceil(seconds)} segundos` : 'Espera unos minutos';
    return `${wait} antes de reintentar. Conservamos la misma solicitud para evitar duplicados.`;
  }
  if (status === 409) return 'No se pudo registrar la solicitud con estas piezas. Puede haber cambiado la disponibilidad. Revisa el catálogo o consulta con la tienda antes de descartar el intento y preparar otro.';
  if (status === 400) return 'El servicio no aceptó los datos de la solicitud. Revisa el nombre, teléfono y selección antes de preparar otra. Conservamos este intento para que puedas comprobarlo.';
  if (status === 403) return 'No se pudo autorizar la solicitud. Recarga la página y vuelve a intentarlo; conservamos los datos y la referencia de este intento.';
  return 'No se pudo confirmar si la solicitud quedó guardada. Reintenta desde esta pestaña sin cambiar los datos; se utilizará la misma referencia para evitar duplicados.';
}
