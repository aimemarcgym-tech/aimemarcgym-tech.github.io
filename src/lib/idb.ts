import { openDB, type DBSchema, type IDBPDatabase } from "idb";

// Stockage 100% local (IndexedDB) — remplace le serveur Prisma/SQLite pour
// que l'appli fonctionne hors-ligne, sur n'importe quel appareil, sans
// synchronisation entre appareils (voir /sauvegarde pour l'export/import
// manuel).

export interface ClubRow {
  id: string;
  name: string;
  createdAt: string;
}

// Réglages du matériel d'une gymnaste, saisis en texte libre (à transmettre à un autre entraîneur).
export interface EquipmentSettings {
  ecartBarres?: string;
  tremplinCm?: string;
  tremplinPas?: string;
}

export interface GymnastRow {
  id: string;
  reglages?: EquipmentSettings;
  firstName: string;
  lastName: string;
  clubId: string | null;
  team: string | null;
  birthYear: number | null;
  createdAt: string;
  // Ordre d'affichage dans l'onglet Musiques (glisser-déposer). Absent
  // (undefined) pour les gymnastes créées avant cette fonctionnalité ->
  // on retombe alors sur l'ordre alphabétique habituel.
  musicOrder?: number | null;
  // Ordre de passage à chaque agrès (clé = code agrès : SOL, BARRES_ASYM,
  // POUTRE, SAUT), réglé par glisser-déposer dans l'onglet Musiques >
  // Ordres de passage. Indépendant par agrès.
  passageOrder?: Record<string, number> | null;
  // Ordre d'affichage dans la liste "Mes gymnastes" de l'accueil (glisser-
  // déposer), au sein de son club/équipe. Absent -> ordre alphabétique.
  homeOrder?: number | null;
}

// Engagement d'une gymnaste en individuelle : son propre niveau, indépendant de celui de son équipe.
export interface IndividuelleRow {
  id: string;
  clubId: string | null;
  gymnastId: string;
  evolution: string; // A1 … C3
}

export interface GymnastSkillRow {
  id: string;
  gymnastId: string;
  elementCode: string;
  status: string;
  updatedAt: string;
}

export interface MovementRow {
  id: string;
  label: string;
  gymnastId: string;
  apparatus: string;
  evolution: string;
  regulationVer: string;
  createdAt: string;
  updatedAt: string;
}

export interface MovementElementRow {
  id: string;
  movementId: string;
  elementCode: string;
  position: number;
  role: string;
  // Pastille de série (Sol et Poutre) : MIXTE, GYMNIQUE ou ACRO ; absent si aucune.
  serie?: string;
}

export interface MovementSnapshotRow {
  id: string;
  movementId: string;
  createdAt: string;
  elementCodes: string;
  noteDepart: number;
  detailJson: string;
  // Pastilles de série de chaque élément, dans l'ordre de elementCodes (null : aucune).
  series?: (string | null)[];
  // Nom donné à l'instantané (facultatif : sans nom, seule la date s'affiche).
  name?: string;
}

export interface GymnastMusicRow {
  id: string;
  gymnastId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  updatedAt: string;
}

// Un album regroupe les photos d'une compétition/événement précis (ex :
// "Compétition 31 janvier à Rungis, Équipe B3"). Onglet Média > Photos.
export interface PhotoAlbumRow {
  id: string;
  name: string;
  date: string | null; // date libre (ISO ou texte), affichée telle quelle
  team: string | null;
  // Utile pour un entraîneur intervenant dans plusieurs clubs, pour
  // distinguer les albums par club en plus de l'équipe.
  club: string | null;
  createdAt: string;
}

export interface PhotoRow {
  id: string;
  albumId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  tags: string[];
  createdAt: string;
}

// Même principe que les photos, pour l'onglet Média > Vidéos.
export interface VideoAlbumRow {
  id: string;
  name: string;
  date: string | null;
  team: string | null;
  club: string | null;
  createdAt: string;
}

export interface VideoRow {
  id: string;
  albumId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  tags: string[];
  createdAt: string;
}

// Journal d'entraînement (onglet Entraînement) : une séance datée par
// gymnaste, avec un contenu libre (exercices, objectifs, remarques).
// Distinct par type ("TECHNIQUE" ou "PHYSIQUE") pour séparer les deux
// programmes. Synchronisé via Firestore comme clubs/gymnastes/mouvements
// (voir src/lib/data.ts), pas stocké localement — ce type sert juste de
// forme partagée, comme MovementSnapshotRow.
export interface TrainingSessionRow {
  id: string;
  // L'une des deux seulement selon que la séance vise une gymnaste précise
  // ou toute une équipe (clé "club::équipe", même format que passageOrder).
  gymnastId?: string;
  teamKey?: string;
  type: "TECHNIQUE" | "PHYSIQUE";
  date: string;
  content: string;
  createdAt: string;
}

