import { Bytes, collection, deleteDoc, doc, getDoc, onSnapshot, setDoc, updateDoc, type QuerySnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getDb, type ResultDocRow } from "@/lib/idb";

// Synchronisation des documents de résultats (PDF, Word, tableurs, images) entre appareils, sans Firebase Storage (formule payante) :
// chaque fichier est découpé en morceaux de 900 Ko rangés dans Firestore (au plus 1 Mo par fiche).
//   users/{uid}/resultats/{id}                    : cible, nom, type, taille, date, nombre de morceaux, dernière modification
//   users/{uid}/resultatsMorceaux/{id}_{n}        : { data: octets }
// Les morceaux sont dans une collection à plat (pas une sous-collection) : ils sont couverts par la même règle Firestore
// que les autres données du compte.
// Les morceaux sont écrits avant la fiche : un autre appareil ne voit un document qu'une fois le fichier complet.
// Côté appareil (IndexedDB, magasin resultDocs), `synchro` marque un document connu du cloud : s'il disparaît du cloud,
// il a été supprimé ailleurs. Les suppressions faites sans réseau sont gardées dans localStorage et rejouées ensuite.

export const TAILLE_MAX_SYNCHRO = 10 * 1024 * 1024;
const TAILLE_MORCEAU = 900_000;
const CLE_SUPPRIMES = "ufolep:resultats-supprimes";
export const EVENEMENT_RESULTATS = "ufolep:resultats";

interface FicheDistante {
  cible: string;
  fileName: string;
  mimeType: string;
  size: number;
  date: string | null;
  createdAt: string;
  modifieLe: string;
  morceaux: number;
}

let uid: string | null = null;
let arretEcoute: (() => void) | null = null;
let dernierEtat: QuerySnapshot | null = null;
let enCours: Promise<void> | null = null;
let aRefaire = false;
// Documents en cours d'envoi ou de réception : évite de les traiter deux fois.
const occupes = new Set<string>();
// Documents envoyés par cet appareil que le serveur n'a pas encore renvoyés dans sa liste : à ne pas prendre pour des suppressions.
const envoyes = new Set<string>();

const fiches = (u: string) => collection(db, "users", u, "resultats");
const fiche = (u: string, id: string) => doc(db, "users", u, "resultats", id);
const morceau = (u: string, id: string, n: number) => doc(db, "users", u, "resultatsMorceaux", `${id}_${n}`);
const modifieLe = (r: ResultDocRow) => r.modifieLe ?? r.createdAt;

// Prévient l'onglet Résultats qu'il doit se recharger (document reçu, envoyé ou supprimé ailleurs).
function prevenir() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENEMENT_RESULTATS));
}

function supprimesEnAttente(): string[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLE_SUPPRIMES) ?? "[]");
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function ecrireSupprimes(l: string[]) {
  try {
    localStorage.setItem(CLE_SUPPRIMES, JSON.stringify([...new Set(l)]));
  } catch {}
}

async function envoyer(u: string, r: ResultDocRow): Promise<void> {
  const octets = new Uint8Array(await r.blob.arrayBuffer());
  const n = Math.max(1, Math.ceil(octets.length / TAILLE_MORCEAU));
  for (let i = 0; i < n; i++) {
    await setDoc(morceau(u, r.id, i), { data: Bytes.fromUint8Array(octets.subarray(i * TAILLE_MORCEAU, (i + 1) * TAILLE_MORCEAU)) });
  }
  const f: FicheDistante = {
    cible: r.targetKey,
    fileName: r.fileName,
    mimeType: r.mimeType,
    size: r.size,
    date: r.date,
    createdAt: r.createdAt,
    modifieLe: modifieLe(r),
    morceaux: n,
  };
  await setDoc(fiche(u, r.id), f);
  envoyes.add(r.id);
  const base = await getDb();
  const actuel = await base.get("resultDocs", r.id);
  if (actuel) await base.put("resultDocs", { ...actuel, synchro: true });
}

async function recevoir(u: string, id: string, f: FicheDistante): Promise<void> {
  const parts: Uint8Array[] = [];
  for (let i = 0; i < f.morceaux; i++) {
    const m = await getDoc(morceau(u, id, i));
    const data = m.data()?.data as Bytes | undefined;
    if (!data) throw new Error("Morceau manquant");
    parts.push(data.toUint8Array());
  }
  // Supprimé sur cet appareil pendant la réception : on ne le recrée pas.
  if (supprimesEnAttente().includes(id)) return;
  const r: ResultDocRow = {
    id,
    targetKey: f.cible,
    fileName: f.fileName,
    mimeType: f.mimeType,
    size: f.size,
    blob: new Blob(parts as BlobPart[], { type: f.mimeType }),
    date: f.date,
    createdAt: f.createdAt,
    modifieLe: f.modifieLe,
    synchro: true,
  };
  await (await getDb()).put("resultDocs", r);
}

