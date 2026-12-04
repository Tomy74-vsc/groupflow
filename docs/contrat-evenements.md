# GA-01 · Parcours d’une demande et événements v1

Spécification cible pour GX-08 et GA-02 à GA-10. Les exemples sont synthétiques. Dans le parcours public, « demande reçue » signifie que le lieu peut étudier la demande. Seule une action explicite du lieu sur les conditions acceptées permet d’afficher « confirmé ».

## Point de départ vérifié

| Source dans le dépôt | Comportement livré | Conséquence pour la cible |
| --- | --- | --- |
| [Validation](../lib/inquiry/validation.ts), [serveur](../lib/inquiry/server.ts), [admission SQL](../supabase/migrations/20261203000200_inquiry_intake.sql) | Taille 1–1000, date civile ISO, adresse, consentement explicite, clé de demande et preuve. Le serveur utilise le jour UTC. La décision privée contient `qualified` et `consent_version`. Une demande hors critères peut être admise. | Le résultat SQL `accepted` accuse réception. Ni ce résultat ni le booléen ne prouvent une acceptation de proposition. |
| [Schéma](../supabase/migrations/20261202000100_tenant_schema.sql), [query](../lib/dashboard/query.ts), [route](../app/dashboard/data/route.ts) | `new`, `in_progress`, `closed`. La mise à jour compare établissement, demande et statut précédent. Zéro ligne donne 409. La liste omet le courriel, le détail est soumis à autorisation. | Aucun numéro de version métier dans cette commande. Un retour au même statut peut masquer une modification intermédiaire. |
| [Enrôlement](../supabase/migrations/20261203000300_notification_delivery.sql), [cycle du transport](../supabase/migrations/20261203000500_delivery_lifecycle.sql), [worker](../lib/notifications/retry.ts), [transport](../lib/notifications/resend.ts) | L’admission écrit demande, décision et reçu atomiquement. Le trigger ajoute l’alerte restaurant si son adresse configurée est non vide. Unicité par établissement, demande et type. | Conserver les deux intentions existantes. Aucun réenrôlement historique. Leur succès ne modifie aucun état métier. |
| [Catalogue UX](catalogue-showcase.md), [publication](installation-lien.md) | Le Showcase simule la demande et le reçu en mémoire. L’admission publiée dépend du lieu actif et de la révision publiée. | GX-08 peut afficher un résultat de simulation en démo ou aperçu. Ces modes ne produisent ni événement persistant ni intention de transport. |

Les lignes historiques gardent leur statut et leur décision tels quels. Afficher un dossier `closed` comme « clôturé, issue non renseignée ». Aucune déduction de refus, fin ou confirmation. Pour une future coexistence, la projection en lecture regroupe received/qualified sous `new`, processing/proposed/accepted/confirmed sous `in_progress`, declined/cancelled/completed sous `closed`. L’inverse est ambigu. Avant toute adoption, isoler les écritures héritées sur les dossiers versionnés ou les faire passer par la même commande autorisée. Une édition directe du statut court-circuiterait les gardes.

## Transitions cibles

Un événement représente un fait validé. Son type est stable dans la version 1. Chaque ligne exige un établissement actif et la portée de la demande. « Lieu » désigne un membre authentifié habilité pour cet établissement. « Demandeur » exige une preuve d’autorité liée à cette seule demande, à définir avant exposition. À défaut, seule la commande du lieu documentant une instruction vérifiée peut représenter le demandeur. Le serveur contrôle la preuve et conserve une référence privée. La table est exhaustive. Toute autre paire est refusée sans écriture métier ni intention.

