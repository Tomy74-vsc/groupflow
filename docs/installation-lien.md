# Installer le lien de réservation groupe

Dans l’aperçu opérateur de l’établissement, ouvrez **Intégration**. Lorsque la page est publiée, utilisez **Copier le lien** pour un éditeur ou **Copier le HTML** pour une page HTML. Si le navigateur bloque le presse-papiers, sélectionnez le texte affiché et copiez-le manuellement. Ajoutez un bouton **Réserver pour un groupe** à côté de la réservation habituelle.

| Éditeur | Geste dans l’éditeur | Documentation officielle |
| --- | --- | --- |
| WordPress | Ajoutez un bloc Boutons, saisissez le libellé, puis collez l’URL dans le contrôle de lien. | [Bloc Boutons](https://wordpress.org/documentation/article/buttons-block/) |
| Wix Editor | Sélectionnez le nouveau bouton, ouvrez Lien, choisissez l’adresse web et validez. | [Lien d’un bouton](https://support.wix.com/en/article/wix-editor-adding-a-link-to-a-button) |
| Webflow | Ajoutez un Button, puis collez l’URL dans Settings → Link settings. | [Button](https://help.webflow.com/hc/en-us/articles/33961336698899-Button) |
| Squarespace | Ajoutez un bloc Button. Dans Content, renseignez le texte puis Attach Link → URL. | [Button blocks](https://support.squarespace.com/hc/en-us/articles/206543907-Button-blocks) |
| Framer | Sélectionnez l’élément, appuyez sur L et collez l’URL externe. | [Adding links](https://www.framer.com/academy/lessons/framer-fundamentals-adding-links) |
| HTML | Collez l’ancre générée dans le balisage de la page à côté du lien existant. | [Élément a, standard HTML](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element) |

Les manipulations CMS sont documentaires. La répétition utilise un éditeur HTML fictif isolé. En aperçu chez l’hôte, suivez successivement les deux boutons au clavier et vérifiez leur destination.

## Préparation locale propriétaire

Le propriétaire prépare la configuration validée utilisée par `scripts/provision-establishment.mjs`. Son invocation ordinaire prépare l’aperçu privé. L’option explicite `--publish` exige un établissement actif et un répertoire absolu `GF_PUBLICATION_DIR` existant, hors racine web. Elle écrit un instantané par slug via renommage atomique et associe sa révision à l’établissement en base. Le serveur lit ce répertoire et utilise `GF_PUBLIC_ORIGIN` (origine HTTPS approuvée, même nom d’hôte que `INQUIRY_HOSTNAME`) et les paramètres d’admission existants. Le processus web n’a besoin que de lire les fichiers. Seule l’identité locale propriétaire les prépare.

```sh
node scripts/provision-establishment.mjs chemin/config.json
node scripts/provision-establishment.mjs chemin/config.json --publish
node scripts/provision-establishment.mjs chemin/config.json --withdraw
```

Les modifications de l’aperçu ne remplacent l’instantané qu’à la prochaine publication. La suspension bloque l’admission tant qu’elle dure. Le retrait utilise uniquement l’identifiant d’un établissement existant. Il invalide la révision en base et préserve le profil, le slug et la suspension même si le fichier propriétaire est ancien. Un changement de slug invalide la révision. Après un retrait ou un renommage, une publication explicite est nécessaire. Après une interruption entre renommage et validation de la transaction, réexécutez la publication. Une incohérence rend la route indisponible. Le lien stable ne contient que le slug.
