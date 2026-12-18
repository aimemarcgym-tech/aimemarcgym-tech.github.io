"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConfirmerEnLigne } from "@/components/EnLigne";
import { useDialogues } from "@/components/Dialogues";
import DragHandle from "@/components/DragHandle";
import { useDragReorder } from "@/hooks/useDragReorder";
import { getGymnasts, getTeamLevels, setGymnastsHomeOrder, teamLevelOf } from "@/lib/data";
import { formatSize } from "@/lib/format";
import { shareFiles } from "@/lib/share";
import { onglets, ongletBouton } from "@/lib/styles";
import { teamColor } from "@/lib/teamColor";
import { teamEvolution } from "@/lib/teamNotes";
import type { LicenceRow } from "@/lib/idb";
import { nomFichierPdf, telecharger, type DocumentPdf } from "@/lib/pdf-licences";
import {
  addLicence,
  cleCible,
  deleteLicence,
  estImageAffichable,
  FORMATS_LICENCE,
  sorteDe,
  toutesLesLicences,
  type CibleLicence,
  type SorteDocument,
} from "@/lib/licences";

type Gymnast = Awaited<ReturnType<typeof getGymnasts>>[number];
type Vue = "equipes" | "individuelles";
// Équipe telle que l'appli la connaît : un nom libre porté par des gymnastes d'un même club.
type Equipe = { cle: string; clubId: string | null; club: string; team: string; membres: Gymnast[]; rang: number; niveau: string | null };

const CLE_VUE = "ufolep:licences-vue";
// Équipes dépliées, gardées sur l'appareil : les panneaux sont fermés par défaut.
const CLE_DEPLIEES = "ufolep:licences-depliees";
const vide = "rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-muted";

// Adresse locale du fichier, libérée quand il n'est plus affiché.
function useUrl(blob: Blob) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

const extension = (nom: string) => (nom.match(/\.([a-z0-9]+)$/i)?.[1] ?? "fichier").toUpperCase();

function IconeFichier({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}

// Vignette : un clic l'ouvre en grand ; la croix la supprime, après confirmation sur la vignette même.
function Vignette({ licence, onOuvrir, onSupprime }: { licence: LicenceRow; onOuvrir: () => void; onSupprime: () => void }) {
  const url = useUrl(licence.blob);
  const image = estImageAffichable(licence);
  const [confirme, setConfirme] = useState(false);
  return (
    <div className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16">
      <button
        type="button"
        onClick={onOuvrir}
        title={licence.fileName}
        className="group h-full w-full overflow-hidden rounded-md border border-border-strong bg-surface-alt hover:border-accent-solid"
      >
        {image && url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={licence.fileName} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-muted group-hover:text-foreground">
            <IconeFichier className="h-5 w-5" />
            {extension(licence.fileName)}
          </span>
        )}
      </button>
      {confirme ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-md border border-danger/60 bg-surface/95 text-[10px] font-semibold">
          <span className="text-danger">Supprimer ?</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={async () => {
                await deleteLicence(licence.id);
                onSupprime();
              }}
              className="rounded bg-danger/80 px-1.5 py-0.5 text-white hover:bg-danger"
            >
              Oui
            </button>
            <button type="button" onClick={() => setConfirme(false)} className="rounded border border-border-strong px-1.5 py-0.5 text-muted hover:text-foreground">
              Non
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirme(true)}
          title="Supprimer ce fichier"
          aria-label={`Supprimer ${licence.fileName}`}
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-border-strong bg-surface text-xs leading-none text-muted shadow hover:border-danger hover:text-danger"
        >
          ×
        </button>
      )}
    </div>
  );
}

type ElementDefile = { licence: LicenceRow; titre: string };

// Retrait en attente de l'étape d'historique ajoutée par la visionneuse (voir Visionneuse).
let retraitEtape: number | null = null;

