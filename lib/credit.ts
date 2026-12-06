import source from "./photos.json";
export type PhotoCredit = {
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
  title: string;
};
export const photos: Record<string, PhotoCredit> = source;
export const photoCredit = (src: string) =>
  photos[src.replace("/edicion/", "").replace(".webp", "")];