// Documents de résultats (feuilles de notes, classements... Word/PDF/etc.)
// rattachés soit à une gymnaste précise, soit à toute une équipe. Onglet
// Résultats. "targetKey" est "gymnast::<id>" ou "team::<club>::<équipe>" (même
// format club::équipe que passageOrder/musicOrder ailleurs) pour pouvoir
// indexer les deux cas dans un seul store.
export interface ResultDocRow {
  id: string;
  targetKey: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  // Date de la compétition/du résultat (libre, choisie par le coach à
  // l'import), distincte de createdAt qui reste la date d'ajout technique.
  date: string | null;
  createdAt: string;
  // Synchro entre appareils (src/lib/sync-resultats.ts) : date ISO de la dernière modification (date du document
  // ou équipe/gymnaste de rattachement), et `synchro` = le document est connu du cloud.
  modifieLe?: string;
  synchro?: boolean;
}

// Licences et certificats médicaux (onglet Compétition > Licences), stockés seulement sur l'appareil.
// "cible" vaut "gymnaste:<id>" ou "equipe:<clubId|none>::<nom d'équipe>" (fichier groupé d'une équipe).
// "sorte" : licence ou certificat médical (absent = licence).
export interface LicenceRow {
  id: string;
  cible: string;
  sorte?: "licence" | "certificat";
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

interface AppDB extends DBSchema {
  clubs: { key: string; value: ClubRow };
  gymnasts: { key: string; value: GymnastRow; indexes: { clubId: string } };
  gymnastSkills: {
    key: string;
    value: GymnastSkillRow;
    indexes: { gymnastId: string; gymnastId_elementCode: [string, string] };
  };
  movements: { key: string; value: MovementRow; indexes: { gymnastId: string } };
  movementElements: { key: string; value: MovementElementRow; indexes: { movementId: string } };
  movementSnapshots: { key: string; value: MovementSnapshotRow; indexes: { movementId: string } };
  gymnastMusic: { key: string; value: GymnastMusicRow; indexes: { gymnastId: string } };
  photoAlbums: { key: string; value: PhotoAlbumRow };
  photos: { key: string; value: PhotoRow; indexes: { albumId: string } };
  videoAlbums: { key: string; value: VideoAlbumRow };
  videos: { key: string; value: VideoRow; indexes: { albumId: string } };
  resultDocs: { key: string; value: ResultDocRow; indexes: { targetKey: string } };
  licences: { key: string; value: LicenceRow; indexes: { cible: string } };
}

const DB_NAME = "ufolep-gaf";
const DB_VERSION = 6;

let dbPromise: Promise<IDBPDatabase<AppDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<AppDB>> {
  if (typeof window === "undefined") {
    throw new Error("getDb() ne peut être appelé que côté navigateur.");
  }
  if (!dbPromise) {
    dbPromise = openDB<AppDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("clubs")) {
          db.createObjectStore("clubs", { keyPath: "id" });
        }

        if (!db.objectStoreNames.contains("gymnasts")) {
          const gymnasts = db.createObjectStore("gymnasts", { keyPath: "id" });
          gymnasts.createIndex("clubId", "clubId");
        }

        if (!db.objectStoreNames.contains("gymnastSkills")) {
          const skills = db.createObjectStore("gymnastSkills", { keyPath: "id" });
          skills.createIndex("gymnastId", "gymnastId");
          skills.createIndex("gymnastId_elementCode", ["gymnastId", "elementCode"], { unique: true });
        }

        if (!db.objectStoreNames.contains("movements")) {
          const movements = db.createObjectStore("movements", { keyPath: "id" });
          movements.createIndex("gymnastId", "gymnastId");
        }

        if (!db.objectStoreNames.contains("movementElements")) {
          const elements = db.createObjectStore("movementElements", { keyPath: "id" });
          elements.createIndex("movementId", "movementId");
        }

        if (!db.objectStoreNames.contains("movementSnapshots")) {
          const snapshots = db.createObjectStore("movementSnapshots", { keyPath: "id" });
          snapshots.createIndex("movementId", "movementId");
        }

        if (!db.objectStoreNames.contains("gymnastMusic")) {
          const music = db.createObjectStore("gymnastMusic", { keyPath: "id" });
          music.createIndex("gymnastId", "gymnastId");
        }

        if (!db.objectStoreNames.contains("photoAlbums")) {
          db.createObjectStore("photoAlbums", { keyPath: "id" });
        }

        if (!db.objectStoreNames.contains("photos")) {
          const photos = db.createObjectStore("photos", { keyPath: "id" });
          photos.createIndex("albumId", "albumId");
        }

        if (!db.objectStoreNames.contains("videoAlbums")) {
          db.createObjectStore("videoAlbums", { keyPath: "id" });
        }

        if (!db.objectStoreNames.contains("videos")) {
          const videos = db.createObjectStore("videos", { keyPath: "id" });
          videos.createIndex("albumId", "albumId");
        }

        if (!db.objectStoreNames.contains("resultDocs")) {
          const resultDocs = db.createObjectStore("resultDocs", { keyPath: "id" });
          resultDocs.createIndex("targetKey", "targetKey");
        }

        if (!db.objectStoreNames.contains("licences")) {
          const licences = db.createObjectStore("licences", { keyPath: "id" });
          licences.createIndex("cible", "cible");
        }
      },
    });
  }
  return dbPromise;
}

export type { AppDB };
