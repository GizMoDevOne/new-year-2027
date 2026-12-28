# Poste Céleste, édition 2027 · V8

Une expérience de vœux interactive en HTML, CSS et JavaScript natifs. Cinq actes racontent l'expédition d'une lettre à travers une carte céleste, un astrolabe mécanique et une révélation de particules avant l'ouverture d'un dernier courrier personnel.

## Lancer le projet

Le projet utilise des modules JavaScript et une import map : il faut le servir en HTTP, plutôt que d'ouvrir `index.html` directement.

Avec Python :

```bash
python -m http.server 8000
```

Puis ouvrir `http://localhost:8000` dans un navigateur récent.

Aucune installation npm ni étape de compilation n'est nécessaire. Les bibliothèques et les polices sont incluses dans le projet : la page ne charge rien depuis un serveur externe.

## Personnaliser une lettre

Les paramètres `to` et `from` définissent le destinataire et l'expéditeur :

```text
http://localhost:8000/?to=Camille&from=Thomas
```

Les valeurs sont insérées avec `textContent`, normalisées et limitées en longueur. Les accents et la ponctuation des noms sont conservés.

Pour modifier le texte de la lettre, éditer les paragraphes de `#final-letter` dans `index.html`.

Pour modifier les quatre souhaits (titre, azimut, couleur, texte, phrase finale), éditer l'objet `WISHES` au début de `js/main.js` : l'astrolabe, les étoiles et les particules reçoivent leurs réglages de là. Les textes affichés avant tout choix sont ceux de `index.html`, et « Recommencer » les remet en place.

## Les cinq actes

1. **Le bureau céleste** : enveloppe en papier CSS 3D, qui penche sous le pointeur et change de lumière. Au clic sur le bouton ou sur l'enveloppe, le sceau de cire se fend, la lettre sort de sa poche, puis l'étoile imprimée s'ouvre et laisse passer vers le ciel de l'acte suivant.
2. **La carte du voyage** : planche d'atlas en SVG (projection conique, équateur, écliptique) qui reste à l'écran pendant que le défilement fait avancer le courrier. Il trace lui-même sa route, les constellations se dessinent à son passage, ses coordonnées sont lues dans la projection et un texte accompagne chacune des trois étapes. Sur petit écran, le cadre suit l'enveloppe au lieu de réduire la carte. À l'arrivée au Port apparaît le lien « Choisir un souhait », qui mène à l'astrolabe. Les textes des étapes s'éditent dans `.voyage-log`, dans `index.html`.
3. **La fabrique à souhaits** : astrolabe Three.js en laiton patiné et acier bleui, avec limbe gradué, deux cardans et une aiguille. Les quatre boutons HTML posés sur les médaillons pilotent l'aiguille, les anneaux, l'accent coloré et la suite du récit. L'instrument s'assemble à l'arrivée, puis se démonte et laisse partir ses quatre étoiles vers l'acte IV. Le lien « Rejoindre 2027 » les suit jusqu'à la formation du millésime ; molette, doigt, clic ou clavier reprennent la main à tout moment.
4. **La naissance de 2027** : la poussière des anneaux suit quatre étoiles jusqu'au centre, puis compose les chiffres à partir du masque typographique Instrument Serif. La scène reste à l'écran le temps de cette formation, qui suit le défilement. Une fois les chiffres écrits, la souris ou le doigt entraîne la poussière sur son passage, puis chaque grain revient à sa place à son rythme ; les constantes `STIR_*`, en tête de `js/year-reveal.js`, règlent la force du geste.
5. **La dernière lettre** : enveloppe et cire animées, à ouvrir elle aussi par le bouton ou par le papier, puis lettre personnalisée avec signature, partage natif quand le navigateur le propose et copie du lien.

## Architecture

