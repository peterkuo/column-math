# Column Math Pad

Live site: https://peterkuo.github.io/column-math/

An offline, Muji-style graph-paper arithmetic pad for elementary school students, parents, and teachers. It aligns ones, tens, hundreds, and thousands in calm mineral-ink columns to fix place-value drift and make continuous borrowing clear.

## Key features

- **Subtraction borrowing (one-tap slash)**: Tap any top digit to slash it and mark a smaller borrow value above. Repeatedly tapping zeros cycles `10 → 9`, designed for classic multi-zero problems like `1000 − 237`.
- **Addition carrying**: Tap carry boxes above each column to track carries right to left.
- **Staggered multiplication**: Partial product rows are color-coded and shifted by place value with faded placeholder zeros (`×6`, `×50`, `×200`).
- **Step-by-step long division**: Illuminated **Divide · Multiply · Subtract · Compare · Drop** lamps guide each cycle alongside bring-down arrows and remainders.
- **Base-10 block visualizer**: Optional collapsible drawer breaks down `1 Th → 10 H → 10 T → 10 O` for borrowing, regroups `10 → 1` for carrying, and renders place-value splits for multiplication and division.
- **Shareable URL hash problems**: Share exact custom problems via links like `#op=sub&a=1000&b=237` (or add `&blocks=1`).
- **18 languages & offline-first**: Automatic browser language detection (English fallback), full RTL support for Arabic, crisp optional WebAudio pencil ticks and chimes, and zero external runtime dependencies.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/column-math/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, custom math problems, user inputs, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it. If you have work in progress, reopen the app after finishing. Both modes can use their last complete copy offline. Clearing site data can remove cached versions.

With the page focused, use `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a standalone single-file copy (`column-math.html`). The saved file never updates itself even online; download a fresh copy after updating the site.

For **iPhone / iPad**, open the site in Safari, tap **Share → Add to Home Screen → Add**. For **Android**, open the site in Chrome, tap **⋮ → Install** or **Add to Home screen**, and launch once online to cache it.

## Version history

Open **?** and expand **Version history** while online to open or download older releases in isolated storage.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/). Check `tools/directory-names.json` before publishing via `node tools/publish.mjs` on clean `main`.

## Public directory

Listed on [TaiOne Web Apps](https://peterkuo.github.io/webApps/).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
