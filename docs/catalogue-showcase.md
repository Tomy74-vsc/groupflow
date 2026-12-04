# Catalogue interne du Showcase

Pour composer une page, passer sa configuration à `<Showcase config={config} />`. La route [Showcase 01](../app/studio/showcase-01/page.tsx) utilise la [configuration Maison Aurèle](../app/studio/showcase-01/config.ts). Le [contrat TypeScript](../components/showcase/config.ts) décrit le contenu éditorial, les images locales et les capacités fictives.

| Élément | Source | Usage |
| --- | --- | --- |
| Hero et disposition générale | `components/showcase/showcase.tsx` | Image prioritaire, légende, marque, titre en deux parties et lien direct vers la simulation. |
| Navigation | `navigation.tsx` | Ancres générées à partir des sections disponibles. Menu mobile natif avec retour du focus sur Échap. |
| Section, galerie, offres et FAQ | `discovery.tsx` | Grille de photos avec dimensions et alternatives, liste de menus et questions en liste de définitions. Omettre une section ou fournir un tableau vide pour la retirer de la page et des liens. |
| Demande simulée | `event-inquiry.tsx` | Préférences partagées avec les boutons de choix. Identifiants stables et uniques par collection. La capacité utilisée dépend de la propriété `capacity` de l’offre. Tarifs indicatifs en euros HT, hypothèse fictive de TVA à 20 %. |
| Thème | `tokens.module.css` | Variables sur le conteneur du Showcase. Les modules de présentation les consomment via l’héritage CSS. |

Le thème regroupe le contraste texte/surface, les teintes de focus et d’erreur, les polices et corps de titres, les marges de section, la hauteur des contrôles, le rayon des champs, les dégradés et le cadrage du héros. Le mouvement utilise une seule image et respecte le mouvement réduit. La [fiche des visuels](../public/showcase-01/README.md) décrit leur provenance synthétique et leur cadrage.

L’[exemple à textes longs](../fixtures/showcase/long-copy.ts) conserve un espace, fournit une liste d’offres vide et omet la FAQ. Le HTML initial contient les images, les ancres, les libellés et la demande. Le navigateur peut ouvrir le menu sans JavaScript. La relecture et le reçu nécessitent JavaScript et restent en mémoire jusqu’au rechargement.

Pour reproduire les comparaisons, construire successivement les deux révisions avec `pnpm build`, servir chacune avec `pnpm start -H 127.0.0.1 -p 3104` et exécuter les commandes suivantes avec un répertoire de captures privé distinct par révision. Utiliser le même navigateur pour les deux séries.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
export CAPTURE_DIR=/tmp/groupflow-review/candidate
node tests/browser/showcase-01.mjs
node tests/browser/showcase-01-inquiry.mjs
node tests/browser/showcase-01-lab.mjs
```

## GX-04B · Trois établissements fictifs

La route statique `/studio/univers/[slug]` lit la table fermée de
`fixtures/showcase/univers.ts`. Les trois entrées passent par Showcase,
Discovery et EventInquiry. Le choix d’un espace ou d’une offre alimente la
même demande en mémoire. Les deux nouvelles maisons omettent la FAQ.

| Slug | Fond / texte / accent | Typographie et composition | Mouvement |
| --- | --- | --- | --- |
| cinematic-night | #1d1714 / #fff2df / #eac597 | Maison Aurèle, Georgia sur photographie plein écran. Configuration et visuels de Showcase 01. | Mise en place de 850 ms |
| organic-editorial | #f8f4e9 / #283024 / #495934 | Maison Sève, pile Palatino–Georgia, titre italique, marges généreuses et portrait encadré. Sur mobile, le texte précède la photo décalée à droite. | Variation d’opacité sur 420 ms |
| contemporary-social | #fff9eb / #141c36 / #173aa7 | Halle Cadence, Arial gras en capitales, légendes monospace, bandeau compact au-dessus du panorama. | Statique |

Les tokens des surfaces, contrôles, erreurs, tailles et espacements sont
définis dans `components/showcase/tokens.module.css`. Le formulaire clair
utilise les contrôles natifs en mode clair. Le mouvement réduit laisse
immédiatement visibles le texte, l’image et le lien de demande.

Les deux nouveaux WebP locaux ont été générés pour cette démonstration avec
l’outil d’image intégré, sur deux briefs originaux, sans photo source,
marque ou lieu identifiable. Aucun fichier tiers ni attribution externe.
La galerie réemploie le fichier du hero. L’image de Maison Sève
(`/showcase-univers/verriere.webp`, 800 × 1200) cadre l’olivier et le lin,
point focal 52 % / 55 %. Celle de Halle Cadence
(`/showcase-univers/comptoir.webp`, 1600 × 533) conserve le bar à gauche
et les tablées dans la bande centrale, point focal 44 % / 50 %.

Avec le serveur et les variables ci-dessus, lancer les parcours des trois
univers et les mesures mobiles à cache froid.

```sh
node tests/browser/showcase-univers.mjs
for slug in organic-editorial cinematic-night contemporary-social; do
  SHOWCASE_PATH="/studio/univers/$slug" node tests/browser/showcase-01-lab.mjs
done
```