```text
poste-celeste/
├── index.html
├── README.md
├── assets/
│   ├── fonts/          # Instrument Serif et DM Mono (WOFF2), licences OFL
│   └── images/         # favicon SVG et ICO, icône Apple, image d'aperçu du lien
├── css/
│   └── style.css
├── views.php           # compteur de visites (facultatif)
└── js/
    ├── main.js         # contenu, interactions, orchestration GSAP
    ├── scene.js        # ciel Three.js persistant
    ├── astrolabe.js    # instrument 3D de l'acte III
    ├── year-reveal.js  # particules 3D de l'acte IV
    ├── audio.js        # sons synthétisés avec Web Audio API
    └── vendor/         # Three.js, GSAP et ScrollTrigger, version dans le nom du fichier
```

### État de l'application

Les noms lus dans le lien et le souhait choisi vivent dans un seul objet, `appState`, dans `js/main.js` :

```js
{ recipient: 'Camille', sender: 'Thomas', selectedWish: 'serenite', wishColor: '#8ea7b5' }
```

Seules `readLink()` et `chooseWish()` y écrivent. `chooseWish()` met aussi à jour tout ce qui en dépend (boutons, textes, teinte de la page, astrolabe, particules, phrase finale) ; appelée sans souhait, elle remet l'ensemble dans l'état d'une première visite.

### Dépendances locales

- Three.js `0.170.0` (version minifiée) dans `js/vendor/`, via une import map.
- GSAP `3.12.5` et ScrollTrigger dans `js/vendor/`.
- Instrument Serif et DM Mono dans `assets/fonts/`, déclarées en tête de `css/style.css`, avec polices de repli.

Ne pas ajouter `scroll-behavior: smooth` sur `html` : ScrollTrigger mesurerait mal ses positions à chaque redimensionnement. Le défilement doux est demandé au clic, dans `js/main.js`. La durée du trajet vers les actes III, IV et V se règle dans `GLIDES` ; un geste du visiteur l'interrompt.

### Ouverture de la page

Le premier écran reste sombre jusqu'à ce que `js/main.js` joue l'entrée en scène, une fois le rythme d'affichage régulier. Si les scripts tardent, la feuille de style affiche tout d'elle-même après 2 secondes, et l'entrée n'est alors pas rejouée. Sans JavaScript, le premier écran est visible immédiatement.

Les modules sont annoncés dans l'en-tête de `index.html` (`modulepreload`) pour être téléchargés ensemble. En ajouter un ou changer de version de Three.js demande de mettre cette liste à jour, sous l'import map.

Les sons sont générés en temps réel avec la Web Audio API ; aucun fichier audio externe n'est requis. Rien ne se joue avant activation volontaire du bouton « Son ».

Le fond est un ciel de nuit qui ne se répète jamais : un vent, des accords qui se relaient, des étoiles qui tintent au hasard et, de temps en temps, une étoile filante, la même que celle qui traverse l'écran. Le tableau `MOODS`, en tête de `js/audio.js`, règle pour chaque acte la force du vent, sa hauteur, l'intervalle moyen entre deux étoiles et l'éclat des accords.

### Compteur de visites

À chaque chargement, dès que la page est à l'écran, `js/main.js` appelle `views.php`, qui ajoute 1 au nombre gardé dans `views.txt` et le renvoie au pied de page. Recharger la page compte une nouvelle visite. Rien n'est enregistré sur le visiteur, et aucun cookie n'est posé.

`views.txt` est créé tout seul à la première visite ; le dossier doit être accessible en écriture. Ne pas envoyer le `views.txt` local en ligne : il remplacerait le vrai total. Sans PHP, le compteur ne s'affiche pas et le reste fonctionne.

### Le ciel

`js/scene.js` peint la Voie lactée une seule fois, à l'ouverture, dans une texture : nuages, traînées de poussière, puis des milliers d'étoiles dont l'éclat suit cette peinture. Par-dessus, un second champ d'étoiles est traversé par la caméra. La galaxie passe à droite, derrière l'enveloppe et l'astrolabe, puis tourne pendant l'acte IV pour passer derrière 2027. Une étoile filante traverse le haut de l'écran toutes les 18 à 40 secondes (`setupShootingStars`, dans `js/main.js`), sauf si le visiteur a demandé moins d'animations.

