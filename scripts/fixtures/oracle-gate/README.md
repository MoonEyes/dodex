# Garde-fou d'appel de l'Oracle : fixture et plan d'intégration

État : **non branché**. `src/services/ai/providerPolicy.ts` n'est importé par aucun fichier de l'application ; `askDofusAI` appelle `fetch` directement. Rien ici n'est embarqué dans l'application.

| Fichier | Rôle |
|---|---|
| `oracleGate.ts` | Garde de référence : relit l'état puis applique `evaluateRoute` juste avant le transport |
| `quotaLedger.ts` | Registre synchrone des envois et des pauses |
| `payloadSchema.ts` | Liste fermée des corps Ollama, OpenAI et Gemini |
| `oracleAdapter.ts` | Des réglages au résultat typé, formats repris d'`aiAssistant.ts` |
| `../../oracle-gate.test.cjs` | Contrat de la garde, transport factice |
| `../../oracle-adapter.test.cjs` | Adaptateur, transport factice et profil synthétique |
| `../../oracle-current-gap.test.cjs` | Écart de l'Oracle actuel, tests `todo` |

```bash
npm ci
node --test scripts/*.test.cjs
```

Rejouer le contrat sur une autre implémentation exposant `createOracleGate` :

```bash
ORACLE_GATE=src/services/ai/oracleGate.ts node --test scripts/oracle-gate.test.cjs
```

## Règles appliquées

- **Local** : `localhost`, `127.0.0.0/8` ou `[::1]`, avec une preuve de 60 s au plus, pour le triplet exact fournisseur, modèle, URL : ni relai, ni proxy, ni suffixe `cloud`. Sinon l'appel est refusé (`local-unverified`), même avec un accord cloud : l'adresse ne révèle pas la vraie destination. Les autres écritures de cette machine (`0.0.0.0`, `[::]`, IPv4 mappée, `*.localhost`) sont toujours refusées. Aucune clé n'est lue pour le local.
- **LAN et distant** : HTTPS, accord sur le triplet exact, coût `free` et quota entier d'au moins 1, relevés depuis 60 s au plus. Inconnu ou payant : refusé, sans option pour l'autoriser.
- **Preuves** : la plus récente doit être unique. Pour un même triplet, deux relevés du même instant sont refusés, même identiques. Entre deux modèles d'un même compte, ils doivent concorder.
- **Compte de quota** : chaque relevé porte un `budgetId` opaque, attesté par sa source et indépendant de l'accord. Le débit est commun à tous les modèles et adresses de ce compte, et son relevé le plus récent prime. Compte inconnu : refusé (`budget-unknown`). Même modèle ou même adresse ne prouve jamais que deux quotas sont distincts.
- **Corps** : la chaîne envoyée est relue puis comparée à une liste fermée, selon le fournisseur de la cible. Une clé inconnue suffit à refuser. Un fournisseur sans format connu est refusé.
- **Clés** : avant un envoi externe, toutes les clés enregistrées sont cherchées dans le corps et l'URL, y compris celles des autres fournisseurs. Une seule trouvée, ou une lecture en échec : 0 appel.
- **Dernier contrôle** : aucun `await` entre la relecture de l'état et le transport. Le choix, l'accord et l'annulation sont revérifiés après le dernier rappel (registre, clés). Redirections interdites, ni relance ni repli.
- **Pendant l'appel** : choix, accord et preuve locale sont revérifiés aux en-têtes, au corps et à chaque `revalidate()`. En cas de perte, la réponse est jetée. Le signal est coupé à toute sortie, ce qui libère la connexion.
- **Débit** : un relevé différent du dernier débité ne compte que s'il a été pris après le dernier envoi, quelle que soit sa date de livraison.
- **Registre** : relu à chaque contrôle, écrit puis relu avant l'envoi. Absent, il est vide. Illisible, corrompu ou non inscriptible, il bloque tout appel non local et n'est jamais réinitialisé par la garde. Il contient fournisseurs, modèles, adresses, identifiants de compte, dates et compteurs, aucune clé. Les entrées sont purgées 24 h après le dernier envoi. Un format antérieur est refusé.
- **429** : la pause est retenue même si la réponse arrive après une annulation, et n'est jamais raccourcie. Si son écriture échoue, elle est tenue en mémoire et reprise à la prochaine écriture réussie.

