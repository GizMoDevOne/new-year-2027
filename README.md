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

1. **Le bureau céleste** : enveloppe en papier CSS 3D, qui penche sous le pointeur et change de lumière. Au clic, le sceau de cire se fend, la lettre sort de sa poche, puis l'étoile imprimée s'ouvre et laisse passer vers le ciel de l'acte suivant.
2. **La carte du voyage** : planche d'atlas en SVG (projection conique, équateur, écliptique) qui reste à l'écran pendant que le défilement fait avancer le courrier. Il trace lui-même sa route, les constellations se dessinent à son passage, ses coordonnées sont lues dans la projection et un texte accompagne chacune des trois étapes. Sur petit écran, le cadre suit l'enveloppe au lieu de réduire la carte. Les textes des étapes s'éditent dans `.voyage-log`, dans `index.html`.
3. **La fabrique à souhaits** : astrolabe Three.js en laiton patiné et acier bleui, avec limbe gradué, deux cardans et une aiguille. Les quatre boutons HTML posés sur les médaillons pilotent l'aiguille, les anneaux, l'accent coloré et la suite du récit. L'instrument s'assemble à l'arrivée, puis se démonte et laisse partir ses quatre étoiles vers l'acte IV.
4. **La naissance de 2027** : la poussière des anneaux suit quatre étoiles jusqu'au centre, puis compose les chiffres à partir du masque typographique Instrument Serif. La scène reste à l'écran le temps de cette formation, qui suit le défilement.
5. **La dernière lettre** : enveloppe et cire animées, puis lettre personnalisée avec signature, partage natif quand le navigateur le propose et copie du lien.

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

Ne pas ajouter `scroll-behavior: smooth` sur `html` : ScrollTrigger mesurerait mal ses positions à chaque redimensionnement. Le défilement doux est demandé au clic, dans `js/main.js`.

Les sons sont générés en temps réel avec la Web Audio API ; aucun fichier audio externe n'est requis. Rien ne se joue avant activation volontaire du bouton « Son ».

## Finition V8

- Les timelines d'ouverture sont conservées et détruites lors d'une réinitialisation : aucun ancien tween ne doit reprendre après « Recommencer ».
- Le redémarrage remet immédiatement le scroll, l'astrolabe, la route, la couleur, les particules et les états de la lettre à zéro.
- La lettre finale reste masquée aux technologies d'assistance pendant son animation et n'est annoncée qu'une fois révélée ; le focus est alors déplacé vers elle.
- La destination du premier acte reçoit le focus après l'expédition.
- Les moteurs 3D de l'astrolabe et du millésime suspendent leur boucle hors écran et lorsque l'onglet est masqué. Le ciel de fond suspend également son rendu quand l'onglet est masqué.
- Le ratio de pixels WebGL est plafonné ; le nombre d'étoiles et de particules est réduit sur petits écrans.
- Le mode `prefers-reduced-motion` fige les mouvements décoratifs, conserve la route visible et présente directement les états essentiels.
- L'AudioContext n'est créé qu'après activation du son. Si Web Audio n'est pas disponible, le contrôle est désactivé.
- Les noms personnalisés conservent leur ponctuation et sont affichés comme texte, sans interprétation HTML.
- Un lien d'évitement clavier donne accès au contenu principal.

## Contrôles à effectuer avant diffusion

Contrôles statiques effectués pour cette édition :

- syntaxe Node.js vérifiée pour les cinq modules JavaScript ;
- CSS analysé sans erreur de parsing ;
- 52 identifiants HTML uniques et références littérales JavaScript vérifiées ;
- ressources locales référencées par le HTML présentes ;
- présence et ordre des cinq actes vérifiés.

Le rendu animé n'a pas pu être contrôlé visuellement dans le navigateur de l'environnement de génération. Avant d'envoyer le lien à tes proches, faire un essai sur Chrome/Firefox/Safari desktop et sur un téléphone :

1. ouvrir la page avec `?to=Camille&from=Thomas` ;
2. ouvrir le courrier initial et vérifier le passage vers la carte ;
3. parcourir les trois étapes de la route ;
4. sélectionner successivement les quatre souhaits et vérifier leur propagation jusqu'à 2027 et à la lettre ;
5. ouvrir la dernière lettre, la partager, copier son lien puis recommencer ;
6. refaire le parcours avec le son désactivé et avec `prefers-reduced-motion` activé ;
7. vérifier qu'aucun contenu ne déborde en largeur sur un écran mobile.

## Publication

Le projet est statique : il peut être publié tel quel sur GitHub Pages, Netlify, Vercel ou tout hébergement de fichiers statiques. Utiliser une URL HTTPS pour bénéficier du partage natif et de l'accès au presse-papiers sur les navigateurs qui l'exigent.

### Aperçu du lien dans les messageries

Le titre, la phrase et l'image affichés quand on envoie le lien se trouvent dans les balises `og:` en tête de `index.html` ; l'image est `assets/images/share.jpg` (1200 × 630). Une fois l'adresse du site connue, remplacer la valeur de `og:image` par l'adresse complète :

```html
<meta property="og:image" content="https://monsite.fr/assets/images/share.jpg">
```

Beaucoup de messageries n'affichent pas l'image sans cela. Ne pas ajouter `og:url` ni de lien canonique : ils désigneraient la page sans les noms du destinataire et de l'expéditeur.
