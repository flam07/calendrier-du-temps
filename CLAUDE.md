## Calendrier du temps : règles permanentes

- Cible : Apache Cordova Android (APK installé à la main) ; le même dossier `www/` doit fonctionner ouvert directement dans un navigateur PC.
- Code : HTML, CSS, JavaScript vanilla, scripts classiques (pas de modules ES, pas de framework, pas de bundler).
- Persistance : méthode de l'application musique de David sous Cordova : IndexedDB du WebView, sans plugin de stockage (comme `SimpleMusicDB` dans SimpleMusic) ; `localStorage` dans le navigateur. Tout accès passe par `js/storage.js` (`charger()`, `sauvegarder()`).
- Données : un seul objet JSON versionné (`version`) ; toute évolution du schéma passe par une fonction de migration ; ne jamais supprimer une donnée inconnue.
- Transfert entre appareils : export/import JSON uniquement.
- Ne jamais changer la méthode de sauvegarde sans validation de David.
- Test navigateur : ouvrir `www/index.html`. Build : `cordova build android`. Installation : `cordova run android`.
- Ce qui dépend de l'appareil (persistance, tactile, fichiers) se vérifie sur le téléphone réel.
- Textes de l'interface en français, sans tiret cadratin.
