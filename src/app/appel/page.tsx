import Link from "next/link";
import FaireAppel from "@/components/FaireAppel";

export default function AppelPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border-subtle bg-surface/60 backdrop-blur">
        <div className="mx-auto max-w-[1600px] px-6 py-5">
          <Link href="/" className="text-sm accent-gradient-text font-medium">
            ← Accueil
          </Link>
          <h1 className="mt-1 text-xl font-bold text-foreground">
            <span className="accent-gradient-text">Faire l’appel</span>
          </h1>
          <p className="mt-1 text-sm text-muted">Choisis les équipes de l’entraînement, puis note chaque gymnaste. Tout est enregistré au fur et à mesure.</p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <FaireAppel />
      </main>
    </div>
  );
}
