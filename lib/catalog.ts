export const sections = [
  {
    slug: "educacion",
    name: "Educación",
    topics: ["Universidad", "Escuela", "Aprendizaje"],
  },
  {
    slug: "economia-y-finanzas",
    name: "Economía y Finanzas",
    topics: ["Economía", "Finanzas personales", "Producción"],
  },
  {
    slug: "literatura",
    name: "Literatura",
    topics: ["Libros", "Poesía", "Ensayo"],
  },
  {
    slug: "ciencias-exactas",
    name: "Ciencias Exactas",
    topics: ["Física", "Matemática", "Astronomía"],
  },
  {
    slug: "cine-y-series",
    name: "Cine y Series",
    topics: ["Cine", "Series", "Crítica"],
  },
  {
    slug: "cultura-general",
    name: "Cultura General",
    topics: ["Arquitectura", "Artes", "Sociedad"],
  },
  {
    slug: "politica",
    name: "Política",
    topics: ["Instituciones", "Políticas públicas", "Participación"],
  },
  {
    slug: "geopolitica",
    name: "Geopolítica",
    topics: ["América Latina", "Comercio internacional", "Territorio"],
  },
  {
    slug: "historia",
    name: "Historia",
    topics: ["Historia argentina", "Patrimonio", "Memoria"],
  },
] as const;
export const section = (slug: string) => sections.find((s) => s.slug === slug);
export const avatarNames = [
  "Iniciales",
  "Sol",
  "Montaña",
  "Ola",
  "Luna",
  "Hoja",
] as const;
export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 75);
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const zone = "America/Argentina/Buenos_Aires";
export function localDate(d: string | Date, long = false) {
  return new Intl.DateTimeFormat(
    "es-AR",
    long
      ? {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: zone,
        }
      : { day: "numeric", month: "short", year: "numeric", timeZone: zone },
  ).format(new Date(d));
}