Le ciel doit rester net : ne pas poser d'aplat semi-transparent sur les actes ni de grain clair sur la page, ils le voileraient. Le grain du papier est fait de points noirs, invisibles sur la nuit. Si les nuages deviennent plus lumineux (`light * 0.034`), revérifier le contraste des petits textes.

## Comportements à préserver

- « Recommencer » détruit les animations en cours et remet la page dans l'état d'une première visite : position, astrolabe, route, couleur, particules et lettres. Les noms, eux, restent : ils appartiennent au lien.
- La lettre finale reste masquée aux technologies d'assistance pendant son animation ; le focus est déplacé vers elle une fois révélée. L'acte II reçoit le focus après l'ouverture du premier courrier.
- Les scènes 3D de l'astrolabe et du millésime s'arrêtent hors écran et quand l'onglet est masqué ; le ciel de fond s'arrête quand l'onglet est masqué.
- Les deux anneaux intérieurs de l'astrolabe se tournent à la souris ou au doigt ; un glissement vertical du doigt continue de faire défiler la page. Les quatre noms sont peints dans la 3D à partir du texte des boutons, et les boutons suivent les médaillons.
- La résolution des scènes 3D est plafonnée, et le nombre d'étoiles et de particules réduit sur petit écran.
- `prefers-reduced-motion` fige les mouvements décoratifs et présente directement les états essentiels.
- Sans WebGL, l'instrument gravé en CSS et le titre « 2027 » remplacent les scènes 3D. Sans GSAP, le parcours reste complet, avec moins d'animations.
- Les noms du lien sont affichés comme du texte, sans interprétation HTML, et coupés à 60 caractères.
- Dans `index.html`, chaque ✳, ↗ ou ↘ est suivi de `&#xFE0E;`, qui demande le signe simple : sans lui, un téléphone peut dessiner un emoji coloré à la place.
- Tout le parcours se fait au clavier : l'enveloppe cliquable n'est qu'un raccourci, le bouton reste la commande principale. Un lien d'évitement donne accès au contenu.

## Contrôles avant diffusion

Le parcours a été contrôlé dans Chrome sur ordinateur et sur téléphone simulé : ouverture, voyage, quatre souhaits, 2027, dernière lettre, partage, redémarrage, clavier, animations réduites, absence de WebGL et absence de GSAP. Restent à essayer Firefox, Safari et un vrai téléphone :

1. ouvrir la page avec `?to=Camille&from=Thomas` ;
2. ouvrir le courrier initial et vérifier le passage vers la carte ;
3. parcourir les trois étapes de la route ;
4. choisir un souhait et vérifier qu'il se retrouve dans 2027 et dans la lettre ;
5. ouvrir la dernière lettre, la partager, copier son lien puis recommencer ;
6. écouter l'ambiance sonore après activation du bouton « Son » ;
7. vérifier qu'aucun contenu ne déborde en largeur sur le téléphone.

## Publication

Adresse prévue : `https://example.com/2027/`. Y déposer `index.html`, `views.php` et les dossiers `assets/`, `css/` et `js/`, rien d'autre : le dossier caché `.git` contient tout l'historique du projet et ne doit pas être en ligne.

Le projet est statique, compteur de visites mis à part : il peut être publié tel quel sur GitHub Pages, Netlify, Vercel ou tout hébergement de fichiers statiques. Utiliser une URL HTTPS pour bénéficier du partage natif et de l'accès au presse-papiers sur les navigateurs qui l'exigent.

### Aperçu du lien dans les messageries

Le titre, la phrase et l'image affichés quand on envoie le lien se trouvent dans les balises `og:` en tête de `index.html` ; l'image est `assets/images/share.jpg` (1200 × 630). `og:image` contient l'adresse complète du site, sans laquelle beaucoup de messageries n'affichent pas l'image : la changer si la page déménage. Ne pas ajouter `og:url` ni de lien canonique : ils désigneraient la page sans les noms du destinataire et de l'expéditeur.
