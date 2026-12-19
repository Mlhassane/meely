# meely

Une app SMS simple et chaleureuse, pensée pour remplacer Google Messages **sur Android**.

> Sur iOS, une app tierce ne peut pas gérer les SMS : meely y tourne en **mode démo**
> avec des conversations fictives, pour l'interface.

## Fonctionnalités

- Boîte de réception épurée; appui long : épingler ou bloquer un numéro
- Conversations avec bulles, séparateurs par jour et composeur d'envoi
- Recherche plein texte dans tous les messages
- Notifications des SMS reçus (avec ouverture directe de la conversation)
- Son discret d’envoi Android, désactivable dans les réglages
- Animations légères des nouvelles bulles, compatibles avec « Réduire les animations »
- Blocage de numéros (les SMS bloqués ne notifient plus)
- Thème clair / sombre / système
- Peut devenir **l'app SMS par défaut** d'Android (rôle SMS)

## Architecture

```
App.tsx                  # providers (SafeArea, thème) + Navigator
src/
├── components/          # UI réutilisable (Avatar, bulles, segments…)
├── navigation/          # pile de navigation maison (routes.ts, Navigator.tsx)
├── screens/             # Inbox, Conversation, Search, Settings
├── services/
│   ├── sms.ts           # passerelle unique vers les SMS (natif ou démo)
│   ├── demoData.ts      # données du mode démo (iOS / simulateur)
│   └── storage.ts       # préférence de thème (AsyncStorage)
├── store/               # AppProvider : thème global
├── theme/               # palettes LIGHT / DARK, espacements
├── types/               # types partagés
└── utils/               # téléphone, dates (purs, testés)
android/app/src/main/java/com/meely/sms/
├── MeelySmsModule.kt    # module natif : lecture, envoi, blocage, rôle SMS…
├── SmsReceiver.kt       # SMS_DELIVER (app par défaut) → écrit dans l'inbox
├── SmsReceivedReceiver.kt # SMS_RECEIVED (mode dev, app non par défaut)
├── MmsReceiver.kt       # WAP_PUSH (requis pour être l'app par défaut)
├── RespondViaMessageService.kt # réponse rapide depuis l'écran d'appel
├── NotificationHelper.kt
├── SmsStore.kt          # archives + numéros bloqués (SharedPreferences)
└── SmsEvents.kt         # bus d'événements vers JS
```

## Lancer

```bash
npm start          # terminal 1 : Metro
npm run hot        # terminal 2 : rechargement auto à chaque sauvegarde de fichier
npm run android    # terminal 3 (ou déjà installé) : app sur le téléphone
```

`npm run hot` surveille les fichiers JS/TS et recharge l'app sur le téléphone dès
qu'un fichier est sauvegardé : pas besoin de relancer l'app manuellement.
(Les changements natifs, dans `android/`, nécessitent toujours une reconstruction.)

Au premier lancement sur Android : autoriser les SMS, puis
« Définir » pour devenir l'app SMS par défaut (bannière de la boîte de réception).

## Vérifier

```bash
npx tsc --noEmit
npm test
npm run lint
cd android && ./gradlew :app:assembleDebug
```

## Limites connues (v1)

- **MMS** : reçus mais pas encore décodés (le contenu n'est pas affiché).
- Conversations groupées par numéro : les MMS de groupe ne sont pas reconstitués.
- Pas de RCS (le protocole des « bulles de chat » de Google Messages).
- iOS : interface de démonstration uniquement.
- Suggestions IA : clé utilisateur chiffrée dans le Keystore Android; sur iOS démo, elle reste dans le stockage local de l’app.
