// Appels des entraînements (onglet « Faire l'appel ») : une fiche par équipe et par date, synchronisée sur le compte
// (Firestore users/{uid}/appels) et incluse dans la Sauvegarde.
// Une équipe est un nom porté par des gymnastes d'un même club : son identifiant est « clubId::nom » (« none::nom » sans club),
// comme pour les licences. Une gymnaste absente de `presences` n'est pas encore notée ; un appel vidé de ses notes disparaît.
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from "firebase/firestore";
import { db, getCurrentUid } from "@/lib/firebase";

export type Presence = "present" | "retard" | "absent" | "excuse";
export interface Appel {
  id: string;
  equipeId: string;
  date: string; // AAAA-MM-JJ, date locale de l'appareil
  presences: Record<string, Presence>;
}

export const idEquipe = (clubId: string | null, team: string) => `${clubId ?? "none"}::${team}`;
const idAppel = (equipeId: string, date: string) => encodeURIComponent(`${equipeId}|${date}`);
const col = () => collection(db, "users", getCurrentUid(), "appels");
const ref = (id: string) => doc(db, "users", getCurrentUid(), "appels", id);

export async function getAppels(): Promise<Appel[]> {
  const snap = await getDocs(col());
  return snap.docs.map((d) => d.data() as Appel);
}

// Note la présence d'une gymnaste à une date dans chacune des équipes indiquées (null = efface la note).
export async function noterPresence(equipeIds: string[], date: string, gymnasteId: string, presence: Presence | null): Promise<void> {
  for (const equipeId of equipeIds) {
    const id = idAppel(equipeId, date);
    const snap = await getDoc(ref(id));
    const avant = snap.exists() ? (snap.data() as Appel) : { id, equipeId, date, presences: {} };
    const presences = { ...avant.presences };
    if (presence) presences[gymnasteId] = presence;
    else delete presences[gymnasteId];
    if (Object.keys(presences).length === 0) await deleteDoc(ref(id));
    else await setDoc(ref(id), { ...avant, presences });
  }
}

// Plusieurs notes d'un coup (« Toutes présentes ») : une seule écriture par équipe.
export async function noterPlusieurs(equipeId: string, date: string, notes: Record<string, Presence>): Promise<void> {
  const id = idAppel(equipeId, date);
  const snap = await getDoc(ref(id));
  const avant = snap.exists() ? (snap.data() as Appel) : { id, equipeId, date, presences: {} };
  await setDoc(ref(id), { ...avant, presences: { ...avant.presences, ...notes } });
}

export async function supprimerAppel(equipeId: string, date: string): Promise<void> {
  await deleteDoc(ref(idAppel(equipeId, date)));
}

// Réécrit les appels : `changer` renvoie l'appel modifié, null pour le supprimer, undefined pour n'y rien changer.
async function modifierAppels(changer: (a: Appel) => Appel | null | undefined): Promise<void> {
  let batch = writeBatch(db);
  let n = 0;
  for (const a of await getAppels()) {
    const r = changer(a);
    if (r === undefined) continue;
    if (r === null || Object.keys(r.presences).length === 0 || r.id !== a.id) batch.delete(ref(a.id));
    if (r && Object.keys(r.presences).length > 0) batch.set(ref(r.id), r);
    // Firestore limite un lot à 500 écritures.
    if (++n % 200 === 0) {
      await batch.commit();
      batch = writeBatch(db);
    }
  }
  if (n % 200 !== 0) await batch.commit();
}

// Une équipe renommée garde ses appels.
export async function renommerAppelsEquipe(clubId: string | null, ancien: string, nouveau: string): Promise<void> {
  const avant = idEquipe(clubId, ancien);
  const apres = idEquipe(clubId, nouveau);
  if (avant === apres) return;
  await modifierAppels((a) => (a.equipeId === avant ? { ...a, id: idAppel(apres, a.date), equipeId: apres } : undefined));
}

// Un club supprimé emporte les appels de ses équipes.
export async function supprimerAppelsDuClub(clubId: string): Promise<void> {
  await modifierAppels((a) => (a.equipeId.startsWith(`${clubId}::`) ? null : undefined));
}

// Une gymnaste supprimée : ses notes sont retirées (un appel qui n'avait qu'elle disparaît).
export async function retirerGymnasteDesAppels(gymnasteId: string): Promise<void> {
  await modifierAppels((a) => {
    if (!(gymnasteId in a.presences)) return undefined;
    const presences = { ...a.presences };
    delete presences[gymnasteId];
    return { ...a, presences };
  });
}
