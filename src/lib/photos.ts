/** Largeur des vignettes (listes de produits) ; sans « l », la photo telle qu'elle a été enregistrée. */
export const THUMB = 480;

/** Adresse d'une photo : toujours par le site, qui vérifie d'abord que le visiteur a le droit de la voir. */
export const photoUrl = (key: string, width?: typeof THUMB, base = "/photos") =>
  `${base}/${key}${width ? `?l=${width}` : ""}`;
