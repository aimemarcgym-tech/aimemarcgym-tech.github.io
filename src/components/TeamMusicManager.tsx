"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  getGymnasts,
  getGymnastMusic,
  saveGymnastMusic,
  deleteGymnastMusic,
  renameGymnastMusic,
  setGymnastsMusicOrder,
  getTeamLevels,
  teamLevelOf,
} from "@/lib/data";
import { teamEvolution } from "@/lib/teamNotes";
import { categoriesDuNiveau, estVraiMp3, nomDossierEquipe, nomFichierCle } from "@/lib/cleUsb";
import type { GymnastMusicRow as GymnastMusicRecord } from "@/lib/idb";
import CustomAudioPlayer from "@/components/CustomAudioPlayer";
import { shareFiles } from "@/lib/share";
import DragHandle from "@/components/DragHandle";
import { useDragReorder } from "@/hooks/useDragReorder";
import { formatSize } from "@/lib/format";

type Gymnast = Awaited<ReturnType<typeof getGymnasts>>[number];

// File System Access API : pas encore dans les types DOM standards de
// TypeScript. Détection de disponibilité (Chrome/Edge/Vivaldi/Opera —
// pas Firefox/Safari) avec repli sur le téléchargement classique sinon.
type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandleLike>;
};
interface FileSystemDirectoryHandleLike {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileSystemFileHandleLike>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FileSystemDirectoryHandleLike>;
  keys?: () => AsyncIterableIterator<string>;
}
interface FileSystemFileHandleLike {
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
}

// Catégorie d'âge choisie pour le nom des fichiers, gardée par équipe sur l'appareil.
const CLE_CATEGORIES = "ufolep:cle-usb-categories";

function lireCategories(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CLE_CATEGORIES) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function extensionDe(fileName: string) {
  return fileName.includes(".") ? (fileName.split(".").pop() ?? "mp3").toLowerCase() : "mp3";
}

function GymnastMusicItem({
  gymnast,
  music,
  onChange,
  onExportOne,
  dragHandleProps,
}: {
  gymnast: Gymnast;
  music: GymnastMusicRecord | undefined | null;
  onChange: () => void;
  onExportOne: (gymnast: Gymnast, music: GymnastMusicRecord) => void;
  dragHandleProps: React.ComponentProps<typeof DragHandle>;
}) {
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrl = useMemo(() => (music ? URL.createObjectURL(music.blob) : null), [music]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  async function handleUpload(file: File) {
    setBusy(true);
    try {
      await saveGymnastMusic(gymnast.id, file);
      onChange();
    } finally {
      setBusy(false);
    }
  }

  // On renomme la partie avant l'extension : l'extension (.mp3…) reste celle du fichier.
  function startRename() {
    if (!music) return;
    const dot = music.fileName.lastIndexOf(".");
    setDraftName(dot > 0 ? music.fileName.slice(0, dot) : music.fileName);
    setRenaming(true);
  }

  async function handleRename() {
    if (!music) return;
    const dot = music.fileName.lastIndexOf(".");
    const ext = dot > 0 ? music.fileName.slice(dot) : "";
    const base = draftName.replace(/[\\/:*?"<>|]+/g, " ").trim();
    if (!base) return;
    setBusy(true);
    try {
      await renameGymnastMusic(gymnast.id, `${base}${ext}`);
      setRenaming(false);
      onChange();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await deleteGymnastMusic(gymnast.id);
      onChange();
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    if (!music) return;
    const file = new File([music.blob], music.fileName, { type: music.mimeType });
    const result = await shareFiles([file], { title: music.fileName });
    if (result === "unsupported") {
      alert("Le partage n'est pas disponible sur ce navigateur. Utilisez « Envoyer sur clé USB » ou téléchargez le fichier.");
    }
  }

  return (
    <div className="rounded-lg border border-border-subtle bg-surface-alt/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
          {/* Seule cette poignée réagit au drag (pas toute la ligne) : sinon
              le glisser-déposer capture aussi les interactions avec le
              curseur du lecteur audio (volume, avancer/reculer) plus bas. */}
          <DragHandle {...dragHandleProps} />
          {/* Sur mobile, les boutons d'action ne s'affichent qu'au toucher du nom (sur ordinateur ils sont toujours visibles). */}
          <button
            type="button"
            onClick={() => setActionsOpen((v) => !v)}
            aria-expanded={actionsOpen}
            className="flex items-center gap-1 text-left sm:cursor-default"
          >
            {gymnast.firstName} {gymnast.lastName}
            <span className="text-xs text-muted sm:hidden">{actionsOpen ? "▴" : "▾"}</span>
          </button>
        </span>
        <div className={`${actionsOpen ? "flex" : "hidden"} w-full flex-wrap items-center gap-2 sm:flex sm:w-auto`}>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUpload(file);
              e.target.value = "";
            }}
          />
          {music && (
            <button
              type="button"
              disabled={busy}
              onClick={startRename}
              className="rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent-solid disabled:opacity-50"
            >
              Renommer
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent-solid disabled:opacity-50"
          >
            {music ? "Remplacer" : "Importer"}
          </button>
          {music && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleShare}
                className="rounded-md border border-border-strong px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent-solid disabled:opacity-50"
              >
                Partager
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onExportOne(gymnast, music)}
                className="rounded-md border border-border-strong px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent-solid disabled:opacity-50"
              >
                Envoyer sur clé USB
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDelete}
                className="w-full rounded-md border border-border-strong px-2.5 py-1 text-xs font-medium text-muted hover:border-red-400 hover:text-red-400 disabled:opacity-50 sm:w-auto"
              >
                Supprimer
              </button>
            </>
          )}
        </div>
      </div>
      {music && objectUrl ? (
        <div className="mt-2 space-y-1.5">
          {renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRename();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setRenaming(false)}
                aria-label="Nouveau nom de la musique"
                className="min-w-0 flex-1 rounded border border-border-strong bg-surface-alt px-2 py-1 text-xs text-foreground focus:border-accent-solid focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || draftName.trim() === ""}
                className="rounded-md bg-accent-solid px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                Enregistrer
              </button>
              <button
                type="button"
                onClick={() => setRenaming(false)}
                className="rounded-md border border-border-strong px-2.5 py-1 text-xs font-medium text-muted hover:text-foreground"
              >
                Annuler
              </button>
            </form>
          ) : (
            <p className="text-xs text-muted">
              {music.fileName} · {formatSize(music.size)}
            </p>
          )}
          <CustomAudioPlayer src={objectUrl} />
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted">Aucune musique importée.</p>
      )}
    </div>
  );
}

