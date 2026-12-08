// The portable edition keeps optimized raster images inside the offline document.
export const imageLimit = 6;
export const maxImageLength = 4 * Math.ceil((192 * 1024) / 3) + 24;

export function isPortableImage(src: unknown): src is string {
  if (typeof src !== "string" || src.length > maxImageLength) return false;
  const comma = src.indexOf(",");
  const data = src.slice(comma + 1);
  const knownFormat =
    (src.startsWith("data:image/webp;base64,UklGR") && atWebpHeader(data)) ||
    src.startsWith("data:image/jpeg;base64,/9j/");
  return (
    knownFormat &&
    data.length >= 16 &&
    data.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(data)
  );
}

function atWebpHeader(data: string) {
  try {
    return atob(data.slice(0, 16)).slice(8, 12) === "WEBP";
  } catch {
    return false;
  }
}
