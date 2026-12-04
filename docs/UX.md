# GX-03 · Demander un événement de groupe

**Défaut proposé pour le pilote : formulaire compact avec relecture.** Un particulier peut renseigner l’effectif, une date ou « Date flexible », son adresse et son accord sur un seul écran de saisie. Le guidé sépare le projet du contact et ajoute un changement de page. Le choix du compact repose sur le faible nombre de champs et sur la possibilité de corriger le projet avant de transmettre. Le pilote devra vérifier la compréhension du reçu et le temps humain sur mobile.

Le CTA « Faire une demande » reste accessible directement depuis la présentation du lieu, sans explorer un espace, choisir une offre ni créer de compte. La [démo validée](catalogue-showcase.md) fournit la hiérarchie projet/contact, les préférences et la relecture. Le [prototype comparatif local](gx-03/prototype.html) réemploie les surfaces et contrôles CSS du Showcase. Le [contrat typé](gx-03/contract.ts) réemploie les validations de l’admission pour l’adresse, la date ISO, l’effectif, le consentement et la clé UUID v4. Il décrit la cible. La route publiée conserve son contrat actuel.

## Champs et portée de la demande

| Libellé FR | Saisie et règle | Usage par le lieu |
| --- | --- | --- |
| Occasion | Particulier par défaut, modifiable en Entreprise. Aucune action obligatoire sur ce choix. | Situer le projet. |
| Nombre d’invités | Entier obligatoire, 1 à 1 000 inclus comme en admission. Le maximum de 500 du Showcase est propre à cette simulation. | Évaluer la configuration. |
| Date souhaitée / Date flexible | Une date civile valide, aujourd’hui inclus, ou un choix flexible sans date. Changer de mode exclut toute date masquée du contenu envoyé. | Fixe permet d’évaluer le préavis. Flexible appelle une discussion. |
| Adresse e-mail | Obligatoire pour répondre, 254 caractères maximum après retrait des espaces aux extrémités. | Contact transactionnel. |
| Accord de partage | Case obligatoire, initialement vide. « J’accepte de partager ces informations avec le lieu pour qu’il réponde à ma demande. » Version du texte présentée attachée à la demande. | Autoriser ce traitement. Aucun accord commercial implicite. |
| Entreprise (facultatif) | Seulement en mode Entreprise, 120 caractères maximum après retrait des espaces aux extrémités. Omettre si vide ou si retour à Particulier. | Nommer le dossier professionnel. |
| Espace / Offre (facultatif) | Deux choix indépendants parmi les références de la publication du lieu, ou « À définir ». Omettre les identifiants absents. Le récapitulatif affiche les libellés. | Préférences susceptibles d’être révisées avec le lieu. |

Le nom de la personne, le téléphone, l’heure, le budget et les besoins en texte libre du Showcase sont écartés du premier contact. Le lieu peut préciser les conditions ultérieurement. Tout prix affiché garde ses conditions publiées. « Relire ma demande » présente tous les choix actifs et l’accord. « Modifier » restaure le brouillon en mémoire. En production cible, « Envoyer ma demande » déclenche une seule tentative en cours, même après deux activations clavier. En démo, « Simuler la demande » affiche un reçu explicitement fictif. À réception autorisée, titre « Demande reçue ». Le lieu étudie la demande. La confirmation exige l’accord explicite du lieu sur la même révision de conditions acceptée et encore valable (GA-01 T05/T06). [Contrat GA-01](contrat-evenements.md)

## Décisions d’admission à recetter

Le serveur résout établissement actif, publication, identité des préférences et paramètres métier. Les limites techniques de saisie sont bloquantes. Un écart aux critères du lieu reste examinable. Pour une date fixe, comparer des **jours civils** dans le fuseau IANA configuré du lieu, indépendamment du navigateur. Aujourd’hui est admissible, hier est invalide. Le préavis est la différence calendaire des dates, y compris lors d’un changement d’heure. Sans fuseau fiable, présenter une indisponibilité technique pour le calcul dépendant du jour, sans déduire le fuseau du visiteur. À 23 h 30 UTC le 4 décembre 2026 il est déjà le 5 à Paris. La validation UTC existante accepterait le 4 comme aujourd’hui. À Los Angeles à 00 h 30 UTC le 5, le 4 reste recevable en cible.

