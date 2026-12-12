/** Utilidades de texto para avisos que llegan por correo o con formatos variados. */

const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#36;': '$',
  '&aacute;': 'á',
  '&eacute;': 'é',
  '&iacute;': 'í',
  '&oacute;': 'ó',
  '&uacute;': 'ú',
  '&ntilde;': 'ñ',
};

/** Convierte el HTML de un correo en texto legible conservando saltos de línea entre bloques. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Prefijo de usuario contenido en un token `ff_ios_<prefijo>_<aleatorio>`, o null. */
export function userPrefixFromToken(token: string): string | null {
  return /^ff_ios_([^_]{1,8})_[a-z0-9]{6,32}$/i.exec(token.trim())?.[1] ?? null;
}

/** Busca un token de FinanceFlow en direcciones con subdirección: pagos+ff_ios_xxxx_yyyy@dominio. */
export function tokenFromRecipients(recipients: string[]): string | null {
  for (const r of recipients) {
    const m = /\+(ff_ios_[A-Za-z0-9-]{1,8}_[a-z0-9]{6,32})@/i.exec(r);
    if (m) return m[1]!;
  }
  return null;
}