| ID | Depuis | Vers | Type v1 | Acteur et condition |
| --- | --- | --- | --- | --- |
| T01 | absent | received | inquiry.received | Admission serveur, preuve valide, consentement et validation courante, clé neuve. |
| T02 | received | qualified | inquiry.qualified | Serveur, décision positive selon les critères du lieu. Une décision négative laisse received pour examen. |
| T03 | received, qualified | processing | inquiry.processing_started | Lieu prenant explicitement le dossier en charge, y compris hors critères. |
| T04 | processing | proposed | inquiry.proposed | Lieu publiant des conditions identifiées par une révision immuable. |
| T05 | proposed | accepted | inquiry.proposal_accepted | Demandeur acceptant la révision courante encore valide. |
| T06 | accepted | confirmed | inquiry.confirmed | Lieu vérifiant la disponibilité et confirmant explicitement la même révision acceptée et encore valable. |
| T07 | received, qualified, processing, proposed, accepted | declined | inquiry.declined | Lieu refusant la demande avant confirmation. |
| T08 | received, qualified, processing, proposed, accepted, confirmed | cancelled | inquiry.cancelled | Retrait vérifié du demandeur ou annulation explicite par le lieu. |
| T09 | confirmed | completed | inquiry.completed | Lieu attestant la réalisation. Le passage de la date est insuffisant. |
| T10 | proposed, accepted | processing | inquiry.proposal_withdrawn | Lieu retirant une offre pour la réviser. Invalide l’accord antérieur avant toute nouvelle proposition. |

Les états declined, cancelled et completed sont terminaux. Une échéance dépassée rend l’offre inacceptable et bloque la confirmation. Le lieu peut la retirer ou clôturer le dossier. Une horloge, un paiement, une qualification ou une remise de courriel ne peut produire T06.

## Contrat d’échange proposé

- **Commande.** Entrée serveur stricte `{tenant_id, inquiry_id, command_id, expected_version, type, proposal_revision?}`. Identifiants opaques, version entière attendue (0 pour la création), type dans la table. Le serveur résout l’identité, l’autorité, l’état et l’instant. Pour T01, l’adaptateur d’admission résout la demande par établissement et clé avant d’appliquer le contrat. T04 fournit une nouvelle révision, T05/T06/T10 désignent la révision courante.
- **Événement.** Champs obligatoires illustrés ci-dessous, `proposal_revision` obligatoire pour T04/T05/T06/T10 et omis ailleurs. Versions entières croissantes par couple établissement/demande, un événement par incrément, instant UTC serveur. T01 puis T02 peuvent être produits dans la même transaction, dans cet ordre. L’identité personnelle de l’auteur et les justificatifs restent dans l’audit privé à accès limité.
- **Résultat.** Après autorisation, une répétition du même `command_id` dans le même dossier avec la même commande canonique retourne le résultat initial (versions et identifiants), même après progression. Réemploi divergent ou version périmée donne un conflit. Le client relit le dossier avant une nouvelle décision humaine. En cas de course, verrouiller le dossier ou comparer atomiquement la version. Événement, nouvelle version, résultat de déduplication et éventuelle intention autorisée sont validés ensemble ou annulés ensemble.
- **Lecture.** GX-08 consomme `{state, version, proposal_revision?}` dans une vue autorisée. Une vue publique ne résout jamais une demande sur son seul identifiant. GA-02 à GA-10 partagent la commande, l’enveloppe et une lecture ordonnée par version. Un consommateur déduplique par `(tenant_id,event_id)`, ignore un doublon déjà appliqué, attend ou relit le flux autorisé en cas de trou. Un type ou une version inconnus suspendent le traitement sans effet externe.
- **Interface de planification commune.** À une règle approuvée correspondent `rule_id, rule_revision, trigger_type, audience_role, channel, purpose, due_at, expires_at`. L’occurrence est liée à `tenant_id, inquiry_id, event_id, rule_id, audience_role, channel`. Conserver cette identité au recalcul ou au retry, vérifier révision d’offre, état et habilitation juste avant remise. Les consommateurs de GA-02 à GA-10 utilisent uniquement la surface nécessaire (commande, lecture, planning ou suivi de transport). L’attribution interne des modules reste ouverte.
- **Données minimales.** Références composites établissement/demande à chaque lecture, jointure, écriture, déduplication et export. Autorisation serveur et RLS cumulatives. Le worker limité au transport ne décide aucune transition. Ni adresse, note libre, contenu de proposition, preuve, secret ni corps fournisseur dans les événements, clés ou logs. Résoudre une adresse dans la portée du lieu seulement au stade transport. Compter les résultats et motifs techniques sans journaliser les destinataires.

