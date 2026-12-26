# RFC : Oracle IA multi-fournisseurs, local-first et routage explicite

## Objectif

DODEX dispose déjà de son Oracle IA, notamment d'un mode local et de fournisseurs externes. Cette proposition vise à **étendre l'Oracle existant**, pas à créer un second assistant : disponibilité plus robuste, contrôle explicite du coût, réduction des données transmises et meilleure lisibilité des erreurs.

## Expérience proposée

- Mode local/offline disponible par défaut, sans appel externe automatique.
- Choix explicite du fournisseur et du modèle ; activation cloud opt-in avec aperçu des catégories de contexte envoyées.
- Statut lisible : disponible, non configuré, indisponible, limité (date de reprise si connue), timeout, ou inconnu. La présence d'un modèle dans un catalogue ne garantit ni accès ni gratuité.
- Si le fournisseur choisi échoue, proposer une réponse locale clairement identifiée ou un choix d'alternative. Aucun fallback payant/silencieux.
- Une seule requête en cours par action utilisateur ; annulation possible, délais bornés et pas de boucle de retries.
- L'assistant reste consultatif : questions, objectifs déclarés, faits confirmés. Aucune nouvelle capacité d'exécution ou d'automatisation du jeu.

## Architecture proposée

1. **Politique de routage pure TypeScript** dans un module dédié : sélection fournisseur/modèle, consentement, configuration, quota, politique de coût, cooldown, état de requête. Pas de réseau ni stockage dans ce module.
2. **Contrat commun des adaptateurs** : entrée typée (question, faits confirmés minimaux, historique borné, signal d'annulation) ; résultat fournisseur/modèle, statut, usage lorsqu'il est disponible et délai de reprise. Les nouveaux fournisseurs OpenAI-compatibles ou locaux restent explicitement configurés et validés, avec destinations documentées, sans URL arbitraire ou redirection implicite.
3. **Cycle de requête** : identifiant par requête, timeout, AbortController, résultats tardifs ignorés après annulation ou nouvelle demande ; respect de Retry-After ; pas de doublon automatique.
4. **Politique local-first et coût** : vérifier les capacités et limites du fournisseur réellement sélectionné. Un mode « gratuit uniquement » refuse les routes payantes et les coûts inconnus ; un modèle dit gratuit n'est pas une preuve de quota individuel. Toujours conserver une option locale utilisable.
5. **Minimisation et secrets** : ne transmettre que le contexte volontairement confirmé et nécessaire à la réponse. Limiter l'historique, ne pas ajouter d'identifiant ou de données inutiles. Les secrets ne figurent ni dans les prompts, ni dans les logs, ni dans les exports/sauvegardes ordinaires ; persistance sécurisée ou session-only selon le choix technique des mainteneurs. Aucune clé intégrée au dépôt.
6. **Apprentissage local (étape ultérieure)** : journal de faits déclarés/confirmés, provenance, date/version, historique et incertitude en cas de contradiction. Aucun corpus extrait/copié sans licence ni autorisation applicable.

## Première contribution proposée

Conserver le comportement actuel de l'Oracle tant qu'aucune nouvelle option n'est sélectionnée. Commencer par un petit noyau de politique pure (par exemple `src/services/ai/providerPolicy.ts`) et des tests hors ligne, sans activer de nouvelle destination réseau. Intégrer ensuite de manière incrémentale après accord sur le design.

Critères d'acceptation :
- Mode local par défaut : zéro appel externe.
- Fournisseur non autorisé, consentement révoqué, coût inconnu en mode gratuit ou cooldown actif : requête bloquée avec statut explicite.
- HTTP 429 : délai affiché, pas de relance avant l'expiration.
- Timeout ou annulation : aucun résultat obsolète, aucun fallback payant.
- Le modèle choisi et les résultats effectivement retournés sont distingués ; absence d'usage = inconnu.
- Payload synthétique de test minimal, sans clés, données privées ni identité inutile.
- Fonctions offline existantes préservées, build/tests du dépôt reproductibles.

## Hors périmètre

Aucun automatisme de jeu, modification du client, lecture mémoire ou réseau du jeu, données/ressources propriétaires copiées, abonnement supplémentaire, fallback masqué ou transfert de code privé. Cette RFC est une proposition de conception ; elle n'atteste aucune nouvelle disponibilité de fournisseur ni conformité à un service tiers.
