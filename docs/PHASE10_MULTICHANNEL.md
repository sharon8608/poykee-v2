# Poykee — Phase 10 : rapprochement et publications multicanal

## Disponible dans ce développement

- `/poykee-admin/listings` : écran réservé à l'administrateur, avec lecture complète et paginée des fiches `products`, des photos `product_metadata` et des annonces `marketplace_listings`. Pas de lecture des tokens, e-mails clients, comptes bancaires, prix planchers ou données d'acheteurs.
- Import **local dans le navigateur** des rapports CSV Seller Hub eBay (OldMasterArt et EuropeanHeritageArt) et des exports avec identifiants exacts Etsy. Les annonces Etsy déjà stockées sont incluses depuis la base. L'interface demande le compte exact, le type et la date de génération du rapport. Les identifiants restent du texte, les devises sont conservées. Les exports incomplets/malformés et IDs d'annonce dupliqués sont refusés ; un export vide n'est jamais une preuve de vente.
- Rapprochement par identité provider + compte + listing ID, lien existant, SKU, titre exact et **URL de la même image**, y compris formats de taille eBay reconnus. Ce n'est pas une comparaison de pixels. Les SKU de rangement ne sont pas uniques et ne permettent jamais une fusion automatique. Même une proposition forte exige validation humaine avec preuve physique/photo. Une commande, une réservation ou quantité nulle produit un signal bloquant, jamais une affirmation de paiement reçu ; un rapport actif ultérieur n'efface pas ce signal.
- Une annonce peut être reliée à une fiche Poykee via une revue manuelle de session, sans changer les vraies tables. Exports de revue et brouillons JSON et archive de session réouvrable : les correspondances/revues/brouillons sont recalculés et revalidés sur le catalogue courant. Les lignes acheteur des rapports ne sont pas sauvegardées. Aucun envoi automatique ni publication. Ne pas partager ces archives hors des personnes autorisées.
- Préparer une publication spécifique à un compte/canal, créer/modifier/retirer en brouillon, avec titre, description, photos, devise et prix explicites. Recherche des annonces candidates pour éviter une duplication ; toute révision/retrait externe exige un ID exact déjà lié ou revu. Un produit existant ne peut pas être créé une deuxième fois sur Poykee. La présence d'une annonce n'est pas une réservation. L'export est un **plan interne**, pas un modèle Seller Hub exécutable.
- `/poykee-admin/payments` : état des paramètres (jamais leurs valeurs secrètes), liens vers PayPal Developer, Vercel et la configuration de virement USD/EUR. Ne change aucun paramètre ou flag.

## Sécurité et état de mise en service

La production ne possède pas encore le registre de stock physique ni les nouvelles tables de négociation/commandes. Conserver ces fonctions désactivées. Le gestionnaire de préparation ne nécessite aucune migration : il lit uniquement les tables existantes. Le serveur appelle `requireAdmin()` avant toute lecture ; les colonnes envoyées au navigateur sont sélectionnées explicitement. Vercel Preview reste verrouillé pour les routes protégées sans base staging isolée. Ne jamais utiliser les deux projets réels Poykee et Veriso comme bases de test.

## Obtention des exports et validation réelle des formats

1. Pour chacun des deux comptes eBay, ouvrir Seller Hub > Reports > Download. Exporter les annonces actives et commandes récentes avec IDs d'annonce et de commande. Vérifier la date, le compte et le site. Les rapports officiels sont téléchargés par le titulaire via l'interface autorisée ; aucune API eBay privée, scraping, copie de cookies ou contournement de refus. Les rapports peuvent être programmés dans Seller Hub, mais une récupération automatique n'est pas encore intégrée.
2. L'export Etsy de listings classique peut ne pas contenir d'ID de listing : le refuseur est intentionnel. Réutiliser les IDs du connecteur Etsy existant ; vérifier le compte et les scopes `transactions_r`, puis les webhooks de vente autorisés, avant automatisation. Aucun nouvel accès n'est activé ici.
3. Importer les exports dans la revue. Les formats réels des deux comptes doivent être testés avant de promettre une couverture complète ; les fichiers sans ID exact ne sont pas rapprochés fictivement. Un CSV d'en-têtes normalisés est disponible comme format d'entrée de secours. Les ventes ambiguës restent à contrôler.
4. Conserver le registre France/Israël comme preuve de présence. Quand il est validé, relier ses œuvres physiques aux IDs Poykee et aux identifiants d'annonces. Créer les fiches manquantes uniquement à partir du registre validé, avec photos vérifiées ; aucun import client avant la dernière phase.

## Étape suivante : persistance et publication réelle (hors de cette phase)

Après test des rapports réels et validation de l'inventaire, créer une migration séparée et testée : registre de lots d'import avec checksum et provenance, observations append-only par compte/ID/date, liens `listing -> physical_stock_ref + product_id` avec état et preuve, file durable de brouillons de publication révisée et journal idempotent des actions. RLS, accès service-side uniquement et audit des autorisations. Les événements externes bloquent les réservations transactionnellement, puis une file de retraits surveille les autres canaux ; l'absence dans un rapport n'est jamais une vente. Vérifier les résultats de traitement avant de déclarer une action effectuée.

Pour eBay, exporter les modèles Seller Hub officiels propres au compte et à la catégorie, les valider avec jeux de données synthétiques, puis produire les vrais fichiers add/revise/end seulement après contrôle, avec rapport de résultat. Pour Etsy, ajouter la lecture des commandes et les mises à jour autorisées uniquement après test et autorisation. Les annonces partagées restent en demande de réservation avant paiement tant que la synchronisation n'est pas fiable. Ne jamais envoyer de vrais messages, publier, terminer des annonces ou effectuer de paiements dans les tests.

## Tests

`node --test tests/*.test.mjs` : tests sans dépendances des imports, IDs, devises, indice photo, correspondances ambiguës, signaux de ventes, protection des données acheteur, brouillons, doublons et réouverture d'archive. En complément, lancer le build Next.js 16 et contrôler les permissions et le rendu sur ordinateur/tablette/téléphone. Aucun test avec rapports privés réels ou données de clients n'est inclus.

Documentation officielle : https://www.ebay.com/help/selling/file-exchange/seller-hub-reports?id=4096 ; https://developers.etsy.com/documentation/essentials/webhooks/.
