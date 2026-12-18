// Feuille de présence en PDF (onglet Faire l'appel, Bilan) : pour chaque équipe, les gymnastes en lignes et les entraînements en
// colonnes, A4 paysage, 16 entraînements par page, avec le total de chaque note et l'assiduité sur toute la période.
// La feuille est dessinée directement avec pdf-lib (déjà utilisée pour les licences) : texte net, fichier léger.
// pdf-lib n'est chargée qu'au moment de l'export.
import type { Appel, Presence } from "@/lib/appels";

export const COLONNES_PAR_PAGE = 16;

export interface EquipePdf {
  nom: string;
  niveau: string | null;
  membres: { id: string; nom: string }[];
  appels: Appel[]; // appels de l'équipe sur la période
}

type Rgb = [number, number, number];
const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export const NOTES_PDF: { id: Presence; court: string; label: string; fond: string; texte: string }[] = [
  { id: "present", court: "P", label: "Présente", fond: "#dcfce7", texte: "#166534" },
  { id: "retard", court: "R", label: "En retard", fond: "#fef9c3", texte: "#854d0e" },
  { id: "absent", court: "A", label: "Absente", fond: "#fee2e2", texte: "#991b1b" },
  { id: "excuse", court: "E", label: "Excusée", fond: "#dbeafe", texte: "#1e40af" },
];

const A4 = { l: 842, h: 595 }; // paysage, en points
const MARGE = 28;
const LIGNE = 16; // hauteur d'une ligne de gymnaste
const ENTETE_TABLE = 24;

const jourCourt = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
const jjmm = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });

