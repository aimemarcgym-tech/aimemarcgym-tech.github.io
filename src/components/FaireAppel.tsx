"use client";

import { useEffect, useMemo, useState } from "react";
import ChoixDate from "@/components/ChoixDate";
import BilanPresences from "@/components/BilanPresences";
import { getGymnasts, getTeamLevels } from "@/lib/data";
import * as stockageCompte from "@/lib/appels";
import type { Appel, Presence } from "@/lib/appels";
import { construireEquipes, type EquipeVue, type GymnasteEquipe } from "@/lib/equipes";
import { aujourdHui } from "@/lib/periodes";
import { ongletBouton, onglets, panneau, titrePanneau } from "@/lib/styles";

// Onglet « Faire l'appel » : présence des gymnastes à chaque entraînement (Appel) et bilan par période (Bilan).
// Chaque clic est enregistré tout de suite sur le compte.

const CLE_SELECTION = "ufolep:appel-equipes";
const vide = "rounded-lg border border-dashed border-border-strong p-6 text-center text-sm text-muted";

const ETATS: { id: Presence; label: string; court: string; actif: string }[] = [
  { id: "present", label: "Présente", court: "P", actif: "border-emerald-400/60 bg-emerald-400/20 text-emerald-200" },
  { id: "retard", label: "En retard", court: "R", actif: "border-yellow-400/60 bg-yellow-400/20 text-yellow-200" },
  { id: "absent", label: "Absente", court: "A", actif: "border-rose-400/60 bg-rose-400/20 text-rose-200" },
  { id: "excuse", label: "Excusée", court: "E", actif: "border-sky-400/60 bg-sky-400/20 text-sky-200" },
];

export const nomComplet = (g: GymnasteEquipe) => `${g.firstName} ${g.lastName}`;
const parPrenom = (a: GymnasteEquipe, b: GymnasteEquipe) => a.firstName.localeCompare(b.firstName, "fr") || a.lastName.localeCompare(b.lastName, "fr");

// Source des gymnastes et des niveaux, et stockage des appels : par défaut le compte connecté (remplaçables pour les essais).
export type DonneesAppel = { gymnastes: GymnasteEquipe[]; niveaux: Record<string, string> };
export type StockageAppels = Pick<typeof stockageCompte, "getAppels" | "noterPresence" | "noterPlusieurs" | "supprimerAppel">;
const chargerCompte = async (): Promise<DonneesAppel> => {
  const [gymnastes, niveaux] = await Promise.all([getGymnasts(), getTeamLevels()]);
  return { gymnastes, niveaux };
};

