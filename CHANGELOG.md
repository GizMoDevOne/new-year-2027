# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-28

### Added
- First version: an interactive New Year greeting told in five acts, from a sealed envelope to a name written in the stars.
- Personal letters: the names of the recipient and the sender are read from the link (`?to=` and `?from=`), accents, hyphens and spaces included, and displayed as plain text only.
- Act 1, the celestial desk: a CSS 3D envelope that leans under the pointer, a wax seal that cracks, and a printed star that opens onto the sky behind while a dimmed sky stays around the paper.
- Act 2, the chart of the journey: an SVG star atlas that stays on screen while the scroll moves the letter along its route, through three constellations.
- Act 3, the wish factory: a brass astrolabe in 3D with four wishes. The needle swings to the chosen one, the two inner rings turn under the mouse or the finger, and the instrument comes apart to let its stars go.
- Act 4, the birth of 2027: thousands of grains gather, write the year in the colour of the wish, then follow the pointer.
- Act 5, the last letter: opened, read, then folded, sealed and sent as a comet that bursts and writes *Bonne année* and the name of the reader. The bright stars glint in turn, and long names stay on one line.
- A night sky shared by every act: a Milky Way painted once at start-up, two fields of stars, and a shooting star every now and then.
- Sound synthesized in real time with the Web Audio API, with a mood for each act. Nothing plays before the visitor asks for it.
- A status at the top of the page that follows the letter from *Service en orbite* to *Arrivé à destination*.
- Native sharing, a copy button, a preview card for messaging apps, and a restart that brings back a first visit.
- An optional visit counter in PHP: one number, no cookie, nothing stored about the visitor.
- Keyboard navigation from start to finish, support for `prefers-reduced-motion`, and a complete journey without WebGL or without GSAP.
- Three.js, GSAP and the two typefaces served from the project itself: nothing is fetched from a third party.
- `README.md`, `CHANGELOG.md` and the MIT license.
