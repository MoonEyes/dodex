# Storyboard & Prompts Higgsfield AI — Trailer Officiel DODEX v2.13 (35–45 sec · 1080p)

Remplace `docs/media/dodex-trailer.mp4` par le montage final — le lecteur vidéo de `docs/index.html` le chargera automatiquement avec la miniature `v213-hub.png`.

---

## Direction Artistique
- **Palette** : *Éclipse Dorée* (`#000000` noir OLED pur, `#ECC46A` or 24K brossé, `#A855F7` améthyste royale, `#FFF4D4` champagne).
- **Rythme** : intro lente mystique (0–6s) → impact musical + démo rapide 4 plans UI (6–32s) → climax Oracle IA & HUD en jeu (32–38s) → packshot final logo DODEX (38–42s).
- **Modèles conseillés dans Higgsfield** : **Cinema Studio / Kling / Seedance (Image-to-Video)** en utilisant directement les images haute résolution déjà présentes dans `public/media/cinematics/` et `docs/screenshots/`.

---

## Plan par Plan (6 séquences prêtes à générer)

### Plan 1 — Intro Cinématique « L'Éveil du Dofus » (0:00 → 0:06)
- **Image de départ (Image-to-Video)** : `public/media/cinematics/splash-dofus.jpg`
- **Caméra Higgsfield** : Slow Push-In + léger Dutch Tilt (35mm anamorphic)
- **Prompt Higgsfield** :
  > Cinematic dark-fantasy 35mm macro push-in on the faceted obsidian crystal dragon egg floating in pure pitch-black #000000 void. Molten 24k gold cracks ignite progressively from the bottom to the crown as a deep royal amethyst core pulses alive, fine golden embers and volumetric rim light rays erupting softly into the darkness. Ultra-sharp luxury game trailer intro, zero text.
- **Texte à l'écran (montage)** : `DOFUS 3 UNITY · UN NOUVEAU COMPAGNON`

### Plan 2 — Accueil & Portail WebGL 3D (0:06 → 0:13)
- **Image de départ** : `docs/screenshots/v213-hub.png`
- **Caméra Higgsfield** : Smooth 3D Orbit Drift (subtil, 5–8°)
- **Prompt Higgsfield** :
  > Sleek AAA game launcher showcase motion: slow cinematic 3D camera glide across the dark obsidian desktop dashboard, the glowing golden-violet vortex portal behind the 3D hero character swirls smoothly with subtle rising gold sparks, ultra-crisp UI readability, no distortion, luxury software reveal commercial.
- **Texte à l'écran** : `PORTAIL 3D WEBGL · 11 THÈMES CINÉMA OLED`

### Plan 3 — HUD Compact 6 Onglets & Auto-Travel ~0,3s (0:13 → 0:21)
- **Image de départ** : `docs/screenshots/v213-hud.png` *(ou capture d'écran directe du HUD par-dessus Dofus)*
- **Caméra Higgsfield** : Crisp Zoom-In sur `[2,1]` puis glissement vers `VALIDER L'ÉTAPE`
- **Prompt Higgsfield** :
  > Clean futuristic game overlay showcase: gentle cinematic parallax focus glide from the glowing golden coordinate chip down to the illuminated cosmic validate button emitting soft golden diamond sparks on click, crisp dark obsidian UI, high-tech RPG HUD trailer shot.
- **Texte à l'écran** : `HUD SÉPARÉ XS / S / M · APERÇU « À SUIVRE » · AUTO-TRAVEL 1-CLIC`

### Plan 4 — Vitrine des 14 Dofus & Auras Élémentaires (0:21 → 0:28)
- **Image de départ** : `docs/screenshots/v213-progress.png`
- **Caméra Higgsfield** : Tracking Pan droite → gauche sur la grille des 14 Dofus
- **Prompt Higgsfield** :
  > Luxury dark-fantasy trophy vault showcase: slow tracking shot gliding over glowing primordial dragon eggs inside obsidian glass cards, emerald green, crimson fire, cyan lightning and molten gold elemental halos gently pulsing around each egg, subtle 3D parallax depth, crisp UI clarity.
- **Texte à l'écran** : `14 DOFUS · 1 998 QUÊTES VÉRIFIÉES · 147 DONJONS`

### Plan 5 — Oracle IA & Planétarium Éclipse (0:28 → 0:35)
- **Image de départ** : `public/media/cinematics/banner-oracle.jpg` puis coupe sur `docs/screenshots/v213-oracle.png`
- **Caméra Higgsfield** : Orbital Arc lent autour de l'éclipse solaire
- **Prompt Higgsfield** :
  > Ethereal dark-fantasy celestial orrery rotating slowly in pure pitch-black space: concentric 24k gold astrolabe rings spinning smoothly around a glowing black solar eclipse sphere surrounded by soft royal amethyst nebula waves and drifting starlight dust, cinematic lighting, zero text.
- **Texte à l'écran** : `ORACLE IA CONNECTÉ · PRESSE-PAPIER INTELLIGENT`

### Plan 6 — Outro / Packshot Téléchargement (0:35 → 0:42)
- **Image de départ** : `public/media/cinematics/hero-eclipse.jpg`
- **Caméra Higgsfield** : Slow Pull-Back majestueux à travers l'arche d'éclipse dorée
- **Prompt Higgsfield** :
  > Majestic slow pull-back through an ancient obsidian astral archway etched with glowing 24k gold eclipse runes, soft violet mist flowing across dark stone floor, warm golden embers drifting upward, leaving clean pure-black left space for end-card logo and download CTA.
- **Texte à l'écran** : `DODEX v2.13 · GRATUIT & OPEN-SOURCE · WINDOWS 10/11`

---

## Export recommandé pour le web (`docs/media/dodex-trailer.mp4`)
- Résolution : **1920×1080 (16:9)**, **30 fps**, H.264 MP4 (`faststart`), poids cible **6 à 12 Mo** pour un démarrage instantané sur GitHub Pages.
