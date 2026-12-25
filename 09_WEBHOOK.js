/**
 * ============================================================
 * CinéMaison V4
 * Script : 09_WEBHOOK.gs
 * Rôle   : Point d'entrée Web App — déclenche un ré-enrichissement
 *          IMMÉDIAT d'une fiche depuis l'application (sans dépendre du
 *          cycle programmé toutes les 5 min, donc sans avoir besoin
 *          d'un PC allumé ou du Sheet ouvert). Reçoit aussi les réglages
 *          du résumé quotidien par email (V1.1).
 * Version: 2.35
 *
 * Correctif V2.35 (25/12/2026) : après chaque contrôle (Prime, Netflix, Disney+, Shadowz,
 * Paramount+), envoie le mail "Changements de statut" (39_MAIL_CHANGEMENTS_STATUT.js) quand un
 * film Inclus passe en VOD / Indispo / Abonnement complémentaire. Demandé par Ben.
 *
 *
 * Correctif V2.34 (22/12/2026) : une affiche changée à la main était encore réécrite par celle de
 * TMDb à chaque enregistrement depuis l'app (cas FILM1723 Disclosure Day, 20h42 -> 20h43). Le
 * correctif de 05_ENRICHISSEMENT.js v4.6.8 ne couvrait pas ce chemin : reenrichirParIdSheetV1_
 * mettait identiteModifiee à true sans garder le résultat réel de la comparaison. Il est
 * maintenant mémorisé (identiteReelleModifiee), et seule l'AFFICHE en tient compte : réécrite
 * uniquement si vide ou si l'identité a vraiment changé. Le reste est mis à jour comme avant.
 *
 * Correctif V2.33 (27/10/2026) : nouvelles actions doPost "canalPropositionsLister" et
 * "canalPropositionsAppliquer" (page de choix des changements de statut Canal+, voir
 * 31_CANAL_PROPOSITIONS_STATUTS.js). Nécessite un NOUVEAU DÉPLOIEMENT de l'application web.
 *
 * Correctif V2.32 (26/10/2026) : nouvelle action doPost "alertePageIntrouvableStreaming"
 * (collecteurs Prime/Netflix/Disney+/Shadowz/Paramount+) : une fiche encore dans
 * "Ma liste" dont la page répond 404 ou n'affiche rien de lisible (cas "Breakdown"
 * sur Paramount+) remonte désormais dans un mail dédié. Une même fiche n'est
 * resignalée qu'au bout de 7 jours (mémoire dans les propriétés du script), sauf si
 * elle disparaît de l'alerte puis revient. Voir traiterAlertePageIntrouvableStreamingV1_.
 *
 * Correctif V2.31 (26/10/2026) : nouvelle action doPost "renommerTitresPlateforme"
 * (remplace le Titre de fiches par le titre exact de la plateforme, après
 * validation de Ben dans l'outil local titres-plateformes.js), voir
 * 30_TITRES_PLATEFORME.js.
 *
 * Correctif V2.30 (18/10/2026) : plateforme PARAMOUNT (Paramount+) ajoutée aux
 * listes autorisées (page de détail du contrôle, libellé des mails de suggestions).
 *
 * Correctif V2.29 (14/10/2026) : plateforme SHADOWZ ajoutée aux listes
 * autorisées (page de détail du contrôle, libellé des mails de suggestions).
 *
 * Correctif V2.28 (11/10/2026) : 3 actions de plus (canalReclasserVod,
 * primeNettoyageApercu, primeNettoyageAppliquer), voir 22_ACTIONS_CANAL_APP.js.
 *
 * Correctif V2.27 (11/10/2026) : 4 nouvelles actions doPost CANAL+
 * (canalRecontrolerAVerifier, canalControleComplet, canalEtatControle,
 * canalArreterControle), boutons Réglages > CONTRÔLE CANAL+ ; voir
 * 22_ACTIONS_CANAL_APP.js.
 *
 * Correctif V2.26 (10/10/2026) : le rapport automatique "CANAL+ écarts"
 * réessaie jusqu'à 3 fois (erreur passagère "Expiration du délai de
 * connexion au service Feuilles de calcul").
 *
 * Correctif V2.25 (09/10/2026) : le rapport "CANAL+ écarts" (21_CANAL_ECARTS.js)
 * est envoyé automatiquement après chaque scan Canal+ (canal.js), en plus
 * du bouton dans Réglages.
 *
 * Correctif V2.24 (07/10/2026) : nouveau rapport "CANAL+ écarts" (voir
 * 21_CANAL_ECARTS.js) -- (1) nouvelle action doPost "rapportCanalEcarts"
 * (bouton dans Réglages, via api/update-settings.js) ; (2)
 * traiterAlerteSuggestionsStreamingV1_ mémorise désormais, pour CANAL+,
 * la liste des fiches vues dans Ma Liste (champ idsVus envoyé par
 * canal.js), AVANT les sorties anticipées RAS/anti-doublon.
 *
 * Correctif V2.23 (30/09/2026) : bug important -- traiterAlerteSuggestionsPrimeV1_
 * et traiterAlerteSuggestionsStreamingV1_ ne sauvegardaient JAMAIS le
 * "RAS" (rien à signaler) dans DERNIERES_SUGGESTIONS_PLATEFORMES --
 * les deux branches RAS retournaient avant d'appeler
 * sauvegarderDernieresSuggestionsV1_. Le mail "Écarts plateformes"
 * (18_RAPPORT_ECARTS_PLATEFORMES.gs) continuait donc d'afficher
 * d'anciennes suggestions/ambiguïtés résolues depuis longtemps, à
 * chaque fois qu'un run derrière était "RAS" pour cette plateforme --
 * explique tous les mails obsolètes signalés par Ben ces derniers
 * jours (probablement bien plus que le simple décalage horaire avec
 * le déclencheur automatique 8h, déjà supposé jusqu'ici). Les deux
 * fonctions sauvegardent maintenant explicitement des listes vides
 * dès qu'un RAS est reçu, avant même la vérification anti-doublon.
 *
 * Correctif V2.22 (30/09/2026) : le mail "Détail du contrôle" affiche
 * maintenant l'ancienne date à côté de la nouvelle en cas de
 * changement ("part le ancienne &rarr; nouvelle", nouvelle en gras) --
 * jusqu'ici "(changement)" ne disait jamais vers quoi. Même principe
 * que le mail Canal+ (06_CONNECTEURS_PLATEFORMES.gs). Demandé par Ben
 * pour Prime/Netflix -- voir 11_CONTROLE_PRIME_OFFICIEL.gs et
 * 17_CONTROLE_STREAMING_GENERIQUE.gs (nouveau champ dateRetraitAvant).
 *
 * Correctif V2.21 (29/09/2026) : deux nouvelles actions doPost pour
 * des boutons dans Réglages (app React) -- "lancerControleDoublons"
 * (relance detecterDoublonsFilmsV1 + son mail, sans attendre le
 * déclencheur hebdomadaire) et "renvoyerRapportEcarts" (renvoie le
 * mail "Écarts plateformes" à la demande). Voir
 * api/lancer-rapport-admin.js côté Vercel.
 *
 * Correctif V2.20 (27/09/2026) : second lien "C'est déjà le bon Type"
 * ajouté à côté de "Corriger" dans le mail "Type possiblement
 * incohérent" -- pour le cas inverse où c'est la détection qui se
 * trompe, pas la fiche (ex. "Surveillant!"/"Nine Perfect Strangers",
 * confirmées séries à la main par Ben). Pose TypeConfirme=true sans
 * toucher au champ Type (voir api/confirm.js, page=confirmerTypeActuel,
 * et get-films.js/update-film.js pour le nouveau champ) -- les
 * collecteurs sautent alors cette fiche dans les comparaisons futures
 * au lieu de re-signaler le même faux positif à chaque run.
 *
 * Correctif V2.19 (26/09/2026) : le lien "Corriger" du mail "Type
 * possiblement incohérent" pointait vers baseUrl + "/?film=..&edit=1",
 * qui n'a jamais fonctionné -- l'app ne lit aucun paramètre d'URL de
 * ce genre, le clic ouvrait juste l'accueil (signalé par Ben). Remplacé
 * par le même mécanisme que "VALIDER ET APPLIQUER" -- clic direct, sans
 * repasser par l'app (voir api/confirm.js, page=confirmType).
 *
 * Correctif V2.18 (24/09/2026) : nouvelle action
 * "alerteTypeIncoherentStreaming" (Netflix/Prime/Disney+) -- mail de
 * vérification pour une fiche déjà dans CinéMaison dont le Type
 * (Film/Série) ne correspond pas à ce que la page affiche réellement
 * (estSerie, détecté côté collecteur). Demandé par Ben après le cas
 * "Ted Bundy : Autoportrait d'un tueur", mal étiqueté Film. Lien
 * direct vers la fiche en mode édition dans le mail, aucune correction
 * automatique.
 *
 * Correctif V2.17 (22/09/2026) : dejaTraiteRecemment_ (V2.15) hache
 * désormais la signature (MD5) avant de l'utiliser comme clé de cache
 * -- la clé brute (concaténation de tous les titres d'un lot de
 * suggestions) dépassait la limite de 250 caractères de CacheService
 * dès qu'il y avait une vingtaine de titres, faisant planter le
 * garde-fou anti-doublon lui-même et bloquant totalement l'envoi du
 * mail (constaté sur 27 suggestions Canal+, "Argument trop grand :
 * key"). Comportement du garde-fou inchangé, juste la clé qui change.
 *
 * Correctif V2.16 (18/09/2026) : mail "RAS" (envoyerMailRasSuggestionsV1_)
 * quand une plateforme n'a ni suggestion ni ambiguïté à signaler --
 * avant, rien n'était envoyé dans ce cas, impossible de distinguer
 * "vraiment rien à signaler" d'un script planté avant d'y arriver.
 * Concerne PRIME, NETFLIX, DISNEY et CANAL (les 4 collecteurs
 * appellent désormais systématiquement alerteSuggestionsPrime/
 * Streaming, plus seulement quand il y a du contenu).
 *
 * Correctif V2.15 (18/09/2026) : garde-fou anti-doublon
 * (dejaTraiteRecemment_, via CacheService) sur les 5 actions qui
 * envoient un mail non-idempotent (suggestions Prime/Netflix/Disney,
 * résumé de contrôle Prime/Netflix/Disney, statut inconnu) --
 * corrige des mails reçus en double/triple quand lib-webhook.js (côté
 * collecteurs Node) réessaie un appel dont la réponse n'est pas
 * revenue proprement côté client, alors qu'Apps Script avait déjà
 * fini de le traiter.
 *
 * Correctif V2.14 (17/09/2026) : ajout de la plateforme et de la durée
 * à côté du titre de chaque fiche suspecte, dans le mail de
 * vérification Letterboxd -- aide à repérer d'un coup d'œil un
 * doublon/une confusion entre deux films.
 *
 * Correctif V2.13 (17/09/2026) : ajout d'un lien "Corriger dans l'app"
 * par fiche suspecte, à côté de "C'est la bonne URL" -- ouvre
 * directement la fiche concernée en mode édition dans l'app
 * (App.jsx, lien profond ?film=ID&edit=1), sans avoir à la rechercher
 * à la main.
 *
 * Correctif V2.12 (17/09/2026) : le mail de vérification Letterboxd
 * (traiterRapportVerificationLetterboxdV1_) affiche maintenant la
 * vignette de chaque fiche (même gabarit que le rapport d'écarts) et
 * ajoute un lien "C'est la bonne URL" par fiche, qui l'exclut des
 * prochains audits tant que son URL ne change pas (voir
 * lib/letterboxd-ignores.js côté Vercel).
 *
 * Correctif V2.11 (16/09/2026) : nouvelle action
 * "rapportVerificationLetterboxd" -- reçoit la liste des fiches
 * suspectes trouvées par scripts/verifier-urls-letterboxd.js (GitHub
 * Actions, déclenchement manuel, voir ce script pour le contexte
 * complet) et envoie un mail récapitulatif via le service
 * "AlerteTechnique". Ne corrige rien automatiquement -- voir
 * traiterRapportVerificationLetterboxdV1_.
 *
 * Correctif V2.10 (15/09/2026) : "REDEMANDER UNE VÉRIFICATION" (bouton
 * app) échouait très régulièrement avec "Un autre enrichissement est
 * déjà en cours" -- une seule tentative (90s max d'attente sur le
 * verrou), alors que les cycles automatiques (enrichirLetterboxdEnAttenteV4
 * notamment) tournent parfois plus longtemps que ça, surtout avec les
 * ralentissements Letterboxd. traiterFileReenrichissementWebhookV1 fait
 * maintenant jusqu'à 3 tentatives avec pause entre chacune, avant
 * d'abandonner pour de bon. Attention : sur "Redemander en masse" (si
 * plusieurs fiches en file), le pire des cas peut désormais approcher
 * la limite d'exécution de 6 min d'Apps Script -- à surveiller si ce
 * bouton est utilisé sur beaucoup de fiches à la fois.
 *
 * Correctif V2.9 (13/09/2026) : nouvelle page "Voir le détail" sur le
 * mail de contrôle (Prime/Netflix/Disney+) -- ajout d'un doGet(e)
 * (n'existait pas jusqu'ici, seul doPost était utilisé), qui affiche
 * le détail par catégorie (affiche/titre/durée/type) de la dernière
 * simulation, avec un menu déroulant par catégorie (vraie page web,
 * pas de limite JS comme dans un mail). Le détail est sauvegardé dans
 * le nouvel onglet DERNIER_DETAIL_CONTROLE à chaque simulation.
 *
 * Correctif V2.8 (12/09/2026) : nouvelle action
 * "alerteAnomalieScraping" -- point 4 du plan de fiabilisation. Un
 * collecteur (prime.js/netflix.js/disney.js) qui trouve beaucoup moins
 * de fiches que son dernier run réussi envoie maintenant un mail
 * d'alerte au lieu d'échouer silencieusement.
 *
 * Correctif V2.7 (11/09/2026) : construireHtmlSuggestionsPrimeV1_
 * affichait toujours "PRIME" et "Prime Video" en dur dans l'en-tête et
 * le texte d'intro du mail, même pour les suggestions Netflix/Disney+
 * (constaté en usage réel -- le sujet du mail était correct, mais pas
 * le contenu). Accepte maintenant un 3e paramètre plateforme. Même
 * correctif sur la section ambiguïtés, qui ne lisait que
 * dureePrimeMinutes (jamais dureeNetflixMinutes/dureeDisneyMinutes).
 *
 * Correctif V2.6 (11/09/2026) : relancerVerificationEtMailManuelV1() --
 * secours quand l'appel webhook depuis prime.js/netflix.js/disney.js
 * échoue en "fetch failed" (constaté en usage réel : le round-trip
 * réseau prend trop de temps sur les gros volumes -- CONTROLE_PRIME/
 * NETFLIX avec 200+ lignes ont échoué, CONTROLE_DISNEY avec 83 lignes
 * est passé sans souci). L'écriture dans CONTROLE_<PLATEFORME> avait
 * déjà réussi dans ce cas (c'est bien un problème sur cet appel
 * précis, rien n'est perdu) -- cette fonction relance la simulation +
 * le mail SANS repasser par le réseau (appel direct, depuis l'éditeur).
 *
 * Correctif V2.5 (10/09/2026) : traiterAlerteSuggestionsPrimeV1_ et
 * traiterAlerteSuggestionsStreamingV1_ sauvegardent maintenant aussi
 * leurs données dans DERNIERES_SUGGESTIONS_PLATEFORMES (nouvelle
 * fonction sauvegarderDernieresSuggestionsV1_, dans le nouveau fichier
 * 18_RAPPORT_ECARTS_PLATEFORMES.gs) -- alimente le rapport quotidien
 * d'écarts entre CinéMaison et les plateformes. N'affecte pas l'envoi
 * des mails de suggestions existants, purement additif.
 *
 * Correctif V2.4 (10/09/2026) : 4 nouvelles actions pour Netflix/Disney+,
 * équivalents génériques des actions Prime déjà existantes (paramétrées
 * par corps.plateforme au lieu d'un fichier dédié par plateforme) --
 * dépendent de 17_CONTROLE_STREAMING_GENERIQUE.gs (nouveau fichier) :
 * - "alerteSuggestionsStreaming" : équivalent de "alerteSuggestionsPrime".
 * - "lancerVerificationControleStreaming" : équivalent de
 *   "lancerVerificationControlePrime" -- appelée par netflix.js/disney.js
 *   juste après un envoi réussi vers CONTROLE_NETFLIX/CONTROLE_DISNEY.
 * - "appliquerControleStreaming" : équivalent de "appliquerControlePrime"
 *   -- appelée par api/controle-streaming.js (Vercel) suite à un vrai
 *   clic sur la page de confirmation.
 * - "alerteStatutInconnuStreaming" : nouvelle (n'existe pas côté Prime)
 *   -- mail de vérification manuelle pour les fiches qu'un collecteur
 *   n'a pas su classer (aucun équivalent Prime, dont les statuts sont
 *   déjà tous couverts par motifs connus).
 * Réutilise pour l'instant la même liste de destinataires que Prime
 * ("AjoutAutoPrime") -- à séparer plus tard si besoin (nouvelle colonne
 * dans DESTINATAIRES_EMAIL), aucune migration requise pour l'instant.
 * Rien de ce qui concerne Prime n'a été modifié.
 *
 * Correctif V2.3 (08/09/2026) : lien "Fusionner avec une fiche
 * existante" ajouté à chaque suggestion -- pour les titres Prime écrits
 * différemment du Sheet (donc jamais matchés automatiquement), qui se
 * retrouvaient à tort dans "Ignorer" alors qu'ils sont bien déjà suivis
 * dans CinéMaison. Ouvre une page de recherche (api/confirm.js,
 * page=merge) qui lie le titre à l'ID choisi (onglet PRIME_IGNORES,
 * type ALIAS).
 *
 * Correctif V2.2 (08/09/2026) : mail "CONTRÔLE PRIME" -- le résumé
 * (Contrôles valides, Dates validées...) s'affichait collé au chiffre
 * (ex: "Contrôles valides198") -- flex/justify-content:space-between
 * pas fiable dans les clients mail. Remplacé par un tableau HTML
 * classique.
 *
 * Correctif V2.1 (07/09/2026) : rien n'appelait jamais resoudreErreur_
 * pour le module "ENRICHISSEMENT" -- une erreur WEBHOOK_APP restait
 * ACTIVE indéfiniment même après une relance réussie juste après. Une
 * relance immédiate réussie referme maintenant sa propre erreur.
 *
 * Correctif V2.0 (07/09/2026) :
 * 2 nouvelles actions pour valider CONTROLE_PRIME sans repasser par
 * l'éditeur Apps Script :
 * - "lancerVerificationControlePrime" : appelée par prime.js juste après
 *   un envoi réussi vers CONTROLE_PRIME. Lance
 *   verifierResultatsPrimeOfficielSansEcriture() (SIMULATION), envoie le
 *   résumé complet par mail avec un bouton "VALIDER ET APPLIQUER" (le
 *   lien, construit par prime.js, est transmis tel quel -- pas de mot
 *   de passe à deviner côté Apps Script).
 * - "appliquerControlePrime" : appelée par api/appliquer-controle-
 *   prime.js (Vercel) suite à un vrai clic sur la page de confirmation.
 *   Lance appliquerResultatsPrimeOfficiel() pour de vrai (ÉCRITURE).
 * Dépendances : 00_CONFIG.gs, 01_UTILS.gs, 02_TMDB.gs, 03_LETTERBOXD.gs,
 *               05_ENRICHISSEMENT.gs, 10_DIGEST_EMAIL.gs
 *
 * PRINCIPE :
 * L'app (via api/update-film.js) appelle cette Web App en HTTP POST juste
 * après avoir modifié Titre / Année / URLLetterboxd, ou après un clic sur
 * "Redemander une vérification". doPost() ne fait QUE mettre la fiche en
 * file d'attente et répond immédiatement (quelques centaines de ms) — le
 * vrai travail (appels TMDb/Letterboxd, qui peuvent prendre plusieurs
 * secondes) se fait 2 secondes plus tard via un déclencheur éphémère, pour
 * ne jamais risquer de faire expirer la requête HTTP de l'app le temps
 * que Vercel attend une réponse.
 *
 * V1.1 : doPost() accepte aussi un second type de requête — un corps avec
 * "action": "updateDigestSettings" — utilisé par api/update-settings.js
 * pour écrire les réglages du résumé quotidien (10_DIGEST_EMAIL.gs) via
 * ecrireConfig_, sans jamais faire deviner à Vercel la structure exacte
 * de l'onglet CONFIG.
 *
 * Correctif V1.9 (06/09/2026) :
 * Ajout des liens "Ignorer" (suggestions) et "Validé, c'est normal"
 * (ambiguïtés) dans le mail -- écrivent dans l'onglet PRIME_IGNORES via
 * api/write-prime-ignore.js (Vercel), lu par prime.js à chaque run.
 * Sans clic sur l'un de ces boutons (ou "+ Ajouter"), un titre continue
 * maintenant à revenir dans les mails suivants au lieu de disparaître
 * tout seul après une seule mention.
 *
 * Correctif V1.8 (06/09/2026) :
 * Le mail de suggestions Prime inclut maintenant une section "AMBIGUÏTÉS
 * À VÉRIFIER" (titres qui correspondent à plusieurs fiches CinéMaison,
 * durée insuffisante pour départager) -- ces cas ne remontaient nulle
 * part avant, perdus dans la console à la fermeture de PowerShell.
 *
 * Correctif V1.7 (06/09/2026) :
 * Mail de suggestions Prime : ajout de l'affiche (vignette) et de la
 * durée à côté de chaque titre, même mise en page que le digest
 * quotidien (10_DIGEST_EMAIL.gs).
 *
 * Correctif V1.6 (06/09/2026) :
 * Chaque suggestion du mail a maintenant un bouton "+ AJOUTER À
 * CINÉMAISON" qui pointe vers api/suggestion-confirm.js (page de
 * confirmation Vercel, PAS ce fichier) -- l'ajout se fait entièrement
 * côté Vercel, ce fichier ne fait toujours qu'envoyer le mail.
 *
 * Correctif V1.5 (06/09/2026) :
 * Action renommée "alerteAjoutAutoPrime" -> "alerteSuggestionsPrime" --
 * prime.js (V2.12) n'auto-crée plus rien dans le Sheet (un test réel a
 * créé plusieurs fiches non voulues), il ne fait plus que suggérer par
 * mail. Contenu de l'email adapté en conséquence (lien vers la fiche
 * Prime, mention explicite que rien n'a été écrit).
 *
 * Correctif V1.4 (06/09/2026) :
 * Nouvelle action "alerteAjoutAutoPrime" -- appelée directement par
 * prime.js (pas via Vercel) en fin d'exécution s'il a auto-créé des
 * fiches pour des titres Prime sans correspondance CinéMaison. Envoie
 * UN SEUL mail récapitulatif pour tout le lot via
 * destinatairesPourService_("AjoutAutoPrime").
 *
 * Correctif V1.2 :
 * Erreur récurrente observée en journal ("ENRICHISSEMENT | WEBHOOK_APP |
 * Échec relance immédiate... Un autre enrichissement est déjà en
 * cours."). Cause identifiée : LockService.getScriptLock() est un verrou
 * GLOBAL À TOUT LE PROJET, pas propre à chaque fonction — or
 * 05_ENRICHISSEMENT.gs prend ce même verrou à 6 endroits différents pour
 * ses contrôles périodiques (toutes les quelques minutes), certains
 * pouvant le garder jusqu'à 120 secondes. reenrichirParIdSheetV1_
 * n'attendait que 30 secondes avant d'abandonner — largement insuffisant
 * si le webhook se déclenche pile pendant un de ces contrôles. Comme ce
 * traitement est déjà entièrement asynchrone (le déclencheur éphémère
 * tourne 2s après la réponse HTTP déjà envoyée à l'app, Ben n'attend rien
 * en direct), attendre plus longtemps ne dégrade aucune expérience
 * utilisateur. Délai porté de 30s à 90s. empilerReenrichissementWebhookV1_
 * (mise en file, opération courte) porté de 10s à 20s par la même
 * précaution, avec la même marge de sécurité raisonnable.
 *
 * Correctif V1.3 :
 * Le délai de 20s (V1.2) sur empilerReenrichissementWebhookV1_ dépassait
 * les 8 secondes que update-film.js/update-settings.js attendent avant
 * d'abandonner l'appel HTTP (AbortController côté Vercel) -- en cas de
 * verrou occupé, Vercel se déconnectait avant de savoir si la mise en
 * file avait réussi. Ramené à 5s, largement sous la limite Vercel.
 * reenrichirParIdSheetV1_ (90s) n'est pas concerné : il tourne 2s après
 * la réponse HTTP déjà envoyée, totalement déconnecté du délai Vercel.
 *
 * MISE EN PLACE (à faire une seule fois, manuellement) :
 * 1. Dans le Sheet CONFIG, ajoute une ligne "WebhookSecret" avec une valeur
 *    secrète de ton choix (une longue chaîne aléatoire suffit).
 * 2. Dans l'éditeur Apps Script : Déployer > Nouveau déploiement.
 *    Type : Application Web.
 *    Exécuter en tant que : Moi.
 *    Qui a accès : Tout le monde.
 * 3. Copie l'URL de déploiement obtenue (se termine par /exec).
 * 4. Sur Vercel, ajoute ces deux variables d'environnement (Production) :
 *      ENRICH_WEBHOOK_URL = l'URL copiée à l'étape 3
 *      ENRICH_WEBHOOK_SECRET = la même valeur que WebhookSecret (étape 1)
 * 5. Redéploie api/update-film.js et dépose api/update-settings.js.
 *
 * Si tu modifies ce fichier plus tard, il faut créer une NOUVELLE version
 * de déploiement (Déployer > Gérer les déploiements > crayon > Nouvelle
 * version) pour que le changement soit pris en compte — l'URL /exec reste
 * la même d'une version à l'autre.
 * ============================================================
 */

