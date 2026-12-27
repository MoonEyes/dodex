<div align="center">

<img src="assets/dodex-icon.png" alt="DODEX Logo" width="116" />

# DODEX — Compagnon & Overlay Dofus 3 Unity

**Le compagnon desktop tout-en-un nouvelle génération pour Dofus 3 Unity.**  
Auto-Travel 1-clic en ~0.3s · Modèles WebGL Dofus 3 Unity en direct · 14 Guides Dofus · 147 Donjons · 1 899 Cosmétiques · Poutch DPS · Chasse au Trésor · Éternelle Moisson.

[![Release](https://img.shields.io/badge/Release-v2.13.0-A855F7?style=for-the-badge&logo=github)](https://github.com/haylowof-pixel/dodex/releases/latest)
[![Site Officiel](https://img.shields.io/badge/Site%20Vitrine-GitHub%20Pages-EC4899?style=for-the-badge&logo=vercel)](https://haylowof-pixel.github.io/dodex/)
[![Dofus 3 Unity](https://img.shields.io/badge/Dofus%203-Unity%20Ready-10B981?style=for-the-badge)](https://github.com/haylowof-pixel/dodex)
[![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-18181B?style=for-the-badge&logo=windows)](https://github.com/haylowof-pixel/dodex/releases/latest)
[![License](https://img.shields.io/badge/Licence-MIT-EC4899?style=for-the-badge)](LICENSE)

<br />

### [**Télécharger DODEX v2.13.0 (Installeur Windows `.exe`)**](https://github.com/haylowof-pixel/dodex/releases/latest) · [**Site Vitrine**](https://haylowof-pixel.github.io/dodex/)

*Installation autonome en 1 clic — inclut les 20 modèles WebGL Dofus 3 Unity, les 1 899 cosmétiques hors-ligne et les **mises à jour adaptées au moteur installé**.*

<br />

<img src="docs/screenshots/05-atelier-stuffs.png" alt="DODEX Atelier Équipements Dofus 3 Unity" width="100%" />

</div>

---

## Sommaire

- [Pourquoi DODEX ?](#pourquoi-dodex-)
- [Installation rapide (Joueurs)](#installation-rapide-joueurs)
- [Tour complet des fonctionnalités](#tour-complet-des-fonctionnalités)
  - [1. Mode Overlay HUD Compact en jeu (par-dessus Dofus 3 Unity)](#1-mode-overlay-hud-compact-en-jeu-par-dessus-dofus-3-unity)
  - [2. Créateur de personnage Unity & Profils séparés](#2-créateur-de-personnage-unity--profils-séparés)
  - [3. Hub Monocompte, Almanax 7 jours & Auto-Travel 1-clic](#3-hub-monocompte-almanax-7-jours--auto-travel-1-clic)
  - [4. Guides Dofus, Parcours 1→200 & 1 998 Quêtes Live](#4-guides-dofus-parcours-1200--1-998-quêtes-live)
  - [5. Encyclopédie des 147 Donjons, Stratégies & Quêtes liées](#5-encyclopédie-des-147-donjons-stratégies--quêtes-liées)
  - [6. Atelier Équipements, Modèles Unity Live & Carte PNG](#6-atelier-équipements-modèles-unity-live--carte-png)
  - [7. Showroom Cosmétique Dofus 3 Unity (1 899 cosmétiques)](#7-showroom-cosmétique-dofus-3-unity-1-899-cosmétiques)
  - [8. Simulateur Poutch DPS avec les vrais sorts Dofus 3](#8-simulateur-poutch-dps-avec-les-vrais-sorts-dofus-3)
  - [9. Comparateur visuel de builds & Catalogue communautaire](#9-comparateur-visuel-de-builds--catalogue-communautaire)
  - [10. Assistant Chasse au Trésor & Phorreurs](#10-assistant-chasse-au-trésor--phorreurs)
  - [11. Éternelle Moisson — Suivi des 286 Archimonstres](#11-éternelle-moisson--suivi-des-286-archimonstres)
  - [12. Avis de Recherche, Brisage & Panier HDV Global](#12-avis-de-recherche-brisage--panier-hdv-global)
  - [13. Assistant Songes Infinis (PvM 200)](#13-assistant-songes-infinis-pvm-200)
  - [14. Assistant Forgemagie & Calculateur de Puits (Reliquat)](#14-assistant-forgemagie--calculateur-de-puits-reliquat)
- [Raccourcis Clavier & Mode Overlay](#raccourcis-clavier--mode-overlay)
- [Développement & Build](#développement--build)
- [Avertissement légal](#avertissement-légal)

---

## Pourquoi DODEX ?

Fini les 15 onglets ouverts dans le navigateur entre DofusDB, DofusBook, DPLN, le solver de chasse au trésor et les copiés-collés `/travel` à la main. **DODEX** réunit tout dans une interface **OLED ultra-fluide** pensée pour tourner en overlay directement au-dessus de Dofus 3 Unity :

| Fonctionnalité | Ce que DODEX fait pour toi |
| :--- | :--- |
| **Auto-Travel 1-clic (`~0.3s`)** | Clique n'importe quelle coordonnée `[x, y]` dans un guide, un donjon, l'Almanax ou une chasse → DODEX envoie `/travel x y` directement dans ta fenêtre Dofus Unity. |
| **Vrais modèles WebGL Dofus 3 Unity** | Les **20 classes officielles** (Forgelance et Bellaphone 3.8 incluses) animées en temps réel, pivotables à 360°, avec tes vraies couleurs et tes cosmétiques. |
| **Synchronisation DofusDB & Dofusdu Live** | 1 998 quêtes, 147 donjons, jets d'items, sorts officiels, indices de chasse, 286 Archimonstres et Almanax 7 jours à jour en direct. |
| **Pensé pour le Monocompte & le confort** | Anticipation HDV Almanax sur 7 jours, quêtes liées à chaque donjon avant d'entrer, mode **HUD Overlay** transparent, **Split-View** (`Alt+S`) et recherche globale (`Ctrl+K`). |
| **Direction Artistique OLED** | 6 thèmes sombres OLED, ambiance lumineuse adaptative par classe/Dofus, 0 surcharge visuelle et progression 100 % séparée par personnage. |
| **Mises à jour intelligentes** | DODEX propose le patch avec les portraits et les aperçus si le moteur est compatible, ou l’installeur Windows complet dans les autres cas. |
| **Sync Cloud Supabase (optionnel)** | Synchronise tes profils, quêtes, 286 Archimonstres, Avis de Recherche et Panier HDV entre plusieurs PC avec chiffrement SHA-256 local. |

---

## Installation rapide (Joueurs)

1. Rends-toi sur la [**page Releases**](https://github.com/haylowof-pixel/dodex/releases/latest) et télécharge **`DODEX-Setup-2.13.0.exe`**.
2. Lance l'installeur Windows (choisis ton dossier d'installation, raccourci Bureau & Menu Démarrer créés automatiquement).
3. Au premier lancement, configure ton personnage (pseudo, classe Unity, serveur, niveau, couleurs & premier objectif) et profite directement de l'overlay en jeu — **toutes les futures mises à jour se téléchargeront automatiquement depuis l'application !**

> **Note Windows SmartScreen :** L'installeur étant un projet communautaire indépendant non signé par certificat payant, Windows SmartScreen peut afficher un écran bleu au premier lancement. Clique sur **« Informations complémentaires » → « Exécuter quand même »**.

---

## Tour complet des fonctionnalités

### 1. Mode Overlay HUD Compact en jeu (par-dessus Dofus 3 Unity)
Passe en **Mode HUD Compact** (`Alt+H` ou bouton *HUD In-Game*) pour superposer DODEX directement sur ton écran de jeu Dofus 3 Unity sans jamais faire de Alt+Tab :
- **Opacité réglable en direct** via le slider OLED, **toujours au premier plan** et mode **clic traversant (`Alt+L`)**.
- **6 onglets rapides intégrés** : `Guides` (avec mode **Enchaînement Auto-Travel `⚡ Auto-Next`**), `Quêtes`, `Chasse`, `Boss`, `HDV` (Panier Ressources), `Stuff` et `Zaaps`, plus **Chrono Session Farm (`Kamas/h` & `Combats/h`)** dépliable dans le footer.
- S'intègre naturellement au-dessus de la minimap sans gêner la lecture de la carte ni le gameplay.

<p align="center">
  <img src="docs/screenshots/11-hud-ingame-guide.png" alt="DODEX HUD Compact Guides superposé en jeu sur Dofus 3 Unity" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/12-hud-ingame-hunt.png" alt="DODEX HUD Compact Chasse au Trésor superposé en jeu sur Dofus 3 Unity" width="100%" />
</p>

---

### 2. Créateur de personnage Unity & Profils séparés
Dès l'installation, un assistant dédié te permet de créer ton personnage avec son **vrai modèle WebGL Dofus 3 Unity en direct** (20 classes, Homme/Femme, 8 visages, 5 canaux de couleurs), détection automatique de ta fenêtre Dofus ouverte, serveur pionnier (`Dakal`, `Draconiros`, `Kourial`, `Mikhal`…), niveau et premier objectif Dofus. Chaque personnage dispose de sa propre progression sauvegardée séparément.

<p align="center">
  <img src="docs/screenshots/01-onboarding.png" alt="Créateur de personnage Dofus 3 Unity" width="100%" />
</p>

---

### 3. Hub Monocompte, Almanax 7 jours & Auto-Travel 1-clic
Ton tableau de bord quotidien rassemble l'essentiel au démarrage :
- **Almanax du jour + Anticipation HDV sur 7 jours** : consulte les 6 prochaines offrandes et coche ce que tu as déjà acheté en HDV.
- **Reprise rapide** de ton Dofus en cours avec coordonnée Auto-Travel directe.
- **Routine & Quêtes journalières** (Almanax, Chasse au Trésor, Frigost, Pandala, Sufokia, Kolizéum) avec réinitialisation quotidienne automatique.
- **Accès direct** au mode **HUD In-Game**, à la Chasse, à l'Ocre et à l'Oracle IA.

<p align="center">
  <img src="docs/screenshots/02-hub.png" alt="Accueil Hub DODEX et Almanax 7 jours" width="100%" />
</p>

---

### 4. Guides Dofus, Parcours 1→200 & 1 998 Quêtes Live
- **14 feuilles de route Dofus complètes** (Vulbis, Ocre, Ivoire, Ébène, Émeraude, Pourpre, Turquoise, Abyssal, Argenté, Cawotte, Dokoko, Veilleurs, Sylvestre, Cauchemar) + **4 guides de progression** (Route 1→200, Frigost, Pandala, Alignement).
- **Optimisations pro** par phase, prérequis, objets à préparer, astuces de combat et **coordonnées cliquables Auto-Travel** sur chaque étape.
- **Tiroir Live DofusDB** pour inspecter n'importe laquelle des **1 998 quêtes du jeu** (étapes, PNJ, récompenses Kamas/XP, captures de maps) et créer tes propres guides personnalisés.

<p align="center">
  <img src="docs/screenshots/03-guides-dofus.png" alt="Guides Dofus et feuille de route Vulbis" width="100%" />
</p>

---

### 5. Encyclopédie des 147 Donjons, Stratégies & Quêtes liées
- **100 % des 147 donjons officiels** synchronisés en direct : PV, PA, PM, résistances élémentaires, butins et taux de drop.
- **Guides stratégiques** (invulnérabilités, délocks, placement, dangers, classes recommandées) et suivi des **succès Boss**.
- **Synergie Donjon ↔ Quêtes** : affiche automatiquement les quêtes officielles DofusDB qui demandent le donjon sélectionné pour ne jamais entrer sans les avoir lancées.
- **Recette de clé & Craft HDV** intégrés dans une fenêtre superposée, sans quitter l'application.

<p align="center">
  <img src="docs/screenshots/04-dungeons.png" alt="Encyclopédie des 147 donjons et stratégies Boss" width="100%" />
</p>

---

### 6. Atelier Équipements, Modèles Unity Live & Carte PNG
Un véritable studio de theorycraft Dofus 3 Unity intégré :
- **Modèle WebGL animé en temps réel** de ta classe et de tes couleurs, au centre de la feuille d'équipement officielle (10 slots + 6 Dofus).
- **Builds Méta ATM (Niv. 30 → 200)** avec bascule en 1 clic vers une **variante Low-Cost** jouable, **badges d'Exos** (`PA`, `PM`, `%Dist`, `%Sort`, `%Rés`, `Crit`…) et **Créateur from scratch** connecté à l'armurerie DofusDB.
- **Import universel DofusBook / texte / code DODEX2** en un clic.
- **Estimateur Craft vs HDV** (saisie des prix ressources mémorisés) et export **« Carte PNG » (`1200×675`)** de ton personnage prêt à partager sur Discord.

<p align="center">
  <img src="docs/screenshots/05-atelier-stuffs.png" alt="Atelier Équipements et Modèle Unity Live" width="100%" />
</p>

---

### 7. Showroom Cosmétique Dofus 3 Unity (1 899 cosmétiques)
Recrée ton skin exact en jeu ou imagine ton prochain style sur un layout inspiré de l'inventaire Dofus 3.0 :
- **14 catégories complètes** : Coiffes (260), Capes (240), Boucliers (180), Épaulières (140), Ailes (59), Costumes (120), Armes (120), Anneaux (80), Familiers (120), Montiliers (120), Montures (90), Ornements (173), Titres (187) et Auras (10).
- **Filtre Caméléon**, recherche instantanée, studio 5 couleurs hexadécimales en direct et sauvegarde par personnage.

<p align="center">
  <img src="docs/screenshots/06-showroom.png" alt="Showroom Cosmétique Dofus 3 Unity" width="100%" />
</p>

---

### 8. Simulateur Poutch DPS avec les vrais sorts Dofus 3
Branché directement sur les statistiques calculées de ton build actif et sur les **sorts officiels de ta classe depuis DofusDB** :
- Choisis les résistances cible (`Poutch 0%`, `Mob 20%`, `Boss 35%`, `PvP 45%` ou slider précis), distance/mêlée, boosts et vulnérabilité.
- Compose ta **rotation du tour** (sorts + coup d'arme équipée) avec calcul instantané des jets normaux, critiques, **DPS / PA** et dégâts totaux du combo.

<p align="center">
  <img src="docs/screenshots/07-poutch-dps.png" alt="Simulateur Poutch DPS avec vrais sorts Dofus 3" width="100%" />
</p>

---

### 9. Comparateur visuel de builds & Catalogue communautaire
Compare n'importe quels deux builds (Méta, Créateur, Low-Cost ou builds sauvegardés) côte à côte grâce à des **barres différentielles centrées (`+` / `-`)** ultra-lisibles, et publie/retrouve tes configurations dans le **Catalogue**.

<p align="center">
  <img src="docs/screenshots/08-comparator.png" alt="Comparateur visuel de builds DODEX" width="100%" />
</p>

---

### 10. Assistant Chasse au Trésor & Phorreurs
- **Indices officiels DofusDB en direct** avec boussole interactive (clavier `↑ ↓ ← →` ou clic), **radar 10 maps**, recherche instantanée et suggestion du **Zaap le plus proche**.
- **Un clic sur l'indice → Auto-Travel immédiat** vers la bonne map et enregistrement automatique du parcours.
- **Mode Phorreur** dédié pour balayer rapidement la ligne sans perdre le fil, et raccourci 1-clic vers la Malle `[-25, -36]`.

<p align="center">
  <img src="docs/screenshots/09-treasure-hunt.png" alt="Assistant Chasse au Trésor et Phorreurs" width="100%" />
</p>

---

### 11. Éternelle Moisson — Suivi des 286 Archimonstres
- Liste officielle complète des **286 Archimonstres** et **51 Gardiens de Donjon** (Quête `#439`), filtrable par étape d'Otomaï (`Ét. 4` → `Ét. 17`), statut (`Tous`, `Manquants`, `Possédés`, `Doublons 2+`) ou recherche de zone.
- Compteur `+` / `-` par âme, bouton **`Zone`** avec Auto-Travel direct vers la sous-zone de spawn, et **export en 1 clic** de tes manquants / doublons pour tes échanges communautaires.

<p align="center">
  <img src="docs/screenshots/10-ocre-tracker.png" alt="Suivi Éternelle Moisson 286 Archimonstres" width="100%" />
</p>

---

### 12. Avis de Recherche, Brisage & Panier HDV Global
La boîte à outils Kamas & progression pensée pour le monocompte :
- **32 Avis de Recherche officiels** (`Niv. 30 → 200`) : suivi par personnage, compteur de Doplons restants, tag Dofus et Auto-Travel 1-clic vers les milices & zones de spawn.
- **Panier Ressources HDV Global** (accessible via `Alt+S` Split-View et dans le HUD Compact) : envoie les ressources de n'importe quel craft, clé de donjon ou Almanax 7 jours en 1 clic, fusionne les quantités automatiquement et voyage vers les HDV Bonta / Brâkmar / Astrub.
- **Simulateur de Brisage / Runes** connecté en direct sur DofusDB (calcul de rentabilité, ROI et coefficient minimum rentable avec ou sans Focus).

<p align="center">
  <img src="docs/screenshots/13-wanted-cart.png" alt="Avis de Recherche et Panier Ressources HDV Global" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/14-brisage-roi.png" alt="Calculateur de Brisage et Runes DofusDB Live" width="100%" />
</p>

---

### 13. Assistant Songes Infinis (PvM 200)
Prépare et sécurise tes runs Songes Infinis :
- **Suivi d'étage & Reflets Oniriques** par personnage avec indicateur de scaling des monstres.
- **Encyclopédie des 16 Modificateurs** (`Rêves`, `Paradoxes`, `Cauchemars`) avec niveau de danger (`Sûr`, `Prudence`, `Mortel`) et contre-stratégies.
- **Tier-List Boss** (`Free Loot`, `Gérable`, `À éviter 300+` avec alertes de duos dangereux) et **Priorités d'achat des Bonus** par archétype (`Distance`, `Mêlée`, `Tank / Panda`).

<p align="center">
  <img src="docs/screenshots/15-dreams-songes.png" alt="Assistant Songes Infinis PvM 200" width="100%" />
</p>

---

### 14. Assistant Forgemagie & Calculateur de Puits (Reliquat)
Un véritable compagnon d'atelier FM intégré dans **Atelier Équipements → Forgemagie** :
- **Jauge de Puits (Reliquat) en temps réel** avec déclencheurs rapides `+100 PA`, `+90 PM`, `+51 PO`, `+30 Invo` et console de 17 runes cliquables (SN/EC `-poids`, `Shift+Clic` pour SC) + historique annulable.
- **Inspecteur de poids d'items DofusDB** : consulte le poids unitaire et total de chaque ligne d'un équipement avant de commencer ta FM.
- **Méthode Pro Exo PA / PM / PO / Over Vita** toujours sous les yeux.

<p align="center">
  <img src="docs/screenshots/16-forgemagie-puits.png" alt="Assistant Forgemagie et Calculateur de Puits Live" width="100%" />
</p>

---

## Raccourcis Clavier & Mode Overlay

| Raccourci | Action |
| :---: | :--- |
| `Ctrl + K` | Ouvrir la **Palette de Recherche Globale** (quêtes, guides, boss, stuffs, chasse, Ocre) |
| `Alt + 1` → `Alt + 8` | Basculer instantanément entre les onglets principaux |
| `Alt + B` | Replier / déplier la barre latérale |
| `Alt + S` | Ouvrir / fermer le panneau latéral **Split-View** (Chasse ou Guide épinglé à droite) |
| `Alt + F` | Activer le **Mode Focus** (plein écran sans barre latérale) |
| `Alt + L` | Verrouiller / déverrouiller le clic traversant en mode **HUD Overlay** |

---

## Développement & Build

### Prérequis
- **Node.js 20+** & **npm**
- **Windows 10 / 11** (pour l'Auto-Travel Win32 et le packaging NSIS)

### Lancer en mode développement
```bash
git clone https://github.com/haylowof-pixel/dodex.git
cd dodex
npm install
npm run electron:dev
```

### Compiler l'application & générer l'installeur Windows
```bash
npm run build
npm run dist:win
```
L'installeur autonome est généré dans `release/DODEX-Setup-2.8.1.exe` et le patch delta rapide dans `release/dodex-web-<empreinte>.zip` (`npm run dist:delta`). Publier les deux fichiers de la même compilation sans les renommer. Les versions antérieures à la 2.8.1 choisissent ainsi l’installeur complet.

> **Note sur les assets Dofus 3 Unity (`public/d3-assets/`) :** Pour respecter les limites de taille Git et les droits de redistribution des fichiers bruts du jeu, le dossier local `public/d3-assets/` (~1.9 Go) n'est pas versionné dans le dépôt Git. Il est empaqueté directement dans l'installeur prêt à l'emploi de la Release.

### Stack technique
- **Frontend :** React 18, TypeScript, Vite 6, Lucide Icons
- **Desktop & Overlay :** Electron 33, Win32 PowerShell Auto-Travel bridge, `electron-builder` (NSIS x64)
- **Rendu Dofus 3 Unity :** `d3-ts-renderer` (WebGL) + serveur d'assets local embarqué
- **Données Live :** APIs [DofusDB](https://dofusdb.fr) & [Dofusdu](https://dofusdu.de)
- Données issues de DofusDB. Utilisation soumise à la [LPNC-IA 1.0](https://api.dofusdb.fr/).

---

## Avertissement légal

**DODEX** est un projet communautaire indépendant et open-source, **non affilié à Ankama Games**.  
Dofus, Dofus 3 Unity, ses noms, icônes, illustrations et marques déposées sont la propriété exclusive d'**Ankama Games**.

---

<div align="center">
  Fait avec passion pour la communauté <strong>Dofus 3 Unity</strong> · <a href="https://haylowof-pixel.github.io/dodex/">Site Vitrine</a> · <a href="https://github.com/haylowof-pixel/dodex/releases/latest">Télécharger v2.13.0</a>
</div>