async function effacerDistant(u: string, id: string): Promise<void> {
  const f = await getDoc(fiche(u, id));
  const n = (f.data() as FicheDistante | undefined)?.morceaux ?? 0;
  await deleteDoc(fiche(u, id));
  for (let i = 0; i < n; i++) await deleteDoc(morceau(u, id, i));
}

// Compare l'appareil et le cloud, puis envoie, reçoit ou supprime ce qui manque. Une seule comparaison à la fois.
async function rapprocher(): Promise<void> {
  const u = uid;
  const snap = dernierEtat;
  if (!u || !snap) return;
  const base = await getDb();
  const locaux = new Map((await base.getAll("resultDocs")).map((r) => [r.id, r]));
  const distants = new Map(snap.docs.map((d) => [d.id, d.data() as FicheDistante]));
  let change = false;

  // 1. Suppressions faites sur cet appareil, à reporter dans le cloud.
  const supprimes = supprimesEnAttente();
  for (const id of supprimes) {
    try {
      if (distants.has(id)) await effacerDistant(u, id);
      distants.delete(id);
      ecrireSupprimes(supprimesEnAttente().filter((x) => x !== id));
    } catch {}
  }

  // 2. Documents de cet appareil.
  for (const r of locaux.values()) {
    if (occupes.has(r.id) || u !== uid) continue;
    const f = distants.get(r.id);
    if (f) envoyes.delete(r.id);
    if (!f) {
      if (envoyes.has(r.id)) continue;
      if (r.synchro) {
        // Connu du cloud puis disparu : supprimé sur un autre appareil.
        await base.delete("resultDocs", r.id);
        change = true;
      } else if (r.size <= TAILLE_MAX_SYNCHRO) {
        occupes.add(r.id);
        try {
          await envoyer(u, r);
          change = true;
        } catch {
        } finally {
          occupes.delete(r.id);
        }
      }
      continue;
    }
    if (!r.synchro) {
      await base.put("resultDocs", { ...r, synchro: true });
      change = true;
    }
    // Date ou rattachement (équipe, gymnaste) changé : la modification la plus récente l'emporte.
    if (f.date !== r.date || f.cible !== r.targetKey) {
      if (modifieLe(r) > f.modifieLe) {
        await updateDoc(fiche(u, r.id), { date: r.date, cible: r.targetKey, modifieLe: modifieLe(r) }).catch(() => undefined);
      } else {
        await base.put("resultDocs", { ...r, date: f.date, targetKey: f.cible, modifieLe: f.modifieLe, synchro: true });
        change = true;
      }
    }
  }

  // 3. Documents du cloud absents de cet appareil.
  for (const [id, f] of distants) {
    if (locaux.has(id) || occupes.has(id) || supprimes.includes(id) || u !== uid) continue;
    occupes.add(id);
    try {
      await recevoir(u, id, f);
      change = true;
    } catch {
    } finally {
      occupes.delete(id);
    }
  }
  if (change) prevenir();
}

function relancer() {
  if (enCours) {
    aRefaire = true;
    return;
  }
  enCours = rapprocher()
    .catch(() => undefined)
    .finally(() => {
      enCours = null;
      if (aRefaire) {
        aRefaire = false;
        relancer();
      }
    });
}

// Attend la fin de la comparaison en cours (et de celles qu'elle relance). Sert aux tests.
export async function attendreSyncResultats(): Promise<void> {
  while (enCours) await enCours;
}

export function demarrerSyncResultats(utilisateur: string): () => void {
  arreterSyncResultats();
  uid = utilisateur;
  arretEcoute = onSnapshot(
    fiches(utilisateur),
    { includeMetadataChanges: true },
    (snap) => {
      // On ne compare qu'avec une réponse du serveur : le cache de l'appareil peut être incomplet.
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      dernierEtat = snap;
      relancer();
    },
    () => undefined,
  );
  return arreterSyncResultats;
}

export function arreterSyncResultats() {
  arretEcoute?.();
  arretEcoute = null;
  uid = null;
  dernierEtat = null;
}

// ——— Appelés par data.ts après une modification sur cet appareil ———

export function resultatAjoute() {
  relancer();
}

// Date ou rattachement changé (modifieLe déjà mis à jour par l'appelant).
export async function resultatModifie(r: ResultDocRow): Promise<void> {
  if (!uid || !r.synchro) return relancer();
  await updateDoc(fiche(uid, r.id), { date: r.date, cible: r.targetKey, modifieLe: modifieLe(r) }).catch(() => relancer());
}

export function resultatsSupprimes(ids: string[]) {
  if (ids.length === 0) return;
  ecrireSupprimes([...supprimesEnAttente(), ...ids]);
  relancer();
}
