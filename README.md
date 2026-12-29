# Assistant UFOLEP GAF — Construction de mouvements

Application locale (Next.js + TypeScript + SQLite/Prisma) qui aide un entraîneur à
construire un mouvement de compétition à partir des capacités réelles de sa
gymnaste, conformément au Nouveau Programme Technique UFOLEP.

## Lancer l'application

```bash
npm install
npm run dev
```
Puis ouvrir http://localhost:3000

Base de données SQLite locale : `prisma/dev.db` (créée automatiquement).

## Architecture

- **Réglementation** (`src/regulation/data/**`) : fichiers JSON versionnés,
  séparés du code. Contiennent les arches, éléments, paliers, tronc commun et
  valorisations tels que numérisés depuis les PDF officiels UFOLEP. Chaque
  élément porte un `sourcePage` pour vérification rapide contre le PDF.
- **Moteur** (`src/engine/composition.ts`) : analyse un mouvement (liste
  ordonnée d'éléments) et produit un diagnostic complet (tronc commun,
  paliers, valorisations, note de départ, suggestions).
- **Base applicative** (`prisma/schema.prisma`) : clubs, gymnastes, profil de
  maîtrise par élément, mouvements, historique (snapshots).
- **UI** (`src/components/MovementBuilder.tsx`) : écran 3 zones (mouvement /
  analyse / assistant) qui recalcule le diagnostic à chaque modification.

## État d'avancement (V1)

✅ Agrès **Sol** entièrement modélisé : 8 arches, 8 évolutions (A1→C3,
GAF/GAM), décomposition de note complète (tronc commun, paliers
autorisés/valorisables, valorisations pondérées).

✅ Moteur de diagnostic fonctionnel : détection automatique des exigences
vérifiables à partir des données (comptage d'arches, paliers, catégories,
liaisons acrobatiques par séquence, "2 acros de sens différents"...).

✅ Panneau d'analyse du constructeur : le bloc « Paliers » affiche les paliers
autorisés du niveau et de l'agrès choisis, avec les paliers valorisables
marqués d'une étoile (★).

✅ Valorisations : un élément ne valide qu'une seule valorisation, y compris
les éléments d'une série (LAE, LA, LG, LM), conformément à la FAQ (#214, #45,
#47). La règle « une série vaut deux valorisations » est suspendue en attendant
une réponse officielle, sauf à la Poutre : une série acro terminée par une sortie
y vaut deux valorisations (validée par l'entraîneur, encore à confirmer ; pas au Sol). L'avertissement de doublons tient compte des séries
confirmées (via les pastilles de série).

✅ Import d'une sauvegarde : une animation (sablier tournant) s'affiche pendant la
lecture du fichier puis pendant l'import, avec le message « Ne fermez pas cette page ».

✅ « Faire ces musiques » : la liste « Ajouter à la musique de… » est groupée par club puis par niveau/équipe, triée par nom.

✅ Anciens codes d'éléments : quand un code est renommé par une mise à jour de la réglementation (premier cas : `195+` devenu `155+` au Sol), les mouvements, historiques et compétences déjà enregistrés sont traduits à la lecture (table `CODES_RENOMMES` dans `regulation/loader.ts`), au lieu d'afficher le code brut.
✅ **Entraînement : lien Coach-studio.** L'onglet Entraînement devient un menu : « Entraînement » (la page de l'appli) et « Coach-studio ↗ », qui ouvre https://coach-studio.app/app/ dans un nouvel onglet.

✅ **Média : lien Salto-clip.** Le menu Média (Photos, Vidéos) propose aussi « Salto-clip ↗ », qui ouvre https://saltoclip.app dans un nouvel onglet.