Un effectif entre minimum et maximum du lieu, bornes incluses, et un préavis au moins égal au minimum permettent l’évaluation positive des critères datés. Pour l’espace choisi, une offre indique la configuration assise ou debout. À égalité de capacité, le groupe tient dans cette configuration. Au-delà, afficher « Le groupe dépasse la configuration présentée. Le lieu pourra étudier une autre configuration. » Sans offre, afficher les deux capacités et avertir si les deux sont dépassées. Sans espace, ne déduire aucune capacité. Si un critère échoue, si la date est flexible ou si une configuration choisie doit être précisée, conserver la demande reçue pour examen. Une préférence devenue indisponible avant le premier envoi exige une correction explicite. Aucun de ces calculs n’établit une disponibilité en temps réel.

### Reprise canonique

L’adaptateur cible compare, dans la portée de l’établissement autorisé et de la même clé, le contenu validé complet. Le schéma strict exclut les champs inconnus et les combinaisons impossibles. L’interface omet les facultatifs vides. Le comparateur trie récursivement les clés et conserve valeurs, casse et identifiants stables. L’effectif est numérique. L’accord et sa version font partie du contenu. La preuve technique renouvelable, les libellés dérivés, le thème et la variante d’interface en sont exclus. Le serveur vérifie l’accès et la preuve et distingue replay d’une nouvelle admission avant de réévaluer les règles courantes. Une modification des paramètres après réception ne change pas le résultat initial d’un replay autorisé.

| Situation | Message et action | Effets attendus côté serveur |
| --- | --- | --- |
| Première demande valide | « Demande reçue » ; focus sur le titre. | Admission atomique GA-01 T01. Qualification éventuelle distincte. |
| Réponse perdue, double activation ou deux requêtes simultanées identiques | « Connexion interrompue. Réessayez avec la même demande. » Garder contenu et clé en mémoire. | Restituer le résultat initial, même référence et mêmes faits. Une demande, aucune intention supplémentaire. |
| Même clé, contenu différent, y compris seulement espace ou offre | « Cette demande a déjà été utilisée avec d’autres informations. Vérifiez votre demande. » | Conflit sans réécriture. Aucune nouvelle clé automatique pour contourner une réponse ambiguë. |
| Preuve expirée, limite temporaire, lieu suspendu | « Renouvelez la vérification », « Trop de demandes. Réessayez plus tard » ou « Ce lieu ne peut pas recevoir de demande actuellement ». | Refus sans création. Garder les champs, renouveler uniquement la preuve si approprié. |
| Contrôle invalide | Texte associé au contrôle, premier champ invalide focalisé. Exemple « Indiquez un nombre entier de 1 à 1 000. » | Aucune écriture. Corriger en place. |

Une référence de reçu ou une clé seule ne donne aucun accès en lecture. Après effacement, réconciliation des anciennes soumissions avant réouverture selon GA-01. L’actuel schéma de date obligatoire et la comparaison de contenu de l’admission exigent un raccordement ultérieur. Aucune écriture proposée ici. [Cycle de vie](data-lifecycle.md)

## Matrice de recette pour le raccordement

| Fixture / action | Résultat attendu |
| --- | --- |
| Particulier, 8 invités, date future, e-mail et accord seuls | Relecture, puis reçu accessible sans compte. |
| Entreprise, nom vide puis renseigné, retour à Particulier | Nom toujours facultatif, visible et canonisé uniquement en Entreprise. |
| Date flexible après saisie d’une date fixe | Aucune date dans le contenu ni échéance calculée. Examen manuel. |
| 0, fraction, 1, 1 000, 1 001 ; jour impossible, passé et aujourd’hui | Deux bornes valides incluses. Invalide reste au brouillon, aucune écriture. Tester les deux instants UTC ci-dessus. |
| Lieu min 8/max 24, préavis 5 jours ; groupes 7/8/24/25, délais 4/5 | Aux bornes, critère satisfait. Hors bornes métier, demande examinable. |
| Salon 8 assis/12 debout, groupe 10, offre assise puis debout, puis sans offre | Avertissement assis, compatible debout, deux configurations à préciser sans offre. Groupe 13 dépasse les deux. |
| Espace d’un autre lieu, référence retirée ou lieu suspendu | Aucun transfert inter-lieu. Erreur contextualisée ou indisponibilité, aucune écriture. |
| Relecture, correction, erreur réseau, reprise à contenu identique | Brouillon conservé dans l’onglet. Retour du résultat initial après admission. |
| Même clé, préférences permutées dans le JSON, puis seule l’offre change | Même contenu réordonné = replay ; changement d’offre = conflit. Tester aussi espace, entreprise, mode/date, taille, adresse et version d’accord. |
| Refus de partage, double envoi, aperçu ou démo | Pas d’envoi sans accord. Déduplication en cible. Simulation sans effet externe. |

