# Activer les comptes Discord

Les comptes restent cachés dans DODEX tant que `electron/account-config.json` est vide.

## 1. Projet Supabase
1. Crée un projet sur https://supabase.com (région en Europe conseillée).
2. SQL Editor : colle `docs/SUPABASE_COMPTES.sql`, puis Run.
3. Authentication > URL Configuration :
   - **Site URL** : `https://haylowof-pixel.github.io/dodex/`
   - **Redirect URLs** : `http://127.0.0.1:*/auth/callback`

## 2. Application Discord
1. Crée une application sur https://discord.com/developers/applications.
2. OAuth2 > Redirects : ajoute `https://<ref-du-projet>.supabase.co/auth/v1/callback`.
3. Copie le Client ID et le Client Secret.

## 3. Relier les deux
Supabase > Authentication > Sign In / Providers > Discord : active-le, puis colle le Client ID et le Client Secret.
Désactive ensuite le fournisseur Email : DODEX n'utilise que Discord.

**Le Client Secret va uniquement dans Supabase.** Jamais dans le dépôt, ni dans un message.

## 4. DODEX
Remplis `electron/account-config.json` avec l'URL du projet et sa clé **publishable** (ou `anon`). Elles sont faites pour être publiques : les règles SQL protègent les données.
**N'y mets jamais la clé `secret` ou `service_role`.**

Ce fichier fait partie du moteur : la version qui l'active se publie avec l'installeur complet.

## À surveiller
- Offre gratuite Supabase (vérifiée le 28/12/2026) : 500 Mo de base, 5 Go de trafic sortant par mois, 50 000 utilisateurs actifs par mois. Un projet sans activité pendant une semaine est mis en pause.
- Relis `docs/confidentialite.html` avant d'ouvrir les comptes : tu es responsable des données des joueurs.