const WEBHOOK_REENRICH_QUEUE_PROP_V1 = "CINEMAISON_WEBHOOK_REENRICH_QUEUE_V1";
const WEBHOOK_REENRICH_HANDLER_V1 = "traiterFileReenrichissementWebhookV1";

/**
 * Point d'entrée HTTP POST. Neuf formes de corps JSON acceptées :
 *   1. { "secret": "...", "id": "FILM0123" }
 *      -> ré-enrichissement immédiat (inchangé depuis V1.0).
 *   2. { "secret": "...", "action": "updateDigestSettings",
 *        "actif": true|false, "seuilJours": 7, "destinataires": "a@x.com,b@y.com" }
 *      -> met à jour les réglages du résumé quotidien par email.
 *   3. { "secret": "...", "action": "alerteSuggestionsPrime",
 *        "fiches": [...], "ambiguites": [...] }
 *      -> envoie le mail de suggestions/ambiguïtés Prime (appelé par
 *      prime.js, en direct). N'écrit rien dans le Sheet.
 *   4. { "secret": "...", "action": "lancerVerificationControlePrime",
 *        "confirmUrl": "https://cinemaison-v2.vercel.app/api/controle-prime-confirm?pw=..." }
 *      -> lance la SIMULATION (verifierResultatsPrimeOfficielSansEcriture),
 *      envoie le résumé + bouton "Valider et appliquer" par mail
 *      (appelé par prime.js, en direct).
 *   5. { "secret": "...", "action": "appliquerControlePrime" }
 *      -> lance l'ÉCRITURE réelle (appliquerResultatsPrimeOfficiel),
 *      appelé par api/appliquer-controle-prime.js (Vercel) suite à un
 *      vrai clic sur la page de confirmation.
 *   6. { "secret": "...", "action": "alerteSuggestionsStreaming",
 *        "plateforme": "NETFLIX"|"DISNEY", "fiches": [...], "ambiguites": [...] }
 *      -> équivalent générique de la forme 3, pour Netflix/Disney+
 *      (appelé par netflix.js/disney.js, en direct). V2.4 (10/09/2026).
 *   7. { "secret": "...", "action": "lancerVerificationControleStreaming",
 *        "plateforme": "NETFLIX"|"DISNEY", "confirmUrl": "..." }
 *      -> équivalent générique de la forme 4. V2.4 (10/09/2026).
 *   8. { "secret": "...", "action": "appliquerControleStreaming",
 *        "plateforme": "NETFLIX"|"DISNEY" }
 *      -> équivalent générique de la forme 5, appelé par api/controle-
 *      streaming.js (Vercel). V2.4 (10/09/2026).
 *   9. { "secret": "...", "action": "alerteStatutInconnuStreaming",
 *        "plateforme": "NETFLIX"|"DISNEY", "fiches": [{titre, url}, ...] }
 *      -> mail de vérification manuelle pour les fiches qu'un collecteur
 *      n'a pas su classer (aucun équivalent Prime). V2.4 (10/09/2026).
 *   10. { "secret": "...", "action": "alerteAnomalieScraping",
 *        "plateforme": "PRIME"|"NETFLIX"|"DISNEY", "nombreActuel": 12,
 *        "nombreAttendu": 258, "dateDernierRun": "..." }
 *      -> mail d'alerte quand un collecteur trouve beaucoup moins de
 *      fiches que son dernier run réussi (appelé par prime.js/
 *      netflix.js/disney.js, en direct). V2.8 (12/09/2026).
 */
