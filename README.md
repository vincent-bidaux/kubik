# Kubik

Application de conception de meubles modulaires et d'aménagement de pièces en 3D, compatible avec les étagères IKEA **KALLAX**, **EKET** et d'autres produits IKEA (formats, habillages, finitions, prix), rendu « plan d'architecte ».
→ **https://kubik.abpq.cc** (aussi https://kallax.pages.dev ; l'ancienne adresse https://kallax.abpq.cc redirige vers Kubik)

> Kubik n'est pas affilié à IKEA. KALLAX, EKET… sont des marques d'Inter IKEA Systems B.V.

## Fonctions

- Bibliothèque de Kallax (1×1 → 5×5, badge IKEA pour les formats vendus) à glisser sur la grille
- Aimantation à la grille (1 / 5 / 10 / 35 cm) et aux faces des autres meubles, empilement X / Y / Z
- Blocs libres (L × P × H en cm) pour simuler radiateur, plinthe, allège…
- Objets en 3 groupes : Blocs (brique, poutres ronde / carrée), Maison (mur texturé, fenêtre, porte à poignée, plinthe, radiateur), Objets (lit 90 / 140 / 160 / 180, lampe 28 / 50 cm, plante 35 / 50 / 75 cm)
- Canapés IKEA : VIMLE 2 / 3 places / 3 places avec méridienne (à gauche ou à droite), KIVIK 2 / 3 places, GLOSTAD 2 places — dimensions IKEA, coloris des housses, prix et lien produit dans la liste de courses
- Fenêtres et portes percent automatiquement les murs
- Objet Humain pour juger l’échelle : adulte 1,80 m (yeux 1,68 m) ou enfant 1,40 m (yeux 1,30 m), mannequin lisse en contours vectoriels, 4 couleurs, sans collisions par défaut
- Visite à la première personne (bouton « Visite » ou V) : vue plein écran à hauteur d’yeux adulte / enfant, souris (pointeur verrouillé), ZQSD / WASD / flèches, ⇧ courir, Espace sauter, C s’accroupir
- Visite : collisions avec murs et meubles (glisse le long), passage par les portes, marches ≤ 35 cm, bruits de pas synthétisés (WebAudio, coupables), balancement de tête optionnel ; départ depuis l’Humain sélectionné ; Échap = pause puis sortie, la vue d’origine est restaurée
- Habillage des cases : porte, 2 tiroirs, panier, séparation horizontale (outil + clic dans une case)
- Navigation : glisser = orbiter, Ctrl + glisser (ou clic droit / molette + glisser) = panoramique (déplacer la vue), molette / pincer = zoom vers le curseur
- Sélection rectangulaire : ⇧ + glisser (objets englobés ou touchés, groupes entiers, calques verrouillés ignorés) ; ⇧⌘ (Mac) / ⇧Alt + glisser pour ajouter ; Échap annule
- ⌥ + glisser pour dupliquer, ⌥ + flèches pour un déplacement fin (0,5 cm)
- Copier / couper / coller : ⌘C / ⌘X / ⌘V (⇧⌘V sur place) ; groupes, habillages et finitions conservés, presse-papiers partagé entre projets et onglets ; collage dans le calque actif, sur place si la place est libre, sinon juste à côté
- Clic droit (⌃ + clic sur Mac) : menu contextuel sur un objet, le vide ou une ligne du panneau Calques (coller ici, grouper, changer de calque, rotation, collisions, cadrer…) ; clic droit + glisser reste un panoramique
- Panneau Calques : glisser-déposer d’objets, de groupes ou de la sélection vers un autre calque ou entre deux lignes, réordonner les calques ; un groupe tient dans un seul calque
- F cadre la sélection (tout, sans sélection)
- Feuille des raccourcis clavier et souris (touche ?) : touches adaptées à macOS ou Windows / Linux, gestes souris
- Rotation libre autour de Z : pas de 45° (touche R ; ⇧R pour −45°, boutons de l'inspecteur), angle saisi au clavier (décimales), poignée de rotation sur le sol (cadenas : pas de 45° / rotation libre aimantée aux 45° et aux angles des autres objets), pipette pour copier l'angle d'un objet. Bascule X / Y par pas de 90° (touches X, Y)
- Objets tournés : aimantation entre objets de même angle (modulo 90°, ex. un Kallax à 34° contre un mur à 34°), collisions sur boîtes orientées, cotes le long des faces, ouvertures dans les murs tournés
- Vues isométrique, cavalière (45°, rapport 1 ou 0,5 cabinet), rotation libre, retour d'un clic
- ViewCube cliquable (faces, arêtes, coins), perspective / orthographique
- Cotes automatiques par bloc et globales, on/off
- Rendus : vectoriel clean (lignes cachées masquées), ombrage des volumes (lumière liée à la caméra), transparence (arêtes cachées en pointillés discrets)
- Thèmes « Plan d'architecte » (fond bleu) et « Papier »
- Projets (enregistrer, ouvrir, nouveau, dupliquer), calques, undo/redo, export/import JSON, export PNG
- Option piètement IKEA sur les Kallax (2×2, 2×4, 4×3 couché, 4×4)
- Finitions (blanc, blanc brillant, brun noir, chêne blanchi, chêne, noyer, gris) : choix global + par étagère, rendu « Couleurs des finitions »
- Prix IKEA France (nov. 2026) : « dès … » dans la bibliothèque, liste de courses chiffrée, total de la composition

- FR / EN (langue du navigateur par défaut, choix dans le menu « … »)
- Objets accrochés en hauteur : glissés sur un mur, ils suivent le curseur ; déplacés, ils gardent leur hauteur
- Compte sans mot de passe (email + code à 6 chiffres) : projets enregistrés dans le compte et retrouvés partout ; sans compte, projets dans le navigateur
- Export JSON par projet ou « Tout exporter » (sauvegarde), réimportables
- API : Worker `api/` (D1 + Cloudflare Email Service) sur kubik.abpq.cc/api/* (et kallax.abpq.cc/api/* pendant la transition)
- À propos (menu « … ») : présentation et mention « non affilié à IKEA »

## Changement de nom : kallax.abpq.cc → kubik.abpq.cc

L'app s'appelait « Kallax Designer » sur https://kallax.abpq.cc. Les données locales (localStorage) étant propres à chaque origine :

- Les clés localStorage gardent le préfixe historique `kallax-designer:` (internes ; les renommer ferait perdre les données).
- Au premier lancement sur https://kubik.abpq.cc, `src/boot.ts` → `src/migrate.ts` charge en iframe cachée https://kallax.abpq.cc/migrate.html (`public/migrate.html`), qui renvoie par `postMessage` (origines vérifiées dans les deux sens) toutes les entrées `kallax-designer:*`. Elles sont importées avant le démarrage de l'app : seulement les clés absentes (jamais d'écrasement), listes de projets / composants fusionnées par id. Drapeau `kallax-designer:migrated-from-kallax` = `1` ensuite (une seule fois, même en cas d'échec ou d'expiration après 2,5 s). Toast « Vos projets de kallax.abpq.cc ont été récupérés ».
- La redirection kallax.abpq.cc → kubik.abpq.cc doit exclure `/migrate.html` et `/migrate` (URL « propre » servie par Cloudflare Pages), et `/api/*` tant que la route du Worker y reste.
- Les sessions (cookie propre à l'hôte) ne suivent pas : il faut se reconnecter sur kubik.abpq.cc. Les projets du compte sont sur le serveur et réapparaissent.
- Les anciens exports (`*.kallax.json`, sauvegardes `kallax-designer-backup`) restent importables ; les nouveaux s'appellent `*.kubik.json` / `kubik-projets-<date>.json`.
- Test local : `kallax-designer:debug` = `1` + `kallax-designer:debug-migrate-from` = origine source (ex. `http://localhost:4201`) côté app ; côté source (hôte loopback uniquement) `kallax-designer:debug` = `1` + `kallax-designer:debug-migrate-to` = origine de l'app (ex. `http://localhost:4200`). Utiliser deux ports de `localhost` (même site, donc stockage non partitionné dans l'iframe), pas `localhost` + `127.0.0.1`.

## Projet par défaut

Les nouveaux visiteurs démarrent sur `public/default-project.json` (export JSON d'un projet). Sans ce fichier, une petite démo est chargée.

## Dimensions exactes utilisées

Hors-tout = 35 × n + 6,5 cm → 41,5 · 76,5 · 111,5 · 146,5 · 181,5. Profondeur 39 cm.
Case 33,5 cm, montant extérieur 4 cm, séparation 1,5 cm (voir `src/core/kallax.ts`).
Piètement (« support ») : +17,5 cm réels (vendu 18 cm), pour les cadres de 2 ou 4 cases de large.

Formats IKEA (badge) : 5×5 ; 4×4, 4×3, 4×2, 4×1 ; jusqu'à 3, toutes les combinaisons sauf 3×1.

Références :
- [Série KALLAX — par nombre de cases](https://www.ikea.com/fr/fr/cat/kallax-serie-27534/)
- [Étagères KALLAX — par format](https://www.ikea.com/fr/fr/cat/etageres-kallax-58285/)

## Dev

```bash
npm install && npm run dev
```

Build : `npm run build` → `dist/`. Déploiement : Cloudflare Pages (projet `kallax`), automatique à chaque push sur `main`.
