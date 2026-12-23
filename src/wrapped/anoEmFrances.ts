/**
 * O "Your 2026" em francês (23/12, auditoria M10). A story é uma página à parte (uma
 * WebView no iPhone, um iframe no PC), onde o tradutor da interface não chega: leva
 * estas frases em `textos`, e a página troca-as ao desenhar (`tr`, em historia.html).
 *
 * A chave é o inglês exato, já com as marcas da página (`<strong>`, `<br>`).
 * `{0}` é um nome ou um número tal como vem; `{0:n}` um número (1,980 → 1 980);
 * `{0:d}` uma data, um mês ou uma hora ("Feb 11", "March", "11 pm").
 */
export const ANO_EM_FRANCES: Readonly<Record<string, string>> = {
  'Your {0}': 'Votre {0}',
  'YOUR {0}': 'VOTRE {0}',
  'Tap to start': 'Touchez pour commencer',
  'Your year in music': 'Votre année en musique',
  "{0:n} plays. Let's see what stuck.": '{0} écoutes. Voyons ce qui est resté.',
  Relentless: 'Infatigable',
  Unstoppable: 'Inarrêtable',
  Devoted: 'Passionné',
  'Tuned in': 'À l’écoute',
  'Warming up': 'Échauffement',
  'minutes listened': 'minutes écoutées',
  "You played music on <strong>{0:n} days</strong>.<br>That's <strong>{1:n} days</strong> of nonstop music.":
    'De la musique pendant <strong>{0} jours</strong>.<br>Soit <strong>{1} jours</strong> sans interruption.',
  "You played music on <strong>{0:n} days</strong>.<br>That's <strong>{1:n} day</strong> of nonstop music.":
    'De la musique pendant <strong>{0} jours</strong>.<br>Soit <strong>{1} jour</strong> sans interruption.',
  'You played music on <strong>{0:n} days</strong>.<br>About <strong>{1:n} minutes</strong> on each of them.':
    'De la musique pendant <strong>{0} jours</strong>.<br>Environ <strong>{1} minutes</strong> chaque jour.',
  'You played music on <strong>{0:n} day</strong>.<br>About <strong>{1:n} minutes</strong> on each of them.':
    'De la musique pendant <strong>{0} jour</strong>.<br>Environ <strong>{1} minutes</strong> ce jour-là.',

  'Your listening age<br>last year was': 'L’an dernier, votre<br>âge musical était de',
  'Your listening age<br>this year is': 'Cette année, votre<br>âge musical est de',
  'This year, your<br>listening age is': 'Cette année, votre<br>âge musical est de',
  'But what about this year?': 'Et cette année ?',
  Younger: 'Plus jeune',
  'The same': 'Pareil',
  Older: 'Plus âgé',
  'Right where you were.': 'Exactement pareil.',
  'Younger by {0:d}.': 'Plus jeune de {0}.',
  'Older by {0:d}.': 'Plus âgé de {0}.',
  'Most of what you played came out <strong>around {0}</strong>.': 'La plupart de vos écoutes datent <strong>d’environ {0}</strong>.',
  'You called it.': 'Bien vu.',
  'Not quite. It held steady.': 'Pas tout à fait. Il n’a pas bougé.',
  'Not quite. You went younger.': 'Pas tout à fait. Vous avez rajeuni.',
  'Not quite. You went older.': 'Pas tout à fait. Vous avez vieilli.',

  'You moved through': 'Vous avez traversé',
  genre: 'genre',
  genres: 'genres',
  'But <strong>{0}</strong> never left the building:<br><strong>{1}%</strong> of your year.':
    'Mais <strong>{0}</strong> n’est jamais parti :<br><strong>{1} %</strong> de votre année.',
  'But <strong>{0}</strong> led the way:<br><strong>{1}%</strong> of your year.':
    'Mais <strong>{0}</strong> a mené la danse :<br><strong>{1} %</strong> de votre année.',

  'Your song of the year': 'Votre titre de l’année',
  '{0} · <strong>{1:n} plays</strong> · first one on {2:d}': '{0} · <strong>{1} écoutes</strong> · la première le {2}',
  'Your top artists': 'Vos artistes préférés',
  '{0:n} play': '{0} écoute',
  '{0:n} plays': '{0} écoutes',
  'Who was your #1?': 'Qui était votre n° 1 ?',
  'You knew it.': 'Vous le saviez.',
  'It was {0}, by a mile.': 'C’était {0}, et de loin.',
  'It was {0}.': 'C’était {0}.',
  'Your #1 artist': 'Votre artiste n° 1',
  'minutes together': 'minutes ensemble',
  '<strong>{0:n} plays</strong> · the first one on {1:d}.': '<strong>{0} écoutes</strong> · la première le {1}.',
  'Biggest month: {0:d}': 'Le plus grand mois : {0}',

  'You and your top five': 'Vous et votre top 5',
  'Where you stand': 'Votre place',
  '<b>#1</b> and only listener': '<b>N° 1</b> et seul auditeur',
  '<b>#{0:n}</b> of {1:n} listeners': '<b>N° {0}</b> sur {1} auditeurs',
  "You're <strong>#1</strong> for all of them.<br>Out of {0:n} people on Duotone.":
    '<strong>N° 1</strong> pour les cinq.<br>Parmi {0} personnes sur Duotone.',
  "You're <strong>#1</strong> for {0:d} of them.<br>Out of {1:n} people on Duotone.":
    '<strong>N° 1</strong> pour {0} d’entre eux.<br>Parmi {1} personnes sur Duotone.',
  'Your best spot: <strong>#{0:n}</strong> for {1}.<br>Out of {2:n} people on Duotone.':
    'Votre meilleure place : <strong>n° {0}</strong> pour {1}.<br>Parmi {2} personnes sur Duotone.',

  'You found': 'Vous avez découvert',
  'new artist': 'nouvel artiste',
  'new artists': 'nouveaux artistes',
  'Your best find: <strong>{0}</strong>.<br>{1:n} minutes since {2:d}.':
    'Votre trouvaille : <strong>{0}</strong>.<br>{1} minutes depuis le {2}.',

  'Your listening personality': 'Votre personnalité musicale',
  'The Night Owl': 'Le noctambule',
  'The Early Bird': 'Le lève-tôt',
  'The Loyalist': 'Le fidèle',
  'The Explorer': 'L’explorateur',
  'The Replayer': 'Le répétiteur',
  'The Daily Ritual': 'Le rituel',
  'The Free Spirit': 'L’esprit libre',
  'Most of your plays happened <strong>at {0:d}</strong>.<br>Your latest one: <strong>{1:d}</strong>.':
    'Surtout <strong>vers {0}</strong>.<br>La plus tardive : <strong>{1}</strong>.',
  'Most of your plays happened <strong>at {0:d}</strong>.': 'Vous écoutez surtout <strong>vers {0}</strong>.',
  '<strong>{0}%</strong> of your plays were<br><strong>{1}</strong>.': '<strong>{0} %</strong> de vos écoutes :<br><strong>{1}</strong>.',
  '<strong>{0:n}</strong> of your {1:n} artists<br>were new this year.': '<strong>{0}</strong> de vos {1} artistes<br>étaient nouveaux cette année.',
  'You played <strong>{0}</strong><br>{1:n} times.': 'Vous avez écouté <strong>{0}</strong><br>{1} fois.',
  'Music on <strong>{0:n}</strong> of {1:n} days.': 'De la musique <strong>{0}</strong> jours sur {1}.',
  'The world goes quiet. You turn it up.': 'Le monde se tait. Vous montez le son.',
  'The day starts when the music does.': 'La journée commence avec la musique.',
  'When you find your sound, you stay.': 'Quand vous trouvez votre son, vous restez.',
  'Always one more name to find.': 'Toujours un nom de plus à trouver.',
  'Once is never enough.': 'Une fois ne suffit jamais.',
  'Every day has a soundtrack.': 'Chaque jour a sa bande-son.',
  'No rules. Just music.': 'Pas de règles. Juste la musique.',

  'Your year, month by month': 'Votre année, mois par mois',
  '{0:d} was<br>the loudest': '{0} a été<br>le plus intense',
  'You never went a month under<br><strong>{0:n} minutes</strong>.': 'Jamais un mois sous<br><strong>{0} minutes</strong>.',
  'Your quietest month: <strong>{0:d}</strong>.': 'Votre mois le plus calme : <strong>{0}</strong>.',

  'most played genre': 'genre préféré',
  'days with music': 'jours en musique',
  'Most played song': 'Titre préféré',
  Playlist: 'Playlist',
  'Save playlist': 'Enregistrer la playlist',
  Done: 'Terminé',
  'Save video': 'Enregistrer',
  'Share video': 'Partager',
  Image: 'Image',
  'Save image': 'Enregistrer l’image',
  'Share image': 'Partager l’image',
  Share: 'Partager',
  'Saving…': 'Enregistrement…',
  Saved: 'Enregistrée',
  'Saved as "Your {0} · Top songs"': 'Enregistrée : « Your {0} · Top songs »',
  "Couldn't save the playlist": 'Impossible d’enregistrer la playlist',
  'Making video… {0}': 'Vidéo… {0}',
  'Preparing…': 'Préparation…',
  "Couldn't make the video": 'Impossible de créer la vidéo',
  "Couldn't make the image": 'Impossible de créer l’image',
  'The image that gets shared · tap to close': 'L’image à partager · touchez pour fermer',
};