function doPost(e) {
  try {
    const corps = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const secret = String(corps.secret || "");
    const secretAttendu = String(lireConfig_("WebhookSecret", ""));

    if (!secretAttendu || secret !== secretAttendu) {
      return reponseJsonWebhook_({ ok: false, error: "Secret incorrect" }, 401);
    }

    if (corps.action === "updateDigestSettings") {
      return traiterMiseAJourReglagesDigestV1_(corps);
    }

    // NOUVEAU (29/09/2026) -- deux boutons dans Réglages (app React) :
    // relancer le contrôle doublons + son mail hebdomadaire à la
    // demande, et renvoyer le mail "Écarts plateformes" sans attendre
    // le déclencheur quotidien de 8h. Appelés via api/lancer-rapport-admin.js
    // (Vercel). genererEtEnvoyerRapportDoublonsV1 vit dans
    // 16_DIAGNOSTIC_DOUBLONS.gs, genererEtEnvoyerRapportEcartsV1 dans
    // 18_RAPPORT_ECARTS_PLATEFORMES.gs -- appelables ici tel quel, même
    // projet Apps Script, même espace de noms global.
    if (corps.action === "lancerControleDoublons") {
      return traiterLancerControleDoublonsV1_(corps);
    }

    if (corps.action === "renvoyerRapportEcarts") {
      return traiterRenvoyerRapportEcartsV1_(corps);
    }

    // NOUVEAU (07/10/2026) -- rapport "CANAL+ écarts" (21_CANAL_ECARTS.js).
    if (corps.action === "rapportCanalEcarts") {
      return traiterRapportCanalEcartsV1_(corps);
    }

    // NOUVEAU (25/11/2026) -- mail "CANAL+ favoris" envoyé par canal.js
    // (--favoris), voir 37_CANAL_FAVORIS.js.
    if (corps.action === "alerteFavorisCanal") {
      return traiterAlerteFavorisCanalV1_(corps);
    }

    // NOUVEAU (11/10/2026) -- actions CANAL+ lançables depuis l'application
    // (Réglages > CONTRÔLE CANAL+), voir 22_ACTIONS_CANAL_APP.js.
    if (["canalRecontrolerAVerifier", "canalControleComplet", "canalEtatControle", "canalArreterControle", "canalReclasserVod", "primeNettoyageApercu", "primeNettoyageAppliquer"].indexOf(corps.action) !== -1) {
      return traiterCanalActionAppV1_(corps);
    }

    // NOUVEAU (26/10/2026) -- renommage de fiches validé dans l'outil local
    // titres-plateformes.js, voir 30_TITRES_PLATEFORME.js.
    if (corps.action === "canalPropositionsLister") {
      return traiterCanalPropositionsListerV1_();
    }

    if (corps.action === "canalPropositionsAppliquer") {
      return traiterCanalPropositionsAppliquerV1_(corps);
    }

    if (corps.action === "renommerTitresPlateforme") {
      return traiterRenommerTitresPlateformeV1_(corps);
    }

    if (corps.action === "alerteSuggestionsPrime") {
      return traiterAlerteSuggestionsPrimeV1_(corps);
    }

    if (corps.action === "lancerVerificationControlePrime") {
      return traiterLancerVerificationControlePrimeV1_(corps);
    }

    if (corps.action === "appliquerControlePrime") {
      return traiterAppliquerControlePrimeV1_(corps);
    }

    if (corps.action === "alerteSuggestionsStreaming") {
      return traiterAlerteSuggestionsStreamingV1_(corps);
    }

    if (corps.action === "lancerVerificationControleStreaming") {
      return traiterLancerVerificationControleStreamingV1_(corps);
    }

    if (corps.action === "appliquerControleStreaming") {
      return traiterAppliquerControleStreamingV1_(corps);
    }

    if (corps.action === "alerteStatutInconnuStreaming") {
      return traiterAlerteStatutInconnuStreamingV1_(corps);
    }

    if (corps.action === "alerteTypeIncoherentStreaming") {
      return traiterAlerteTypeIncoherentStreamingV1_(corps);
    }

    // NOUVEAU (26/10/2026) -- page introuvable (404) ou vide, voir
    // traiterAlertePageIntrouvableStreamingV1_.
    if (corps.action === "alertePageIntrouvableStreaming") {
      return traiterAlertePageIntrouvableStreamingV1_(corps);
    }

    if (corps.action === "alerteAnomalieScraping") {
      return traiterAlerteAnomalieScrapingV1_(corps);
    }

    // NOUVEAU (16/09/2026) -- appelé par scripts/verifier-urls-letterboxd.js
    // (GitHub Actions, déclenchement manuel) via la nouvelle route Vercel
    // api/rapport-verification-letterboxd.js -- voir traiterRapportVerificationLetterboxdV1_
    // pour le détail.
    if (corps.action === "rapportVerificationLetterboxd") {
      return traiterRapportVerificationLetterboxdV1_(corps);
    }

    const id = safeTrim_(corps.id || "");
    if (!id) {
      return reponseJsonWebhook_({ ok: false, error: "id manquant" }, 400);
    }

    empilerReenrichissementWebhookV1_(id);
    return reponseJsonWebhook_({ ok: true, queued: true, id: id });
  } catch (err) {
    return reponseJsonWebhook_({ ok: false, error: String(err) }, 500);
  }
}

/**
 * Point d'entrée HTTP GET -- ajouté le 13/09/2026 (doPost existait déjà,
 * jamais de doGet jusqu'ici). Une seule page pour l'instant :
 * ?page=details&plateforme=PRIME|NETFLIX|DISNEY&pw=... -- affiche le
 * détail par catégorie (affiche/titre/durée/type) de la dernière
 * simulation de contrôle, avec un menu déroulant par catégorie. Lien
 * "VOIR LE DÉTAIL" dans le mail de contrôle (construireHtmlResumeControle...).
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.page !== "details") {
    return HtmlService.createHtmlOutput("<p>Page inconnue.</p>");
  }

  const motDePasse = String(lireConfig_("AddFilmPassword", ""));
  if (!motDePasse || String(params.pw || "") !== motDePasse) {
    return HtmlService.createHtmlOutput("<p>Mot de passe manquant ou invalide.</p>");
  }

  const plateforme = String(params.plateforme || "").trim().toUpperCase();
  if (["PRIME", "NETFLIX", "DISNEY", "SHADOWZ", "PARAMOUNT"].indexOf(plateforme) === -1) {
    return HtmlService.createHtmlOutput("<p>Plateforme inconnue.</p>");
  }

  return HtmlService.createHtmlOutput(construirePageDetailControleV1_(plateforme))
    .setTitle("CinéMaison - Détail contrôle " + plateforme)
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

/**
 * Sauvegarde (remplace) le détail par catégorie d'UNE plateforme dans
 * l'onglet DERNIER_DETAIL_CONTROLE -- toujours la dernière simulation
 * en date, jamais un historique. Même principe que
 * sauvegarderDernieresSuggestionsV1_ (18_RAPPORT_ECARTS_PLATEFORMES.gs) :
 * une ligne par fiche, données complètes en JSON plutôt qu'une colonne
 * par champ (plus simple à faire évoluer).
 */
function sauvegarderDernierDetailControleV1_(plateforme, details) {
  const NOM_FEUILLE = "DERNIER_DETAIL_CONTROLE";
  const classeur = SpreadsheetApp.getActiveSpreadsheet();
  let feuille = classeur.getSheetByName(NOM_FEUILLE);
  const entete = ["Plateforme", "Categorie", "DonneesJSON", "DateEnregistrement"];

  if (!feuille) {
    feuille = classeur.insertSheet(NOM_FEUILLE);
    feuille.getRange(1, 1, 1, entete.length).setValues([entete]).setFontWeight("bold");
  }

  const maintenant = new Date();
  const lignesConservees = [];
  if (feuille.getLastRow() >= 2) {
    const donnees = feuille.getRange(2, 1, feuille.getLastRow() - 1, entete.length).getValues();
    donnees.forEach(function (ligne) {
      if (String(ligne[0] || "").trim() !== plateforme) lignesConservees.push(ligne);
    });
  }

  const nouvellesLignes = [];
  ["changementsStatut", "ajoutsPlateformes", "sansAlerte", "conflitsProteges", "datesValidees", "ignores", "erreurs"].forEach(function (categorie) {
    (details[categorie] || []).forEach(function (f) {
      nouvellesLignes.push([plateforme, categorie, JSON.stringify(f), maintenant]);
    });
  });

  const toutesLesLignes = lignesConservees.concat(nouvellesLignes);
  feuille.getRange(2, 1, Math.max(feuille.getMaxRows() - 1, 1), entete.length).clearContent();
  if (toutesLesLignes.length > 0) {
    feuille.getRange(2, 1, toutesLesLignes.length, entete.length).setValues(toutesLesLignes);
  }
}

/** Construit l'URL de la page de détail pour une plateforme donnée. */
function construireLienDetailControleV1_(plateforme) {
  const motDePasse = String(lireConfig_("AddFilmPassword", ""));
  return ScriptApp.getService().getUrl() +
    "?page=details&plateforme=" + encodeURIComponent(plateforme) +
    "&pw=" + encodeURIComponent(motDePasse);
}

const LIBELLES_CATEGORIES_DETAIL_V1 = {
  // NOUVEAU (15/11/2026) -- rubrique dédiée, demandée par Ben : les fiches
  // dont la date a changé, avec "ancienne -> nouvelle". Calculée à partir de
  // datesValidees (champ "changee") -- voir construirePageDetailControleV1_.
  changementsDate: "Changements de date",
  changementsStatut: "Changements de statut (Indispo / VOD...)",
  ajoutsPlateformes: "Ajouts de plateforme",
  datesValidees: "Dates validées",
  sansAlerte: "Sans alerte",
  conflitsProteges: "Conflits d'autre source protégés",
  ignores: "Ignorés",
  erreurs: "Erreurs",
};

/**
 * Relit DERNIER_DETAIL_CONTROLE pour une plateforme et construit une
 * page HTML autonome (vraie page web, pas un mail -- le JavaScript
 * fonctionne normalement ici) avec un menu déroulant par catégorie.
 */
function construirePageDetailControleV1_(plateforme) {
  const classeur = SpreadsheetApp.getActiveSpreadsheet();
  const feuille = classeur.getSheetByName("DERNIER_DETAIL_CONTROLE");
  const parCategorie = { changementsDate: [], changementsStatut: [], ajoutsPlateformes: [], datesValidees: [], sansAlerte: [], conflitsProteges: [], ignores: [], erreurs: [] };

  if (feuille && feuille.getLastRow() >= 2) {
    const donnees = feuille.getRange(2, 1, feuille.getLastRow() - 1, 4).getValues();
    donnees.forEach(function (ligne) {
      if (String(ligne[0] || "").trim() !== plateforme) return;
      const categorie = String(ligne[1] || "").trim();
      if (!parCategorie[categorie]) return;
      try {
        parCategorie[categorie].push(JSON.parse(ligne[2]));
      } catch (e) {
        // ligne corrompue -- ignorée, pas bloquant
      }
    });
  }

  // NOUVEAU (15/11/2026) -- les fiches de "Dates validées" dont la date a
  // changé sont aussi regroupées dans une rubrique à part (elles restent
  // dans "Dates validées" pour que le total corresponde au résumé du mail).
  parCategorie.changementsDate = parCategorie.datesValidees.filter(function (f) { return f && f.changee; });

  const sections = Object.keys(LIBELLES_CATEGORIES_DETAIL_V1).map(function (categorie) {
    const fiches = parCategorie[categorie];
    if (fiches.length === 0) return "";

    const lignesFiches = fiches.map(function (f) {
      const vignette = f.affiche
        ? '<img src="' + f.affiche + '" width="46" height="69" style="border-radius:4px;object-fit:cover;flex-shrink:0;margin-right:12px">'
        : '<div style="width:46px;height:69px;border-radius:4px;background:#E3D9C4;flex-shrink:0;margin-right:12px"></div>';
      const sousLignes = [];
      if (f.type) sousLignes.push(f.type);
      if (f.duree) sousLignes.push(f.duree);
      if (f.plateforme) sousLignes.push(f.plateforme);
      // MODIFIÉ (30/09/2026) -- affiche maintenant l'ancienne date en
      // plus de la nouvelle en cas de changement (ancienne &rarr;
      // nouvelle, nouvelle en gras) -- même principe que le mail
      // Canal+ (construireFicheModificationCanalV1_,
      // 06_CONNECTEURS_PLATEFORMES.gs). "(changement)" ne disait
      // jusqu'ici jamais vers quoi. Demandé par Ben pour Prime/Netflix.
      // 25/11/2026 : "arrive le" pour une date d'arrivée (Prime "Bientôt
      // disponible", champ arrivee posé par 11_CONTROLE_PRIME_OFFICIEL.js).
      const verbeDate = f.arrivee ? "arrive le " : "part le ";
      // 26/11/2026 : dates AAAA-MM-JJ -> JJ/MM/AAAA dans le mail (déjà au
      // format français = laissées telles quelles).
      const dateFr_ = function (d) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "").trim());
        return m ? m[3] + "/" + m[2] + "/" + m[1] : d;
      };
      if (f.dateRetrait) {
        if (f.changee && f.dateRetraitAvant) {
          sousLignes.push(
            verbeDate + dateFr_(f.dateRetraitAvant) + ' &rarr; <span style="font-weight:bold">' + dateFr_(f.dateRetrait) + "</span>"
          );
        } else {
          // MODIFIÉ (15/11/2026) -- sans ancienne date (première date posée
          // sur la fiche), dit-le clairement au lieu d'un "(changement)" muet.
          sousLignes.push(
            f.changee
              ? verbeDate + '<span style="color:#9A9182">vide</span> &rarr; <span style="font-weight:bold">' + dateFr_(f.dateRetrait) + "</span>"
              : verbeDate + dateFr_(f.dateRetrait)
          );
        }
      }
      if (f.raison) sousLignes.push(f.raison);
      if (f.raisonConflit) sousLignes.push(f.raisonConflit);
      return '<div style="display:flex;align-items:flex-start;padding:8px 0;border-bottom:1px solid #EFE7D6">' +
        vignette +
        '<div style="font-family:Arial,sans-serif">' +
        '<div style="font-size:13px;color:#3A2E22;font-weight:bold">' + (f.titre || f.id) + '</div>' +
        '<div style="font-size:11.5px;color:#9A9182;margin-top:2px">' + sousLignes.join(" &middot; ") + '</div>' +
        '</div></div>';
    }).join("");

    return (
      '<details style="margin-top:10px">' +
      '<summary style="font-family:Arial,sans-serif;font-size:13px;font-weight:bold;color:#3A2E22;cursor:pointer;padding:8px 0">' +
      LIBELLES_CATEGORIES_DETAIL_V1[categorie] + ' (' + fiches.length + ')' +
      '</summary>' +
      lignesFiches +
      '</details>'
    );
  }).join("");

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#F5EFE0">' +
    '<div style="background:#F5EFE0;padding:24px 12px;min-height:100vh">' +
    '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;' +
    'max-width:600px;margin:0 auto;font-family:Georgia,serif">' +
    '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
    '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
    'DÉTAIL DU CONTRÔLE &middot; ' + plateforme + '</div>' +
    '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
    (sections || '<p style="font-family:Arial,sans-serif;font-size:13px;color:#9A9182">Aucune donnée -- lance un contrôle d\'abord.</p>') +
    '</div></div></body></html>'
  );
}