## Mesure future et conservation à valider

Compter par variante les ouvertures par CTA, les premières relectures valides et les premiers reçus dans un parcours. Pour un pilote consenti, relever également le temps CTA → reçu, le succès sans aide, les corrections et la compréhension de « Demande reçue ». Taux descriptif = parcours avec reçu / parcours commencés dans le même échantillon et la même fenêtre. Relecture / départ et reçu / relecture isolent les abandons. Dédupliquer en mémoire dans le parcours ; un rechargement crée un nouveau départ, à signaler. Comparer les mêmes tâches et supports, rapporter effectifs, échecs, médiane et dispersion. Cible standard individuelle < 120 s ; publier le nombre sous le seuil et l’effectif total. Aucune promesse de conversion.

Si approuvée ultérieurement, la mesure distante se limiterait à des compteurs agrégés par variante, étape et catégorie fermée d’erreur, et des classes larges de durée. Exclure adresse, nom, texte, préférences, date, effectif, URL, IP, identifiants de lieu/dossier/session et preuve. Pas d’identifiant durable ni de rapprochement entre visites. Le prototype ne transmet aucune mesure. Le brouillon vit dans la page jusqu’au rechargement. Avant pilote, le propriétaire valide par finalité les accès, le point de départ et la durée de conservation du dossier, de la preuve, des agrégats, des journaux et sauvegardes, le responsable de purge et les preuves d’effacement et de restauration. Aucun délai légal ou opérationnel fixé ici. [Procédure de cycle de vie](data-lifecycle.md)

## Essai comparatif reproductible

Depuis la racine, lancer `CHROMIUM_PATH=/usr/bin/chromium CAPTURE_DIR=/tmp/gx03-review node tests/browser/gx-03.mjs`. Le serveur éphémère sur loopback sert seulement le prototype et les deux feuilles de style. Un contexte Chromium vierge par essai, mêmes fixtures, même jour du lieu (4 décembre 2026), même navigateur, sans service tiers, attente artificielle ni remplissage d’exemple. Début immédiatement avant Entrée sur « Faire une demande », fin au titre « Demande reçue » visible. Le chronomètre inclut les interactions Playwright. Les contrôles axe, les captures et les corrections sont hors chronomètre. Un passage par combinaison ; ordre fixe, aucune estimation statistique.

Le scénario particulier utilise 8 invités et le 15 janvier 2027. L’entreprise renseigne son nom, choisit la date flexible et le salon pour 24 personnes. Elle relit l’avertissement de capacité. Chaque variante traverse une relecture avant le reçu. Les essais de reprise vérifient séparément une erreur d’effectif, son focus, la correction et le retour depuis la relecture.

| Fenêtre CSS | Particulier compact / guidé (ms) | Entreprise compact / guidé (ms) |
| --- | ---: | ---: |
| 375 × 600 | 289 / 330 | 418 / 349 |
| 1 280 × 800 | 272 / 292 | 315 / 347 |
| 320 × 568 | 252 / 262 | 361 / 386 |
| 768 × 900 | 264 / 238 | 360 / 366 |

Chromium 156.0.8078.79. Ces temps techniques ne mesurent ni la lecture ni la décision humaine. L’entreprise sur mobile court a même terminé plus vite en guidé dans ce passage. Aucun participant humain observé. Le seuil de deux minutes reste à vérifier en pilote. Les petits écrans imposent un défilement vertical ; conserver l’accès direct au formulaire et les contrôles de 44 px. Les références GOV.UK ont servi à regrouper les questions par décision et à prévoir le retour. Le tutoriel WAI a guidé l’annonce de progression et la conservation de la saisie entre étapes. Aucun code de ces sources importé. [Question pages](https://design-system.service.gov.uk/patterns/question-pages/) · [Formulaires en plusieurs étapes](https://www.w3.org/WAI/tutorials/forms/multi-page/)

Les contrôles couvrent Chromium, le clavier, le focus, deux thèmes, le mouvement réduit et axe sur le brouillon. Aucun chiffre terrain p75, aucune mesure sur téléphone physique, aucune étude utilisateur. Les captures privées se régénèrent hors dépôt. Les fichiers versionnés des skills de présentation et de revue ont servi de consignes locales.