export default function FaireAppel({ charger = chargerCompte, stockage = stockageCompte }: { charger?: () => Promise<DonneesAppel>; stockage?: StockageAppels }) {
  const [donnees, setDonnees] = useState<DonneesAppel | null>(null);
  const [appels, setAppels] = useState<Appel[]>([]);
  const [date, setDate] = useState(aujourdHui);
  // Équipes appelées : le choix est gardé sur l'appareil pour le prochain entraînement (le même dans Appel et Bilan).
  const [choisies, setChoisies] = useState<string[]>([]);
  const [vue, setVue] = useState<"appel" | "bilan">("appel");

  async function rechargerAppels() {
    setAppels(await stockage.getAppels());
  }

  useEffect(() => {
    try {
      const l = JSON.parse(localStorage.getItem(CLE_SELECTION) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(l)) setChoisies(l.filter((x): x is string => typeof x === "string"));
    } catch {}
    (async () => {
      const [d, a] = await Promise.all([charger(), stockage.getAppels()]);
      setAppels(a);
      setDonnees(d);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function basculer(id: string) {
    const l = choisies.includes(id) ? choisies.filter((x) => x !== id) : [...choisies, id];
    setChoisies(l);
    try {
      localStorage.setItem(CLE_SELECTION, JSON.stringify(l));
    } catch {}
  }

  const equipes = useMemo(() => (donnees ? construireEquipes(donnees.gymnastes, donnees.niveaux) : []), [donnees]);
  const selection = equipes.filter((e) => choisies.includes(e.id));
  const membres = (e: EquipeVue) => [...e.membres].sort(parPrenom);
  const appelDe = (equipeId: string, d: string) => appels.find((a) => a.equipeId === equipeId && a.date === d);

  // Une gymnaste de plusieurs équipes appelées ensemble est notée dans chacune.
  async function noter(gymnasteId: string, p: Presence | null) {
    const ids = selection.filter((e) => e.membres.some((g) => g.id === gymnasteId)).map((e) => e.id);
    // Affichage immédiat, puis enregistrement.
    setAppels((as) => {
      const n = [...as];
      for (const equipeId of ids) {
        const i = n.findIndex((a) => a.equipeId === equipeId && a.date === date);
        const avant = i >= 0 ? n[i] : { id: `${equipeId}|${date}`, equipeId, date, presences: {} };
        const presences = { ...avant.presences };
        if (p) presences[gymnasteId] = p;
        else delete presences[gymnasteId];
        if (i >= 0) n[i] = { ...avant, presences };
        else n.push({ ...avant, presences });
      }
      return n.filter((a) => Object.keys(a.presences).length > 0);
    });
    await stockage.noterPresence(ids, date, gymnasteId, p);
    await rechargerAppels();
  }

  // Note Présente seulement les gymnastes pas encore notées, sans toucher aux autres notes.
  async function toutesPresentes(e: EquipeVue) {
    const aNoter = membres(e).filter((g) => !appelDe(e.id, date)?.presences[g.id]);
    const notes = Object.fromEntries(aNoter.map((g) => [g.id, "present" as Presence]));
    await stockage.noterPlusieurs(e.id, date, notes);
    await rechargerAppels();
  }

  if (!donnees) return <p className="text-sm text-muted">Chargement…</p>;

  const clubs = [...new Set(equipes.map((e) => e.club))];

  return (
    <div className="space-y-6">
      <div className={`${onglets} max-w-sm`}>
        <button type="button" onClick={() => setVue("appel")} className={ongletBouton(vue === "appel")}>
          Appel
        </button>
        <button type="button" onClick={() => setVue("bilan")} className={ongletBouton(vue === "bilan")}>
          Bilan
        </button>
      </div>

      {equipes.length === 0 ? (
        <p className={vide}>Aucune équipe pour le moment. Crée une équipe depuis l’accueil pour pouvoir faire l’appel.</p>
      ) : (
        <section className={panneau}>
          <h2 className={titrePanneau}>{vue === "appel" ? "Équipes à l’entraînement" : "Équipes du bilan"}</h2>
          <div className="space-y-3">
            {clubs.map((c) => (
              <div key={c}>
                {clubs.length > 1 && <p className="mb-1.5 text-xs font-medium text-muted">{c}</p>}
                <div className="flex flex-wrap gap-2">
                  {equipes
                    .filter((e) => e.club === c)
                    .map((e) => {
                      const on = choisies.includes(e.id);
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => basculer(e.id)}
                          aria-pressed={on}
                          className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? `${e.couleur.border} ${e.couleur.bg} ${e.couleur.text} font-semibold` : "border-border-strong text-muted hover:text-foreground"}`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${on ? e.couleur.dot : "bg-border-strong"}`} />
                          {e.team}
                          {e.niveau && <span className="text-xs opacity-70">· {e.niveau}</span>}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
          {vue === "appel" && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
              <label className="text-sm text-muted" htmlFor="date-appel">
                Entraînement du
              </label>
              <ChoixDate id="date-appel" valeur={date} onChange={(d) => d && setDate(d)} marques={new Set(appels.filter((a) => choisies.includes(a.equipeId)).map((a) => a.date))} />
              {date !== aujourdHui() && (
                <button type="button" onClick={() => setDate(aujourdHui())} className="text-xs text-muted underline hover:text-foreground">
                  Revenir à aujourd’hui
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {equipes.length > 0 && selection.length === 0 && <p className={vide}>Sélectionne au moins une équipe {vue === "appel" ? "pour faire l’appel" : "pour voir son bilan"}.</p>}

      {vue === "appel" &&
        selection.map((e) => {
          const liste = membres(e);
          const appel = appelDe(e.id, date);
          const notees = liste.filter((g) => appel?.presences[g.id]).length;
          const la = liste.filter((g) => ["present", "retard"].includes(appel?.presences[g.id] ?? "")).length;
          return (
            <section key={e.id} className={`rounded-lg border ${e.couleur.border} bg-surface p-4`}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${e.couleur.dot}`} />
                <h2 className={`text-base font-semibold ${e.couleur.text}`}>{e.team}</h2>
                <span className="text-xs text-muted">
                  {e.niveau ? `${e.niveau} · ` : ""}
                  {la}/{liste.length} présente{la > 1 ? "s" : ""}
                  {notees < liste.length ? ` · ${liste.length - notees} à noter` : ""}
                </span>
                {notees < liste.length && liste.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toutesPresentes(e)}
                    className="ml-auto rounded border border-border-strong px-3 py-1 text-xs font-medium text-foreground hover:border-accent-solid/60"
                  >
                    Toutes présentes
                  </button>
                )}
              </div>
              <ul className="divide-y divide-border-subtle">
                {liste.map((g) => {
                  const p = appel?.presences[g.id];
                  return (
                    <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="text-sm text-foreground">{nomComplet(g)}</span>
                      <div className="flex gap-1.5">
                        {ETATS.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            title={s.label}
                            aria-label={s.label}
                            aria-pressed={p === s.id}
                            onClick={() => noter(g.id, p === s.id ? null : s.id)}
                            className={`min-w-[2rem] rounded border px-2.5 py-1 text-xs font-medium transition-colors ${p === s.id ? s.actif : "border-border-strong text-muted hover:text-foreground"}`}
                          >
                            <span className="sm:hidden">{s.court}</span>
                            <span className="hidden sm:inline">{s.label}</span>
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

      {vue === "bilan" && selection.length > 0 && (
        <BilanPresences
          equipes={selection}
          membres={membres}
          appels={appels}
          supprimerAppel={stockage.supprimerAppel}
          onOuvrir={(d) => {
            setDate(d);
            setVue("appel");
          }}
          onChange={rechargerAppels}
        />
      )}
    </div>
  );
}
