<h1 align="center">
  <br>
  Poste Céleste 2027
  <br>
</h1>

<p align="center">
  <a href="https://saythanks.io/to/GizMoDevOne" target="_blank">
    <img src="https://img.shields.io/badge/SayThanks.io-%E2%98%BC-1EAEDB.svg">
  </a>
  <a href="https://www.paypal.me/GizMoDevOne" target="_blank">
    <img src="https://img.shields.io/badge/$-donate-ff69b4.svg?maxAge=2592000&amp;style=flat">
  </a>
</p>

<p align="center">
An interactive New Year greeting told in five acts: a sealed letter crosses the night sky, stops at a brass astrolabe to collect a wish, turns into the year 2027, then gives itself back to the stars. Built with plain HTML, CSS and JavaScript, Three.js and GSAP, with no build step. Every letter carries the names you put in its link.
</p>

![Four scenes of Poste Céleste 2027: the opened letter, the astrolabe, the year 2027 and the name written in stars](assets/images/new-year-2027-screen.jpg)

**Table of Content**

- [Features ✨](#features-)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
- [Usage](#usage)
  - [Send a letter to someone](#send-a-letter-to-someone)
  - [The five acts](#the-five-acts)
  - [Mouse, touch \& keyboard](#mouse-touch--keyboard)
  - [Sound](#sound)
  - [Change the texts and the wishes](#change-the-texts-and-the-wishes)
- [Project Structure](#project-structure)
- [Implementation Details](#implementation-details)
- [Deployment](#deployment)
- [Contributing](#contributing)
  - [Bug Reports and Feature Requests](#bug-reports-and-feature-requests)
  - [Code Style](#code-style)
- [Author](#author)
- [🚀 About Me](#-about-me)
- [Acknowledgements](#acknowledgements)
- [Buy me a coffee](#buy-me-a-coffee)
- [Show your support](#show-your-support)
- [License](#license)

## Features ✨

* **Personal letters:** the names of the recipient and the sender come from the link, accents, hyphens and spaces included. They appear on the envelopes, in the letter, and in the sky at the very end.
* **A paper envelope you open:** built in CSS 3D, it leans under the pointer and changes light. The wax seal cracks, the letter slides out of its pocket, and the star printed on it opens to let you through to the sky behind.
* **A star atlas that draws itself:** an SVG chart with a conic projection stays on screen while the scroll moves the courier along. It traces its own route, the constellations appear as it passes, and its coordinates are read from the projection.
* **A brass astrolabe in 3D:** pick one of four wishes (joy, love, serenity, adventure) and the needle swings to it. The two inner rings turn under the mouse or the finger. The instrument then comes apart and lets its four stars go.
* **2027 written in dust:** thousands of grains follow the four stars, meet, and settle on the digits in the colour of the chosen wish. Stir them with the pointer: every grain finds its way back at its own pace.
* **A way out worthy of the journey:** once read, the last letter is folded in three, sealed, and becomes a comet. After a silence it bursts, and its stars write *Bonne année* and the name of the reader as a glinting constellation.
* **A night sky that never repeats:** a Milky Way painted once at start-up, two fields of stars, and a shooting star every now and then.
* **Generated sound:** wind, chords, chimes, cracking wax, folding paper, a burst and a great bell, all synthesized in real time. Each act has its own mood, and nothing plays before you ask for it.
* **Postal tracking:** the status at the top of the page follows the letter from *Service en orbite* to *Arrivé à destination* (hidden on phones, where there is no room for it).
* **Sharing:** native share sheet where the browser offers one, a copy button everywhere else, and a preview card for messaging apps (its image needs [your own address](#deployment)).
* **Discreet visit counter:** a single number in the footer, no cookie, nothing stored about the visitor. Optional, and the only part that needs PHP.
* **Accessible by design:** the whole journey works with the keyboard, the focus follows the story, a pause button stops everything that moves by itself, and `prefers-reduced-motion` goes straight to the still images.
* **Nothing breaks the story:** without WebGL, an engraved astrolabe and typographic titles take over; without GSAP, the journey stays complete with fewer animations; without any script, the letter can simply be read.
* **Responsive layout:** fewer stars and grains, a capped resolution and a chart that follows the envelope on small screens.

The interface itself is in French.

## Tech Stack

<img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white"><img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white"><img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black"><img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white"><img src="https://img.shields.io/badge/GSAP-88CE02?style=for-the-badge&logo=greensock&logoColor=white"><img src="https://img.shields.io/badge/Web%20Audio%20API-8A2BE2?style=for-the-badge">

Vanilla JavaScript modules, no framework, no bundler, no build step. The only libraries are Three.js `0.170.0` for the 3D scenes, and GSAP `3.12.5` with ScrollTrigger for the choreography. They are vendored in `js/vendor/`, and the two typefaces (Instrument Serif and DM Mono) are self-hosted in `assets/fonts/`: nothing is fetched from a third party at any point.

## Getting Started

### Prerequisites

- A modern browser with WebGL and Web Audio API support. The journey has been tested in Chrome, on a computer and on a simulated phone; Firefox, Safari and real phones are still to be checked.
- **A local web server.** The page uses JavaScript modules, which browsers refuse to load from `file://`: double-clicking `index.html` is not enough.
- PHP, only if you want the visit counter.

### Installation

1. **Clone the repository:**

    ```bash
    git clone https://github.com/GizMoDevOne/new-year-2027.git
    cd new-year-2027
    ```

2. **Serve the folder**, no install required:

    ```bash
    # If you have Python installed:
    python -m http.server 8000

    # Or with PHP, which also runs the visit counter:
    php -S localhost:8000
    ```

3. **Open** `http://localhost:8000` in your browser.

## Usage

### Send a letter to someone

Add the two names to the address of the page:

```text
http://localhost:8000/?to=Camille&from=Thomas
```

| You want              | Write                          | The sky shows                 |
| --------------------- | ------------------------------ | ----------------------------- |
| A simple name         | `?to=Camille&from=Thomas`      | Bonne année Camille           |
| An accent             | `?to=Élodie&from=François`     | Bonne année Élodie            |
| A hyphenated name     | `?to=Jean-François`            | Bonne année Jean-François     |
| Two words             | `?to=Marie+Hélène`             | Bonne année Marie Hélène      |
| Two people            | `?to=Paul+et+Léa`              | Bonne année Paul et Léa       |
| No name in particular | nothing at all                 | Bonne année                   |

* **Spaces:** write `+` instead. Many messaging apps cut a link at the first space.
* **The `&` sign** separates the two names in a link: write `et`, or `%26` if you really want the sign.
* **To be safe,** open your link once, go to the last letter and use *Copier le lien*: the copied address is encoded in full, so that accents survive any app.
* **Long names** stay on one line in the sky, in smaller letters. Only the longest ones wrap, on a phone.
* Names are cut at 60 characters and always displayed as plain text, never as HTML.

### The five acts

| Act | Title                    | What happens                                                                     |
| --- | ------------------------ | -------------------------------------------------------------------------------- |
| 1   | The celestial desk       | Open the envelope with the button, or by clicking on the paper itself            |
| 2   | The chart of the journey | Scroll to move the letter through three constellations                           |
| 3   | The wish factory         | Choose a star on the astrolabe: it colours everything that follows               |
| 4   | The birth of 2027        | The dust gathers, writes the year, then plays with your pointer                  |
| 5   | The last letter          | Open it, read it, then *Confier ma lettre aux étoiles*. Share it or start again |

| Wish                   | Azimuth | Colour             |
| ---------------------- | ------- | ------------------ |
| Joy (*Joie*)           | 0°      | Saffron `#ffbf3f`  |
| Love (*Amour*)         | 90°     | Carmine `#ff5266`  |
| Serenity (*Sérénité*)  | 180°    | Azure `#4fb4ff`    |
| Adventure (*Aventure*) | 270°    | Verdigris `#52d99a` |

### Mouse, touch & keyboard

| Action                         | Effect                                                              |
| ------------------------------ | ------------------------------------------------------------------- |
| Scroll                         | Moves the story forward or back, at any time                        |
| Buttons between the acts       | Glide to the next act; any gesture takes over at once               |
| Move over the envelope         | The paper leans and catches the light (mouse only)                  |
| Drag an inner ring             | Turns it; a vertical swipe still scrolls the page                   |
| Move over 2027                 | Stirs the dust; on a phone, slide a finger sideways                 |
| **PAUSE** at the top           | Stops all that moves by itself; scrolling still tells the story     |
| `Tab`, `Enter`, `Space`        | The whole journey, with a visible focus and a link to skip the menu |

### Sound

Click **SON OFF** at the top of the page to switch it on. The sounds are worth it when the letter leaves for the stars. The experience is complete without them.

### Change the texts and the wishes

* **The letter:** edit the paragraphs of `#final-letter` in `index.html`.
* **The steps of the journey:** edit `.voyage-log` in `index.html`.
* **The status at the top:** edit the `data-status` of each section in `index.html`.
* **The four wishes** (title, azimuth, colour, description, closing line): edit `WISHES` at the top of `js/main.js`. The astrolabe, the stars, the dust and the final name all read from it.
* **The pace between the acts:** `GLIDES` in `js/main.js`.
* **The mood of each act:** `MOODS` at the top of `js/audio.js` (wind, pitch, chimes, chords).
* **The dust of 2027:** the `STIR_*` constants at the top of `js/year-reveal.js`.

## Project Structure

```
new-year-2027/
├── index.html                    entry point: texts, SVG chart
├── .htaccess                     HTTPS and security headers for Apache (optional)
├── views.php                     visit counter (optional)
├── css/
│   └── style.css                 all styles, paper and wax included
├── js/
│   ├── boot.js                   brings back a plain letter when the rest cannot start
│   ├── main.js                   names, wishes, interactions, GSAP choreography
│   ├── scene.js                  the persistent sky: Milky Way, stars, camera
│   ├── astrolabe.js              the 3D instrument of act 3
│   ├── year-reveal.js            the dust of act 4
│   ├── farewell.js               the last letter: folded, sealed, sent
│   ├── constellation.js          the comet, the burst and the name in stars
│   ├── audio.js                  every sound, synthesized with Web Audio
│   └── vendor/                   Three.js, GSAP and ScrollTrigger, version in the name
└── assets/
    ├── fonts/                    Instrument Serif and DM Mono, with their licenses
    └── images/                   icons, link preview, README screenshot
```

## Implementation Details

* **One state:** the names and the chosen wish live in a single object, `appState`, in `js/main.js`. Only `readLink()` and `chooseWish()` write to it, and the restart puts everything else back to a first visit.
* **GSAP is the conductor:** the Three.js modules expose progress values and methods (`setDispatch`, `setProgress`, `flight`, `clock`) and never animate on their own what the story controls.
* **The sky is painted once,** at start-up, in a texture, then crossed by a moving camera. Keep it clear: no translucent layer over the acts, no light grain over the page.
* **Crossing the star:** the sky canvas passes in front of the page, cut to the shape of the star printed on the letter, while a dimmed picture of it stays behind the paper.
* **The digits and the name** come from the typeface itself: the text is drawn on a hidden canvas, read pixel by pixel, then turned into grains, stars and lines.
* **Rendering stops** when a 3D scene leaves the screen, and everything stops when the tab is hidden, sound included. With the animations paused or reduced, the sky and the year are only drawn again when something in them changes.
* **No `scroll-behavior: smooth` on `html`:** ScrollTrigger would measure wrong positions at every resize. Smooth scrolling is asked for on click.
* **The first screen** waits for a steady frame rate before its entrance. If the scripts are late, the stylesheet shows everything by itself after 2 seconds.
* **`modulepreload`:** every module is announced in the head of `index.html`, at the exact address used by the imports. Three.js is imported by its file name in four modules: change them and that list together when you change its version.
* **`?v=2`:** browsers and hosts may keep a script or a stylesheet for days. When you publish a change, replace `?v=2` by the next number everywhere in `index.html` and `js/`, so that nobody mixes old and new files.
* **No inline script nor style** in `index.html`: the security policy of `.htaccess` would refuse them.
* **Plain signs:** each ✳, ↗ or ↘ in `index.html` is followed by `&#xFE0E;`. Without it, a phone may draw a colour emoji instead.

## Deployment

Upload `index.html`, `views.php`, `.htaccess` and the `assets/`, `css/` and `js/` folders to any host, preferably over HTTPS, which native sharing and the clipboard require. Leave the `.git` folder out.

* **Static hosts** (GitHub Pages, Netlify, Vercel): everything works except the counter, which stays hidden without PHP.
* **Visit counter:** `views.php` creates `views.txt` on the first visit, so the folder must be writable. Never upload your local `views.txt`: it would replace the real total.
* **`.htaccess`:** on Apache, it sends visitors to HTTPS and adds the security headers. Your site needs a valid certificate first. If your host answers with an error or with endless redirections, remove the file: the page works without it.
* **Link preview:** the `og:` tags in the head of `index.html` hold the title, the sentence and the image shown by messaging apps. The image needs the full address of your site, so its tags are switched off by default. To show it, open `index.html`, replace `https://example.com/2027/` with your own address in `og:image`, and take the block out of its comment:

    ```html
    <meta property="og:image" content="https://your-site.com/your-folder/assets/images/share.jpg">
    ```

    Without this step, the preview shows the title and the sentence only.

## Contributing

We welcome contributions to improve Poste Céleste! Here's how you can help:

1. Fork the repository.
2. Create a new branch (`git checkout -b feature-branch`).
3. Commit your changes (`git commit -m 'Add new feature'`).
4. Push to the branch (`git push origin feature-branch`).
5. Open a pull request.

### Bug Reports and Feature Requests

If you encounter any issues or have ideas for new features, please create an issue on the [GitHub Issues](https://github.com/GizMoDevOne/new-year-2027/issues) page.

### Code Style

Please follow the existing code style and conventions. Ensure your code is clean and well-documented.

## Author

- [@GizMoDevOne](https://github.com/GizMoDevOne)

## 🚀 About Me
I'm a simple web developer, passionate about music and technology. I love creating innovative and user-friendly applications that make a positive impact on people's lives.

## Acknowledgements

- [Three.js](https://threejs.org) and [GSAP](https://gsap.com), which carry the letter from one act to the next.
- [Instrument Serif](https://github.com/Instrument/instrument-serif) and [DM Mono](https://github.com/googlefonts/dm-mono), the two voices of the page.
- Inspired by old star atlases, traditional mail and the cinema.

## Buy me a coffee

Whether you use this project, have learned something from it, or just like it, please consider supporting it by buying me a coffee, so I can dedicate more time on open-source projects like this :)

<a href="https://www.buymeacoffee.com/GizMoDevOne" target="_blank"><img src="https://www.buymeacoffee.com/assets/img/custom_images/orange_img.png" alt="Buy Me A Coffee" style="height: auto !important;width: auto !important;"></a>

## Show your support

Please ⭐️ this repository if this project helped you!

## License

This project is licensed under the terms of the **MIT** license.
You can check out the full license [here](https://github.com/GizMoDevOne/new-year-2027/blob/main/LICENSE)
<a href="https://github.com/GizMoDevOne/new-year-2027/blob/main/LICENSE" target="_blank">
    <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg" />
</a>

The libraries and typefaces included in this repository keep their own licenses:

- Three.js: [MIT](https://github.com/mrdoob/three.js/blob/r170/LICENSE)
- GSAP and ScrollTrigger: [GreenSock standard license](https://gsap.com/standard-license)
- Instrument Serif and DM Mono: SIL Open Font License 1.1, copies in `assets/fonts/`

---

Happy New Year!
