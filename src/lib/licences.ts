import { getDb, type LicenceRow } from "@/lib/idb";

// Licences et certificats médicaux des gymnastes (onglet Compétition > Licences).
// Les fichiers restent sur l'appareil (IndexedDB), comme les musiques et les photos ;
// la Sauvegarde sert à les transférer d'un appareil à l'autre.

// Un document se range sous une gymnaste, ou sous toute une équipe (fichier groupé, facultatif).
// Une équipe n'est pas une entité ici : c'est le nom libre porté par ses gymnastes, dans un club.
export type CibleLicence = { genre: "gymnaste"; id: string } | { genre: "equipe"; clubId: string | null; team: string };

export const cleEquipe = (clubId: string | null, team: string) => `equipe:${clubId ?? "none"}::${team}`;
export const cleCible = (c: CibleLicence) => (c.genre === "gymnaste" ? `gymnaste:${c.id}` : cleEquipe(c.clubId, c.team));

// Deux sortes de documents par gymnaste : la licence et le certificat médical.
export type SorteDocument = "licence" | "certificat";
export const sorteDe = (l: { sorte?: SorteDocument }): SorteDocument => l.sorte ?? "licence";

// Formats acceptés : photos (JPEG, PNG, HEIC, WebP…) et PDF.
export const FORMATS_LICENCE = "image/*,.jpg,.jpeg,.png,.heic,.heif,.webp,.pdf";

// Les navigateurs n'affichent pas le HEIC des iPhone : ces fichiers s'ouvrent ou se téléchargent sans aperçu.
export const estImageAffichable = (l: { mimeType: string; fileName: string }) =>
  l.mimeType.startsWith("image/") && !/hei[cf]/i.test(l.mimeType) && !/\.hei[cf]$/i.test(l.fileName);

export async function toutesLesLicences(): Promise<LicenceRow[]> {
  const liste = await (await getDb()).getAll("licences");
  return liste.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function addLicence(c: CibleLicence, fichier: File, sorte: SorteDocument = "licence"): Promise<LicenceRow> {
  const l: LicenceRow = {
    id: crypto.randomUUID(),
    cible: cleCible(c),
    sorte,
    fileName: fichier.name,
    mimeType: fichier.type || "application/octet-stream",
    size: fichier.size,
    blob: fichier,
    createdAt: new Date().toISOString(),
  };
  await (await getDb()).put("licences", l);
  return l;
}

export async function deleteLicence(id: string): Promise<void> {
  await (await getDb()).delete("licences", id);
}

// Suppression d'une gymnaste : sa licence et son certificat partent avec elle.
export async function supprimerLicencesCible(c: CibleLicence): Promise<void> {
  const db = await getDb();
  const liste = await db.getAllFromIndex("licences", "cible", cleCible(c));
  if (liste.length === 0) return;
  const tx = db.transaction("licences", "readwrite");
  await Promise.all([...liste.map((l) => tx.store.delete(l.id)), tx.done]);
}

// Suppression d'un club : les fichiers groupés de ses équipes partent avec lui
// (ses gymnastes restent, « sans club », avec leurs propres documents).
export async function supprimerLicencesEquipesDuClub(clubId: string): Promise<void> {
  const db = await getDb();
  const prefixe = `equipe:${clubId}::`;
  const liste = (await db.getAll("licences")).filter((l) => l.cible.startsWith(prefixe));
  if (liste.length === 0) return;
  const tx = db.transaction("licences", "readwrite");
  await Promise.all([...liste.map((l) => tx.store.delete(l.id)), tx.done]);
}

// Équipe renommée : son fichier groupé suit le nouveau nom.
export async function renommerLicencesEquipe(clubId: string | null, ancien: string, nouveau: string): Promise<void> {
  if (ancien === nouveau) return;
  const db = await getDb();
  const liste = await db.getAllFromIndex("licences", "cible", cleEquipe(clubId, ancien));
  if (liste.length === 0) return;
  const tx = db.transaction("licences", "readwrite");
  await Promise.all([...liste.map((l) => tx.store.put({ ...l, cible: cleEquipe(clubId, nouveau) })), tx.done]);
}