Exemple de commande du lieu après acceptation à la version 5, puis événement correspondant. Le serveur a vérifié la révision p1 et l’autorisation du membre.

```json
{"tenant_id":"venue-A","inquiry_id":"case-1","command_id":"cmd-6","expected_version":5,"type":"inquiry.confirmed","proposal_revision":"p1"}
```

```json
{"schema_version":1,"tenant_id":"venue-A","inquiry_id":"case-1","event_id":"evt-6","command_id":"cmd-6","version":6,"type":"inquiry.confirmed","from":"accepted","to":"confirmed","actor_role":"venue_member","occurred_at":"2026-11-02T09:00:00Z","proposal_revision":"p1"}
```

## Intentions, échéances et reprise

| Déclencheur | Destinataire et canal | Éligibilité et fin |
| --- | --- | --- |
| Admission existante, receipt | Adresse soumise, courriel transactionnel | À l’admission, une fois par demande. Le format validé et la preuve anti-abus n’attestent pas la propriété de la boîte. |
| Admission existante, restaurant_notification | Adresse configurée du même établissement, courriel transactionnel | Même transaction, uniquement si renseignée. Un retraitement de l’admission ne crée aucune copie. |
| P1 inactif, suivi de proposition | Demandeur vérifié, courriel transactionnel éventuel | Au plus une occurrence par proposition et rôle, si toujours proposée, avant expiration. Acceptation, retrait, refus ou annulation invalident le rappel. |
| P1 inactif, rappel de prestation | Demandeur vérifié ou contact habilité du lieu, courriel transactionnel éventuel | Seulement après T06, avant la prestation et dans la plage autorisée. Annulation, réalisation ou changement de conditions invalident le rappel. |

Les deux intentions actuelles dépendent d’une invocation opérateur autorisée. Aucun worker planifié. Une invocation examine au plus une intention due et nettoie jusqu’à 32 expirées. Bail de 30 s, jeton de possession, timeout réseau de 5 s, cinq tentatives maximum, délai exponentiel à partir de 30 s prolongé par Retry-After. Fenêtre de 23 h depuis le plus ancien instant entre admission et première prise, dans la fenêtre d’idempotence fournisseur de 24 h documentée. Après réponse perdue, garder compte fournisseur, clé établissement/outbox et octets identiques. `sent` indique l’acceptation par le transport. Une réponse 204 peut correspondre à une file vide. Un échec permanent, une expiration ou une issue ambiguë hors fenêtre impose l’arrêt. Aucun renvoi sous une clé neuve. [Exploitation et limites du worker](notifications.md)

Les futures échéances P1 exigent date et heure civiles, zone IANA du lieu, version de règle et instant UTC résolu. Le jour civil local fait foi pour les plages et délais calendaires. Une date seule, une zone absente ou une heure locale inexistante bloque le planning. Pour une heure double, exiger le choix explicite de l’occurrence par son décalage UTC. Recalculer après modification de l’horaire, du fuseau ou de la règle, invalider le plan précédent et réévaluer l’expiration. Hors plage, différer jusqu’à la prochaine ouverture si elle précède strictement l’expiration. Sinon abandonner. Ces rappels peuvent survenir bien après l’admission. Le worker actuel et sa fenêtre de 23 h ne leur conviennent pas.