export default function TeamMusicManager() {
  const [gymnasts, setGymnasts] = useState<Gymnast[] | null>(null);
  const [teamKey, setTeamKey] = useState("");
  const [musicByGymnast, setMusicByGymnast] = useState<Record<string, GymnastMusicRecord | undefined>>({});
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [levels, setLevels] = useState<Record<string, string>>({});
  // Lu à la création (hors du rendu serveur, lireCategories renvoie {}) : le choix n'est affiché qu'une fois les gymnastes chargées.
  const [categoriesChoisies, setCategoriesChoisies] = useState<Record<string, string>>(lireCategories);

  function refresh() {
    getGymnasts().then(setGymnasts);
  }

  useEffect(() => {
    refresh();
    getTeamLevels().then(setLevels).catch(() => undefined);
  }, []);

  const teams = useMemo(() => {
    if (!gymnasts) return [];
    const map = new Map<string, { club: string; team: string }>();
    for (const g of gymnasts) {
      if (!g.team) continue;
      const club = g.club?.name ?? "Sans club";
      const key = `${club}::${g.team}`;
      if (!map.has(key)) map.set(key, { club, team: g.team });
    }
    return Array.from(map.entries())
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => a.team.localeCompare(b.team));
  }, [gymnasts]);

  const members = useMemo(() => {
    if (!gymnasts || !teamKey) return [];
    const selected = teams.find((t) => t.key === teamKey);
    if (!selected) return [];
    const filtered = gymnasts.filter((g) => (g.club?.name ?? "Sans club") === selected.club && g.team === selected.team);
    // Ordre choisi par glisser-déposer (musicOrder), sinon ordre alphabétique
    // déjà appliqué par getGymnasts() -> tri stable, les non-ordonnées
    // gardent leur position relative à la fin.
    return [...filtered].sort((a, b) => {
      const ao = a.musicOrder ?? Infinity;
      const bo = b.musicOrder ?? Infinity;
      return ao - bo;
    });
  }, [gymnasts, teamKey, teams]);

  async function reorderTo(from: number, to: number) {
    if (from === to) return;
    const next = [...members];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    await setGymnastsMusicOrder(next.map((g) => g.id));
    refresh();
  }

  const { dragIndex, overIndex, setItemRef, handleProps } = useDragReorder(reorderTo);

  // Nom des fichiers sur la clé (format des départementaux 92/95) : niveau de l'équipe et catégorie d'âge choisie.
  const equipe = teams.find((t) => t.key === teamKey) ?? null;
  const niveau = equipe ? teamEvolution(equipe.team, members, teamLevelOf(levels, members[0]?.clubId ?? null, equipe.team)) : null;
  const categories = useMemo(
    () => categoriesDuNiveau(niveau, members.map((g) => g.birthYear).filter((y): y is number => typeof y === "number")),
    [niveau, members],
  );
  const categorie =
    (teamKey && categories.some((c) => c.libelle === categoriesChoisies[teamKey]) ? categoriesChoisies[teamKey] : categories[0]?.libelle) ?? "";

  function choisirCategorie(libelle: string) {
    const suivant = { ...categoriesChoisies, [teamKey]: libelle };
    setCategoriesChoisies(suivant);
    try {
      localStorage.setItem(CLE_CATEGORIES, JSON.stringify(suivant));
    } catch {}
  }

  function nomSurCle(g: Gymnast, ordre: number, extension: string) {
    return nomFichierCle({
      ordre,
      total: members.length,
      nom: g.lastName,
      prenom: g.firstName,
      niveau: niveau ?? "",
      categorie,
      club: equipe?.club ?? "",
      extension,
    });
  }

  // Un vrai MP3 part en .mp3 ; un autre format garde son extension et est signalé.
  async function ecrireSurCle(dossier: FileSystemDirectoryHandleLike, g: Gymnast, music: GymnastMusicRecord, ordre: number) {
    const mp3 = await estVraiMp3(music.blob);
    const name = nomSurCle(g, ordre, mp3 ? "mp3" : extensionDe(music.fileName));
    const fileHandle = await dossier.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(music.blob);
    await writable.close();
    return mp3;
  }

  async function reloadMusic() {
    const entries = await Promise.all(members.map(async (g) => [g.id, await getGymnastMusic(g.id)] as const));
    setMusicByGymnast(Object.fromEntries(entries));
  }

  useEffect(() => {
    if (members.length > 0) reloadMusic();
    else setMusicByGymnast({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members]);

  const musicCount = members.filter((g) => musicByGymnast[g.id]).length;

  async function handleExportTeam() {
    setExportStatus(null);
    const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
    if (!picker) {
      setExportStatus(
        "Votre navigateur ne permet pas d'écrire directement sur une clé USB — téléchargez chaque musique avec le bouton ▶, puis copiez les fichiers téléchargés sur la clé."
      );
      return;
    }
    try {
      const racine = await picker({ mode: "readwrite" });
      // Un dossier par équipe, fichiers numérotés dans l'ordre affiché (01, 02…) : la clé les présente dans l'ordre de passage.
      const nomDossier = nomDossierEquipe(equipe?.team ?? "Equipe", equipe?.club ?? "");
      const dossier = await racine.getDirectoryHandle(nomDossier, { create: true });
      let dejaLa = 0;
      if (dossier.keys) for await (const k of dossier.keys()) if (k) dejaLa += 1;
      let count = 0;
      const pasMp3: string[] = [];
      for (let i = 0; i < members.length; i++) {
        const g = members[i];
        const music = musicByGymnast[g.id];
        if (!music) continue;
        if (!(await ecrireSurCle(dossier, g, music, i + 1))) pasMp3.push(`${g.firstName} ${g.lastName}`);
        count += 1;
      }
      const messages = [
        count > 0 ? `${count} musique(s) copiée(s) dans le dossier « ${nomDossier} », dans l'ordre affiché.` : "Aucune musique à exporter pour cette équipe.",
      ];
      if (dejaLa > 0) messages.push(`Le dossier contenait déjà ${dejaLa} fichier(s) : vérifie qu'il ne reste pas d'anciennes musiques.`);
      if (pasMp3.length > 0) messages.push(`Pas en vrai MP3 : ${pasMp3.join(", ")}. Convertis-les dans « Faire ces musiques ».`);
      setExportStatus(messages.join(" "));
    } catch {
      // L'utilisateur a annulé la sélection du dossier, ou l'écriture a échoué.
      setExportStatus(null);
    }
  }

  async function handleExportOne(gymnast: Gymnast, music: GymnastMusicRecord) {
    const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
    if (!picker) {
      setExportStatus(
        "Votre navigateur ne permet pas d'écrire directement sur une clé USB — utilisez le bouton ▶ pour écouter puis téléchargez le fichier autrement."
      );
      return;
    }
    try {
      const dirHandle = await picker({ mode: "readwrite" });
      const mp3 = await ecrireSurCle(dirHandle, gymnast, music, members.findIndex((g) => g.id === gymnast.id) + 1);
      setExportStatus(
        `Musique de ${gymnast.firstName} ${gymnast.lastName} copiée sur la clé.` +
          (mp3 ? "" : " Ce n'est pas un vrai MP3 : convertis-la dans « Faire ces musiques ».")
      );
    } catch {
      setExportStatus(null);
    }
  }

  return (
    <div className="w-full max-w-2xl min-w-[320px] rounded-xl border border-border-subtle bg-surface p-4">
      <h2 className="mb-3 text-sm font-semibold text-foreground">Musiques d&apos;équipe</h2>

      {!gymnasts ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : teams.length === 0 ? (
        <p className="text-sm text-muted">
          Aucune équipe trouvée. Renseignez le champ « Équipe » sur une gymnaste depuis l&apos;accueil.
        </p>
      ) : (
        <select
          value={teamKey}
          onChange={(e) => setTeamKey(e.target.value)}
          className="w-full rounded border border-border-strong bg-surface-alt px-3 py-2 text-sm text-foreground focus:border-accent-solid focus:outline-none"
        >
          <option value="">Sélectionner une équipe…</option>
          {teams.map((t) => (
            <option key={t.key} value={t.key}>
              {t.team} ({t.club})
            </option>
          ))}
        </select>
      )}

      {teamKey && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              {musicCount}/{members.length} musique(s) importée(s)
            </p>
            <button
              type="button"
              onClick={handleExportTeam}
              className="rounded-md bg-accent-solid px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Envoyer toute l&apos;équipe sur une clé USB
            </button>
          </div>
          <div className="rounded-lg border border-border-subtle bg-surface-alt/40 p-3 text-xs text-muted">
            <p className="font-semibold text-foreground">Nom des fichiers sur la clé (départementaux 92/95)</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span>
                Niveau : <span className="font-semibold text-foreground">{niveau ?? "inconnu"}</span>
              </span>
              {categories.length > 0 && (
                <label className="flex items-center gap-1.5">
                  Catégorie :
                  <select
                    value={categorie}
                    onChange={(e) => choisirCategorie(e.target.value)}
                    className="rounded border border-border-strong bg-surface-alt px-2 py-1 text-xs text-foreground focus:border-accent-solid focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.libelle} value={c.libelle}>
                        {c.libelle}
                        {c.possible ? "" : " (âges hors catégorie)"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {members[0] && (
              <p className="mt-2 break-all">
                Exemple : <span className="text-foreground">{nomSurCle(members[0], 1, "mp3")}</span>
              </p>
            )}
            <p className="mt-1">Un dossier par équipe, musiques numérotées dans l&apos;ordre affiché ci-dessous (glisser pour le changer).</p>
          </div>
          {exportStatus && <p className="text-xs text-muted">{exportStatus}</p>}
          <div className="space-y-2">
            {members.map((g, i) => {
              const isDragging = dragIndex === i;
              const isDragOver = overIndex === i && dragIndex !== null && dragIndex !== i;
              return (
                <div
                  key={g.id}
                  ref={setItemRef(i)}
                  className={`rounded-lg transition ${
                    isDragging ? "opacity-50" : isDragOver ? "ring-2 ring-accent-solid" : ""
                  }`}
                >
                  <GymnastMusicItem
                    gymnast={g}
                    music={musicByGymnast[g.id]}
                    onChange={reloadMusic}
                    onExportOne={handleExportOne}
                    dragHandleProps={handleProps(i)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
