/** Build a contact link only when the customer provided an international number. */
export function customerWhatsappUrl(phone: string, reference: string): string | null {
  const compact = phone.trim().replace(/[ ().-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(compact)) return null;
  const text = `Hola, te contactamos de Joyería Rocha sobre tu solicitud ${reference}.`;
  return `https://wa.me/${compact.slice(1)}?text=${encodeURIComponent(text)}`;
}