/**
 * Écrit les réglages du résumé quotidien dans CONFIG via ecrireConfig_ —
 * jamais d'écriture directe de cellule depuis Vercel, pour ne dépendre
 * que de la logique déjà fiable côté Apps Script.
 */
/**
 * NOUVEAU (29/09/2026) -- boutons Réglages "Lancer contrôle doublons"
 * et "Renvoyer le mail écarts plateformes" (app React, voir
 * api/lancer-rapport-admin.js). Chacune appelle directement la
 * fonction existante -- aucune nouvelle logique de détection, juste
 * un déclenchement à la demande en plus du déclencheur automatique.
 */
function traiterLancerControleDoublonsV1_(corps) {
  try {
    genererEtEnvoyerRapportDoublonsV1();
    return reponseJsonWebhook_({ ok: true });
  } catch (err) {
    return reponseJsonWebhook_({ ok: false, error: String(err) }, 500);
  }
}

function traiterRenvoyerRapportEcartsV1_(corps) {
  try {
    genererEtEnvoyerRapportEcartsV1();
    return reponseJsonWebhook_({ ok: true });
  } catch (err) {
    return reponseJsonWebhook_({ ok: false, error: String(err) }, 500);
  }
}

function traiterRapportCanalEcartsV1_(corps) {
  try {
    const resume = genererEtEnvoyerRapportCanalEcartsV1();
    return reponseJsonWebhook_({ ok: true, resume: resume });
  } catch (err) {
    return reponseJsonWebhook_({ ok: false, error: String(err) }, 500);
  }
}

function traiterMiseAJourReglagesDigestV1_(corps) {
  const actif = corps.actif === true ? "OUI" : "NON";
  const seuilJours = Number(corps.seuilJours);
  const destinataires = String(corps.destinataires || "").trim();

  ecrireConfig_("DigestEmailActif", actif);
  if (Number.isFinite(seuilJours) && seuilJours > 0) {
    ecrireConfig_("DigestEmailSeuilJours", String(Math.round(seuilJours)));
  }

  // Garde toujours l'ancienne clé à jour (repli si la matrice n'existe
  // pas ou est supprimée un jour), ET met à jour la colonne "Digest" de
  // DESTINATAIRES_EMAIL si elle existe -- c'est cette dernière qui fait
  // réellement foi depuis sa création (voir destinatairesPourService_).
  ecrireConfig_("DigestEmailDestinataires", destinataires);
  const matriceMiseAJour = definirDestinatairesPourService_(
    "Digest",
    destinataires.split(/[,;]/)
  );

  journal_(
    "DIGEST_EMAIL",
    "REGLAGES_APP",
    "OK",
    "Actif=" + actif + " | Seuil=" + seuilJours + " | Destinataires=" +
    (destinataires ? destinataires.split(/[,;]/).length : 0) +
    " | Matrice=" + (matriceMiseAJour ? "OUI" : "NON (onglet absent)")
  );

  return reponseJsonWebhook_({ ok: true, actif: actif, seuilJours: seuilJours, destinataires: destinataires });
}

/**
 * Reçoit { secret, action: "alerteSuggestionsPrime", fiches: [{titre,
 * annee, type, plateforme, url}, ...], ambiguites: [{titre, raison,
 * dureePrimeMinutes, candidats: [{id, annee, duree}, ...]}, ...] }
 * depuis prime.js (appel direct au webhook, pas via Vercel -- un seul
 * mail pour tout le lot d'un run). PUREMENT INFORMATIF : rien n'est
 * écrit dans le Sheet ici.
 */
/**
 * Secours manuel : relance "simulation + mail de validation" SANS
 * passer par le réseau (évite le "fetch failed" observé sur les gros
 * volumes -- voir correctif V2.6). À lancer depuis l'éditeur si tu
 * n'as pas reçu le mail "contrôle(s) prêt(s) à appliquer" après un
 * run de prime.js/netflix.js/disney.js -- l'écriture dans
 * CONTROLE_<PLATEFORME> avait déjà réussi, seul cet appel a raté.
 *
 * Utilisation : cette fonction attend un paramètre, donc pas
 * sélectionnable directement dans le menu "Exécuter" -- lance plutôt
 * l'une des 3 fonctions sans paramètre juste en dessous.
 */
function relancerVerificationEtMailManuelV1(plateforme) {
  const p = String(plateforme || "").trim().toUpperCase();
  const motDePasse = String(lireConfig_("AddFilmPassword", ""));
  if (!motDePasse) {
    Logger.log("AddFilmPassword absent de CONFIG -- le lien 'Valider et appliquer' du mail ne fonctionnera pas sans ça.");
  }

  const suffixePlateforme = p === "PRIME" ? "" : "&plateforme=" + encodeURIComponent(p);
  const confirmUrl = "https://cinemaison-v2.vercel.app/api/confirm?page=apply" + suffixePlateforme + "&pw=" + encodeURIComponent(motDePasse);

  if (p === "PRIME") {
    traiterLancerVerificationControlePrimeV1_({ confirmUrl: confirmUrl });
  } else {
    traiterLancerVerificationControleStreamingV1_({ plateforme: p, confirmUrl: confirmUrl });
  }
  Logger.log("Relance manuelle terminée pour " + p + " -- vérifie ta boîte mail dans les prochaines minutes.");
}

function relancerVerificationEtMailPrime() {
  relancerVerificationEtMailManuelV1("PRIME");
}

function relancerVerificationEtMailNetflix() {
  relancerVerificationEtMailManuelV1("NETFLIX");
}

function relancerVerificationEtMailDisney() {
  relancerVerificationEtMailManuelV1("DISNEY");
}


/**
 * NOUVEAU (18/09/2026) -- garde-fou anti-doublon. lib-webhook.js (côté
 * collecteurs Node) réessaie automatiquement un appel webhook si la
 * réponse ne revient pas proprement côté client (timeout, coupure
 * réseau) -- mais Apps Script, lui, peut très bien avoir déjà terminé
 * le traitement (et envoyé le mail) avant que la connexion ne lâche.
 * Bug réel constaté le 18/09/2026 : mails Prime/Netflix reçus en
 * double, Disney en triple -- chacun précédé d'autant de "tentative
 * échouée" côté Node juste avant.
 *
 * Utilise CacheService (mémoire partagée à tout le projet, TTL max
 * 6h) pour retenir la signature d'une requête déjà traitée pendant une
 * courte fenêtre -- largement plus longue que les réessais de
 * lib-webhook.js (3s puis 3s, donc <10s en tout), mais courte pour ne
 * jamais bloquer une vraie exécution différente plus tard dans la
 * journée.
 *
 * @param {string} cle - signature unique de CETTE requête précise
 *   (action + plateforme + assez de contenu pour la distinguer d'une
 *   autre requête légitime -- jamais juste l'action seule)
 * @return {boolean} true si cette même requête a déjà été traitée
 *   dans les 2 dernières minutes (mail déjà envoyé -- ne pas recommencer)
 */
// Durée de l'anti-doublon des mails Canal+ (suggestions + écarts) : 10 minutes.
const DUREE_ANTI_DOUBLON_CANAL_SEC_ = 600;

function dejaTraiteRecemment_(cle, dureeSecondes) {
  const cache = CacheService.getScriptCache();
  // CORRECTIF (22/09/2026) -- CacheService refuse toute clé de plus de
  // 250 caractères ("Argument too large: key") -- la signature d'un
  // gros lot de suggestions (concaténation de tous les titres, voir
  // les appelants) dépasse largement cette limite dès qu'il y a une
  // vingtaine de titres avec des noms longs. Constaté le 22/09/2026 :
  // 27 suggestions Canal+, mail jamais envoyé après 3 tentatives,
  // toutes échouant avec la même exception -- le garde-fou censé
  // éviter les doublons bloquait entièrement l'envoi du mail légitime.
  // Un hash de longueur fixe (MD5, toujours 32 caractères hexadécimaux)
  // remplace la clé brute -- clé courte garantie, quelle que soit la
  // taille du lot.
  const hashBrut = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, cle, Utilities.Charset.UTF_8);
  const hash = hashBrut.map(function(o) { return (o < 0 ? o + 256 : o).toString(16).padStart(2, "0"); }).join("");
  const cleCache = "webhook_dedup_" + hash;
  if (cache.get(cleCache)) return true;
  // dureeSecondes : 120 s (2 min) par défaut ; plus long pour les mails Canal+
  // (voir le correctif du 05/11/2026 dans traiterAlerteSuggestionsStreamingV1_).
  cache.put(cleCache, "1", dureeSecondes || 120);
  return false;
}

/**
 * NOUVEAU (18/09/2026) -- mail "RAS" quand une plateforme n'a ni
 * suggestion ni ambiguïté à signaler, plutôt que rien du tout.
 * Demandé par Ben : sans ce mail, impossible de distinguer "vraiment
 * rien à signaler" d'un script qui aurait planté avant d'arriver
 * jusqu'à cette étape -- ce mail confirme que le contrôle est bien
 * allé jusqu'au bout. Concerne les 4 plateformes (PRIME, NETFLIX,
 * DISNEY, CANAL) puisque toutes passent par l'une des deux fonctions
 * ci-dessous.
 */
function envoyerMailRasSuggestionsV1_(plateforme, service) {
  const destinataires = destinatairesPourService_(service);
  if (destinataires) {
    const corpsHtml =
      '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
      '<body style="margin:0;padding:0;background:#F5EFE0"><div style="background:#F5EFE0;padding:24px 12px">' +
      '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:520px;margin:0 auto;font-family:Georgia,serif">' +
      '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
      '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
      plateforme + ' &middot; AUCUNE SUGGESTION</div>' +
      '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
      '<p style="font-size:13px;color:#3A2E22;font-family:Arial,sans-serif">' +
      'Contrôle ' + plateforme + ' exécuté avec succès -- aucune nouvelle suggestion ni ambiguïté à signaler cette fois.</p>' +
      '</div></div></body></html>';
    MailApp.sendEmail({ to: destinataires, subject: "CinéMaison - V2 - RAS (" + plateforme + ")", htmlBody: corpsHtml });
  }
  return !!destinataires;
}

function traiterAlerteSuggestionsPrimeV1_(corps) {
  const fiches = Array.isArray(corps.fiches) ? corps.fiches : [];
  const ambiguites = Array.isArray(corps.ambiguites) ? corps.ambiguites : [];
  if (fiches.length === 0 && ambiguites.length === 0) {
    // CORRECTIF (30/09/2026) -- les deux branches RAS ci-dessous
    // retournaient SANS jamais appeler sauvegarderDernieresSuggestionsV1_,
    // laissant indéfiniment en place le dernier contenu NON VIDE
    // sauvegardé -- potentiellement vieux de plusieurs jours. Le mail
    // "Écarts plateformes" (18_RAPPORT_ECARTS_PLATEFORMES.gs, qui LIT
    // cette sauvegarde) continuait donc de montrer d'anciennes
    // suggestions/ambiguïtés bien après qu'elles aient été résolues,
    // à chaque fois que Prime tombait sur un passage "RAS" -- constaté
    // par Ben (mail du 30/09/2026 14h19, toujours "Lire S. 1 Ép. 1"/
    // "The Good Fight" alors que le run du jour avait trouvé 0/0).
    sauvegarderDernieresSuggestionsV1_("PRIME", [], []);
    if (dejaTraiteRecemment_("alerteSuggestionsPrime_RAS")) {
      return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
    }
    const mailEnvoye = envoyerMailRasSuggestionsV1_("PRIME", "AjoutAutoPrime");
    journal_("PRIME_SUGGESTIONS", "ALERTE_MAIL", "OK_RAS", "Aucune suggestion ni ambiguïté");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: mailEnvoye, ras: true });
  }

  // Voir dejaTraiteRecemment_ ci-dessus.
  const signature = "alerteSuggestionsPrime_" +
    fiches.concat(ambiguites).map(function(f) { return f.titre; }).join("|");
  if (dejaTraiteRecemment_(signature)) {
    journal_("PRIME_SUGGESTIONS", "ALERTE_MAIL", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée dans les 2 dernières minutes");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    const corpsHtml = construireHtmlSuggestionsPrimeV1_(fiches, ambiguites, "PRIME");
    const sujet = fiches.length > 0 && ambiguites.length > 0
      ? "CinéMaison - V2 - " + fiches.length + " suggestion(s) + " + ambiguites.length + " ambiguïté(s) (Prime)"
      : fiches.length > 0
        ? "CinéMaison - V2 - " + fiches.length + " suggestion(s) d'ajout (Prime)"
        : "CinéMaison - V2 - " + ambiguites.length + " ambiguïté(s) à vérifier (Prime)";
    MailApp.sendEmail({ to: destinataires, subject: sujet, htmlBody: corpsHtml });
  }

  // V1.0 (10/09/2026, 18_RAPPORT_ECARTS_PLATEFORMES.gs) : sauvegarde
  // aussi ces mêmes données pour le rappel quotidien -- purement
  // informatif ici, n'affecte pas l'envoi du mail ci-dessus.
  sauvegarderDernieresSuggestionsV1_("PRIME", fiches, ambiguites);

  journal_(
    "PRIME_SUGGESTIONS",
    "ALERTE_MAIL",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    fiches.length + " suggestion(s), " + ambiguites.length + " ambiguïté(s) : " +
    fiches.concat(ambiguites).map(function(f) { return f.titre; }).join(", ")
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, nombreFiches: fiches.length, nombreAmbiguites: ambiguites.length });
}


/**
 * 09/11/2026 -- demandé par Ben : le mail "N contrôle(s) prêt(s) à appliquer"
 * n'est plus envoyé quand il n'y a RIEN à valider (0 changement de date,
 * 0 ajout de plateforme, 0 erreur ; les conflits protégés ne changent rien à
 * l'application, donc ils ne déclenchent pas le mail). Le mail "RAS" reste
 * la preuve que le contrôle est allé au bout. Dès qu'il y a quelque chose à
 * regarder, le mail avec le bouton "Valider et appliquer" part comme avant.
 */
