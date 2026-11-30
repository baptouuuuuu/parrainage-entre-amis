# Le Cercle — parrainage entre amis

Une application en français pour partager des codes de parrainage avec ses amis. Chaque personne crée son compte, invite ses amis par leur identifiant, puis partage ses codes. Une invitation doit être acceptée pour rendre visibles les codes et les coordonnées facultatives (téléphone, Instagram et Facebook). Les codes et les relations peuvent être supprimés ; les codes et le profil peuvent être modifiés.

## Application réelle

Node.js 22.5 ou supérieur est nécessaire. Aucune dépendance externe n'est requise.

```sh
npm start
```

Ouvrir http://localhost:3000. La base SQLite est créée dans `data/app.sqlite` ; sauvegardez ce répertoire régulièrement. `DATA_DIR` permet de choisir un répertoire persistant et `PORT` de choisir le port.

Pour héberger l'application, déployez le serveur Node derrière un proxy HTTPS, avec un stockage persistant pour `DATA_DIR`, et définissez `SECURE_COOKIE=true`. GitHub Pages ne peut pas exécuter ce serveur : il héberge seulement la démo ci-dessous. Avant toute ouverture au public, prévoir notamment une protection contre les tentatives de connexion répétées, la récupération de compte, la suppression/export des données personnelles et une politique de confidentialité adaptée.

Les contacts ne sont **pas** importés depuis Instagram ou Facebook : ces plateformes imposent des autorisations et restrictions spécifiques. Chaque utilisateur renseigne volontairement ses propres coordonnées ; il faut connaître l'identifiant d'un ami pour l'inviter.

## Démo statique

Le dossier `public/` est publié par le workflow GitHub Pages. Sur GitHub Pages, l'application démarre automatiquement en mode démo avec des personnes et codes fictifs. Les modifications restent dans le stockage local du navigateur ; le bouton « Réinitialiser » restaure les données initiales. Aucun compte réel ni serveur ne sont utilisés en démo. Pour l'essayer localement, démarrer le serveur et ouvrir http://localhost:3000/?demo.

Pour activer la publication, sélectionner **GitHub Actions** comme source dans Settings → Pages, puis lancer le workflow « Démo GitHub Pages » si nécessaire. La disponibilité de Pages sur un dépôt privé dépend de l'offre et des paramètres GitHub.

## Vérification

```sh
npm test
```
