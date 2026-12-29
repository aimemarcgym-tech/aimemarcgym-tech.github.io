import categoriesData from "@/regulation/data/categories-age.json";

// Musiques sur clé USB, au format demandé par les départementaux 92/95 (dossier 2027) :
// un dossier par équipe, fichiers MP3 numérotés dans l'ordre de passage et nommés
// « ordre de passage - nom et prénom - niveau et catégorie - club », par exemple
// « 01-Maillard Athina-B3-11 ans et plus-Montrouge.mp3 ».

// Sans accents ni caractères interdits dans un nom de fichier, pour que la sono affiche bien le nom.
export function nettoyerNom(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// « 11 ans et + » (programme) s'écrit « 11 ans et plus » dans le nom du fichier.
export function libelleCategorie(ans: string): string {
  return ans.replace(/et \+/g, "et plus").trim();
}

export function nomFichierCle(p: {
  ordre: number;
  total: number;
  nom: string;
  prenom: string;
  niveau: string;
  categorie: string;
  club: string;
  extension: string;
}): string {
  const chiffres = Math.max(2, String(p.total).length);
  const morceaux = [
    String(p.ordre).padStart(chiffres, "0"),
    nettoyerNom(`${p.nom} ${p.prenom}`),
    nettoyerNom(p.niveau),
    nettoyerNom(p.categorie),
    nettoyerNom(p.club),
  ].filter(Boolean);
  return `${morceaux.join("-")}.${p.extension}`;
}

export function nomDossierEquipe(equipe: string, club: string): string {
  return nettoyerNom(`${equipe} - ${club}`) || "Equipe";
}

// « 2015/2010 » ou « 2015 et avant » (même lecture que parseAnnees dans teamShare.ts, gardée ici sans dépendance à Firebase).
function bornesAnnees(annees: string): { min: number; max: number } {
  if (annees.includes("et avant")) return { min: -Infinity, max: parseInt(annees, 10) };
  const parts = annees.split("/").map((x) => parseInt(x.trim(), 10));
  return { min: Math.min(...parts), max: Math.max(...parts) };
}

// Catégories d'âge du niveau, celles où entrent toutes les gymnastes de l'équipe en premier.
export function categoriesDuNiveau(niveau: string | null, anneesNaissance: number[]): { libelle: string; possible: boolean }[] {
  const n = categoriesData.niveaux.find((x) => x.evolution === niveau);
  if (!n) return [];
  const toutes = n.categories.map((c) => {
    const { min, max } = bornesAnnees(c.annees);
    return { libelle: libelleCategorie(c.ans), possible: anneesNaissance.length > 0 && anneesNaissance.every((y) => y >= min && y <= max) };
  });
  return [...toutes.filter((c) => c.possible), ...toutes.filter((c) => !c.possible)];
}

// Vrai MP3 : commence par une étiquette ID3 ou par une trame MPEG audio (le dossier exige « uniquement vrai mp3 »,
// un fichier .m4a ou .wav renommé en .mp3 ne passe pas).
export async function estVraiMp3(fichier: Blob): Promise<boolean> {
  const o = new Uint8Array(await fichier.slice(0, 3).arrayBuffer());
  if (o.length < 2) return false;
  if (o[0] === 0x49 && o[1] === 0x44 && o[2] === 0x33) return true; // « ID3 »
  return o[0] === 0xff && (o[1] & 0xe0) === 0xe0 && (o[1] & 0x06) !== 0; // trame MPEG, couche I à III
}