function controleAQuelqueChoseAValiderV1_(resume) {
  return (Number(resume.changements) || 0) > 0 ||
         (Number(resume.changementsStatut) || 0) > 0 ||
         (Number(resume.ajoutsPlateforme) || 0) > 0 ||
         (Number(resume.erreurs) || 0) > 0;
}

/**
 * Reçoit { secret, action: "lancerVerificationControlePrime" } depuis
 * prime.js (appel direct au webhook, juste après un envoi réussi vers
 * CONTROLE_PRIME). Lance verifierResultatsPrimeOfficielSansEcriture()
 * (11_CONTROLE_PRIME_OFFICIEL.gs, SIMULATION -- n'écrit rien), et
 * envoie le résumé par mail avec un bouton "Valider et appliquer" qui
 * pointe vers la page de confirmation Vercel (api/controle-prime-confirm.js).
 */
function traiterLancerVerificationControlePrimeV1_(corps) {
  // Voir dejaTraiteRecemment_ plus haut. Ici la requête n'a pas de
  // contenu variable propre (juste "lance la simulation Prime") --
  // l'action seule suffit comme signature, un vrai second lancement
  // volontaire dans les 2 minutes qui suivent serait de toute façon
  // très inhabituel pour ce contrôle.
  if (dejaTraiteRecemment_("lancerVerificationControlePrime")) {
    journal_("CONTROLE_PRIME", "VERIFICATION_AUTO", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée dans les 2 dernières minutes");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const resume = verifierResultatsPrimeOfficielSansEcriture();
  sauvegarderDernierDetailControleV1_("PRIME", resume.details);
  envoyerMailChangementsStatutV1_("PRIME VIDEO", resume.details);

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  const aValider = controleAQuelqueChoseAValiderV1_(resume);
  if (destinataires && aValider) {
    // confirmUrl est construit par prime.js (qui a déjà le mot de passe
    // via secrets-local.json) et transmis tel quel -- pas de clé de
    // config à deviner côté Apps Script.
    const corpsHtml = construireHtmlResumeControlePrimeV1_(resume, corps.confirmUrl, "PRIME");
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - Prime : " + resume.controlesValides + " contrôle(s) prêt(s) à appliquer",
      htmlBody: corpsHtml,
    });
  }

  journal_(
    "CONTROLE_PRIME",
    "VERIFICATION_AUTO",
    !destinataires ? "IGNORE_SANS_DESTINATAIRE" : (aValider ? "OK" : "OK_SANS_MAIL_RIEN_A_VALIDER"),
    "Valides=" + resume.controlesValides + " | Changements=" + resume.changements +
    " | AjoutsPlateforme=" + resume.ajoutsPlateforme + " | Erreurs=" + resume.erreurs
  );

  return reponseJsonWebhook_({ ok: true, resume: resume, mailEnvoye: !!destinataires && aValider, rienAValider: !aValider });
}


/**
 * Reçoit { secret, action: "appliquerControlePrime" } -- appelé par
 * api/appliquer-controle-prime.js (Vercel), lui-même déclenché par un
 * vrai clic humain sur la page de confirmation (jamais directement
 * depuis le lien du mail). Lance appliquerResultatsPrimeOfficiel() pour
 * de vrai (ÉCRITURE dans Films) et retourne le résumé.
 */
function traiterAppliquerControlePrimeV1_(corps) {
  const resume = appliquerResultatsPrimeOfficiel();

  journal_(
    "CONTROLE_PRIME",
    "APPLICATION_VALIDEE",
    "OK",
    "Changements=" + resume.changements + " | AjoutsPlateforme=" + resume.ajoutsPlateforme +
    " | Erreurs=" + resume.erreurs
  );

  return reponseJsonWebhook_({ ok: true, resume: resume });
}


/**
 * ============================================================
 * NETFLIX / DISNEY+ (10/09/2026) -- équivalents génériques des 3
 * actions Prime ci-dessus, paramétrées par corps.plateforme
 * ("NETFLIX" | "DISNEY"). Dépend de 17_CONTROLE_STREAMING_GENERIQUE.gs.
 * Réutilise la même clé de destinataires "AjoutAutoPrime" -- Ben
 * pourra la scinder plus tard (ex. "ControleStreaming" dédiée dans
 * DESTINATAIRES_EMAIL) s'il veut des listes de diffusion différentes ;
 * aucune migration requise pour l'instant, le mail part simplement aux
 * mêmes destinataires que les suggestions Prime.
 * ============================================================
 */

/**
 * Reçoit { secret, action: "alerteSuggestionsStreaming", plateforme,
 * fiches: [...], ambiguites: [...] } depuis netflix.js/disney.js (appel
 * direct au webhook). PUREMENT INFORMATIF : rien n'est écrit dans le
 * Sheet ici.
 */
function traiterAlerteSuggestionsStreamingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();
  // NOUVEAU (07/10/2026) -- pour CANAL+, mémorise la liste des fiches
  // vues dans Ma Liste (utilisée par 21_CANAL_ECARTS.js). Volontairement
  // AVANT les sorties anticipées RAS/anti-doublon ci-dessous (même piège
  // que le correctif V2.23). Un échec ici ne doit jamais bloquer le mail.
  if (plateforme === "CANAL+" && Array.isArray(corps.idsVus)) {
    try {
      enregistrerDernierScanCanalV1_(corps.idsVus);
    } catch (err) {
      journal_("CANAL_ECARTS", "ENREGISTRER_SCAN", "ERREUR", String(err));
    }
    // V2.25 -- envoie AUTOMATIQUEMENT le rapport "CANAL+ écarts" juste
    // après chaque scan Canal+ (fiches absentes de Ma Liste, 404, dates
    // dépassées...). Anti-doublon : canal.js peut réessayer l'appel.
    // V2.26 -- jusqu'à 3 essais : le 10/10/2026 un "Expiration du délai
    // de connexion au service Feuilles de calcul" (erreur passagère de
    // Google, à un moment où d'autres déclencheurs tournaient) a fait
    // perdre le mail. Un nouvel essai quelques secondes plus tard suffit.
    // CORRECTIF (05/11/2026) -- deux scans Canal+ à 3 min d'écart envoyaient
    // deux fois le même mail : anti-doublon porté de 2 à 10 minutes (Canal+).
    if (!dejaTraiteRecemment_("rapportCanalEcartsAuto", DUREE_ANTI_DOUBLON_CANAL_SEC_)) {
      for (let essai = 1; essai <= 3; essai++) {
        try {
          genererEtEnvoyerRapportCanalEcartsV1();
          break;
        } catch (err) {
          journal_("CANAL_ECARTS", "RAPPORT_AUTO", essai < 3 ? "ERREUR_NOUVEL_ESSAI" : "ERREUR",
            "Essai " + essai + "/3 : " + String(err));
          if (essai < 3) Utilities.sleep(4000 * essai);
        }
      }
    }
  }
  const fiches = Array.isArray(corps.fiches) ? corps.fiches : [];
  const ambiguites = Array.isArray(corps.ambiguites) ? corps.ambiguites : [];
  if (fiches.length === 0 && ambiguites.length === 0) {
    // CORRECTIF (30/09/2026) -- voir traiterAlerteSuggestionsPrimeV1_
    // ci-dessus, même bug exact (Netflix/Disney+/Canal+ ici).
    sauvegarderDernieresSuggestionsV1_(plateforme, [], []);
    if (dejaTraiteRecemment_("alerteSuggestionsStreaming_RAS_" + plateforme)) {
      return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
    }
    const mailEnvoye = envoyerMailRasSuggestionsV1_(plateforme, "AjoutAutoPrime");
    journal_(plateforme + "_SUGGESTIONS", "ALERTE_MAIL", "OK_RAS", "Aucune suggestion ni ambiguïté");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: mailEnvoye, ras: true });
  }

  // Voir dejaTraiteRecemment_ plus haut.
  const signature = "alerteSuggestionsStreaming_" + plateforme + "_" +
    fiches.concat(ambiguites).map(function(f) { return f.titre; }).join("|");
  if (dejaTraiteRecemment_(signature, plateforme === "CANAL+" ? DUREE_ANTI_DOUBLON_CANAL_SEC_ : undefined)) {
    journal_(plateforme + "_SUGGESTIONS", "ALERTE_MAIL", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée récemment");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    // 07/11/2026 : Disney+ -- l'image lue sur la page est souvent le logo-titre,
    // pas l'affiche : on prend l'affiche TMDb (voir 36_AFFICHES_SUGGESTIONS.js).
    if (plateforme === "DISNEY" && fiches.length > 0) {
      try { affichesTmdbPourSuggestionsV1_(fiches); }
      catch (err) { journal_("AFFICHES_SUGGESTIONS", "DISNEY", "ERREUR", String(err)); }
    }
    const corpsHtml = construireHtmlSuggestionsPrimeV1_(fiches, ambiguites, plateforme);
    const sujet = fiches.length > 0 && ambiguites.length > 0
      ? "CinéMaison - V2 - " + fiches.length + " suggestion(s) + " + ambiguites.length + " ambiguïté(s) (" + plateforme + ")"
      : fiches.length > 0
        ? "CinéMaison - V2 - " + fiches.length + " suggestion(s) d'ajout (" + plateforme + ")"
        : "CinéMaison - V2 - " + ambiguites.length + " ambiguïté(s) à vérifier (" + plateforme + ")";
    MailApp.sendEmail({ to: destinataires, subject: sujet, htmlBody: corpsHtml });
  }

  // V1.0 (10/09/2026, 18_RAPPORT_ECARTS_PLATEFORMES.gs) : voir note
  // identique dans traiterAlerteSuggestionsPrimeV1_.
  sauvegarderDernieresSuggestionsV1_(plateforme, fiches, ambiguites);

  journal_(
    plateforme + "_SUGGESTIONS",
    "ALERTE_MAIL",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    fiches.length + " suggestion(s), " + ambiguites.length + " ambiguïté(s) : " +
    fiches.concat(ambiguites).map(function(f) { return f.titre; }).join(", ")
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, nombreFiches: fiches.length, nombreAmbiguites: ambiguites.length });
}

/**
 * Reçoit { secret, action: "lancerVerificationControleStreaming",
 * plateforme, confirmUrl } -- lance la SIMULATION
 * (verifierResultatsStreamingOfficielSansEcriture, 17_CONTROLE_
 * STREAMING_GENERIQUE.gs), envoie le résumé par mail avec un bouton
 * "Valider et appliquer".
 */
function traiterLancerVerificationControleStreamingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();

  // Voir dejaTraiteRecemment_ plus haut.
  if (dejaTraiteRecemment_("lancerVerificationControleStreaming_" + plateforme)) {
    journal_("CONTROLE_" + plateforme, "VERIFICATION_AUTO", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée dans les 2 dernières minutes");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const resume = verifierResultatsStreamingOfficielSansEcriture(plateforme);
  sauvegarderDernierDetailControleV1_(plateforme, resume.details);
  envoyerMailChangementsStatutV1_(plateforme, resume.details);

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  const aValider = controleAQuelqueChoseAValiderV1_(resume);
  if (destinataires && aValider) {
    const corpsHtml = construireHtmlResumeControleStreamingV1_(plateforme, resume, corps.confirmUrl);
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - " + plateforme + " : " + resume.controlesValides + " contrôle(s) prêt(s) à appliquer",
      htmlBody: corpsHtml,
    });
  }

  journal_(
    "CONTROLE_" + plateforme,
    "VERIFICATION_AUTO",
    !destinataires ? "IGNORE_SANS_DESTINATAIRE" : (aValider ? "OK" : "OK_SANS_MAIL_RIEN_A_VALIDER"),
    "Valides=" + resume.controlesValides + " | Changements=" + resume.changements +
    " | AjoutsPlateforme=" + resume.ajoutsPlateforme + " | Erreurs=" + resume.erreurs
  );

  return reponseJsonWebhook_({ ok: true, resume: resume, mailEnvoye: !!destinataires && aValider, rienAValider: !aValider });
}

/**
 * Reçoit { secret, action: "appliquerControleStreaming", plateforme }
 * -- appelé par api/controle-streaming.js (Vercel) suite à un vrai
 * clic humain sur la page de confirmation. Lance
 * appliquerResultatsStreamingOfficiel() pour de vrai (ÉCRITURE dans
 * Films) et retourne le résumé.
 */
function traiterAppliquerControleStreamingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();
  const resume = appliquerResultatsStreamingOfficiel(plateforme);

  journal_(
    "CONTROLE_" + plateforme,
    "APPLICATION_VALIDEE",
    "OK",
    "Changements=" + resume.changements + " | AjoutsPlateforme=" + resume.ajoutsPlateforme +
    " | Erreurs=" + resume.erreurs
  );

  return reponseJsonWebhook_({ ok: true, resume: resume });
}

/**
 * Reçoit { secret, action: "alerteStatutInconnuStreaming", plateforme,
 * fiches: [{titre, url}, ...] } -- fiches dont le statut n'a pas pu
 * être classé par le collecteur (ex. page qui ne ressemble à rien de
 * connu). Simple mail de vérification manuelle, rien n'est écrit.
 */
function traiterAlerteStatutInconnuStreamingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();
  const fiches = Array.isArray(corps.fiches) ? corps.fiches : [];
  if (fiches.length === 0) {
    return reponseJsonWebhook_({ ok: false, error: "fiches vide" }, 400);
  }

  // Voir dejaTraiteRecemment_ plus haut.
  const signature = "alerteStatutInconnuStreaming_" + plateforme + "_" +
    fiches.map(function(f) { return f.titre; }).join("|");
  if (dejaTraiteRecemment_(signature)) {
    journal_(plateforme, "STATUT_INCONNU", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée dans les 2 dernières minutes");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    const lignes = fiches.map(function(f) {
      return '<tr><td style="padding:6px 0;border-bottom:1px solid #EFE7D6;font-family:Arial,sans-serif;font-size:13px">' +
        '<a href="' + f.url + '" style="color:#B5622B;text-decoration:none">' + f.titre + '</a></td></tr>';
    }).join("");
    const corpsHtml =
      '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
      '<body style="margin:0;padding:0;background:#F5EFE0"><div style="background:#F5EFE0;padding:24px 12px">' +
      '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
      '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
      '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
      plateforme + ' &middot; STATUT INCONNU</div>' +
      '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
      '<p style="font-size:13px;color:#9A9182;font-family:Arial,sans-serif">' +
      fiches.length + ' fiche(s) que le collecteur n\'a pas su classer -- à vérifier à la main :</p>' +
      '<table role="presentation" width="100%" style="border-collapse:collapse">' + lignes + '</table>' +
      '</div></div></body></html>';
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - " + plateforme + " : " + fiches.length + " fiche(s) à statut inconnu",
      htmlBody: corpsHtml,
    });
  }

  journal_(
    "CONTROLE_" + plateforme,
    "STATUT_INCONNU",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    fiches.length + " fiche(s) : " + fiches.map(function(f) { return f.titre; }).join(", ")
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, nombreFiches: fiches.length });
}

