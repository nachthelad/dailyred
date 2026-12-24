const messages = {
  en: {
    rivals: 'Rivals', rivalsPrev: 'Previous rivals', rivalsNext: 'More rivals',
    bossRed: 'Red', bossBlue: 'Blue', bossLance: 'Lance', bossLorelei: 'Lorelei',
    bossBruno: 'Bruno', bossAgatha: 'Agatha', bossGiovanni: 'Giovanni',
    roleRed: 'RED · Mt. Silver Summit', roleBlue: 'BLUE · Champion', roleLance: 'LANCE · Elite Four',
    roleLorelei: 'LORELEI · Elite Four', roleBruno: 'BRUNO · Elite Four', roleAgatha: 'AGATHA · Elite Four',
    roleGiovanni: 'GIOVANNI · Viridian Gym',
    tabStatusWon: '{boss} (won today)', tabStatusLost: '{boss} (no lives left today)',
    chooseTeam: 'How do you want to play?', chooseTeamBoss: 'How do you want to play vs. {boss}?', teamMode: 'Team mode',
    choiceNote: 'Six level 100 Pokémon. You have 3 lives a day against this rival.',
    choiceNoteLeft: '{lives} of {total} lives left today against {boss}.',
    groupRandom: 'Random & types', groupKanto: 'Kanto trainers', groupHoenn: 'Hoenn trainers',
    modeRandom: 'Random', modeFire: 'Fire', modeWater: 'Water', modeGrass: 'Grass',
    modeFighting: 'Fighting', modeElectric: 'Electric', modeRock: 'Rock',
    trainerBlue: 'Blue', trainerBlaine: 'Blaine', trainerGiovanni: 'Giovanni', trainerLance: 'Lance',
    trainerSteven: 'Steven', trainerWallace: 'Wallace', trainerSidney: 'Sidney', trainerDrake: 'Drake',
    livesLabel: '{lives}/{total} lives today', lifeLabel: '1/{total} life today',
    copyLink: 'Copy link', linkCopied: 'Link copied, share it with friends!', shareFriends: 'Share with friends',
    share: 'Share result', shared: 'Copied!',
    shareWin: 'Daily Red {date}\n🏆 Beat RED! {hearts} ({used}/{total})\nTeam: {mode}\n🔥 Streak: {streak} · {url}',
    shareWinNoMode: 'Daily Red {date}\n🏆 Beat RED! {hearts} ({used}/{total})\n🔥 Streak: {streak} · {url}',
    shareLoss: 'Daily Red {date}\n❄️ RED won today {hearts} (0/{total})\n{url}',
    shareBossWin: 'Daily Red — {boss} {date}\n🏆 Beat {bossUpper}! {hearts} ({used}/{total})\nTeam: {mode}\n🔥 Streak: {streak} · {url}',
    shareBossWinNoMode: 'Daily Red — {boss} {date}\n🏆 Beat {bossUpper}! {hearts} ({used}/{total})\n🔥 Streak: {streak} · {url}',
    shareBossLoss: 'Daily Red — {boss} {date}\n💥 {bossUpper} won today {hearts} (0/{total})\n{url}',
    briefHeading: 'The Kanto challenge',
    briefIntro: 'Challenge RED on the snowy summit—or face Blue, Lance, Lorelei, Bruno, Agatha, and Giovanni in their classic FireRed rooms—in 6v6 level 100 Gen 3 battles.',
    ruleLivesTitle: '3 lives per rival, per day',
    ruleLivesBody: 'Each of the 7 Kanto bosses has its own 3 daily lives and separate streak on your device. Retry with the same team or switch modes; beat a rival to complete their daily battle.',
    ruleSeedTitle: 'Same daily challenge',
    ruleSeedBody: 'Everyone challenging the same rival in Random or a type mode on the same date gets the exact same six level 100 Pokémon, with focused EVs, held items, and at least two matching-type attacks.',
    ruleBattleTitle: 'Pure battle rules',
    ruleBattleBody: 'Set battle style, no bag healing items, and all 386 Kanto, Johto, and Hoenn Pokémon available in the random pool.',
    rosterHeading: 'Playable teams',
    rosterRandomBody: 'Random (6 Pokémon from Gen 1–3, with a chance of a legendary) plus 6 monotype modes: Fire, Water, Grass, Fighting, Electric, and Rock.',
    rosterKantoBody: 'Play with canonical level 100 squads from Blue (Champion), Blaine (Cinnabar Gym), Giovanni (Viridian Gym), and Lance (Elite Four).',
    rosterHoennBody: 'Bring Ruby, Sapphire, and Emerald icons to the summit: Steven (Champion), Wallace (Sootopolis / Champion), Sidney, and Drake (Elite Four).',
    begin: 'Begin', choiceBack: 'Back',
    install: 'Install Daily Red', installCallout: 'Download it!', close: 'Close',
    installHint: 'Keep Daily Red on your home screen. Install to play in its own window.',
    installIos: 'To install: open in Safari, tap Share, then Add to Home Screen. If offered, enable Open as Web App.',
    installMenu: 'To install, open your browser menu and look for Install app or Add to Home Screen. If unavailable, try Chrome, Edge or Safari.',
    language: 'Language', languageHint: 'Choose before playing. The game language stays fixed during a run.',
    wins: 'Wins', losses: 'Losses', winStreak: 'Win streak', dayStreak: 'Day streak', play: 'Play', retry: 'Try again',
    practice: "Practice run: results aren't saved.", game: 'Game', downloading: 'Downloading the game',
    starting: 'Starting the emulator', failed: "The game didn't start", soundOff: 'Mute', soundOn: 'Unmute',
    fullScreen: 'Full screen', exitFullScreen: 'Exit full screen',
    won: 'You beat RED today!', lost: 'RED won today.',
    wonBoss: 'You beat {bossUpper} today!', lostBoss: '{bossUpper} won today.',
    next: 'Next battle in {time}', progress: '{loaded} of {total} MB', keyboard: 'Keyboard',
    walk: 'Walk, move the cursor', confirm: 'A button: talk, confirm', back: 'B button: back, cancel',
    menu: 'Start: open the menu', select: 'Select', rightShift: 'Right Shift', touch: 'On a phone or tablet, use the buttons under the screen.',
    touchControls: 'Touch controls', dpad: 'Directional pad',
    disclaimer: "Daily Red is a free, unofficial fan project. It isn't affiliated with or endorsed by Nintendo, Creatures Inc., GAME FREAK inc. or The Pokémon Company. Pokémon and all game content are © Nintendo, Creatures Inc. and GAME FREAK inc.",
    licenses: 'Licenses', source: 'Source', creator: 'Daily Red created by', adaptation: 'by', credits: 'Translation credits',
    browser: "This browser can't run the game. Use a recent version of Chrome, Edge, Firefox or Safari.",
    connection: ' Check your connection and try again.', downloadError: "Couldn't download {file} (HTTP {status}).",
    startupError: "The game couldn't start. Reload the page and try again.",
    description: 'One Pokémon battle a day: six random level 100 Pokémon against RED at the top of the mountain.',
  },
  es: {
    rivals: 'Rivales', rivalsPrev: 'Rivales anteriores', rivalsNext: 'Más rivales',
    bossRed: 'Red', bossBlue: 'Blue', bossLance: 'Lance', bossLorelei: 'Lorelei',
    bossBruno: 'Bruno', bossAgatha: 'Agatha', bossGiovanni: 'Giovanni',
    roleRed: 'RED · Cima nevada', roleBlue: 'BLUE · Campeón', roleLance: 'LANCE · Alto Mando',
    roleLorelei: 'LORELEI · Alto Mando', roleBruno: 'BRUNO · Alto Mando', roleAgatha: 'AGATHA · Alto Mando',
    roleGiovanni: 'GIOVANNI · Gimnasio Verde',
    tabStatusWon: '{boss} (vencido hoy)', tabStatusLost: '{boss} (sin vidas hoy)',
    chooseTeam: '¿Cómo querés jugar?', chooseTeamBoss: '¿Cómo querés jugar contra {boss}?', teamMode: 'Modalidad del equipo',
    choiceNote: 'Seis Pokémon nivel 100. Tenés 3 vidas por día contra este rival.',
    choiceNoteLeft: 'Te quedan {lives} de {total} vidas hoy contra {boss}.',
    groupRandom: 'Aleatorio y tipos', groupKanto: 'Entrenadores de Kanto', groupHoenn: 'Entrenadores de Hoenn',
    modeRandom: 'Aleatorio', modeFire: 'Fuego', modeWater: 'Agua', modeGrass: 'Planta',
    modeFighting: 'Lucha', modeElectric: 'Eléctrico', modeRock: 'Roca',
    trainerBlue: 'Blue', trainerBlaine: 'Blaine', trainerGiovanni: 'Giovanni', trainerLance: 'Lance',
    trainerSteven: 'Steven', trainerWallace: 'Wallace', trainerSidney: 'Sidney', trainerDrake: 'Drake',
    livesLabel: '{lives}/{total} vidas hoy', lifeLabel: '1/{total} vida hoy',
    copyLink: 'Copiar link', linkCopied: 'Link copiado, ¡compartilo con amigos!', shareFriends: 'Compartilo con amigos',
    share: 'Compartir resultado', shared: '¡Copiado!',
    shareWin: 'Daily Red {date}\n🏆 ¡Vencí a RED! {hearts} ({used}/{total})\nEquipo: {mode}\n🔥 Racha: {streak} · {url}',
    shareWinNoMode: 'Daily Red {date}\n🏆 ¡Vencí a RED! {hearts} ({used}/{total})\n🔥 Racha: {streak} · {url}',
    shareLoss: 'Daily Red {date}\n❄️ Hoy ganó RED {hearts} (0/{total})\n{url}',
    shareBossWin: 'Daily Red — {boss} {date}\n🏆 ¡Vencí a {bossUpper}! {hearts} ({used}/{total})\nEquipo: {mode}\n🔥 Racha: {streak} · {url}',
    shareBossWinNoMode: 'Daily Red — {boss} {date}\n🏆 ¡Vencí a {bossUpper}! {hearts} ({used}/{total})\n🔥 Racha: {streak} · {url}',
    shareBossLoss: 'Daily Red — {boss} {date}\n💥 Hoy ganó {bossUpper} {hearts} (0/{total})\n{url}',
    briefHeading: 'El desafío de Kanto',
    briefIntro: 'Enfrentá a RED en la cima nevada —o retá a Blue, Lance, Lorelei, Bruno, Agatha y Giovanni en sus salas clásicas de Rojo Fuego— en combates 6 vs 6 de nivel 100.',
    ruleLivesTitle: '3 vidas por rival y por día',
    ruleLivesBody: 'Cada uno de los 7 jefes de Kanto tiene sus propias 3 vidas diarias y su racha independiente en tu dispositivo. Si perdés podés reintentar o cambiar de equipo.',
    ruleSeedTitle: 'Mismo desafío diario',
    ruleSeedBody: 'Quienes enfrentan al mismo rival en Aleatorio o un modo de tipo el mismo día reciben los mismos seis Pokémon nivel 100, con EVs enfocados, objetos y al menos dos ataques de su tipo.',
    ruleBattleTitle: 'Combate puro',
    ruleBattleBody: 'Estilo Mantener (Set), sin objetos curativos en mochila, y los 386 Pokémon de Kanto, Johto y Hoenn disponibles en el pool aleatorio.',
    rosterHeading: 'Con qué equipos podés jugar',
    rosterRandomBody: 'Aleatorio (6 Pokémon de Gen 1–3, con chance de legendario) más 6 modos monotipo: Fuego, Agua, Planta, Lucha, Eléctrico y Roca.',
    rosterKantoBody: 'Usá los equipos clásicos a nivel 100 de Blue (Campeón), Blaine (Isla Canela), Giovanni (Gimnasio Verde) y Lance (Alto Mando).',
    rosterHoennBody: 'Llevá referentes de Rubí, Zafiro y Esmeralda a la cima: Steven (Campeón), Wallace (Arrecípolis / Campeón), Sidney y Drake (Alto Mando).',
    begin: 'Comenzar', choiceBack: 'Volver',
    install: 'Instalar Daily Red', installCallout: '¡Descargalo!', close: 'Cerrar',
    installHint: 'Tené Daily Red en tu pantalla de inicio. Instalalo para jugar en su propia ventana.',
    installIos: 'Para instalar: abrí en Safari, tocá Compartir y Agregar a inicio. Si aparece, activá Abrir como app web.',
    installMenu: 'Para instalar, abrí el menú del navegador y buscá Instalar app o Agregar a inicio. Si no aparece, probá Chrome, Edge o Safari.',
    language: 'Idioma', languageHint: 'Elige antes de jugar. El idioma del juego se mantiene durante la partida.',
    wins: 'Victorias', losses: 'Derrotas', winStreak: 'Racha de victorias', dayStreak: 'Días seguidos', play: 'Jugar', retry: 'Reintentar',
    practice: 'Modo práctica: los resultados no se guardan.', game: 'Juego', downloading: 'Descargando el juego',
    starting: 'Iniciando el emulador', failed: 'El juego no pudo iniciarse', soundOff: 'Silenciar', soundOn: 'Activar sonido',
    fullScreen: 'Pantalla completa', exitFullScreen: 'Salir de pantalla completa',
    won: '¡Hoy venciste a RED!', lost: 'Hoy ganó RED.',
    wonBoss: '¡Hoy venciste a {bossUpper}!', lostBoss: 'Hoy ganó {bossUpper}.',
    next: 'Próxima batalla en {time}', progress: '{loaded} de {total} MB', keyboard: 'Teclado',
    walk: 'Caminar y mover el cursor', confirm: 'Botón A: hablar y confirmar', back: 'Botón B: volver y cancelar',
    menu: 'Start: abrir el menú', select: 'Select', rightShift: 'Shift der.', touch: 'En un celular o una tablet, usa los botones debajo de la pantalla.',
    touchControls: 'Controles táctiles', dpad: 'Control direccional',
    disclaimer: 'Daily Red es un proyecto de fans gratuito y no oficial. No está afiliado ni cuenta con el respaldo de Nintendo, Creatures Inc., GAME FREAK inc. o The Pokémon Company. Pokémon y todo el contenido del juego son © Nintendo, Creatures Inc. y GAME FREAK inc.',
    licenses: 'Licencias', source: 'Código fuente', creator: 'Daily Red, creado por', adaptation: 'by', credits: 'Créditos de traducción',
    browser: 'Este navegador no puede ejecutar el juego. Usa una versión reciente de Chrome, Edge, Firefox o Safari.',
    connection: ' Revisa tu conexión e inténtalo de nuevo.', downloadError: 'No se pudo descargar {file} (HTTP {status}).',
    startupError: 'No se pudo iniciar el juego. Recarga la página e inténtalo de nuevo.',
    description: 'Una batalla Pokémon por día: seis Pokémon aleatorios de nivel 100 contra RED en la cima de la montaña.',
  },
};
const valid = (value) => Object.hasOwn(messages, value);
let saved;
try { saved = localStorage.getItem('dailyred-language'); } catch {}
const requested = new URLSearchParams(location.search).get('lang');
let language = valid(requested) ? requested : valid(saved) ? saved
  : (navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en';
export const getLanguage = () => language;
export function t(key, values = {}, lang = language) {
  const text = messages[lang]?.[key];
  if (text === undefined) throw new Error(`Missing translation: ${lang}/${key}`);
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? `{${name}}`);
}
export function setLanguage(value) {
  if (!valid(value)) return;
  language = value;
  try { localStorage.setItem('dailyred-language', value); } catch {}
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) { url.searchParams.set('lang', value); history.replaceState(null, '', url); }
  applyLanguage();
}
export function applyLanguage() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll('[data-i18n-aria]')) element.setAttribute('aria-label', t(element.dataset.i18nAria));
  document.querySelector('meta[name="description"]').content = t('description');
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  }
}