✅ **Sol : le mouvement doit finir par une acro d'un palier autorisé.** Si le dernier élément du mouvement n'est pas une acro (arches Acros 1 et Acros 2), un message d'erreur « Fin du mouvement » s'affiche dans l'analyse (et dans la vue partagée). Le message ne bloque rien : on peut ajouter et placer les éléments librement pendant la construction (essayé avec un blocage le 2026-11-25, retiré à la demande de l'entraîneur parce qu'il empêchait de bien construire les mouvements). Règle propre au Sol, voulue par l'entraîneur ; les autres agrès ne sont pas concernés. Depuis le 2026-12-14 (FAQ #284), le message s'affiche aussi quand la dernière acro est d'un palier non autorisé au niveau (ex. une roulade arrière à l'ATR P4 en A1) ; les Prérequis, Base et Nomade ne sont pas signalés.

✅ **Sol : « 2 LA distinctes » = 2 LA séparées (FAQ #301, 2026-12-17).** Au tronc commun de B2 à C3, une suite d'acros enchaînées ne compte que pour une seule LA, quelle que soit sa longueur (rondade, flip, flip, flip = 1 LA). Pour valider « 2 LA distinctes », il faut deux suites d'acros séparées par un élément non acrobatique. Avant, 4 acros d'affilée comptaient pour 2 LA. Les 8 exemples du Sol restent conformes.

✅ **Niveau d'une équipe.** Le formulaire « Ajouter une gymnaste » propose un « Niveau de l'équipe (optionnel) » (utile pour une équipe nouvelle ; une équipe qui a déjà un niveau le garde), et l'en-tête de chaque équipe sur l'accueil a un menu pour le changer. Le niveau est enregistré par équipe (collection 	eamLevels, clé club + nom d'équipe), suit l'équipe quand on la renomme, et sert de niveau par défaut pour les nouveaux mouvements de ses gymnastes (modifiable à chaque mouvement) et pour les notes de départ d'équipe. Priorité : niveau enregistré, puis niveau lu dans le nom (« B1 »), puis niveau le plus courant. La couleur d'une équipe est celle de son niveau (B3 en vert, B2 orange, B1 rouge, C2 jaune, C3 fuchsia, etc.) ; deux équipes du même niveau ont deux teintes de la même couleur (claire, soutenue, profonde).


✅ Saut, arche « Rondade et saut de mains » (PDF « GAM-GAF Arches SAUT », décidé avec l'utilisateur le 24/11) : le 55 new « Saut de main Tsukahara groupé » passe de P6 à P5 (d'après la position sur l'arc), donc de 14 à 13 dans la valeur des sauts. Les autres éléments concordent. Question en attente : le PDF montre aussi un 19-26 « Lune vrille » en P5 dans cette arche (en plus de celui de l'arche Renversement, en P2), non ajouté.

✅ Sol, arche « Cercles » (PDF « GAM-GAF Arches SOL », décidé avec l'utilisateur le 24/11) : la numérotation du PDF (1, 24, 26, 34…) diffère de celle de l'appli (131 à 163) ; les codes existants sont conservés pour ne pas casser les mouvements enregistrés. 157 « avec 1/1 pivot » passe de P6 à P5 ; les éléments fusionnés sont scindés comme dans le PDF : 139 devient « serrées 540° » (P2) et s'ajoutent 26 (écartées 360°, P2), 36 (écartées 540° ou +, P3) et 34 (serrées 720° ou +, P3) ; 154 devient « serrées à l'ATR » et s'ajoute 56 (écartées à l'ATR, P5) ; ajout du pré-requis 3. Les nouveaux éléments ont pour code le numéro du PDF suivi de « cercle ».

✅ Sol, arches « Sauts gymniques » (PDF « GAM-GAF Arches SOL », décidé avec l'utilisateur le 24/11) : ajout, appel 2 pieds, de 38 (groupé 1/2 tour, P3), 58 (groupé 1 tour, P4) et 122 (extension 1/2 tour, P3) ; appel 1 pied, de 35 (cosaque appel d'1 pied, P2) et 73 new (ciseau demi, P4) ; le 33 « Saut ciseaux en avant » passe de pré-requis à nomade, comme dans le PDF. Les autres éléments concordaient.

✅ Sol, arche « Acros 1 » (PDF « GAM-GAF Arches SOL », décidé avec l'utilisateur le 24/11) : ajout de l'élément 104 « Roulade arrière jambes tendues et serrées », branche arrière, P3 (il manquait ; les 34 autres éléments concordent avec le PDF).

✅ Sol, arche « Acros 2 » (PDF « GAM-GAF Arches SOL », décidé avec l'utilisateur le 24/11) : le sens avant/arrière est corrigé d'après le PDF (151, 153, 154, 154+, 158, 158+ et 182 passent d'« arrière » à « avant » ; seuls 149, 155, 155+ et 175 sont en arrière), ce qui joue sur la règle « 2 acros de sens différents » ; le code `195+` devient `155+` (exemples Sol et constructeur mis à jour) ; ajout des pré-requis 84 et 68 new et des nomades 47, 135 et 159, absents jusque-là. Les 24 exemples restent à la note maximale. Autres écarts Sol (Acros 1, Cercles, Sauts gymniques) à traiter ensuite.

✅ Poutre, arche « Acros 2 » (PDF « GAF Arches POUTRE », décidé avec l'utilisateur le 24/11) : ajout de l'élément 166+ 26 « Flic-flac. Renversement arrière avec envol départ libre arrivée 2 pieds serrés (variante) », branche arrière, P6 (code `166+-26`). Les 164 autres éléments concordaient.

✅ Barres, arches (PDF « GAF Arches BARRES ASYMETRIQUES », décidé avec l'utilisateur le 24/11) : l'élément 56-26 « Bascule fixe » (Venir à l'appui) passe de P4 à P5 (d'après la position sur l'arc) ; l'élément 140 « Salto arrière entre les barres arrivée suspension BI (salto Pak) avec passage par l'appui » est ajouté aux balancés avant, en P6 (il manquait depuis la brochure de septembre).

✅ Programme technique UFOLEP du 20 octobre 2026, pages Généralités (relues en image, p. 7 à 23) : balancés « en A2 » (et non A1) ; reprise de 30 s valable pour tous les agrès ; chute sur les salti et les sorties ; poutre mousse en début ou fin de mouvement hors temps imparti ; élément « + » précisé (Sol : avec envol ; Poutre : acro ou gymnique) ; saut de chat, angles mis à jour (aucune pénalité au-delà de 15° au-dessus de l'horizontale, NR à partir de 31° sous) ; enchaînement en 2 ou 3 parties (B1 seulement avec balancé de bascule) ; lexique complété (Paliers autorisés et valorisés, Élément, Acro, Enchaînement en 2 parties minimum, compléments sur Tronc commun, Nomades, Valorisation, Lâcher). Catégories d'âge vérifiées, conformes. Non repris : tableau des montants de fautes, fautes détaillées du Saut, amplitudes des prises d'élan et balancés, réception avec rotation longitudinale.

✅ Programme technique UFOLEP du 20 octobre 2026, Barres / Poutre / Sol (relu en image) : Barres C2, paliers valorisables P4 à P7 (P7 manquait) ; Barres C3, la sortie « P5 (min.) » n'a plus à être amenée d'un élément P5 (exemple C3 mis à jour) ; Sol B2 à C3, « 2 acros de sens différents avec envol incorporées ou non dans les LAE » ; « (min.) » ajouté au nombre d'arches (page Décomposition), aux bascules Barres B2/B3 et aux « 1 élément Pn (min.) » du tronc commun Poutre B2 à C2 ; fautes de frappe corrigées. Aucun changement de calcul : les 24 exemples restent à la note maximale.

✅ Saut, programme technique UFOLEP du 20 octobre 2026 : les sauts « prérequis » sont maintenant PR1 à PR4 (PR1 saut droit 9, PR2 lune plat dos 10, PR3 rondade arrivée plat ventre 10, PR4 rondade arrivée debout sur tapis de 80 cm ou rondade sur tremplin et saut extension 11). Paliers autorisés / valorisables par niveau : A1 PR1-PR4 + P1 / PR2 + P1 ; A2 PR1-PR4 + P1 / PR3 + P1 ; B1 PR3-PR4 + P1 à P3 / PR3-PR4 + P1-P2 ; B2 PR3-PR4 + P1 à P4 / PR4 + P1 à P3 ; B3 à C3 inchangés. Le moteur (`engine/saut.ts`) traite chaque PR séparément (avant, tous les PR comptaient comme un seul « prérequis »). Nouvel élément « Rondade arrivée debout sur tapis de 80 cm » (code `PR4-rondade-debout`, sans numéro dans la brochure). Barème « Valeur des sauts » corrigé d'après le programme : P5 vaut 13 (et non 14) pour les 5 sauts concernés (25-26, 26-26, 46-26, 55-26, 50-26), donc P3 à P5 = 13 et P6-P7 = 14 ; les exemples du Saut sont recalculés ; C1 et C2 refaits pour atteindre le maximum de 16 (Yurchenko tendu P6 + Tsukahara groupé P3 ; en C1 la valorisation « rotation » est validée par le Tsukahara, seul saut dans les paliers valorisables, FAQ #265). Page « Décomposition de la note » : grille PR1-PR4, détail des PR tiré des données, règles de généralités du Saut ajoutées.

✅ Panneau « Couper une musique » : parmi les 4 boutons d'action (Retirer la sélection A–B, Garder uniquement la sélection, Annuler le dernier retrait, Tout réafficher), un seul est allumé (dégradé violet-rose) à la fois : le dernier sur lequel on a cliqué. Les autres sont éteints, il n'y a pas d'effet au survol, et un bouton désactivé reste éteint et grisé (classe `bouton-allume` dans `globals.css`, attribut `data-allume`). Le bouton « Créer le montage » garde son dégradé permanent.

✅ Page Table : les tableaux d'éléments se font glisser au doigt (ou à la souris) vers la gauche et la droite pour voir toutes les colonnes ; le défilement vertical de la page et le zoom à deux doigts restent normaux.

✅ Page Table : le bouton « ↑ Retour en haut » n'apparaît que sur ordinateur (masqué sur tout appareil tactile, en portrait comme en paysage, pour ne pas cacher les infos). Sur appareil tactile, une marge est laissée sous les résultats pour pouvoir lire la dernière ligne, et la croix d'effacement de la barre de recherche est plus grosse et bleue (classe `croix-large` dans `globals.css`).

✅ Panneau « Référence » (onglet Temps) : à la Poutre, la pénalité de 1 point en cas de dépassement du temps max est affichée à la suite du temps.

✅ Page Table : barre de recherche (nom, code, branche, palier ; sans accents ni majuscules, tous les mots doivent correspondre) avec le nombre de résultats sur chaque agrès.

✅ Page Table : recherche à la voix (bouton « 🎙 Voix », affiché seulement sur mobile et tablette : masqué sur ordinateur, où la reconnaissance vocale n'était pas assez fiable ; la touche Entrée applique toujours l'analyse au texte tapé). On dit par exemple « sissonne à la poutre » : l'agrès cité est ouvert et l'élément filtré. Sans agrès cité, l'appli reste sur l'agrès affiché s'il a des résultats, sinon va sur celui qui en a le plus. Elle ignore les petits mots (« une », « les »…), les pluriels et rapproche un mot mal entendu du vocabulaire des éléments (« cissonne » → « sissonne »). Sur Chrome, Edge et Safari, elle utilise la reconnaissance vocale du navigateur. Sur les navigateurs qui n'en ont pas (Vivaldi, Brave, Firefox), elle bascule automatiquement sur une reconnaissance faite sur l'appareil (modèle Whisper, voir `src/lib/voixLocale.ts`) : au premier usage, un modèle d'environ 80 Mo (Whisper « base » ; « small » a été essayé : un peu plus juste mais ~13 s par phrase, jugé trop lent) est téléchargé une seule fois (internet nécessaire) puis gardé par le navigateur ; on parle, la phrase se termine au silence (ou en rappuyant sur le bouton), puis elle est transcrite. Les mots mal entendus sont rapprochés des noms d'éléments par le son (« cisonne », « sissone » → « sissonne » ; un nom coupé en deux est recollé ; « 6 zones » est lu « six zones » → sissonne ; « demain » → « mains »). Les confusions déjà relevées en essai sont corrigées d'office (« rume », « roux », « route » → roue ; « ronda » → rondade…). Apprentissage : quand rien ne correspond, on touche la bonne suggestion et l'appli retient « phrase mal entendue → ce nom » (dans le navigateur de l'appareil, clé `voixAppris`) ; la prochaine fois la même phrase ouvre directement le bon élément. Le nom de l'agrès aussi est rattrapé (« poudre », « pôtre » → poutre ; « au bar » → barres ; « ou sol » → au sol), et si rien ne correspond l'appli propose des noms qui ressemblent, à toucher. La touche Entrée applique aussi cette analyse au texte tapé dans la barre (ex. dictée Windows, Win + H).

✅ **Compétition > Licences (2026-12-18).** Dépôt des licences et des certificats médicaux, sur le modèle de l'appli FFGym. Deux onglets : « Par équipe » (un panneau par équipe à sa couleur, fermé par défaut ; une ligne « ★ Toute l'équipe » pour un fichier groupé facultatif, puis une ligne par gymnaste avec deux cases Licence et Certificat médical) et « Individuelles » (gymnastes sans équipe). Photos ou PDF, plusieurs fichiers par case, glisser-déposer, badge « Manquante / Manquant », vignette avec croix de suppression. Compteurs, recherche par nom et filtre « manquant seulement » (les équipes concernées s'ouvrent). Aperçu plein écran qui défile comme la galerie photo du téléphone (défilement horizontal natif aimanté, flèches ‹ › et clavier sur ordinateur), limité à l'équipe du document ouvert ; PDF en cadre sur ordinateur, icône « Ouvrir » sur écran tactile ; HEIC sans aperçu. Le bouton retour du téléphone ferme l'aperçu sans quitter la page. La poignée ⠿ de chaque gymnaste permet de la remonter ou de la descendre (souris ou doigt) ; c'est le même ordre que sur l'accueil (`homeOrder`), et la poignée disparaît pendant une recherche ou avec le filtre. Chaque équipe (et l'onglet Individuelles) a une barre « Exporter en PDF : Licences / Certificats / Les deux » : un document par page dans l'ordre de la page (fichier groupé de l'équipe d'abord), photos sur une page A4 (paysage si la photo est plus large que haute) sous un titre « Gymnaste / Équipe · Licence », PDF déposés repris page par page ; un fichier illisible (HEIC hors Safari, PDF protégé ou abîmé) a une page d'avertissement à sa place et est signalé. Bibliothèque `pdf-lib`, chargée seulement au moment de l'export (`src/lib/pdf-licences.ts`). Les fichiers restent **sur l'appareil** (IndexedDB, base `ufolep-gaf` v6, magasin `licences` indexé par `cible` = `gymnaste:<id>` ou `equipe:<clubId|none>::<équipe>`), sans synchronisation ; la Sauvegarde (version 7) les inclut en base64 et garde ceux de l'appareil si une ancienne sauvegarde n'en contient pas. Une gymnaste supprimée emporte ses documents ; un club supprimé emporte les fichiers groupés de ses équipes (ses gymnastes restent, avec les leurs) ; une équipe renommée garde son fichier groupé.

✅ **Changer une gymnaste d'équipe (2026-12-29).** Sur la fiche d'une gymnaste, cliquer sur son équipe ouvre une liste déroulante des équipes déjà créées dans son club (avec leur niveau, par exemple « Equipe 2 (B3) »), plus « Sans équipe » et « Nouvelle équipe… » qui fait apparaître le champ pour saisir un nom. Sans équipe existante dans le club, le champ s'affiche directement. Composant `TeamEditor` (équipes du club et enregistrement injectables pour les essais).

✅ **Musiques sur clé USB au format des départementaux 92/95 (2026-12-29).** Onglet Musiques : « Envoyer toute l'équipe sur une clé USB » crée un dossier par équipe (« Équipe - Club ») et nomme chaque fichier « ordre de passage-Nom Prénom-niveau-catégorie-club », par exemple `01-Maillard Athina-B3-11 ans et plus-Montrouge.mp3` (dossier « 2027 départementaux 92-95 », partie Musique). Numéro sur 2 chiffres au moins, dans l'ordre affiché (glisser-déposer) ; accents et caractères interdits retirés. Le niveau est celui de l'équipe ; la catégorie d'âge se choisit dans une liste (celles où entrent toutes les gymnastes en premier, « 11 ans et + » écrit « 11 ans et plus »), gardée par équipe sur l'appareil (`ufolep:cle-usb-categories`), avec un exemple de nom affiché. Le dossier exige du vrai MP3 : chaque fichier est vérifié par son contenu (étiquette ID3 ou trame MPEG) ; un fichier qui n'en est pas garde son extension et est signalé (à convertir dans « Faire ces musiques »). Un avertissement s'affiche si le dossier de l'équipe contenait déjà des fichiers. « Envoyer sur clé USB » d'une seule gymnaste utilise le même nom. Fonctions dans `src/lib/cleUsb.ts`.

✅ **Résultats synchronisés entre appareils (2026-12-24).** Les documents de l'onglet Résultats (PDF, Word, tableurs, images) passent d'un appareil à l'autre, comme dans l'appli FFGym, sans Firebase Storage (payant) : `src/lib/sync-resultats.ts` découpe chaque fichier en morceaux de 900 Ko (octets `Bytes`, pas de base64) rangés dans Firestore. Fiche : `users/{uid}/resultats/{id}` (cible, nom, type, taille, date, `createdAt`, `modifieLe`, nombre de morceaux) ; morceaux : `users/{uid}/resultatsMorceaux/{id}_{n}` (collection à plat, couverte par la même règle que les autres données). Limite : 10 Mo par fichier, au-delà il reste sur l'appareil. Les fichiers restent d'abord en local (IndexedDB `resultDocs`, deux champs facultatifs `modifieLe` et `synchro`). Envoi : morceaux puis fiche. Écoute `onSnapshot` démarrée à la connexion (`AuthContext`), arrêtée à la déconnexion ; seules les réponses du serveur déclenchent une comparaison (une à la fois) : suppressions en attente reportées au cloud, document local absent du cloud supprimé s'il était synchronisé sinon envoyé, date ou rattachement différent → la modification la plus récente l'emporte, fiche du cloud absente → reçue. Les suppressions faites hors ligne sont gardées dans `ufolep:resultats-supprimes` et rejouées. L'onglet se recharge sur l'évènement `ufolep:resultats`. Sous chaque document : « · synchronisé », « · en attente de synchronisation » ou « · reste sur cet appareil (plus de 10 Mo) ». Nouveau aussi : une gymnaste ou un club supprimé emporte ses documents de résultats, et une équipe ou un club renommé les garde (clé `team::nom du club::équipe`). Les Résultats ne sont toujours pas dans la Sauvegarde.

✅ Résultats : chaque document chargé a un bouton « Afficher » qui l'ouvre dans un nouvel onglet (lecteur PDF ou image du navigateur), à côté de « Télécharger », « Partager » et « Supprimer ».

✅ **Faire l'appel (2026-12-18).** Onglet principal « Faire l'appel » (`/appel`, entre Exemples et Entraînement), sur le modèle de l'appli FFGym. Pastilles d'équipes à leur couleur et à leur niveau (groupées par club), plusieurs équipes à la fois ; le choix est gardé sur l'appareil (`ufolep:appel-equipes`), le même dans Appel et Bilan. **Appel** : date du jour en date locale, calendrier maison (`ChoixDate`, un point sur les jours déjà notés), un panneau par équipe avec « x/y présentes », « n à noter », « Toutes présentes » (ne note que les gymnastes pas encore notées) et 4 boutons par gymnaste (Présente, En retard, Absente, Excusée ; P/R/A/E sur mobile), un second clic efface la note, chaque clic est enregistré aussitôt. **Bilan** : échelles Semaine, Mois (par défaut), Semestre, Saison (1er septembre au 31 août ; 1er semestre septembre-février, 2e mars-août) et Libre, flèches ‹ ›, tableau par gymnaste, assiduité = (présente + en retard) ÷ notes (vert ≥ 80 %, jaune ≥ 50 %, rouge en dessous), barres d'évolution (semaines d'un mois, mois d'un semestre ou d'une saison), pastilles des entraînements pour rouvrir un appel ou l'effacer (« Effacer ? »). **Export PDF** de la période affichée : une feuille de présence A4 paysage par équipe, 16 entraînements par page (totaux toujours sur toute la période), dessinée directement avec `pdf-lib` (`src/lib/pdf-appel.ts`). Données : collection Firestore `users/{uid}/appels` (une fiche par équipe et par date, `equipeId` = `clubId::équipe`), synchronisée ; incluse dans la Sauvegarde (version 8 ; une ancienne sauvegarde sans appels garde ceux du compte). Une équipe renommée garde ses appels, un club supprimé emporte ceux de ses équipes, une gymnaste supprimée voit ses notes retirées. Le calendrier maison remplace aussi les calendriers natifs de Résultats et du journal d'entraînement.

⚠️ **Certaines règles ne sont volontairement PAS auto-détectées** (LAE avec
envol, "liés directement ou indirectement", combinaisons nominatives comme
"Sursaut + fente + roue") car les données numérisées ne portent pas encore
l'information nécessaire (ex: flag "envol" par élément). Ces exigences sont
affichées "⚠ à confirmer" et l'entraîneur les valide manuellement d'un clic —
**aucune règle n'est inventée ou devinée silencieusement**. Voir
`src/regulation/checks.ts` pour la liste précise.

⚠️ La bibliothèque d'éléments de l'arche **Acros 2** (page 66 du PDF Sol) est
marquée `verified:false` : la numérisation visuelle n'a pas permis de
distinguer clairement les branches avant/arrière comme pour Acros 1. À
recontrôler contre le PDF avant usage en compétition.

## Prochaines étapes

1. Vérifier/corriger `src/regulation/data/sol/elements.json` (surtout Acros 2)
   contre le PDF officiel.
2. Numériser les 3 agrès restants (Poutre, Barres asymétriques, Saut) sur le
   même modèle (`arches.json` / `elements.json` / `decomposition.json`).
3. Enrichir `checks.ts` au fur et à mesure (ex: tagger `envol: true/false` et
   `appel: "1pied"|"2pieds"` sur les éléments pour lever certains MANUAL).
4. Fonction "Optimiser mon mouvement" (section 13 du cahier des charges) —
   pas encore implémentée.
5. Comparaison de plusieurs compositions (section 14) — pas encore implémentée.
6. Historique de progression dans le temps (section 20) — les snapshots sont
   enregistrés en base mais pas encore affichés dans l'UI.