/**
 * NOUVEAU (26/10/2026) -- Reçoit { secret, action: "alertePageIntrouvableStreaming",
 * plateforme, fiches: [{ id, titre, url, motif }, ...] } -- fiches qui sont
 * toujours dans "Ma liste" de la plateforme mais dont la page répond 404 ou
 * n'affiche rien de lisible (ni année ni durée) : très probablement retirées
 * du catalogue sans que la plateforme les enlève de la liste (cas "Breakdown"
 * sur Paramount+, 26/10/2026, jamais remonté avant). "id" est l'ID CinéMaison
 * quand la fiche est déjà rattachée (sinon vide).
 *
 * Mail de vérification manuelle, rien n'est jamais modifié ni supprimé ici.
 * Pour ne pas renvoyer le même mail à chaque contrôle, une fiche déjà
 * signalée n'est resignalée qu'au bout de DELAI_RAPPEL_PAGES_INTROUVABLES_JOURS_V1
 * jours (mémoire dans les propriétés du script) ; si elle disparaît de
 * l'alerte (page revenue) puis revient, elle est de nouveau signalée tout de suite.
 */
const DELAI_RAPPEL_PAGES_INTROUVABLES_JOURS_V1 = 7;

function echapperHtmlPagesIntrouvablesV1_(texte) {
  return String(texte == null ? "" : texte)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function traiterAlertePageIntrouvableStreamingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();
  const fiches = Array.isArray(corps.fiches) ? corps.fiches : [];
  if (!plateforme || fiches.length === 0) {
    return reponseJsonWebhook_({ ok: false, error: "plateforme ou fiches vide" }, 400);
  }

  // Mémoire des fiches déjà signalées (clé = ID CinéMaison, sinon titre).
  const proprietes = PropertiesService.getScriptProperties();
  const cleMemoire = "PAGES_INTROUVABLES_" + plateforme.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  let memoire = {};
  try { memoire = JSON.parse(proprietes.getProperty(cleMemoire) || "{}") || {}; } catch (e) { memoire = {}; }
  const maintenant = Date.now();
  const delaiMs = DELAI_RAPPEL_PAGES_INTROUVABLES_JOURS_V1 * 24 * 60 * 60 * 1000;
  const aSignaler = [];
  const nouvelleMemoire = {};
  fiches.forEach(function(f) {
    const cle = String(f.id || f.titre || "").trim();
    if (!cle) return;
    const dernierEnvoi = Number(memoire[cle]) || 0;
    if (!dernierEnvoi || maintenant - dernierEnvoi >= delaiMs) {
      aSignaler.push(f);
      nouvelleMemoire[cle] = maintenant;
    } else {
      nouvelleMemoire[cle] = dernierEnvoi;
    }
  });

  if (aSignaler.length === 0) {
    journal_("CONTROLE_" + plateforme, "PAGE_INTROUVABLE", "IGNORE_DEJA_SIGNALEES",
      fiches.length + " fiche(s) déjà signalée(s) depuis moins de " + DELAI_RAPPEL_PAGES_INTROUVABLES_JOURS_V1 + " jours");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, dejaSignalees: fiches.length });
  }

  const baseUrl = "https://cinemaison-v2.vercel.app";
  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    const lignes = aSignaler.map(function(f) {
      const titre = echapperHtmlPagesIntrouvablesV1_(f.titre || "?");
      const lienTitre = f.url
        ? '<a href="' + echapperHtmlPagesIntrouvablesV1_(f.url) + '" style="color:#B5622B;text-decoration:none">' + titre + '</a>'
        : titre;
      const lienFiche = f.id
        ? ' &middot; <a href="' + baseUrl + "/?film=" + encodeURIComponent(f.id) + '&edit=1" style="color:#9A9182">' +
          echapperHtmlPagesIntrouvablesV1_(f.id) + ' (ouvrir la fiche)</a>'
        : ' &middot; <span style="color:#9A9182">pas encore dans CinéMaison</span>';
      return '<tr><td style="padding:8px 0;border-bottom:1px solid #EFE7D6;font-family:Arial,sans-serif;font-size:13px;color:#3A2E22">' +
        '<strong>' + lienTitre + '</strong>' + lienFiche +
        '<div style="color:#9A9182;font-size:12px;margin-top:2px">' + echapperHtmlPagesIntrouvablesV1_(f.motif || "page vide ou introuvable") + '</div>' +
        '</td></tr>';
    }).join("");
    const corpsHtml =
      '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
      '<body style="margin:0;padding:0;background:#F5EFE0"><div style="background:#F5EFE0;padding:24px 12px">' +
      '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
      '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
      '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
      echapperHtmlPagesIntrouvablesV1_(plateforme) + ' &middot; PAGE INTROUVABLE OU VIDE</div>' +
      '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
      '<p style="font-size:13px;color:#9A9182;font-family:Arial,sans-serif">' +
      aSignaler.length + ' fiche(s) encore dans ta liste, mais dont la page répond 404 ou n\'affiche rien de lisible : ' +
      'le film a probablement été retiré de la plateforme. À vérifier, puis à retirer de ta liste et de CinéMaison si c\'est le cas.</p>' +
      '<table role="presentation" width="100%" style="border-collapse:collapse">' + lignes + '</table>' +
      '</div></div></body></html>';
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - " + plateforme + " : " + aSignaler.length + " page(s) introuvable(s) ou vide(s)",
      htmlBody: corpsHtml,
    });
    // Mémoire mise à jour seulement si le mail est bien parti.
    proprietes.setProperty(cleMemoire, JSON.stringify(nouvelleMemoire));
  }

  journal_(
    "CONTROLE_" + plateforme,
    "PAGE_INTROUVABLE",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    aSignaler.length + " fiche(s) : " + aSignaler.map(function(f) { return f.titre + " (" + (f.motif || "?") + ")"; }).join(", ")
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, nombreFiches: aSignaler.length });
}

/**
 * Reçoit { secret, action: "alerteTypeIncoherentStreaming", plateforme,
 * fiches: [{id, titre, url, typeActuel, typeDetecte}, ...] } -- fiches
 * EXISTANTES dont le Type (Film/Série) enregistré dans CinéMaison ne
 * correspond pas à ce que la page de la plateforme affiche réellement
 * (estSerie, calculé côté collecteur depuis le contenu de la page --
 * voir prime.js/netflix.js/disney.js). Demandé par Ben le 24/09/2026
 * après le cas "Ted Bundy : Autoportrait d'un tueur", mal étiqueté
 * Film avant le correctif de détection. Simple mail de vérification
 * manuelle avec lien direct vers la fiche en mode édition -- rien
 * n'est jamais corrigé automatiquement ici.
 */
function traiterAlerteTypeIncoherentStreamingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();
  const fiches = Array.isArray(corps.fiches) ? corps.fiches : [];
  if (fiches.length === 0) {
    return reponseJsonWebhook_({ ok: false, error: "fiches vide" }, 400);
  }

  // Voir dejaTraiteRecemment_ plus haut.
  const signature = "alerteTypeIncoherentStreaming_" + plateforme + "_" +
    fiches.map(function(f) { return f.id; }).join("|");
  if (dejaTraiteRecemment_(signature)) {
    journal_(plateforme, "TYPE_INCOHERENT", "IGNORE_DOUBLON_RECENT", "Requête identique déjà traitée dans les 2 dernières minutes");
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, doublonIgnore: true });
  }

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    const motDePasse = String(lireConfig_("AddFilmPassword", ""));
    const baseUrl = "https://cinemaison-v2.vercel.app";
    const lignes = fiches.map(function(f) {
      // CORRECTIF (26/09/2026) -- l'ancien lien (baseUrl + "/?film=..&edit=1")
      // n'a jamais fonctionné : l'app ne lit aucun paramètre d'URL de
      // ce genre, le clic ouvrait juste l'accueil (signalé par Ben).
      // Remplacé par le même mécanisme que "VALIDER ET APPLIQUER" /
      // "C'est la bonne URL" -- clic direct, sans repasser par l'app
      // (voir api/confirm.js, page=confirmType).
      const corrigerUrl = baseUrl + "/api/confirm?page=confirmType" +
        "&id=" + encodeURIComponent(f.id || "") +
        "&titre=" + encodeURIComponent(f.titre || "") +
        "&typeDetecte=" + encodeURIComponent(f.typeDetecte || "") +
        "&pw=" + encodeURIComponent(motDePasse);
      // NOUVEAU (27/09/2026) -- second lien pour le cas inverse : la
      // détection se trompe, pas la fiche (ex. "Surveillant!"/"Nine
      // Perfect Strangers", confirmées séries à la main par Ben).
      // Pose TypeConfirme=true sans toucher au champ Type -- la fiche
      // ne sera plus signalée par les prochains contrôles.
      const confirmerUrl = baseUrl + "/api/confirm?page=confirmerTypeActuel" +
        "&id=" + encodeURIComponent(f.id || "") +
        "&titre=" + encodeURIComponent(f.titre || "") +
        "&typeActuel=" + encodeURIComponent(f.typeActuel || "") +
        "&pw=" + encodeURIComponent(motDePasse);
      return '<tr><td style="padding:8px 0;border-bottom:1px solid #EFE7D6;font-family:Arial,sans-serif;font-size:13px;color:#3A2E22">' +
        '<a href="' + f.url + '" style="color:#B5622B;text-decoration:none"><strong>' + f.titre + '</strong></a><br>' +
        '<span style="color:#9A9182">Actuellement : ' + f.typeActuel + ' &middot; Détecté sur la page : ' + f.typeDetecte + '</span><br>' +
        '<a href="' + corrigerUrl + '" style="color:#B5622B">Corriger</a> &middot; ' +
        '<a href="' + confirmerUrl + '" style="color:#9A9182">C\'est déjà le bon Type</a>' +
        '</td></tr>';
    }).join("");
    const corpsHtml =
      '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
      '<body style="margin:0;padding:0;background:#F5EFE0"><div style="background:#F5EFE0;padding:24px 12px">' +
      '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
      '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
      '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
      plateforme + ' &middot; TYPE POSSIBLEMENT INCOHÉRENT</div>' +
      '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
      '<p style="font-size:13px;color:#9A9182;font-family:Arial,sans-serif">' +
      fiches.length + ' fiche(s) déjà dans CinéMaison dont le Type ne correspond pas à ce que la page affiche -- à vérifier :</p>' +
      '<table role="presentation" width="100%" style="border-collapse:collapse">' + lignes + '</table>' +
      '</div></div></body></html>';
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - " + plateforme + " : " + fiches.length + " Type possiblement incohérent",
      htmlBody: corpsHtml,
    });
  }

  journal_(
    "CONTROLE_" + plateforme,
    "TYPE_INCOHERENT",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    fiches.length + " fiche(s) : " + fiches.map(function(f) { return f.titre; }).join(", ")
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, nombreFiches: fiches.length });
}

/**
 * Reçoit { secret, action: "alerteAnomalieScraping", plateforme,
 * nombreActuel, nombreAttendu, dateDernierRun } -- le collecteur a
 * trouvé beaucoup moins de fiches que lors de son dernier run réussi
 * (moins de 70%, voir verifierAnomalieDefilement_ dans
 * prime.js/netflix.js/disney.js) -- signe probable que la plateforme a
 * changé sa mise en page et que le sélecteur ne trouve plus grand-
 * chose, plutôt qu'une vraie diminution de "Ma Liste". Point 4 du plan
 * de fiabilisation, 12/09/2026. Rien n'est écrit dans le Sheet ici.
 */
function traiterAlerteAnomalieScrapingV1_(corps) {
  const plateforme = String(corps.plateforme || "").trim();
  const nombreActuel = Number(corps.nombreActuel);
  const nombreAttendu = Number(corps.nombreAttendu);

  const destinataires = destinatairesPourService_("AjoutAutoPrime");
  if (destinataires) {
    const corpsHtml =
      '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
      '<body style="margin:0;padding:0;background:#F5EFE0"><div style="background:#F5EFE0;padding:24px 12px">' +
      '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
      '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
      '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
      plateforme + ' &middot; ANOMALIE DE SCRAPING</div>' +
      '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
      '<p style="font-size:13px;color:#3A2E22;font-family:Arial,sans-serif">' +
      'Seulement <strong>' + nombreActuel + ' fiche(s)</strong> trouvée(s) cette fois, contre ' +
      '<strong>' + nombreAttendu + '</strong> lors du dernier run réussi (' + (corps.dateDernierRun || "date inconnue") + ').</p>' +
      '<p style="font-size:13px;color:#9A9182;font-family:Arial,sans-serif;margin-top:8px">' +
      'Signe probable que ' + plateforme + ' a changé sa mise en page et que le sélecteur ne trouve plus tout -- ' +
      'à vérifier avant de faire confiance au dernier contrôle.</p>' +
      '</div></div></body></html>';
    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - ⚠ " + plateforme + " : seulement " + nombreActuel + "/" + nombreAttendu + " fiche(s) trouvée(s)",
      htmlBody: corpsHtml,
    });
  }

  journal_(
    "CONTROLE_" + plateforme,
    "ANOMALIE_SCRAPING",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    "Actuel=" + nombreActuel + " | Attendu=" + nombreAttendu
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires });
}

/**
 * NOUVEAU (16/09/2026) -- Rapport de vérification des URL Letterboxd
 * déjà résolues (pas les fiches encore en attente -- celles-là ont leur
 * propre mécanisme). Déclenché ponctuellement (pas de cron) depuis
 * GitHub Actions via scripts/verifier-urls-letterboxd.js, qui revérifie
 * chaque URL "/film/..." déjà en base en la comparant au titre/année
 * de la fiche -- même logique de correspondance que celle utilisée à
 * l'écriture (resoudre-letterboxd.js), donc tout ce qui apparaît ici
 * est une fiche qui NE PASSERAIT PLUS le contrôle si elle était
 * résolue aujourd'hui. Ne corrige rien automatiquement -- envoie
 * juste la liste, à vérifier et corriger à la main (voir le contexte :
 * découverte le 16/09/2026 sur "Les Seigneurs de Dogtown", qui pointait
 * vers la page Letterboxd de "Canines").
 *
 * corps.suspects : [{ id, titre, annee, urlLetterboxd,
 *                      titrePageTrouvee, anneePageTrouvee }, ...]
 * corps.totalVerifies : nombre total de fiches passées en revue
 * (pas seulement les suspectes) -- affiché dans le mail pour donner
 * l'échelle du contrôle effectué.
 */
