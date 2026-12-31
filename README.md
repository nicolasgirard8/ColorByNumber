# Pixel Coloriage Kids 🎨

Jeu de coloriage par numéros pour enfants, inspiré de *Color By Number*.
Choisis un dessin, sélectionne une couleur numérotée et touche les cases portant le même numéro jusqu'à révéler l'image.

## Fonctionnalités

- **Galerie** par thèmes, avec un onglet 🏅 « Défis » : dinosaures, véhicules, police, soccer, hockey, sports, animaux, espace, océan, aventure, et un onglet « Mes coloriages » (en cours et terminés).
- **92 dessins originaux**, tous au même niveau de qualité (style dessin animé, contour noir d'une case, grands yeux brillants) :
  - 52 personnages de 80 à 100 cases de côté (8 à 18 numéros) ;
  - 40 **grandes scènes « Défis »** ★★★ façon Happy Color : 150 × 150 cases, tout le cadre à colorier (ciel, décor, personnages), 21 à 30 numéros. Les cartes affichent les étoiles de difficulté.
- **Coloriage au doigt ou à la souris** : un appui colorie une case, un glissé déplace l'image ; garde le doigt appuyé un instant puis glisse pour colorier plusieurs cases d'un coup (un rond de la couleur choisie entoure alors le doigt).
- **Zoom** : pincement à deux doigts, molette, boutons ＋ / － / ⤢ ; un appui sur un dessin trop petit zoome directement dessus.
- Les cases de la couleur choisie sont **bien visibles** : bord de la vraie couleur, centre pâle qui pulse doucement, même dézoomé ; les autres cases s'estompent. Une couleur ne peut colorier que les cases de son propre numéro.
- **Palette** avec anneau de progression, nombre de cases restantes sous chaque couleur, coche ✓ (puis le rond disparaît : seules les couleurs qui restent sont en bas) et passage automatique à la couleur suivante (les couleurs restent dans l'ordre des numéros). Petite fête (confettis et bravo) à chaque couleur terminée.
- **Double tap sur un rond** : amène l'écran au groupe suivant (zoom moyen : cases de 16 px, numéros lisibles et coloriables d'un tap) de cases restantes de cette couleur (cases qui se touchent par un côté ou un coin, dans l'ordre de lecture) ; chaque nouveau double tap passe au groupe suivant, puis on revient au premier. Un tap simple choisit seulement la couleur.
- **Double tap (option)** : bouton 👆👆 dans le coin bas gauche du dessin, ou dans le menu ⋯. Éteint au départ, allumé il devient mauve. Toucher deux fois une case remplit d'un coup les cases de son numéro qui se touchent (par un côté ou par un coin), à partir de la case tapée. Ça ne marche que si la couleur de la case est déjà choisie dans les ronds en bas (sinon : « Choisis d'abord la couleur 3 en bas »). Comme le seau, mais gratuit et illimité, et sans devoir choisir l'outil avant. Le premier appui se fait tout de suite, comme d'habitude ; seul le zoom d'un dessin trop petit attend 0,3 s quand la case a la couleur choisie, au cas où le deuxième appui suit. Réglage gardé pour chaque enfant.
- **Dernières cases** : sous 10 cases restantes, celles de la couleur choisie clignotent sur le dessin (contour mauve et rose) ; celles hors de l'écran sont signalées par une flèche au bord. Le bandeau « Plus que 3 cases ! » amène à la plus proche quand on le touche.
- **Bonus** : 🔍 loupe pour trouver une case, 🪣 seau pour remplir une zone, 💣 bombe pour colorier autour. Chaque dessin terminé rapporte un seau et une bombe.
- **Profils** : « Qui joue ? » au démarrage, un avatar et un prénom par enfant ; chacun a sa progression, ses bonus et son album.
- **Fin de dessin** : confettis, ralenti du coloriage, puis **le dessin prend vie** selon son thème (le T-rex piétine et rugit, le camion vrombit, le requin nage dans les bulles, les pierres scintillent…) ; téléchargement de l'image en PNG.
- **Album d'autocollants** 📒 : chaque dessin terminé devient un autocollant, rangé par pages thématiques ; les dessins restants apparaissent en gris.
- **Tes images** : transforme une image enregistrée sur la tablette en coloriage. Style « Dessin » (fond retiré, contour noir : idéal pour un dessin trouvé sur le web, pour usage privé) ou « Photo » (toute l'image), de 60 à 500 cases sur le grand côté (jusqu'à 250 000 cases) et de 12 à 96 couleurs. Le moteur (`public/js/photo-engine.js`) tourne dans un Worker pour ne pas figer l'écran : palette calculée sur tous les pixels dans l'espace de couleurs OKLab, petites taches isolées nettoyées, palette rangée comme un arc-en-ciel. Les photos et leur progression sont gardées dans IndexedDB (les anciennes photos y sont déplacées automatiquement).
- **Sauvegarde automatique** de la progression dans le navigateur (stockage protégé contre l'effacement automatique), sons synthétisés (désactivables), fonctionne **hors ligne** et s'installe comme une application (PWA).

## Qualité des images

- **Exigence** : aucun dessin en dessous de la qualité des images importées (le lézard feuille, le petit hockeyeur). Les anciens petits pixel arts, scènes, pierres, mandalas et emojis ont été retirés, ainsi que les personnages de marques (Pokémon, Star Wars, Minecraft, jeux vidéo).
- **Dessins vectoriels** `tools/sprites/hq-*.svg` : personnages originaux dessinés à la main en SVG (traits `#1b1b22`, couleurs plates, ombre peinte à la main en `data-noshade="1"`), convertis en grilles par `tools/sprites/build.js` : trait d'une case sans coins doublés, contour extérieur net, couleurs réunies.
- **Scènes** `tools/sprites/sc-*.svg` (`data-full="1"`, `data-size="150"`, `data-max="30"`) : un décor complet dessiné à la main, des éléments réutilisables de `tools/sprites/parts/` (nuage, sapin, arbre, palmier, fleur, poisson, papillon, joueurs de soccer et de hockey…) et les personnages `hq-*` placés avec `<sprite src="hq-…" x y width height line="1"/>`.
- **Images importées** `tools/sprites/ia-*.svg` (`data-raster`) : illustrations PNG/JPG converties (fond retiré, couleurs regroupées, traits noirs gardés).
- **Peu de cases isolées** ; un dessin déjà terminé reste terminé quand son image est améliorée ; un dessin en cours garde les cases encore justes.

## Lancer le jeu

Aucune installation ni compilation : ce sont des fichiers HTML/CSS/JS statiques.

```bash
python3 -m http.server 8000 --directory public
# puis ouvrir http://localhost:8000
```

Pour jouer sur tablette ou téléphone, ouvre le site publié puis utilise « Ajouter à l'écran d'accueil ».

## Déploiement sur Cloudflare

Le site est dans `public/` et `wrangler.jsonc` indique à Cloudflare de le servir tel quel (aucune compilation).

Projet **Workers** relié à GitHub (Workers Builds) :

- Dépôt : `nicolasgirard8/ColorByNumber`, branche de production `main`
- Commande de build : *(vide)*
- Commande de déploiement : `npx wrangler deploy`
- Le nom du projet Cloudflare doit être identique à `name` dans `wrangler.jsonc` (`colorbynumber`).

Projet **Pages** relié à GitHub :

- Framework : *None*, commande de build : *(vide)*
- Répertoire de sortie : `public`

Depuis un ordinateur : `npx wrangler deploy`.

`public/_headers` empêche la mise en cache de la page et du service worker pour que les mises à jour arrivent tout de suite.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `public/index.html` | Structure des écrans |
| `public/css/style.css` | Style |
| `public/js/sprites.js` | Dessins de la galerie (généré par `tools/sprites/build.js`, ne pas modifier à la main) |
| `public/js/generators.js` | Préparation des dessins de la galerie en grilles numérotées |
| `public/js/photo-engine.js` | Moteur « Tes images » : photo ou image → grille numérotée (Worker) |
| `public/js/audio.js` | Effets sonores |
| `public/js/app.js` | Galerie, jeu, gestes, sauvegarde, écran de fin |
| `public/sw.js`, `public/manifest.webmanifest` | Mode hors ligne et installation |
| `wrangler.jsonc`, `public/_headers` | Déploiement Cloudflare |

### Ajouter un dessin

Dessine un SVG `tools/sprites/hq-…svg` (traits `#1b1b22` de 4 d'épaisseur, couleurs plates, `data-noshade="1"`) avec `data-id`, `data-name`, `data-cat` et `data-size="100"` ; les sourires sont des formes pleines (une ligne seule disparaît en pixels). Ou importe une illustration : `tools/sprites/ia-…svg` avec `data-raster="images/…png"`. Puis, avec `python3 -m http.server 8765` lancé dans `public/` :

```bash
node tools/sprites/build.js --preview apercu.png hq-dragon   # aperçu
node tools/sprites/build.js                                  # régénère public/js/sprites.js
```

## App Android (Google Play, Amazon)

Le dossier `android/` est un projet Capacitor qui embarque la version « store » du site
(`npm run build:store` → `dist-store/`). Le workflow
GitHub *Android* produit l'AAB (Google Play) et l'APK (Amazon). Toutes les étapes de
publication sont dans [STORES.md](STORES.md).
