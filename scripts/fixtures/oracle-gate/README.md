# Garde-fou d'appel de l'Oracle : fixture et plan d'intégration

État : **non branché**. `src/services/ai/providerPolicy.ts` n'est importé par aucun fichier de l'application ; `askDofusAI` appelle `fetch` directement. Rien ici n'est embarqué dans l'application.

| Fichier | Rôle |
|---|---|
| `oracleGate.ts` | Implémentation de référence : relit l'état puis applique `evaluateRoute` juste avant le transport |
| `../../oracle-gate.test.cjs` | Contrat, transport factice |
| `../../oracle-current-gap.test.cjs` | Écart de l'Oracle actuel, tests `todo` |

```bash
npm ci
node --test scripts/*.test.cjs
```

Rejouer le contrat sur une autre implémentation exposant `createOracleGate` :

```bash
ORACLE_GATE=src/services/ai/oracleGate.ts node --test scripts/oracle-gate.test.cjs
```

## Ce que l'intégration ajoute à la politique pure

La politique juge ce que l'appelant déclare. Le garde-fou calcule ces déclarations :

- **Localité** : `device` seulement si l'hôte est `localhost`, `127.0.0.0/8` ou `[::1]`, **et** si un relevé frais prouve l'absence de relai. Tout le reste est `cloud`, LAN compris.
- **Accord** : lié au triplet fournisseur, modèle, URL complète. La politique seule ne connaît que le fournisseur.
- **Coût et quota** : relevé du même triplet, daté de 60 s au plus. En mode gratuit, un quota inconnu bloque (la politique seule l'autorise). Chaque envoi débite le relevé.
- **Dernier contrôle** : aucun `await` entre la relecture de l'état et le transport.

## Plan de branchement (après accord sur la RFC)

1. Intégrer d'abord `fix/oracle-provider-keys-safe-render` : elle modifie `aiAssistant.ts`, les réglages et les types.
2. Déplacer `oracleGate.ts` dans `src/services/ai/` et corriger son import.
3. Stocker les accords par triplet. Un ancien réglage `aiProvider` ne vaut pas accord.
4. Brancher `readState` sur l'état courant (référence ou store), pas sur les `settings` capturés par le rendu React.
5. Fournir la preuve de non-relai avec `/api/show` ou `/api/tags` : `remote_host` ou `remote_model` présent signifie relayé. Cette lecture vise uniquement la boucle locale, redirections interdites.
6. Remplacer les trois `fetch` de `askDofusAI` par `gate.ask`. Appeler `revalidate()` à chaque changement de réglage et `cancel()` au démontage de la vue.
7. Retirer `{ todo }` dans `oracle-current-gap.test.cjs`, adapter son appel si la signature change, et exécuter les deux suites.

## Décisions ouvertes

- Gemini et OpenAI ne fournissent pas ici de preuve de gratuité ni de quota : en mode gratuit ils resteront bloqués tant qu'aucune source fiable n'existe.
- `freeOnly: false` autorise le payant, comme dans la politique pure. L'interface doit le demander explicitement.
- Le HTTP simple vers un hôte externe consenti est accepté ; l'interdire empêcherait la plupart des Ollama du réseau local.

## Limites

- Un proxy local qui relaie sans l'annoncer est indétectable par l'URL ; la preuve de relai vaut ce que vaut sa source.
- `localhost` est supposé résolu vers la boucle locale.
- Le débit du quota est en mémoire : ni partagé entre fenêtres, ni conservé au redémarrage.
- Après l'envoi, l'annulation jette la réponse mais ne garantit pas que le fournisseur n'a rien reçu ni compté.
- Le transport est factice : le refus effectif des redirections par Electron reste à vérifier une fois branché.