function traiterRapportVerificationLetterboxdV1_(corps) {
  const suspects = Array.isArray(corps.suspects) ? corps.suspects : [];
  const totalVerifies = Number(corps.totalVerifies) || 0;

  if (suspects.length === 0) {
    journal_("VERIFICATION_LETTERBOXD", "RAPPORT", "OK_AUCUNE_ANOMALIE", "Total vérifié=" + totalVerifies);
    return reponseJsonWebhook_({ ok: true, mailEnvoye: false, raison: "aucune anomalie" });
  }

  const destinataires = destinatairesPourService_("AlerteTechnique");
  if (destinataires) {
    // NOUVEAU (17/09/2026) : vignette d'affiche (même gabarit que
    // construireHtmlRapportEcartsV1_, 50x75, coins arrondis, placeholder
    // gris si pas d'affiche) + lien "C'est la bonne URL" par fiche
    // (api/confirm.js?page=letterboxdOk) qui évite de la resignaler au
    // prochain audit tant que son URL ne change pas -- voir
    // lib/letterboxd-ignores.js côté Vercel.
    const motDePasse = String(lireConfig_("AddFilmPassword", ""));
    const baseUrl = "https://cinemaison-v2.vercel.app";

    function vignetteHtml(urlAffiche) {
      return urlAffiche
        ? '<img src="' + urlAffiche + '" width="50" height="75" style="border-radius:4px;object-fit:cover;flex-shrink:0;margin-right:12px" alt="">'
        : '<div style="width:50px;height:75px;border-radius:4px;background:#E3D9C4;flex-shrink:0;margin-right:12px"></div>';
    }

    const lignes = suspects.map(function (s) {
      const confirmerUrl = baseUrl + "/api/confirm?page=letterboxdOk" +
        "&id=" + encodeURIComponent(s.id || "") +
        "&url=" + encodeURIComponent(s.urlLetterboxd || "") +
        "&titre=" + encodeURIComponent(s.titre || "") +
        "&pw=" + encodeURIComponent(motDePasse);
      // NOUVEAU (17/09/2026) : lien profond vers l'app (App.jsx,
      // ?film=ID&edit=1) -- ouvre directement la fiche concernée en
      // mode édition, sans avoir à la rechercher à la main. Même
      // domaine que l'API (baseUrl), c'est la même appli Vercel.
      const corrigerUrl = baseUrl + "/?film=" + encodeURIComponent(s.id || "") + "&edit=1";

      return '<div style="display:flex;align-items:flex-start;padding:10px 0;border-bottom:1px solid #E3D9C4">' +
        vignetteHtml(s.affiche) +
        '<div style="font-size:13px;color:#3A2E22;font-family:Arial,sans-serif">' +
        '<strong>' + (s.titre || "?") + '</strong> (' + (s.annee || "?") + ') — <span style="color:#9A9182">' + (s.id || "") + '</span><br>' +
        '<span style="color:#9A9182">' + (s.plateforme || "?") + (s.duree ? " · " + s.duree : "") + '</span><br>' +
        'En base : <a href="' + (s.urlLetterboxd || "#") + '" style="color:#B5622B">' + (s.urlLetterboxd || "(vide)") + '</a><br>' +
        'Page trouvée : "' + (s.titrePageTrouvee || "?") + '"' + (s.anneePageTrouvee ? ' (' + s.anneePageTrouvee + ')' : '') + '<br>' +
        '<a href="' + corrigerUrl + '" style="color:#B5622B">Corriger dans l\'app</a> &middot; ' +
        '<a href="' + confirmerUrl + '" style="color:#9A9182">C\'est la bonne URL</a>' +
        '</div></div>';
    }).join("");

    const corpsHtml =
      '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
      '<body style="margin:0;padding:0;background:#F5EFE0"><div style="background:#F5EFE0;padding:24px 12px">' +
      '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;max-width:520px;margin:0 auto;font-family:Georgia,serif">' +
      '<div style="font-size:22px;font-weight:bold;color:#3A2E22">CINÉ<span style="color:#B5622B">MAISON</span></div>' +
      '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;margin-top:4px;font-family:Arial,sans-serif">' +
      'VÉRIFICATION URL LETTERBOXD</div>' +
      '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
      '<p style="font-size:13px;color:#3A2E22;font-family:Arial,sans-serif">' +
      '<strong>' + suspects.length + ' fiche(s) suspecte(s)</strong> sur ' + totalVerifies + ' vérifiée(s) -- ' +
      'le titre trouvé sur la page Letterboxd enregistrée ne correspond pas (ou plus) au titre de la fiche.</p>' +
      lignes +
      '<p style="font-size:11px;color:#9A9182;font-family:Arial,sans-serif;margin-top:16px">' +
      'Rien n\'a été corrigé automatiquement -- si le titre est une erreur, corrige l\'URL à la main dans le Sheet ; ' +
      'si c\'est en fait la bonne page (juste affichée en anglais), clique "C\'est la bonne URL" pour ne plus la voir ici.</p>' +
      '</div></div></body></html>';

    MailApp.sendEmail({
      to: destinataires,
      subject: "CinéMaison - V2 - ⚠ " + suspects.length + " URL Letterboxd à vérifier",
      htmlBody: corpsHtml,
    });
  }

  journal_(
    "VERIFICATION_LETTERBOXD",
    "RAPPORT",
    destinataires ? "OK" : "IGNORE_SANS_DESTINATAIRE",
    suspects.length + " suspecte(s) / " + totalVerifies + " vérifiée(s)"
  );

  return reponseJsonWebhook_({ ok: true, mailEnvoye: !!destinataires, suspectsSignales: suspects.length });
}

/**
 * Même habillage que construireHtmlResumeControlePrimeV1_ (Prime),
 * généralisé avec le nom de la plateforme dans le bandeau.
 */
function construireHtmlResumeControleStreamingV1_(plateforme, resume, confirmUrl) {
  const lignes = [
    ["Contrôles valides", resume.controlesValides],
    ["Dates validées", resume.datesValidees],
    ["Sans alerte", resume.sansAlerte],
    ["Conflits d'autre source protégés", resume.conflitsProteges],
    ["Changements de statut (Indispo / Inclus)", resume.changementsStatut || 0],
    ["Ajouts " + plateforme + " aux plateformes", resume.ajoutsPlateforme],
    ["Changements de date", resume.changements],
    ["Ignorés", resume.ignores],
    ["Erreurs", resume.erreurs],
  ].map(function(l) {
    return '<tr>' +
      '<td style="padding:6px 0;border-bottom:1px solid #EFE7D6;' +
      'font-family:Arial,sans-serif;font-size:13px;color:#9A9182">' + l[0] + '</td>' +
      '<td style="padding:6px 0;border-bottom:1px solid #EFE7D6;' +
      'font-family:Arial,sans-serif;font-size:13px;color:#3A2E22;font-weight:bold;' +
      'text-align:right">' + l[1] + '</td></tr>';
  }).join("");

  const bouton = confirmUrl
    ? '<a href="' + confirmUrl +
      '" style="display:inline-block;margin-top:16px;background:#B5622B;' +
      'color:#FFFBF2;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;' +
      'font-weight:bold;padding:10px 16px;border-radius:5px">VALIDER ET APPLIQUER</a>'
    : '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin-top:16px">' +
      'Lien de validation manquant -- lance appliquerResultatsStreamingOfficiel("' + plateforme + '") ' +
      'à la main dans l\'éditeur Apps Script.</div>';

  const lienDetail = construireLienDetailControleV1_(plateforme);
  const boutonDetail = '<a href="' + lienDetail +
    '" style="display:inline-block;margin-top:16px;margin-left:8px;background:#FFFBF2;' +
    'color:#B5622B;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;' +
    'font-weight:bold;padding:10px 16px;border-radius:5px;border:1px solid #B5622B">VOIR LE DÉTAIL</a>';

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
    '<meta name="color-scheme" content="light only">' +
    '<meta name="supported-color-schemes" content="light only">' +
    '</head><body style="margin:0;padding:0;background:#F5EFE0">' +
    '<div style="background:#F5EFE0;padding:24px 12px">' +
    '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;' +
    'max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
    '<div style="font-size:22px;font-weight:bold;color:#3A2E22">' +
    'CINÉ<span style="color:#B5622B">MAISON</span></div>' +
    '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;' +
    'margin-top:4px;font-family:Arial,sans-serif">CONTRÔLE ' + plateforme + ' &middot; SIMULATION</div>' +
    '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
    '<table role="presentation" width="100%" style="border-collapse:collapse">' + lignes + '</table>' +
    bouton + boutonDetail +
    '</div></div></body></html>'
  );
}



/**
 * Même habillage (fond crème, logo CINÉMAISON) que les autres emails.
 */
function construireHtmlResumeControlePrimeV1_(resume, confirmUrl, plateforme) {
  const lignes = [
    ["Contrôles valides", resume.controlesValides],
    ["Dates validées", resume.datesValidees],
    ["Sans alerte", resume.sansAlerte],
    ["Conflits d'autre source protégés", resume.conflitsProteges],
    ["Changements de statut (Indispo / VOD...)", resume.changementsStatut || 0],
    ["Ajouts PRIME aux plateformes", resume.ajoutsPlateforme],
    ["Changements de date", resume.changements],
    ["Ignorés", resume.ignores],
    ["Erreurs", resume.erreurs],
  ].map(function(l) {
    // Tableau plutôt que flex/justify-content:space-between -- pas
    // fiable dans les clients mail (Gmail nettoie souvent ce genre de
    // CSS), constaté sur ce mail (chiffres collés au libellé).
    return '<tr>' +
      '<td style="padding:6px 0;border-bottom:1px solid #EFE7D6;' +
      'font-family:Arial,sans-serif;font-size:13px;color:#9A9182">' + l[0] + '</td>' +
      '<td style="padding:6px 0;border-bottom:1px solid #EFE7D6;' +
      'font-family:Arial,sans-serif;font-size:13px;color:#3A2E22;font-weight:bold;' +
      'text-align:right">' + l[1] + '</td></tr>';
  }).join("");

  const bouton = confirmUrl
    ? '<a href="' + confirmUrl +
      '" style="display:inline-block;margin-top:16px;background:#B5622B;' +
      'color:#FFFBF2;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;' +
      'font-weight:bold;padding:10px 16px;border-radius:5px">VALIDER ET APPLIQUER</a>'
    : '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin-top:16px">' +
      'Lien de validation manquant -- lance appliquerResultatsPrimeOfficiel() ' +
      'à la main dans l\'éditeur Apps Script.</div>';

  const lienDetail = construireLienDetailControleV1_(plateforme || "PRIME");
  const boutonDetail = '<a href="' + lienDetail +
    '" style="display:inline-block;margin-top:16px;margin-left:8px;background:#FFFBF2;' +
    'color:#B5622B;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;' +
    'font-weight:bold;padding:10px 16px;border-radius:5px;border:1px solid #B5622B">VOIR LE DÉTAIL</a>';

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
    '<meta name="color-scheme" content="light only">' +
    '<meta name="supported-color-schemes" content="light only">' +
    '</head><body style="margin:0;padding:0;background:#F5EFE0">' +
    '<div style="background:#F5EFE0;padding:24px 12px">' +
    '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;' +
    'max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
    '<div style="font-size:22px;font-weight:bold;color:#3A2E22">' +
    'CINÉ<span style="color:#B5622B">MAISON</span></div>' +
    '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;' +
    'margin-top:4px;font-family:Arial,sans-serif">CONTRÔLE PRIME &middot; SIMULATION</div>' +
    '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
    '<table role="presentation" width="100%" style="border-collapse:collapse">' + lignes + '</table>' +
    bouton + boutonDetail +
    '</div></div></body></html>'
  );
}


/**
 * Même habillage (fond crème, logo CINÉMAISON) que les autres emails.
 * Chaque titre pointe vers sa fiche Prime (lien cliquable) pour
 * vérifier rapidement de quoi il s'agit avant de décider de l'ajouter
 * ou non depuis l'app.
 */