En cas de refus ou d'échec, l'adaptateur rend la réponse du moteur intégré avec `origin: 'local-engine'` et la raison ; `content` vaut `null` si ce moteur échoue lui aussi. Une annulation ne rend aucune réponse.

## Raccord Electron (après accord sur la RFC)

1. Intégrer d'abord `fix/oracle-provider-keys-safe-render` : elle modifie `aiAssistant.ts`, les réglages et les types.
2. Déplacer les quatre modules dans `src/services/ai/` et corriger l'import de `providerPolicy`.
3. Brancher `readSettings` et `readPolicy` sur l'état courant (référence ou store), pas sur les `settings` capturés par le rendu React. Stocker les accords par triplet ; un ancien réglage `aiProvider` ne vaut pas accord.
4. `relayed` : lire `/api/show` ou `/api/tags` sur la boucle locale, redirections interdites. `remote_host` ou `remote_model` présent signifie relayé.
5. `proxied` : `session.resolveProxy(endpoint)` dans le processus principal, sur la session qui fera l'appel. Seul le résultat exact `DIRECT` donne `false`.
6. `ledger` : `load: () => localStorage.getItem(cle)`, `save: (data) => localStorage.setItem(cle, data)`. Prévoir une remise à zéro explicite si le registre est corrompu.
7. Remplacer les trois `fetch` de `askDofusAI` par l'adaptateur. Appeler `revalidate()` à chaque changement de réglage ou de preuve et `cancel()` au démontage de la vue.
8. **Rafraîchir la preuve locale pendant un appel local long** : au-delà de 60 s sans nouvelle preuve, la réponse est jetée. Remplacer l'ancienne preuve, ne pas l'accumuler avec le même horodatage. Le délai par défaut d'un appel est aussi de 60 s.
9. Retirer `{ todo }` dans `oracle-current-gap.test.cjs`, y fournir une preuve locale au cas Ollama, et exécuter les trois suites.

## Portée

Cette fixture ne garantit pas une gratuité globale. **Ne pas la brancher** tant qu'aucune source n'atteste coût, quota et compte partagé, et que le registre n'est pas protégé entre processus.

## Limites

- Deux `budgetId` différents donnés à un même compte réel rouvrent deux quotas : la garde ne peut pas le détecter.
- La pause après un 429 vaut par fournisseur, pas par compte partagé entre fournisseurs.
- `knownSecrets`, `readSecret` et `ledger` ne doivent modifier ni coût, ni quota, ni pause : ces trois valeurs ne sont pas relues après eux. Choix, accord, preuve locale et annulation le sont.
- Une clé absente doit être rendue `''` : une lecture qui échoue bloque tous les fournisseurs externes.
- Un relevé pris après l'envoi mais avant que le fournisseur ait compté l'appel reste trompeur : il peut rouvrir un appel de trop.
- Pour le local, aucune clé n'est lue, donc une clé collée dans la question n'est pas détectée. Elle reste sur la machine si la preuve locale dit vrai.
- Une clé transformée (base64, découpée, autre encodage) n'est pas reconnue.
- `Retry-After` n'a pas de plafond : un fournisseur peut imposer une pause très longue.
- Une réponse dont l'URL est vide est acceptée ; seul `redirected` ou le code HTTP signale alors une redirection.
- Une pause dont l'écriture a échoué est perdue si l'application redémarre avant l'écriture suivante.
- Un 429 reçu pendant une panne d'horloge n'est pas retenu.
- Une annulation ne rappelle pas un envoi déjà parti : le fournisseur peut l'avoir reçu et compté.
- Gemini et OpenAI ne fournissent pas ici de preuve de gratuité ni de quota : ils restent bloqués tant qu'aucune source fiable n'existe.
- Un Ollama du réseau local sans HTTPS est refusé.
- La garde vaut ce que valent ses preuves : un proxy ou un relai que la source n'annonce pas reste invisible. L'adresse LAN de cette même machine n'est pas reconnue comme locale.
- `localhost` est supposé résolu vers la boucle locale.
- Le registre n'a pas de verrou entre processus : deux fenêtres au même instant peuvent dépenser le même relevé.
- Effacer le registre, ou reculer l'horloge de plus de 24 h, peut rouvrir un relevé déjà débité.
- Une pause vaut pour tout le fournisseur : un 429 d'un Ollama du LAN suspend aussi l'Ollama local.
- Le transport est factice : redirections, proxy et stockage réels d'Electron restent à vérifier une fois branchés.