Une future annulation métier doit invalider les rappels non remis dans la transaction de transition. À la remise, sérialiser la dernière vérification avec annulation et suspension. Une remise déjà acceptée peut encore parvenir au destinataire. Aujourd’hui, la suspension clôt les intentions en attente déjà tentées (même ambiguës). Au retour, seules les intentions jamais tentées encore dans leur fenêtre initiale peuvent repartir. Les lignes terminales effacent adresse de transport, payload et jeton, conservent clé et tentatives. L’effacement d’une demande supprime aussi sa déduplication. Rejeter les anciennes soumissions avant réouverture, réconcilier les sauvegardes avant reprise. [Cycle des données et effacement](data-lifecycle.md)

Le marketing exige une finalité, une preuve de consentement distincte et révocable, un contrôle des oppositions et un circuit indépendant. Le consentement à la demande ne l’active jamais. Plafond pour P1 et marketing dans cette version livrée : zéro envoi ajouté. Le propriétaire doit valider les plages, délais, plafonds cumulés par destinataire et lieu, adresses vérifiées, gestion des retours et suppressions, habilitations, conservation des preuves et procédure de reprise avant toute activation ultérieure. Aucune durée de conservation métier n’est fixée ici.

## Matrice de vérification synthétique

| Cas | Transitions | Entrée ou concurrence | Résultat attendu |
| --- | --- | --- | --- |
| S01 | T01 T02 | Demande conforme, puis replay de l’admission | Une demande et une décision, deux faits ordonnés en cible, aucune intention supplémentaire au replay. |
| S02 | T01 T03 T07 | Taille hors critères du lieu mais valide pour le formulaire | Reçue, examen manuel, refus explicite. Aucun refus automatique. |
| S03 | T03 T04 T05 T06 T09 | Offre p1, accord du demandeur, accord distinct du lieu, prestation réalisée | Chaque acte change une fois la version. Seul T06 affiche confirmé. |
| S04 | T04 T05 T10 | Offre retirée, p2 publiée, acceptation tardive de p1 | Conflit, p2 reste proposée. Aucun événement ni rappel p1 ajouté. |
| S05 | T06 T08 | Confirmation et annulation avec la même version attendue | Une seule commande gagne. Seconde en conflit, relecture. Si annulation gagnante, boîte de rappels invalidée. |
| S06 | T03 | Membre du lieu B sur demande du lieu A, ou membre suspendu | Refus sans détail du dossier, aucune écriture, aucun événement ou effet transport. |
| S07 | T06 | Rejouer cmd-6 à l’identique puis changer sa révision sous la même clé | Même evt-6 puis conflit. Aucune seconde confirmation. |
| S08 | T08 | Annulation avant remise, ou après acceptation du transport | Avant remise, aucun rappel. Après acceptation, conserver l’issue connue ou ambiguë sans recréer d’intention. |
| S09 | T01 | Timeout fournisseur puis suspension entre deux essais | Même clé et corps dans la fenêtre si encore actif. Suspension clôt l’intention tentée. Réactivation sans replay. |
| S10 | T04 | Europe/Paris, 29 mars 2026 à 02:30 puis 25 octobre à 02:30 | Première heure inexistante. Seconde correspond à 00:30Z (+02) ou 01:30Z (+01). Sans choix explicite, aucun plan. |
| S11 | T05 T06 | Offre expirée, clic en aperçu, demandeur tentant de confirmer lui-même | Chacun est inéligible, aucune confirmation ni remise. |
| S12 | T01 T08 | Effacement autorisé ou restauration depuis sauvegarde | Vérifier les cascades dans le bon lieu, l’autre lieu intact. Transport arrêté jusqu’à réconciliation. |
| S13 | T07 T08 T09 | Reprise d’un dossier terminal ou consommation d’un événement hors séquence | Transition refusée. Consommateur attend la version manquante. Aucun renvoi. |

Les contrôles ci-dessus décrivent des attentes pour les futurs consommateurs. Ils n’exécutent aucune notification et ne confèrent aucune autorisation de mise en production.