function construireHtmlSuggestionsPrimeV1_(fiches, ambiguites, plateforme) {
  ambiguites = ambiguites || [];
  plateforme = plateforme || "PRIME";
  const LABELS_HUMAINS_V1 = { "PRIME": "Prime Video", "NETFLIX": "Netflix", "DISNEY": "Disney+", "SHADOWZ": "Shadowz", "PARAMOUNT": "Paramount+" };
  const labelHumain = LABELS_HUMAINS_V1[plateforme] || plateforme;

  let lignes = "";
  fiches.forEach(function(f) {
    const titreAffiche = escaperHtmlDigestV1_(f.titre) +
      (f.annee ? ' <span style="font-weight:normal;color:#9A9182">(' + f.annee + ')</span>' : '') +
      // NOUVEAU (12/11/2026) -- 2e page de la plateforme pour un film déjà suivi, durée différente.
      (f.versionSupplementaire
        ? '<br><span style="font-weight:normal;color:#B5622B;font-size:12px">Autre version d\'un film déjà dans CinéMaison' +
          (f.dureeVersion ? ' (durée ' + escaperHtmlDigestV1_(f.dureeVersion) + ')' : '') + '</span>'
        : '');

    const boutonAjout = f.confirmUrl
      ? '<a href="' + f.confirmUrl + '" style="display:inline-block;margin-top:8px;background:#B5622B;' +
        'color:#FFFBF2;text-decoration:none;font-family:Arial,sans-serif;font-size:12px;' +
        'font-weight:bold;padding:8px 14px;border-radius:5px">+ AJOUTER À CINÉMAISON</a>'
      : '<span style="display:inline-block;margin-top:8px;color:#9A9182;font-family:Arial,sans-serif;' +
        'font-size:11px">année non détectée -- ajoute à la main depuis l\'app</span>';

    const lienIgnorer = f.ignorerUrl
      ? ' &nbsp; <a href="' + f.ignorerUrl + '" style="display:inline-block;margin-top:8px;' +
        'color:#9A9182;text-decoration:underline;font-family:Arial,sans-serif;font-size:11px">Ignorer</a>'
      : '';

    const lienFusionner = f.fusionnerUrl
      ? ' &nbsp; <a href="' + f.fusionnerUrl + '" style="display:inline-block;margin-top:8px;' +
        'color:#9A9182;text-decoration:underline;font-family:Arial,sans-serif;font-size:11px">Fusionner avec une fiche existante</a>'
      : '';

    const duree = f.dureeMinutes
      ? Math.floor(f.dureeMinutes / 60) + "h" + String(f.dureeMinutes % 60).padStart(2, "0")
      : "";
    const infosSecondaires = [escaperHtmlDigestV1_(f.plateforme || ""), duree, "type suggéré : " + escaperHtmlDigestV1_(f.type || "?")]
      .filter(Boolean)
      .join(" &middot; ");

    const imageHtml = f.affiche
      ? '<img src="' + f.affiche + '" width="50" height="75" style="border-radius:4px;object-fit:cover;flex-shrink:0;margin-right:12px" alt="">'
      : '<div style="width:50px;height:75px;border-radius:4px;background:#E3D9C4;flex-shrink:0;margin-right:12px"></div>';

    const titreHtml = f.url
      ? '<a href="' + f.url + '" style="font-family:Georgia,serif;font-size:15px;color:#3A2E22;font-weight:bold;text-decoration:none">' + titreAffiche + '</a>'
      : '<span style="font-family:Georgia,serif;font-size:15px;color:#3A2E22;font-weight:bold">' + titreAffiche + '</span>';

    lignes +=
      '<div style="display:flex;align-items:flex-start;padding:12px 0;border-bottom:1px solid #EFE7D6">' +
      imageHtml +
      '<div style="min-width:0">' +
      titreHtml +
      '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin-top:2px">' + infosSecondaires + '</div>' +
      boutonAjout + lienIgnorer + lienFusionner +
      '</div></div>';
  });

  let lignesAmbigues = "";
  ambiguites.forEach(function(a) {
    // Le nom exact du champ diffère par collecteur (dureePrimeMinutes,
    // dureeNetflixMinutes, dureeDisneyMinutes) -- on prend le premier
    // trouvé plutôt que de supposer lequel, pour rester générique.
    const dureeAmbigueMinutes = a.dureePrimeMinutes ?? a.dureeNetflixMinutes ?? a.dureeDisneyMinutes;
    const dureePrime = dureeAmbigueMinutes
      ? Math.floor(dureeAmbigueMinutes / 60) + "h" + String(dureeAmbigueMinutes % 60).padStart(2, "0")
      : "introuvable";
    const candidatsHtml = (a.candidats || []).map(function(c) {
      return c.id + " (" + (c.annee || "?") + ", durée Sheet : " + (c.duree || "?") + ")";
    }).join(" &nbsp;|&nbsp; ");

    const boutonValide = a.ignorerUrl
      ? '<a href="' + a.ignorerUrl + '" style="display:inline-block;margin-top:8px;background:#6E8B4F;' +
        'color:#FFFBF2;text-decoration:none;font-family:Arial,sans-serif;font-size:12px;' +
        'font-weight:bold;padding:8px 14px;border-radius:5px">VALIDÉ, C\'EST NORMAL</a>'
      : '';

    lignesAmbigues +=
      '<div style="padding:10px 0;border-bottom:1px solid #EFE7D6">' +
      '<span style="font-family:Georgia,serif;font-size:15px;color:#3A2E22;font-weight:bold">' + escaperHtmlDigestV1_(a.titre) + '</span>' +
      '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin-top:2px">' +
      'Durée ' + labelHumain + ' : ' + dureePrime + ' &middot; candidats : ' + escaperHtmlDigestV1_(candidatsHtml) +
      '</div><div>' + boutonValide + '</div></div>';
  });

  const sousTitre = fiches.length > 0 && ambiguites.length > 0
    ? fiches.length + ' SUGGESTION(S), ' + ambiguites.length + ' AMBIGUÏTÉ(S)'
    : fiches.length > 0
      ? fiches.length + ' SUGGESTION(S)'
      : ambiguites.length + ' AMBIGUÏTÉ(S)';

  const sectionSuggestions = fiches.length > 0
    ? '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin-bottom:12px">' +
      'Ces titres sont dans tes favoris ' + labelHumain + ' mais absents de CinéMaison. ' +
      'RIEN N\'A ÉTÉ CRÉÉ AUTOMATIQUEMENT -- clique "Ajouter à CinéMaison" pour ' +
      'créer la fiche directement, "Ignorer" pour ne plus jamais en entendre parler, ' +
      'ou "Fusionner avec une fiche existante" si ce titre est déjà dans CinéMaison ' +
      'mais écrit différemment. ' +
      'Sans action de ta part, ce titre reviendra dans les prochains mails.</div>' + lignes
    : '';

  const sectionAmbiguites = ambiguites.length > 0
    ? '<div style="font-size:11px;letter-spacing:1px;color:#B5622B;font-family:Arial,sans-serif;' +
      'margin-top:' + (fiches.length > 0 ? '20px' : '0') + ';margin-bottom:8px">AMBIGUÏTÉS À VÉRIFIER</div>' +
      '<div style="font-size:12px;color:#9A9182;font-family:Arial,sans-serif;margin-bottom:12px">' +
      'Ces titres correspondent à PLUSIEURS fiches CinéMaison existantes -- la durée n\'a pas ' +
      'suffi à départager. Corrige la colonne Duree d\'une des fiches (ça résoudra l\'ambiguïté ' +
      'tout seul au prochain passage), ou clique "Validé, c\'est normal" si ce sont bien deux ' +
      'films distincts. Sans action, ça reviendra dans les prochains mails.</div>' + lignesAmbigues
    : '';

  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8">' +
    '<meta name="color-scheme" content="light only">' +
    '<meta name="supported-color-schemes" content="light only">' +
    '</head><body style="margin:0;padding:0;background:#F5EFE0">' +
    '<div style="background:#F5EFE0;padding:24px 12px">' +
    '<div style="background:#FFFBF2;border-radius:8px;padding:28px 22px;' +
    'max-width:480px;margin:0 auto;font-family:Georgia,serif">' +
    '<div style="font-size:22px;font-weight:bold;color:#3A2E22">' +
    'CINÉ<span style="color:#B5622B">MAISON</span></div>' +
    '<div style="font-size:11px;letter-spacing:1.5px;color:#B5622B;' +
    'margin-top:4px;font-family:Arial,sans-serif">' +
    plateforme + ' &middot; ' + sousTitre + '</div>' +
    '<div style="border-top:1px solid #E3D9C4;margin:16px 0"></div>' +
    sectionSuggestions +
    sectionAmbiguites +
    '</div></div></body></html>'
  );
}

/**
 * ContentService ne propose pas de setStatusCode direct pour toutes les
 * versions ; le code HTTP renvoyé importe peu ici puisque update-film.js
 * lit le champ "ok" du JSON plutôt que le statut HTTP brut.
 */
function reponseJsonWebhook_(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Ajoute un id à la file d'attente et programme (ou reprogramme) un
 * déclencheur unique dans 2 secondes. Si plusieurs appels arrivent en
 * rafale (ex. modification de Titre + Année + URL en une seule sauvegarde
 * app), un seul passage traite toute la file — pas un déclencheur par id.
 *
 * Correctif V1.2 : délai d'attente du verrou porté de 10s à 20s, puis
 * ramené à 5s en V1.3 (voir
 * note de version en tête de fichier).
 */
function empilerReenrichissementWebhookV1_(id) {
  const lock = LockService.getScriptLock();
  // Correctif V1.3 : ce délai doit impérativement rester bien en-dessous
  // des 8 secondes que update-film.js/update-settings.js attendent avant
  // d'abandonner l'appel HTTP (voir AbortController côté Vercel) — sinon
  // Vercel se déconnecte avant même de savoir si la mise en file a
  // réussi. Porté de 20s (V1.2, trop long) à 5s : cette opération est de
  // toute façon légère (lecture/écriture d'une seule propriété), un
  // verrou tenu plus de 5s signale un vrai embouteillage plutôt qu'une
  // attente normale.
  if (!lock.tryLock(5000)) {
    throw new Error("Impossible de mettre la fiche en file (verrou occupé) — réessaie dans quelques secondes.");
  }
  try {
    const props = PropertiesService.getScriptProperties();
    const existant = props.getProperty(WEBHOOK_REENRICH_QUEUE_PROP_V1);
    let liste = [];
    if (existant) {
      try {
        liste = JSON.parse(existant);
      } catch (e) {
        liste = [];
      }
    }
    if (liste.indexOf(id) === -1) liste.push(id);
    props.setProperty(WEBHOOK_REENRICH_QUEUE_PROP_V1, JSON.stringify(liste));

    ScriptApp.getProjectTriggers().forEach(function (t) {
      if (t.getHandlerFunction() === WEBHOOK_REENRICH_HANDLER_V1) {
        ScriptApp.deleteTrigger(t);
      }
    });

    ScriptApp.newTrigger(WEBHOOK_REENRICH_HANDLER_V1).timeBased().after(2000).create();

    journal_(
      "ENRICHISSEMENT",
      "WEBHOOK_APP",
      "EN_FILE",
      "Fiche mise en file pour ré-enrichissement immédiat : " + id + " | file totale=" + liste.length
    );
  } finally {
    lock.releaseLock();
  }
}

/**
 * Appelé par le déclencheur éphémère ~2s après doPost. Traite toute la
 * file en une fois, puis la vide.
 */
function traiterFileReenrichissementWebhookV1() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === WEBHOOK_REENRICH_HANDLER_V1) {
      ScriptApp.deleteTrigger(t);
    }
  });

  const props = PropertiesService.getScriptProperties();
  const existant = props.getProperty(WEBHOOK_REENRICH_QUEUE_PROP_V1);
  props.deleteProperty(WEBHOOK_REENRICH_QUEUE_PROP_V1);
  if (!existant) return;

  let liste = [];
  try {
    liste = JSON.parse(existant);
  } catch (e) {
    liste = [];
  }

  liste.forEach(function (id) {
    // Correctif V2.2 (15/09/2026) : "REDEMANDER UNE VÉRIFICATION" ne
    // faisait qu'UNE tentative (90s d'attente max sur le verrou) avant
    // d'abandonner -- avec les cycles automatiques qui tournent souvent
    // plus longtemps que ça, ça échouait très régulièrement, même après
    // avoir attendu la limite. Jusqu'à 3 tentatives maintenant, avec une
    // pause entre chacune -- toujours le même verrou (aucune donnée
    // n'est mise en danger), juste plus de persévérance avant
    // d'abandonner pour de bon.
    const TENTATIVES_MAX = 3;
    const PAUSE_ENTRE_TENTATIVES_MS = 15000;
    let derniereErreur = null;
    let reussi = false;

    for (let tentative = 1; tentative <= TENTATIVES_MAX && !reussi; tentative++) {
      try {
        reenrichirParIdSheetV1_(id);
        journal_("ENRICHISSEMENT", "WEBHOOK_APP", "OK", "Fiche relancée immédiatement depuis l'app : " + id + " (tentative " + tentative + "/" + TENTATIVES_MAX + ")");
        reussi = true;
      } catch (e) {
        derniereErreur = e;
        if (tentative < TENTATIVES_MAX) {
          Utilities.sleep(PAUSE_ENTRE_TENTATIVES_MS);
        }
      }
    }

    if (reussi) {
      // Correctif V2.1 (07/09/2026) : rien n'appelait jamais
      // resoudreErreur_ pour ce module -- une erreur "WEBHOOK_APP"
      // restait ACTIVE pour toujours même une fois la fiche relancée
      // avec succès juste après (cause du mail "Erreurs actives" qui la
      // remontait encore 24h après). Message précis fourni (pas juste
      // module+action) pour ne refermer QUE l'entrée de cette fiche,
      // pas celle d'une autre fiche qui aurait échoué au même moment.
      resoudreErreur_("ENRICHISSEMENT", "WEBHOOK_APP", "Échec relance immédiate depuis l'app : " + id);
    } else {
      erreur_("ENRICHISSEMENT", "WEBHOOK_APP", "Échec relance immédiate depuis l'app : " + id, "Après " + TENTATIVES_MAX + " tentatives : " + String(derniereErreur));
    }
  });
}

/**
 * Ré-enrichit une seule fiche identifiée par la colonne "ID" (celle que
 * l'app connaît et manipule — add-film.js écrit ses nouveaux id dans cette
 * même colonne). Force TMDb + Letterboxd à se relancer intégralement,
 * indépendamment de l'empreinte stockée : c'est volontairement plus
 * "bourrin" qu'une détection fine de ce qui a changé, pour garantir que
 * n'importe quelle modification faite depuis l'app (titre, année, URL, ou
 * simple demande de vérification) soit bien reprise.
 *
 * Correctif V1.2 : délai d'attente du verrou porté de 30s à 90s (voir
 * note de version en tête de fichier — c'est le vrai correctif de
 * l'erreur récurrente).
 */
function reenrichirParIdSheetV1_(idSheet) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(90000)) {
    throw new Error("Un autre enrichissement est déjà en cours.");
  }
  try {
    const sheet = getSheet_(SHEETS.FILMS);
    if (!sheet) throw new Error("Feuille Films introuvable.");

    const data = sheet.getDataRange().getValues();
    const h = headers_(data[0]);
    if (h["ID"] === undefined) {
      throw new Error('Colonne "ID" introuvable dans Films.');
    }

    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const valeurId = safeTrim_(get_(row, h, "ID"));
      if (valeurId === safeTrim_(idSheet)) {
        const rowNumber = i + 1;
        const analyse = analyserIdentiteEnrichissementV45_(row, h);
        analyse.identiteReelleModifiee = !!analyse.identiteModifiee; // V2.34 : résultat réel, avant forçage
        analyse.modifiee = true;
        analyse.identiteModifiee = true;
        // 25/11/2026 -- FILM1543 : on forçait aussi « titre/année modifiés », ce qui
        // faisait ABANDONNER l'ID TMDb de la fiche et relancer une recherche par titre
        // (homonyme « Faceless » 2024 pris à la place du bon film, ID corrigé à la
        // main écrasé). On garde maintenant la vraie valeur : la recherche par titre
        // ne repart que si le titre/l'année ont réellement changé depuis le dernier
        // enrichissement ; sinon l'ID enregistré est conservé.
        analyse.conserverUrlLetterboxd = estUrlLetterboxdReelleV43_(safeTrim_(get_(row, h, "URLLetterboxd")));

        preparerLigneEnrichissementV4_(sheet, rowNumber, row, h, true);
        const resultat = enrichirUneLigneV4_(sheet, rowNumber, row, h, false, analyse);

        Logger.log(
          "WEBHOOK_APP | ID=" + idSheet + " | ligne=" + rowNumber + " | titre=" + safeTrim_(get_(row, h, "Titre")) + " | statut=" + (resultat && resultat.statut)
        );

        return resultat;
      }
    }

    throw new Error('Aucune fiche trouvée avec ID="' + idSheet + '".');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Test manuel depuis l'éditeur — remplace "FILM0001" par un vrai ID
 * existant pour vérifier que le mécanisme fonctionne de bout en bout
 * avant de brancher l'app dessus.
 */
function testerWebhookReenrichissementV1() {
  const resultat = reenrichirParIdSheetV1_("FILM0001");
  Logger.log(JSON.stringify(resultat, null, 2));
}
