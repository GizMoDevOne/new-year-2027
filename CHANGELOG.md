# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.4] - 2026-12-29

### Fixed
- The four wishes had slid out of their medallions on the astrolabe since 0.1.3: the spaces of the reformatted page were drawn with their names.

## [0.1.3] - 2026-12-29

### Fixed
- The pause icon was not centred between the two rules around it.

## [0.1.2] - 2026-12-29

### Changed
- The pause button is a single icon at every size, with its name in a tooltip.
- The sound icon dances more clearly while the sound is on, and stays different from OFF when the animations are paused or reduced.
- The footer is signed by its author instead of repeating the year.

## [0.1.1] - 2026-12-28

### Added
- A pause button at the top of the page, for everything that moves by itself: the sky, the envelope, the astrolabe, the year and the small lamps. Scrolling and opening the letters still play.
- A plain letter that can be read when the scripts cannot run or are lost on the way.
- An optional `.htaccess` for Apache: HTTPS, a content security policy, and no other site told about the names in the address.
- An announcement for screen readers while the letters open.

### Changed
- Three.js is imported by its path instead of an import map, which Safari only understands since 16.4.
- The sound stops when the tab is hidden, and comes back with it.
- With the animations paused or reduced, the sky and the year are no longer drawn sixty times a second for a still image.
- Scripts and stylesheet carry a version number in their address, so that a browser never mixes old and new files.
- Every module is preloaded, and the grain of the paper covers the screen instead of four times its surface.

### Fixed
- The keyboard focus was lost while a letter opened or left.
- The sound button had a hidden name different from the one on screen.
- The astrolabe stayed dark after the browser had taken the graphics card back.
- The end of the first title disappeared on a small phone with a wider text spacing.
- The red stamp of the last letter was too pale for its size.
- A very long name was cut differently in the folded letter, which made it jump.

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