// Une page de la visionneuse. Seules les pages proches de celle affichée chargent leur image, pour rester léger avec beaucoup de fichiers.
function Diapo({ licence, proche, tactile }: { licence: LicenceRow; proche: boolean; tactile: boolean }) {
  const url = useUrl(licence.blob);
  const image = estImageAffichable(licence);
  const pdf = licence.mimeType === "application/pdf" || /\.pdf$/i.test(licence.fileName);
  return (
    <div className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center">
      {!proche || !url ? null : image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={licence.fileName} draggable={false} className="max-h-full max-w-full select-none object-contain" />
      ) : pdf && !tactile ? (
        // Nouvelle adresse (fichiers relus après un ajout ou une suppression) : on recrée le cadre au lieu de le faire
        // naviguer, sinon chaque changement ajouterait une étape à l'historique et le bouton retour ne fermerait plus l'aperçu.
        <iframe key={url} src={url} title={licence.fileName} className="h-full w-full bg-white" />
      ) : (
        <div className="flex flex-col items-center gap-3 p-6 text-center text-sm text-muted">
          <IconeFichier className="h-14 w-14" />
          <p className="font-semibold text-foreground">{extension(licence.fileName)}</p>
          {pdf ? <p>Touche « Ouvrir » pour lire le PDF.</p> : <p>Pas d’aperçu pour ce format. Ouvre-le ou télécharge-le avec les boutons ci-dessous.</p>}
        </div>
      )}
    </div>
  );
}

