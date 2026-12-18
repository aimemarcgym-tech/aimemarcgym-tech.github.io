// Équipes telles que l'appli les connaît : un nom libre porté par des gymnastes d'un même club (pas d'entité séparée).
// Même identifiant que les appels et les licences (« clubId::nom »), même niveau et même couleur que l'accueil.
import type { getGymnasts } from "@/lib/data";
import { teamLevelOf } from "@/lib/data";
import { teamColor } from "@/lib/teamColor";
import { teamEvolution } from "@/lib/teamNotes";
import { idEquipe } from "@/lib/appels";

export type GymnasteEquipe = Awaited<ReturnType<typeof getGymnasts>>[number];
export interface EquipeVue {
  id: string;
  clubId: string | null;
  club: string;
  team: string;
  membres: GymnasteEquipe[];
  niveau: string | null;
  couleur: ReturnType<typeof teamColor>;
}

// Équipes triées par club puis par nom ; couleur = niveau, puis rang parmi les équipes de ce niveau dans le club.
export function construireEquipes(gymnastes: GymnasteEquipe[], niveaux: Record<string, string>): EquipeVue[] {
  const map = new Map<string, Omit<EquipeVue, "couleur">>();
  for (const g of gymnastes) {
    if (!g.team) continue;
    const clubId = g.clubId ?? null;
    const id = idEquipe(clubId, g.team);
    const e = map.get(id) ?? { id, clubId, club: g.club?.name ?? "Sans club", team: g.team, membres: [], niveau: null };
    e.membres.push(g);
    map.set(id, e);
  }
  const liste = [...map.values()].sort((a, b) => a.club.localeCompare(b.club, "fr") || a.team.localeCompare(b.team, "fr"));
  for (const e of liste) e.niveau = teamEvolution(e.team, e.membres, teamLevelOf(niveaux, e.clubId, e.team));
  return liste.map((e, i) => {
    const rang = e.niveau ? liste.slice(0, i).filter((x) => x.clubId === e.clubId && x.niveau === e.niveau).length : 0;
    return { ...e, couleur: teamColor(e.team, e.niveau, rang) };
  });
}
