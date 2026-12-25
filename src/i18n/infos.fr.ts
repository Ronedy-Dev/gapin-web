/** Pages d'information. Les textes juridiques définitifs remplaceront les brouillons avant l'ouverture au public. */
export const infos: Record<string, { title: string; draft?: boolean; parts: { title: string; text: string }[] }> = {
  aide: {
    title: "Aide",
    parts: [
      {
        title: "Trouver un produit",
        text: "Cherchez un mot, une catégorie ou un marché. Chaque fiche indique le marché et l’emplacement de l’étal.",
      },
      {
        title: "Contacter un vendeur",
        text: "Touchez « Contacter sur WhatsApp ». La première fois, un code confirme votre numéro ou votre adresse e-mail. Ensuite, WhatsApp s’ouvre avec un message prêt à envoyer.",
      },
      {
        title: "Acheter en sécurité",
        text: "Gapin ne vend rien et n’encaisse rien. Voyez l’article avant de payer. Si un vendeur demande un paiement à l’avance, signalez-le depuis sa boutique.",
      },
      {
        title: "Donner un avis",
        text: "24 heures après votre contact, notez le produit depuis Mon espace, rubrique Contacts.",
      },
    ],
  },
  conditions: {
    title: "Conditions d’utilisation",
    draft: true,
    parts: [
      {
        title: "Texte en préparation",
        text: "Les conditions d’utilisation seront publiées ici avant l’ouverture de Gapin au public.",
      },
    ],
  },
  confidentialite: {
    title: "Politique de confidentialité",
    draft: true,
    parts: [
      {
        title: "Texte en préparation",
        text: "La politique de confidentialité sera publiée ici avant l’ouverture de Gapin au public.",
      },
    ],
  },
  "mentions-legales": {
    title: "Mentions légales",
    draft: true,
    parts: [
      {
        title: "Texte en préparation",
        text: "Les informations sur l’éditeur de Gapin seront publiées ici avant l’ouverture au public.",
      },
    ],
  },
  "regles-vendeurs": {
    title: "Règles pour les vendeurs",
    draft: true,
    parts: [
      {
        title: "Texte en préparation",
        text: "Les règles sur les boutiques, les produits et les avis seront publiées ici avant l’ouverture de Gapin au public.",
      },
    ],
  },
  cookies: {
    title: "Cookies",
    draft: true,
    parts: [
      {
        title: "Texte en préparation",
        text: "La liste des cookies utilisés par Gapin sera publiée ici avant l’ouverture au public.",
      },
    ],
  },
};
