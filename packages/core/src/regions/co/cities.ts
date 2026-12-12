/**
 * Detección de ciudades colombianas en el texto de avisos bancarios.
 * Muchos bancos agregan la ciudad al comercio («COMPRA EN D1 MEDELLIN», «EXITO BOGOTA D.C.»).
 * Se usa solo como respaldo cuando el iPhone no envía coordenadas.
 */

interface CityEntry {
  name: string;
  aliases: string[];
}

const COLOMBIAN_CITIES: CityEntry[] = [
  { name: 'Bogotá', aliases: ['bogota', 'bogota dc', 'bogota d.c', 'bogota d c', 'bta'] },
  { name: 'Medellín', aliases: ['medellin', 'mdellin', 'medell'] },
  { name: 'Cali', aliases: ['cali', 'santiago de cali'] },
  { name: 'Barranquilla', aliases: ['barranquilla', 'baq'] },
  { name: 'Cartagena', aliases: ['cartagena'] },
  { name: 'Bucaramanga', aliases: ['bucaramanga'] },
  { name: 'Cúcuta', aliases: ['cucuta'] },
  { name: 'Pereira', aliases: ['pereira'] },
  { name: 'Manizales', aliases: ['manizales'] },
  { name: 'Ibagué', aliases: ['ibague'] },
  { name: 'Santa Marta', aliases: ['santa marta', 'sta marta'] },
  { name: 'Villavicencio', aliases: ['villavicencio'] },
  { name: 'Pasto', aliases: ['pasto'] },
  { name: 'Montería', aliases: ['monteria'] },
  { name: 'Neiva', aliases: ['neiva'] },
  { name: 'Armenia', aliases: ['armenia'] },
  { name: 'Popayán', aliases: ['popayan'] },
  { name: 'Valledupar', aliases: ['valledupar'] },
  { name: 'Sincelejo', aliases: ['sincelejo'] },
  { name: 'Tunja', aliases: ['tunja'] },
  { name: 'Riohacha', aliases: ['riohacha'] },
  { name: 'Envigado', aliases: ['envigado'] },
  { name: 'Itagüí', aliases: ['itagui'] },
  { name: 'Bello', aliases: ['bello'] },
  { name: 'Sabaneta', aliases: ['sabaneta'] },
  { name: 'Rionegro', aliases: ['rionegro'] },
  { name: 'Chía', aliases: ['chia'] },
  { name: 'Soacha', aliases: ['soacha'] },
  { name: 'Zipaquirá', aliases: ['zipaquira'] },
  { name: 'Palmira', aliases: ['palmira'] },
  { name: 'Floridablanca', aliases: ['floridablanca'] },
  { name: 'Soledad', aliases: ['soledad'] },
  { name: 'Dosquebradas', aliases: ['dosquebradas'] },
];

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ');
}

/**
 * Devuelve el nombre oficial de la ciudad mencionada en el texto, o `null` si no hay ninguna.
 * Coincide por palabra completa para no confundir «Bello» con «Bellota» o «Cali» con «Calidad».
 */
export function detectColombianCity(text: string): string | null {
  const haystack = ` ${normalize(text)} `;
  // Alias más largos primero: «santa marta» antes que «marta», «bogota dc» antes que «bogota»
  const candidates = COLOMBIAN_CITIES.flatMap((city) =>
    city.aliases.map((alias) => ({ name: city.name, alias })),
  ).sort((a, b) => b.alias.length - a.alias.length);

  for (const { name, alias } of candidates) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`[\\s.]${escaped}[\\s.]`).test(haystack)) return name;
  }
  return null;
}
