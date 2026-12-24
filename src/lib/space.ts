/** Les deux espaces d'un même compte. On change d'espace en se réauthentifiant, jamais par un simple lien. */
export type Space = "client" | "seller";

/** Valeur lue dans l'adresse (`?espace=`). */
export const spaceOf = (value: unknown): Space | undefined =>
  value === "vendeur" ? "seller" : value === "client" ? "client" : undefined;

export const signInTo = (space: Space) => `/connexion?espace=${space === "seller" ? "vendeur" : "client"}`;

/** Notifications qui concernent la boutique ; « message » (annonce de Gapin) se lit des deux côtés. */
export const SELLER_KINDS = ["follower", "review", "verification", "moderation", "featured"];