export async function pdfFeuillesPresence(equipes: EquipePdf[], periode: string, titreDocument: string): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(titreDocument);
  pdf.setCreator("UFOLEP GAF");
  const gras = await pdf.embedFont(StandardFonts.HelveticaBold);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const couleur = (c: Rgb) => rgb(c[0], c[1], c[2]);
  const NOIR = couleur(hex("#111827"));
  const GRIS = couleur(hex("#4b5563"));
  const GRIS_CLAIR = couleur(hex("#9ca3af"));
  const FOND_ENTETE = couleur(hex("#f3f4f6"));
  // Helvetica ne connaît que l'alphabet latin courant : les autres caractères sont remplacés pour ne pas bloquer l'export.
  const lisible = (t: string) => t.replace(/[^ -~\u00a0-\u00ff’œŒ€–—…·]/g, "?");
  const edition = new Date().toLocaleDateString("fr-FR", { dateStyle: "long" });

  for (const e of equipes) {
    const dates = [...new Set(e.appels.map((a) => a.date))].sort();
    const note = (gid: string, d: string) => e.appels.find((a) => a.date === d)?.presences[gid];
    const morceaux: string[][] = [];
    for (let i = 0; i < dates.length; i += COLONNES_PAR_PAGE) morceaux.push(dates.slice(i, i + COLONNES_PAR_PAGE));
    if (morceaux.length === 0) morceaux.push([]);
    // Beaucoup de gymnastes : la liste continue aussi sur une autre page.
    const lignesParPage = Math.floor((A4.h - 2 * MARGE - 60 - ENTETE_TABLE - 34) / LIGNE);
    const paquets: EquipePdf["membres"][] = [];
    for (let i = 0; i < e.membres.length; i += lignesParPage) paquets.push(e.membres.slice(i, i + lignesParPage));
    if (paquets.length === 0) paquets.push([]);
    const total = morceaux.length * paquets.length;
    let numero = 0;

    // Totaux sur toute la période (pas seulement les colonnes de la page).
    const totaux = new Map(
      e.membres.map((g) => {
        const n = Object.fromEntries(NOTES_PDF.map((x) => [x.id, dates.filter((d) => note(g.id, d) === x.id).length])) as Record<Presence, number>;
        const tot = n.present + n.retard + n.absent + n.excuse;
        return [g.id, { n, taux: tot ? Math.round(((n.present + n.retard) / tot) * 100) : null }];
      }),
    );

    // Largeurs : colonne des noms à la taille du plus long, puis les dates se partagent la place restante.
    const largeurNoms = Math.min(170, Math.max(110, ...e.membres.map((g) => gras.widthOfTextAtSize(lisible(g.nom), 9) + 12)));
    const largeurTotal = 24;
    const largeurTaux = 54;
    const largeurDate = Math.min(38, (A4.l - 2 * MARGE - largeurNoms - 4 * largeurTotal - largeurTaux) / COLONNES_PAR_PAGE);

    for (const morceau of morceaux)
      for (const paquet of paquets) {
        numero++;
        const page = pdf.addPage([A4.l, A4.h]);
        const texte = (t: string, x: number, y: number, size: number, font = normal, color = NOIR) => page.drawText(lisible(t), { x, y, size, font, color });
        const centre = (t: string, x: number, w: number, y: number, size: number, font = normal, color = NOIR) =>
          texte(t, x + (w - font.widthOfTextAtSize(lisible(t), size)) / 2, y, size, font, color);
        const cadre = (x: number, y: number, w: number, h: number, fond?: ReturnType<typeof couleur>) =>
          page.drawRectangle({ x, y, width: w, height: h, borderColor: GRIS_CLAIR, borderWidth: 0.6, ...(fond ? { color: fond } : {}) });

        // En-tête
        let y = A4.h - MARGE - 16;
        texte(`Feuille de présence · ${e.nom}`, MARGE, y, 16, gras);
        const droite = `Édité le ${edition}${total > 1 ? ` · page ${numero}/${total}` : ""}`;
        texte(droite, A4.l - MARGE - normal.widthOfTextAtSize(lisible(droite), 9), y + 4, 9, normal, GRIS);
        y -= 16;
        texte(
          [e.niveau, periode, `${dates.length} entraînement${dates.length > 1 ? "s" : ""}`].filter(Boolean).join(" · "),
          MARGE,
          y,
          9,
          normal,
          GRIS,
        );
        y -= 10;
        page.drawLine({ start: { x: MARGE, y }, end: { x: A4.l - MARGE, y }, thickness: 0.6, color: GRIS_CLAIR });
        y -= 14;

        if (dates.length === 0) {
          texte("Aucun appel sur cette période.", MARGE, y - 10, 11, normal, GRIS);
        } else {
          // Ligne d'en-tête du tableau
          let x = MARGE;
          const yEntete = y - ENTETE_TABLE;
          cadre(x, yEntete, largeurNoms, ENTETE_TABLE, FOND_ENTETE);
          texte("Gymnaste", x + 6, yEntete + 9, 9, gras);
          x += largeurNoms;
          for (const d of morceau) {
            cadre(x, yEntete, largeurDate, ENTETE_TABLE, FOND_ENTETE);
            centre(jourCourt(d), x, largeurDate, yEntete + 14, 7, normal, GRIS);
            centre(jjmm(d), x, largeurDate, yEntete + 4, 8, gras);
            x += largeurDate;
          }
          for (const n of NOTES_PDF) {
            cadre(x, yEntete, largeurTotal, ENTETE_TABLE, FOND_ENTETE);
            centre(n.court, x, largeurTotal, yEntete + 9, 9, gras);
            x += largeurTotal;
          }
          cadre(x, yEntete, largeurTaux, ENTETE_TABLE, FOND_ENTETE);
          centre("Assiduité", x, largeurTaux, yEntete + 9, 8, gras);

          // Une ligne par gymnaste
          let yl = yEntete;
          for (const g of paquet) {
            yl -= LIGNE;
            x = MARGE;
            cadre(x, yl, largeurNoms, LIGNE);
            texte(g.nom, x + 6, yl + 5, 9, gras);
            x += largeurNoms;
            for (const d of morceau) {
              const v = NOTES_PDF.find((n) => n.id === note(g.id, d));
              cadre(x, yl, largeurDate, LIGNE, v ? couleur(hex(v.fond)) : undefined);
              if (v) centre(v.court, x, largeurDate, yl + 5, 9, gras, couleur(hex(v.texte)));
              else centre("·", x, largeurDate, yl + 5, 9, gras, GRIS_CLAIR);
              x += largeurDate;
            }
            const t = totaux.get(g.id)!;
            for (const n of NOTES_PDF) {
              cadre(x, yl, largeurTotal, LIGNE);
              if (t.n[n.id]) centre(String(t.n[n.id]), x, largeurTotal, yl + 5, 9);
              x += largeurTotal;
            }
            cadre(x, yl, largeurTaux, LIGNE);
            const ct = t.taux === null ? "#9ca3af" : t.taux >= 80 ? "#15803d" : t.taux >= 50 ? "#b45309" : "#b91c1c";
            centre(t.taux === null ? "–" : `${t.taux} %`, x, largeurTaux, yl + 5, 9, gras, couleur(hex(ct)));
          }
        }

        // Légende
        let xl = MARGE;
        const yl = MARGE;
        for (const n of NOTES_PDF) {
          page.drawRectangle({ x: xl, y: yl - 3, width: 12, height: 12, color: couleur(hex(n.fond)) });
          centre(n.court, xl, 12, yl, 8, gras, couleur(hex(n.texte)));
          texte(n.label, xl + 16, yl, 8, normal, GRIS);
          xl += 16 + normal.widthOfTextAtSize(n.label, 8) + 14;
        }
        texte("· non notée", xl, yl, 8, normal, GRIS);
        xl += normal.widthOfTextAtSize("· non notée", 8) + 14;
        texte(
          `Assiduité : présente ou en retard ÷ entraînements notés${total > 1 ? " (totaux sur toute la période)" : ""}.`,
          xl,
          yl,
          8,
          normal,
          GRIS,
        );
      }
  }

  const octets = await pdf.save();
  return new Blob([octets as BlobPart], { type: "application/pdf" });
}
