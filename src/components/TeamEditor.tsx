"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { getGymnasts, getTeamLevels, teamLevelOf, updateGymnastTeam } from "@/lib/data";
import { teamColor } from "@/lib/teamColor";

export interface EquipeProposee {
  nom: string;
  niveau: string | null;
}

// Les équipes déjà créées dans le club de la gymnaste (le nom d'équipe est un texte libre porté par chaque gymnaste).
async function equipesDuClubParDefaut(clubId: string | null): Promise<EquipeProposee[]> {
  const [gymnastes, niveaux] = await Promise.all([getGymnasts(), getTeamLevels().catch(() => ({}) as Record<string, string>)]);
  const noms = new Set<string>();
  for (const g of gymnastes) if (g.team && (g.clubId ?? null) === clubId) noms.add(g.team);
  return [...noms]
    .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))
    .map((nom) => ({ nom, niveau: teamLevelOf(niveaux, clubId, nom) ?? nom.match(/\b([ABC][123])\b/i)?.[1]?.toUpperCase() ?? null }));
}

const NOUVELLE = "__nouvelle__";

export default function TeamEditor({
  gymnastId,
  initialTeam,
  clubId = null,
  clubName,
  niveau,
  onSaved,
  equipesDuClub = equipesDuClubParDefaut,
  enregistrer = updateGymnastTeam,
}: {
  gymnastId: string;
  clubId?: string | null;
  // Injectables pour les essais ; par défaut, les équipes du club et l'enregistrement Firestore.
  equipesDuClub?: (clubId: string | null) => Promise<EquipeProposee[]>;
  enregistrer?: (gymnastId: string, team: string) => Promise<void>;
  // Niveau de l'équipe (donne sa couleur) ; sans lui, la couleur dépend du nom.
  niveau?: string | null;
  clubName?: string;
  initialTeam: string | null;
  onSaved?: (team: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  // Reflète l'état sauvegardé localement (pas de re-rendu serveur pour
  // rafraîchir la prop après un enregistrement, cf. lib/data.ts).
  const [savedTeam, setSavedTeam] = useState(initialTeam);
  const [value, setValue] = useState(initialTeam ?? "");
  const [pending, startTransition] = useTransition();
  // Équipes du club proposées dans la liste ; « Nouvelle équipe… » fait apparaître le champ texte.
  const [equipes, setEquipes] = useState<EquipeProposee[] | null>(null);
  const [nouvelle, setNouvelle] = useState(false);

  useEffect(() => {
    if (!editing) return;
    let actif = true;
    equipesDuClub(clubId)
      .then((l) => {
        if (!actif) return;
        setEquipes(l);
        // Sans équipe existante, on saisit directement un nom.
        if (l.length === 0) setNouvelle(true);
      })
      .catch(() => actif && (setEquipes([]), setNouvelle(true)));
    return () => {
      actif = false;
    };
  }, [editing, clubId, equipesDuClub]);

  function ouvrir() {
    setValue(savedTeam ?? "");
    setNouvelle(false);
    setEquipes(null);
    setEditing(true);
  }

  if (!editing) {
    const color = savedTeam ? teamColor(savedTeam, niveau) : null;
    return (
      <span className="inline-flex flex-wrap items-center gap-3">
        <button onClick={ouvrir} className="text-sm text-muted hover:text-foreground">
          {savedTeam && color ? (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${color.border} ${color.bg}`}>
              <span className={`h-2 w-2 rounded-full ${color.dot}`} />
              <span className={color.text}>{savedTeam}</span>
            </span>
          ) : (
            <span className="underline decoration-dotted">+ Ajouter une équipe</span>
          )}
        </button>
        {savedTeam && (
          <Link
            href={`/?club=${encodeURIComponent(clubName || "Sans club")}&team=${encodeURIComponent(savedTeam)}`}
            className="text-sm accent-gradient-text font-medium"
          >
            Voir l&apos;équipe →
          </Link>
        )}
      </span>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          await enregistrer(gymnastId, value);
          const trimmed = value.trim() || null;
          setSavedTeam(trimmed);
          setEditing(false);
          onSaved?.(trimmed);
        });
      }}
      className="flex flex-wrap items-center gap-2"
    >
      {equipes === null ? (
        <span className="text-xs text-muted">Chargement des équipes…</span>
      ) : (
        <>
          {equipes.length > 0 && (
            <select
              autoFocus={!nouvelle}
              aria-label="Équipe"
              value={nouvelle ? NOUVELLE : value}
              onChange={(e) => {
                if (e.target.value === NOUVELLE) {
                  setNouvelle(true);
                  setValue("");
                } else {
                  setNouvelle(false);
                  setValue(e.target.value);
                }
              }}
              className="rounded border border-border-strong bg-surface-alt px-2 py-1 text-sm text-foreground focus:border-accent-solid focus:outline-none"
            >
              <option value="">Sans équipe</option>
              {equipes.map((eq) => (
                <option key={eq.nom} value={eq.nom}>
                  {eq.nom}
                  {eq.niveau && !eq.nom.toUpperCase().includes(eq.niveau) ? ` (${eq.niveau})` : ""}
                </option>
              ))}
              {/* Nom gardé tel quel s'il n'est plus porté par personne d'autre (cas rare). */}
              {value && !nouvelle && !equipes.some((eq) => eq.nom === value) && <option value={value}>{value}</option>}
              <option value={NOUVELLE}>Nouvelle équipe…</option>
            </select>
          )}
          {nouvelle && (
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Nom de la nouvelle équipe"
              aria-label="Nom de la nouvelle équipe"
              className="rounded border border-border-strong bg-surface-alt px-2 py-1 text-sm text-foreground placeholder:text-muted focus:border-accent-solid focus:outline-none"
            />
          )}
        </>
      )}
      <button type="submit" disabled={pending} className="text-xs accent-gradient-text underline disabled:opacity-50">
        {pending ? "…" : "OK"}
      </button>
      <button type="button" onClick={() => setEditing(false)} className="text-xs text-muted hover:text-foreground">
        Annuler
      </button>
    </form>
  );
}