// Aperçu en grand des documents d'une équipe (ou des individuelles), posés côte à côte comme une galerie photo :
// le défilement horizontal natif du navigateur (doigt, élan, aimantation) passe de l'un à l'autre ; ‹ › et les flèches du clavier aussi.
function Visionneuse({
  liste,
  index,
  onIndex,
  onFermer,
  onSupprime,
}: {
  liste: ElementDefile[];
  index: number;
  onIndex: (i: number) => void;
  onFermer: () => void;
  onSupprime: () => void;
}) {
  const { informer } = useDialogues();
  const { licence, titre } = liste[index];
  const url = useUrl(licence.blob);
  const [confirme, setConfirme] = useState(false);
  const [tactile, setTactile] = useState(false);
  const piste = useRef<HTMLDivElement>(null);
  const premier = useRef(true);
  // Page visée par un glissement automatique (‹ ›, clavier) : en chemin, on ne recale pas le compteur sur les pages traversées.
  const visee = useRef<number | null>(null);
  const avant = index > 0;
  const apres = index < liste.length - 1;

  // Bouton retour du téléphone : l'aperçu ajoute une étape à l'historique, le retour le ferme et on reste sur la page Licences.
  // Fermé autrement (Fermer, Échap, clic à côté), l'étape est retirée pour que le retour suivant quitte bien la page.
  const fermerParRetour = useRef(onFermer);
  useEffect(() => {
    fermerParRetour.current = onFermer;
  }, [onFermer]);
  useEffect(() => {
    let etape = true;
    // Démonté puis remonté aussitôt (mode strict de React en développement) : l'étape est déjà là, on annule son retrait.
    if (retraitEtape !== null) {
      clearTimeout(retraitEtape);
      retraitEtape = null;
    } else window.history.pushState({ ...window.history.state, ufolepVisionneuse: true }, "");
    const retour = () => {
      etape = false;
      fermerParRetour.current();
    };
    window.addEventListener("popstate", retour);
    return () => {
      window.removeEventListener("popstate", retour);
      // Retrait différé d'un tour : s'il s'agit d'un simple remontage, il est annulé ci-dessus.
      if (etape)
        retraitEtape = window.setTimeout(() => {
          retraitEtape = null;
          window.history.back();
        }, 0);
    };
  }, []);

  useEffect(() => {
    // Sur un écran tactile, le cadre PDF capterait le doigt et bloquerait le défilement.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTactile(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConfirme(false);
  }, [licence.id]);

  // Amène la piste sur la page voulue : tout de suite à l'ouverture, en glissant après un clic sur ‹ › ou une flèche du clavier.
  // Quand c'est le doigt qui a fait défiler, la piste y est déjà et rien ne bouge.
  useLayoutEffect(() => {
    const p = piste.current;
    if (!p || !p.clientWidth) return;
    if (Math.round(p.scrollLeft / p.clientWidth) !== index) {
      visee.current = premier.current ? null : index;
      p.scrollTo({ left: index * p.clientWidth, behavior: premier.current ? "instant" : "smooth" });
    }
    premier.current = false;
  }, [index, liste.length]);

  // Rotation de l'écran ou fenêtre redimensionnée : on reste sur la même page.
  useEffect(() => {
    const f = () => {
      const p = piste.current;
      if (p) p.scrollTo({ left: index * p.clientWidth, behavior: "instant" });
    };
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, [index]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
      else if (e.key === "ArrowLeft" && avant) onIndex(index - 1);
      else if (e.key === "ArrowRight" && apres) onIndex(index + 1);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [onFermer, onIndex, index, avant, apres]);

  function defilement() {
    const p = piste.current;
    if (!p || !p.clientWidth) return;
    if (visee.current !== null) {
      // Arrivé (ou presque) sur la page visée : le doigt reprend la main.
      if (Math.abs(p.scrollLeft - visee.current * p.clientWidth) < 2) visee.current = null;
      return;
    }
    const i = Math.min(liste.length - 1, Math.max(0, Math.round(p.scrollLeft / p.clientWidth)));
    if (i !== index) onIndex(i);
  }

  async function partager() {
    const f = new File([licence.blob], licence.fileName, { type: licence.mimeType });
    const r = await shareFiles([f], { title: licence.fileName });
    if (r === "unsupported") await informer("Le partage n’est pas disponible sur ce navigateur. Utilise « Télécharger ».");
  }

  const bouton = "rounded-md border border-border-strong px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent-solid";
  const fleche =
    "absolute top-1/2 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border-strong bg-surface/90 text-2xl leading-none text-foreground shadow hover:border-accent-solid sm:flex";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/85 p-3 sm:p-6" onClick={onFermer}>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{titre}</p>
            <p className="truncate text-xs text-muted" title={licence.fileName}>
              {licence.fileName} · {formatSize(licence.size)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {liste.length > 1 && (
              <span className="rounded-full border border-border-strong px-2.5 py-0.5 text-xs font-semibold text-foreground">
                {index + 1} / {liste.length}
              </span>
            )}
            <button type="button" onClick={onFermer} className="rounded-md border border-border-strong px-3 py-1.5 text-xs font-semibold text-foreground hover:border-accent-solid">
              Fermer ✕
            </button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-border-subtle bg-surface">
          <div
            ref={piste}
            onScroll={defilement}
            onTouchStart={() => (visee.current = null)}
            onWheel={() => (visee.current = null)}
            className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {liste.map((x, i) => (
              <Diapo key={`${x.licence.id}:${x.titre}`} licence={x.licence} proche={Math.abs(i - index) <= 2} tactile={tactile} />
            ))}
          </div>
          {avant && (
            <button type="button" onClick={() => onIndex(index - 1)} aria-label="Document précédent" className={`${fleche} left-2`}>
              ‹
            </button>
          )}
          {apres && (
            <button type="button" onClick={() => onIndex(index + 1)} aria-label="Document suivant" className={`${fleche} right-2`}>
              ›
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {confirme ? (
            <ConfirmerEnLigne
              question="Supprimer ce fichier ?"
              onAnnuler={() => setConfirme(false)}
              onConfirmer={async () => {
                await deleteLicence(licence.id);
                onSupprime();
              }}
            />
          ) : (
            <>
              {url && (
                <a href={url} target="_blank" rel="noreferrer" className={bouton}>
                  Ouvrir
                </a>
              )}
              {url && (
                <a href={url} download={licence.fileName} className={bouton}>
                  Télécharger
                </a>
              )}
              <button type="button" onClick={partager} className={bouton}>
                Partager
              </button>
              <button
                type="button"
                onClick={() => setConfirme(true)}
                className="rounded-md border border-border-strong px-3 py-1.5 text-xs font-medium text-muted hover:border-danger hover:text-danger"
              >
                Supprimer
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const LIBELLE_SORTE: Record<SorteDocument, string> = { licence: "Licence", certificat: "Certificat médical" };

// Une case = une sorte de document (licence ou certificat médical) : ses fichiers en vignettes et le bouton d'ajout. On peut aussi y glisser des fichiers.
function CaseDocuments({
  cible,
  sorte,
  libelle,
  documents,
  facultatif,
  onAjoute,
  onOuvrir,
}: {
  cible: CibleLicence;
  sorte: SorteDocument;
  libelle?: string;
  documents: LicenceRow[];
  facultatif?: boolean;
  // Rechargement après un ajout ou une suppression.
  onAjoute: () => void;
  onOuvrir: (l: LicenceRow) => void;
}) {
  const champ = useRef<HTMLInputElement>(null);
  const [import_, setImport] = useState(false);
  const [survol, setSurvol] = useState(false);

  async function importer(fichiers: FileList | File[]) {
    if (fichiers.length === 0) return;
    setImport(true);
    try {
      for (const f of Array.from(fichiers)) await addLicence(cible, f, sorte);
      onAjoute();
    } finally {
      setImport(false);
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSurvol(false);
        importer(e.dataTransfer.files);
      }}
      className={`flex flex-wrap items-center gap-2 rounded-md border p-2 transition-colors ${survol ? "border-accent-solid bg-accent-solid/10" : "border-border-subtle bg-surface/50"}`}
    >
      <div className="min-w-[6.5rem] flex-1">
        <p className="text-xs font-semibold text-foreground">{libelle ?? LIBELLE_SORTE[sorte]}</p>
        {documents.length === 0 && !facultatif && (
          <p className="mt-1 inline-block rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
            {sorte === "licence" ? "Manquante" : "Manquant"}
          </p>
        )}
      </div>
      {documents.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {documents.map((l) => (
            <Vignette key={l.id} licence={l} onOuvrir={() => onOuvrir(l)} onSupprime={onAjoute} />
          ))}
        </div>
      )}
      <input
        ref={champ}
        type="file"
        multiple
        accept={FORMATS_LICENCE}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importer(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={import_}
        onClick={() => champ.current?.click()}
        title={documents.length === 0 ? undefined : "Ajouter un autre fichier"}
        className="accent-gradient shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {import_ ? "Import…" : documents.length === 0 ? "+ Ajouter" : "+"}
      </button>
    </div>
  );
}

// Export PDF d'une équipe (ou des individuelles) : licences, certificats médicaux, ou les deux, un document par page.
// pdf-lib n'est chargée qu'au moment de l'export.
function ExportPdfDocuments({ groupe, licences, certificats, deux }: { groupe: string; licences: DocumentPdf[]; certificats: DocumentPdf[]; deux: DocumentPdf[] }) {
  const { informer } = useDialogues();
  const [enCours, setEnCours] = useState<string | null>(null);

  async function exporter(nom: string, documents: DocumentPdf[]) {
    setEnCours(nom);
    try {
      const { pdfDocuments } = await import("@/lib/pdf-licences");
      const { blob, nonIntegres } = await pdfDocuments(documents, `${nom} – ${groupe}`);
      telecharger(blob, nomFichierPdf(`${nom} - ${groupe}`));
      if (nonIntegres.length > 0)
        await informer(`Ces fichiers n’ont pas pu entrer dans le PDF (une page le signale à leur place) :\n${nonIntegres.map((n) => `• ${n}`).join("\n")}`, "PDF créé");
    } catch {
      await informer("La création du PDF a échoué.");
    } finally {
      setEnCours(null);
    }
  }

  const bouton =
    "rounded-md border border-border-strong px-2.5 py-1 text-xs font-medium text-foreground hover:border-accent-solid disabled:opacity-40 disabled:hover:border-border-strong";
  const choix: [string, string, DocumentPdf[]][] = [
    ["Licences", "Licences", licences],
    ["Certificats", "Certificats médicaux", certificats],
    ["Les deux", "Licences et certificats", deux],
  ];
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <span className="text-xs text-muted">{enCours ? "Création du PDF…" : "Exporter en PDF :"}</span>
      {choix.map(([libelle, nom, documents]) => (
        <button
          key={libelle}
          type="button"
          disabled={enCours !== null || documents.length === 0}
          onClick={() => exporter(nom, documents)}
          title={documents.length === 0 ? "Aucun document à exporter" : `${documents.length} document(s)`}
          className={bouton}
        >
          {libelle}
        </button>
      ))}
    </div>
  );
}

// Une ligne = une gymnaste (ou toute l'équipe) avec ses cases de documents.
function LigneDocuments({
  titre,
  sousTitre,
  poignee,
  children,
}: {
  titre: string;
  sousTitre?: string;
  poignee?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-alt/40 p-3 md:flex-row md:items-center">
      <div className="flex min-w-0 shrink-0 items-center gap-1 md:w-52">
        {poignee}
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{titre}</p>
          {sousTitre && <p className="text-xs text-muted">{sousTitre}</p>}
        </div>
      </div>
      <div className="grid flex-1 gap-2 sm:grid-cols-2">{children}</div>
    </div>
  );
}

// Gymnastes d'une équipe (ou les individuelles) qu'on peut remonter ou descendre avec la poignée ⠿, à la souris comme au doigt.
// Sans `reordonner` (recherche ou filtre en cours : seule une partie de la liste est visible), pas de poignée.
function ListeTriable({
  gymnastes,
  reordonner,
  ligne,
}: {
  gymnastes: Gymnast[];
  reordonner?: (ids: string[]) => void;
  ligne: (g: Gymnast, poignee?: ReactNode) => ReactNode;
}) {
  const { dragIndex, overIndex, setItemRef, handleProps } = useDragReorder((de, vers) => {
    const n = [...gymnastes];
    const [g] = n.splice(de, 1);
    n.splice(vers, 0, g);
    reordonner?.(n.map((x) => x.id));
  });
  return (
    <>
      {gymnastes.map((g, i) => (
        <div
          key={g.id}
          ref={setItemRef(i)}
          className={`rounded-lg transition ${dragIndex === i ? "opacity-50" : overIndex === i && dragIndex !== null ? "ring-2 ring-accent-solid" : ""}`}
        >
          {ligne(g, reordonner ? <DragHandle {...handleProps(i)} className="-ml-2" /> : undefined)}
        </div>
      ))}
    </>
  );
}

// `charger` : source des gymnastes et des niveaux d'équipe (par défaut, le compte connecté) ; sert aussi aux essais avec des données fictives.
export type DonneesLicences = { gymnastes: Gymnast[]; niveaux: Record<string, string> };
// L'ordre des gymnastes est celui de l'accueil (homeOrder) : le changer ici le change aussi là-bas.
const chargerCompte = async (): Promise<DonneesLicences> => {
  const [gymnastes, niveaux] = await Promise.all([getGymnasts(), getTeamLevels()]);
  return { gymnastes, niveaux };
};

export default function Licences({
  charger = chargerCompte,
  enregistrerOrdre = setGymnastsHomeOrder,
}: {
  charger?: () => Promise<DonneesLicences>;
  enregistrerOrdre?: (ids: string[]) => Promise<void>;
}) {
  const { informer } = useDialogues();
  const [gymnastes, setGymnastes] = useState<Gymnast[] | null>(null);
  const [niveaux, setNiveaux] = useState<Record<string, string>>({});
  const [licences, setLicences] = useState<LicenceRow[]>([]);
  const [vue, setVue] = useState<Vue>("equipes");
  const [depliees, setDepliees] = useState<string[]>([]);
  const [recherche, setRecherche] = useState("");
  const [manquantes, setManquantes] = useState(false);
  // Document ouvert en grand : son groupe (équipe ou individuelles) et sa position dans ce groupe.
  const [ouverte, setOuverte] = useState<{ groupe: string; index: number } | null>(null);

  async function chargerLicences() {
    setLicences(await toutesLesLicences());
  }

  useEffect(() => {
    (async () => {
      const [d, l] = await Promise.all([charger(), toutesLesLicences()]);
      setNiveaux(d.niveaux);
      setLicences(l);
      setGymnastes(d.gymnastes);
    })();
    try {
      const d = JSON.parse(localStorage.getItem(CLE_DEPLIEES) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(d)) setDepliees(d.filter((x): x is string => typeof x === "string"));
    } catch {}
    const v = localStorage.getItem(CLE_VUE);
    if (v === "equipes" || v === "individuelles") setVue(v);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function basculer(cle: string) {
    setDepliees((d) => {
      const n = d.includes(cle) ? d.filter((x) => x !== cle) : [...d, cle];
      localStorage.setItem(CLE_DEPLIEES, JSON.stringify(n));
      return n;
    });
  }

  function choisirVue(v: Vue) {
    setVue(v);
    localStorage.setItem(CLE_VUE, v);
  }

  // Ordre de l'accueil (homeOrder), puis par nom pour les gymnastes qui n'en ont pas encore.
  const parNom = (a: Gymnast, b: Gymnast) => {
    const ao = a.homeOrder ?? Number.MAX_SAFE_INTEGER;
    const bo = b.homeOrder ?? Number.MAX_SAFE_INTEGER;
    return ao - bo || a.lastName.localeCompare(b.lastName, "fr") || a.firstName.localeCompare(b.firstName, "fr");
  };

  // Nouvel ordre choisi à la poignée : affiché tout de suite, puis enregistré sur le compte.
  async function reordonner(ids: string[]) {
    const rang = new Map(ids.map((id, i) => [id, i]));
    setGymnastes((gs) => gs && gs.map((g) => (rang.has(g.id) ? { ...g, homeOrder: rang.get(g.id)! } : g)));
    try {
      await enregistrerOrdre(ids);
    } catch {
      informer("L’ordre n’a pas pu être enregistré. Vérifie ta connexion et réessaie.");
      const d = await charger();
      setGymnastes(d.gymnastes);
    }
  }
  const nomComplet = (g: Gymnast) => `${g.firstName} ${g.lastName}`;
  const nomClub = (g: Gymnast) => g.club?.name ?? "Sans club";

  // Équipes : regroupement des gymnastes par club et nom d'équipe, avec la couleur de l'accueil (niveau, puis rang dans le club).
  const equipes = useMemo<Equipe[]>(() => {
    if (!gymnastes) return [];
    const map = new Map<string, Equipe>();
    for (const g of gymnastes) {
      if (!g.team) continue;
      const clubId = g.clubId ?? null;
      const cle = `${clubId ?? "none"}::${g.team}`;
      const e = map.get(cle) ?? { cle, clubId, club: nomClub(g), team: g.team, membres: [], rang: 0, niveau: null };
      e.membres.push(g);
      map.set(cle, e);
    }
    const liste = [...map.values()].sort((a, b) => a.club.localeCompare(b.club, "fr") || a.team.localeCompare(b.team, "fr"));
    for (const e of liste) {
      e.membres.sort(parNom);
      e.niveau = teamEvolution(e.team, e.membres, teamLevelOf(niveaux, e.clubId, e.team));
    }
    for (const e of liste) {
      const avant = liste.slice(0, liste.indexOf(e));
      e.rang = e.niveau ? avant.filter((x) => x.clubId === e.clubId && x.niveau === e.niveau).length : 0;
    }
    return liste;
  }, [gymnastes, niveaux]);  

  // Gymnastes qui ne sont dans aucune équipe.
  const individuelles = useMemo(() => (gymnastes ?? []).filter((g) => !g.team).sort(parNom), [gymnastes]);  

  const parCible = useMemo(() => {
    const m = new Map<string, LicenceRow[]>();
    for (const l of licences) {
      const k = `${l.cible}|${sorteDe(l)}`;
      m.set(k, [...(m.get(k) ?? []), l]);
    }
    return m;
  }, [licences]);
  const de = (c: CibleLicence, sorte: SorteDocument = "licence") => parCible.get(`${cleCible(c)}|${sorte}`) ?? [];
  const cibleG = (g: Gymnast): CibleLicence => ({ genre: "gymnaste", id: g.id });
  const cibleE = (e: Equipe): CibleLicence => ({ genre: "equipe", clubId: e.clubId, team: e.team });
  const possede = (g: Gymnast, sorte: SorteDocument) => de(cibleG(g), sorte).length > 0;

  const tous = gymnastes ?? [];
  const texte = recherche.trim().toLocaleLowerCase("fr");
  const garder = (g: Gymnast) =>
    (!texte || nomComplet(g).toLocaleLowerCase("fr").includes(texte)) && (!manquantes || !possede(g, "licence") || !possede(g, "certificat"));
  const avecLicence = tous.filter((g) => possede(g, "licence")).length;
  const avecCertificat = tous.filter((g) => possede(g, "certificat")).length;
  const documentsDe = (g: Gymnast): ElementDefile[] => [
    ...de(cibleG(g), "licence").map((licence) => ({ licence, titre: nomComplet(g) })),
    ...de(cibleG(g), "certificat").map((licence) => ({ licence, titre: `${nomComplet(g)} · certificat médical` })),
  ];

  // Documents visibles, groupés par équipe (ou toutes les individuelles), dans l'ordre de la page :
  // la visionneuse ne défile que dans le groupe du document ouvert et s'arrête à son dernier document.
  const montrerEquipe = !texte && !manquantes;
  const groupes = new Map<string, ElementDefile[]>();
  if (vue === "equipes")
    for (const e of equipes)
      groupes.set(e.cle, [
        ...(montrerEquipe ? de(cibleE(e)).map((licence) => ({ licence, titre: `${e.team} · toute l’équipe` })) : []),
        ...e.membres.filter(garder).flatMap(documentsDe),
      ]);
  else groupes.set("individuelles", individuelles.filter(garder).flatMap(documentsDe));
  const ouvrir = (groupe: string, titre: string) => (l: LicenceRow) => {
    const i = (groupes.get(groupe) ?? []).findIndex((x) => x.licence.id === l.id && x.titre === titre);
    setOuverte(i >= 0 ? { groupe, index: i } : null);
  };
  // Documents d'un groupe pour l'export PDF : tous ses membres dans l'ordre de la page, sans tenir compte de la recherche ni du filtre.
  const documentsPdf = (membres: Gymnast[], nomGroupe: string, equipe?: Equipe) => {
    const groupe = equipe ? de(cibleE(equipe)).map((fichier) => ({ fichier, titre: "Toute l’équipe", sousTitre: `${nomGroupe} · Licences` })) : [];
    const de2 = (g: Gymnast, sorte: SorteDocument) =>
      de(cibleG(g), sorte).map((fichier) => ({ fichier, titre: nomComplet(g), sousTitre: `${nomGroupe} · ${LIBELLE_SORTE[sorte]}` }));
    return {
      licences: [...groupe, ...membres.flatMap((g) => de2(g, "licence"))],
      certificats: membres.flatMap((g) => de2(g, "certificat")),
      deux: [...groupe, ...membres.flatMap((g) => [...de2(g, "licence"), ...de2(g, "certificat")])],
    };
  };
  // Les deux cases d'une gymnaste : licence et certificat médical.
  const casesGymnaste = (g: Gymnast, groupe: string) => (
    <>
      <CaseDocuments cible={cibleG(g)} sorte="licence" documents={de(cibleG(g), "licence")} onAjoute={chargerLicences} onOuvrir={ouvrir(groupe, nomComplet(g))} />
      <CaseDocuments
        cible={cibleG(g)}
        sorte="certificat"
        documents={de(cibleG(g), "certificat")}
        onAjoute={chargerLicences}
        onOuvrir={ouvrir(groupe, `${nomComplet(g)} · certificat médical`)}
      />
    </>
  );
  // Après une suppression, on reste sur le document suivant (ou le dernier).
  const defile = ouverte ? (groupes.get(ouverte.groupe) ?? []) : [];
  const indexOuvert = ouverte === null || defile.length === 0 ? null : Math.min(ouverte.index, defile.length - 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={`${onglets} w-full max-w-sm`}>
          <button type="button" onClick={() => choisirVue("equipes")} className={ongletBouton(vue === "equipes")}>
            Par équipe
          </button>
          <button type="button" onClick={() => choisirVue("individuelles")} className={ongletBouton(vue === "individuelles")}>
            Individuelles ({individuelles.length})
          </button>
        </div>
        {gymnastes !== null && tous.length > 0 && (
          <p className="text-sm text-muted">
            <span className="font-semibold text-foreground">{avecLicence}</span> / {tous.length} avec licence ·{" "}
            <span className="font-semibold text-foreground">{avecCertificat}</span> / {tous.length} avec certificat
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher une gymnaste…"
          className="w-full max-w-xs rounded border border-border-strong bg-surface-alt px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent-solid focus:outline-none"
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={manquantes} onChange={(e) => setManquantes(e.target.checked)} className="accent-[var(--color-accent-solid)]" />
          Licence ou certificat manquant seulement
        </label>
      </div>
      <p className="text-xs text-muted">
        Photos (JPEG, PNG, HEIC…) ou PDF. Tu peux aussi glisser les fichiers sur une case. Licences et certificats restent sur cet appareil : la
        Sauvegarde sert à les transférer.
      </p>

      {gymnastes === null ? (
        <p className="text-sm text-muted">Chargement…</p>
      ) : tous.length === 0 ? (
        <p className={vide}>Aucune gymnaste pour l’instant. Crée-en depuis l’accueil.</p>
      ) : vue === "equipes" ? (
        equipes.length === 0 ? (
          <p className={vide}>Aucune équipe. Les gymnastes sans équipe sont dans « Individuelles ».</p>
        ) : (
          equipes.map((e) => {
            const coul = teamColor(e.team, e.niveau, e.rang);
            const visibles = e.membres.filter(garder);
            const nbAvec = e.membres.filter((g) => possede(g, "licence")).length;
            const nbCertificats = e.membres.filter((g) => possede(g, "certificat")).length;
            const pastilleCompte = (n: number) =>
              `rounded-full border px-2.5 py-0.5 text-xs font-medium ${n === e.membres.length && e.membres.length > 0 ? "border-success/40 bg-success/10 text-success" : "border-border-strong text-muted"}`;
            if (visibles.length === 0 && !montrerEquipe) return null;
            // Pendant une recherche ou avec le filtre, les équipes concernées s'ouvrent d'elles-mêmes.
            const ouvert = !montrerEquipe || depliees.includes(e.cle);
            return (
              <section key={e.cle} className={`rounded-xl border ${coul.border} bg-surface`}>
                <button
                  type="button"
                  onClick={() => basculer(e.cle)}
                  aria-expanded={ouvert}
                  className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl p-4 text-left hover:bg-surface-alt/40"
                >
                  <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 text-muted transition-transform ${ouvert ? "rotate-90" : ""}`} fill="currentColor" aria-hidden>
                      <path d="M7 4l6 6-6 6z" />
                    </svg>
                    <span className={`h-2.5 w-2.5 rounded-full ${coul.dot}`} />
                    <span className={coul.text}>{e.team}</span>
                    <span className="text-sm font-normal text-muted">· {e.club}</span>
                  </h2>
                  <span className="flex flex-wrap gap-1.5">
                    <span className={pastilleCompte(nbAvec)}>
                      {nbAvec} / {e.membres.length} licences
                    </span>
                    <span className={pastilleCompte(nbCertificats)}>
                      {nbCertificats} / {e.membres.length} certificats
                    </span>
                  </span>
                </button>
                {ouvert && (
                  <div className="space-y-2 px-4 pb-4">
                    <ExportPdfDocuments groupe={`${e.team} (${e.club})`} {...documentsPdf(e.membres, e.team, e)} />
                    {montrerEquipe && (
                      <LigneDocuments titre="★ Toute l’équipe" sousTitre="Un fichier groupé, si tu en as un">
                        <CaseDocuments
                          cible={cibleE(e)}
                          sorte="licence"
                          libelle="Licences"
                          documents={de(cibleE(e))}
                          facultatif
                          onAjoute={chargerLicences}
                          onOuvrir={ouvrir(e.cle, `${e.team} · toute l’équipe`)}
                        />
                      </LigneDocuments>
                    )}
                    <ListeTriable
                      gymnastes={visibles}
                      reordonner={montrerEquipe ? reordonner : undefined}
                      ligne={(g, poignee) => (
                        <LigneDocuments titre={nomComplet(g)} sousTitre={g.birthYear ? `Née en ${g.birthYear}` : undefined} poignee={poignee}>
                          {casesGymnaste(g, e.cle)}
                        </LigneDocuments>
                      )}
                    />
                  </div>
                )}
              </section>
            );
          })
        )
      ) : individuelles.length === 0 ? (
        <p className={vide}>Toutes les gymnastes sont dans une équipe : leurs licences sont dans « Par équipe ».</p>
      ) : (
        <section className="space-y-2 rounded-xl border border-border-subtle bg-surface p-4">
          <ExportPdfDocuments groupe="Individuelles" {...documentsPdf(individuelles, "Individuelle")} />
          <ListeTriable
            gymnastes={individuelles.filter(garder)}
            reordonner={montrerEquipe ? reordonner : undefined}
            ligne={(g, poignee) => (
              <LigneDocuments titre={nomComplet(g)} sousTitre={`${nomClub(g)}${g.birthYear ? ` · née en ${g.birthYear}` : ""}`} poignee={poignee}>
                {casesGymnaste(g, "individuelles")}
              </LigneDocuments>
            )}
          />
          {individuelles.filter(garder).length === 0 && <p className="text-sm text-muted">Aucune gymnaste ne correspond.</p>}
        </section>
      )}

      {indexOuvert !== null && (
        <Visionneuse
          liste={defile}
          index={indexOuvert}
          onIndex={(i) => setOuverte((o) => (o ? { ...o, index: i } : o))}
          onFermer={() => setOuverte(null)}
          onSupprime={chargerLicences}
        />
      )}
    </div>
  );
}
