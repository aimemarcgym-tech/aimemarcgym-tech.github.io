"use client";

import { useState } from "react";
import { useDialogues } from "@/components/Dialogues";
import type { Appel } from "@/lib/appels";
import type { EquipeVue, GymnasteEquipe } from "@/lib/equipes";
import { nomFichierPdf, telecharger } from "@/lib/pdf-licences";

// Bouton « Télécharger en PDF » du Bilan : une feuille de présence par équipe choisie, pour la période affichée
// (du / au vides = sans limite). La feuille est dessinée par src/lib/pdf-appel.ts.
export default function ExportAppelPdf({
  equipes,
  membres,
  appels,
  du,
  au,
  periode,
}: {
  equipes: EquipeVue[];
  membres: (e: EquipeVue) => GymnasteEquipe[];
  appels: Appel[];
  du: string;
  au: string;
  periode: string;
}) {
  const { informer } = useDialogues();
  const [enCours, setEnCours] = useState(false);

  async function exporter() {
    setEnCours(true);
    try {
      const dans = (d: string) => (!du || d >= du) && (!au || d <= au);
      const titre = `Appel - ${equipes.map((e) => e.team).join(", ")} - ${periode}`;
      const { pdfFeuillesPresence } = await import("@/lib/pdf-appel");
      const blob = await pdfFeuillesPresence(
        equipes.map((e) => ({
          nom: e.team,
          niveau: e.niveau,
          membres: membres(e).map((g) => ({ id: g.id, nom: `${g.firstName} ${g.lastName}` })),
          appels: appels.filter((a) => a.equipeId === e.id && dans(a.date)),
        })),
        periode,
        titre,
      );
      telecharger(blob, nomFichierPdf(titre));
    } catch (e) {
      await informer(`Le PDF n’a pas pu être créé (${e instanceof Error ? e.message : "erreur inconnue"}).`, "PDF");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <button
      type="button"
      onClick={exporter}
      disabled={enCours}
      className="accent-gradient rounded-lg px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
    >
      {enCours ? "Création du PDF…" : "Télécharger en PDF"}
    </button>
  );
}
