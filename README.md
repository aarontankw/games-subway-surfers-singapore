# Siam Ah!

*Singlish for "move, quick!"*

A three-lane endless runner in comic-book 3D, set on Singapore-inspired streets. You have the last curry puff, and three hungry otters want it. It installs as an app and plays offline.

## Controls

| Move | Touch | Keyboard |
| --- | --- | --- |
| Change lane | Swipe left or right | Left or right arrow, A or D |
| Jump | Swipe up | Up arrow, W or Space |
| Slide (or drop fast in mid-air) | Swipe down | Down arrow or S |
| Pause | Pause button | P or Esc |

## Run it locally

Needs Node 20 or later. There are no packages to install.

```
npm start
```

Then open http://localhost:3000. Set `PORT` to use another port.

## Deploy to Vercel

1. In Vercel, choose **Add New > Project** and import this repository.
2. Leave every setting as it is. `vercel.json` already sets the build command (`npm run build`) and the output folder (`dist`).
3. Deploy. Later pushes to `main` deploy by themselves.

The game must sit at the root of its domain, because the app paths start with `/`.

## How it is put together

| File | What it does |
| --- | --- |
| `public/index.html` | Page, menus and styles |
| `public/world.js` | Comic shader, all 3D models, sky and neighbourhoods |
| `public/game.js` | Running, course generation, power-ups, input and screens |
| `public/sound.js` | Synthesised music and effects |
| `public/pwa.js` | Install button, iPhone steps and update button |
| `public/sw.js` | Offline support (template, completed by the build) |
| `scripts/build.mjs` | Copies `public/` to `dist/` and stamps `sw.js` with a new version whenever a file changes |
| `scripts/icons.py` | Draws the app icon and renders every size |

Easy things to change in `public/game.js`: `speedAt` sets how quickly it speeds up, and `POWER` sets how long each power-up lasts and what it costs.

Best score, kueh and settings are saved in the player's browser only. Nothing is sent anywhere.

## Singapore flag

The app icon shows the Singapore flag in its true form: 3:2, red over white, with nothing on top of it. Its use is governed by the National Symbols Act 2022. Commercial use generally needs permission, so check the current [guidelines](https://www.nhb.gov.sg/what-we-do/our-work/community-engagement/education/resources/national-symbols/national-flag) before selling the game, running adverts in it or using the icon in marketing.

## Credits

- [three.js](https://threejs.org) 0.160.0, MIT licence
- Dela Gothic One and Baloo 2, SIL Open Font Licence
- Flag geometry based on [country-flag-icons](https://gitlab.com/catamphetamine/country-flag-icons), MIT licence

Licence texts for the library and fonts sit beside their files. The game's code, art, text and music are AI-generated.

Siam Ah! is an independent game. It is not affiliated with or endorsed by any other runner game or its publisher.
