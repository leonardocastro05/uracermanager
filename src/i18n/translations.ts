import { useGame } from '../context/GameContext';

export type AppLanguage = 'es' | 'en';

export const TRANSLATIONS = {
  es: {
    // Header
    headerSubtitle: 'PADDOCK COMMAND',
    headerBack: 'Volver',
    headerLevel: 'NVL',
    headerSettings: 'AJUSTES',
    headerLogout: 'SALIR',
    headerPatchNotes: 'Notas del parche',
    headerMute: 'Silenciar audio',
    headerUnmute: 'Activar audio',
    // Settings
    settingsTitle: 'AJUSTES',
    settingsSubtitle: 'IDIOMA, AUDIO Y GRÁFICOS',
    settingsClose: 'Cerrar ajustes',
    settingsLangSection: 'IDIOMA / LANGUAGE',
    settingsLangLabel: 'IDIOMA DE LA INTERFAZ',
    settingsLangHint: 'Se aplica al instante en el menú, cabecera y paneles principales.',
    settingsAudioSection: 'AUDIO Y MÚSICA',
    settingsAudioOn: 'SONIDO ACTIVADO',
    settingsAudioOff: 'SILENCIADO',
    settingsMusicVol: 'VOLUMEN MÚSICA',
    settingsSfxVol: 'VOLUMEN EFECTOS',
    settingsGraphicsSection: 'MOTOR 3D Y CÁMARA',
    settingsQualityLabel: 'CALIDAD DE RENDERIZADO 3D',
    settingsQualityLow: 'BAJA',
    settingsQualityMedium: 'MEDIA',
    settingsQualityHigh: 'ALTA',
    settingsCamLabel: 'CÁMARA INICIAL EN CARRERA',
    settingsCamSat: 'SATÉLITE 3D',
    settingsCamFollow: 'SEGUIR PILOTO',
    // Main Menu
    menuKicker: 'SELECCIÓN PRINCIPAL DEL PADDOCK',
    menuTitle: 'Elige tu modalidad',
    menuCustomStory: 'Diseña tu historia',
    menuCustomActive: 'ACTIVO',
    menuStoryKicker: 'CAMPAÑA OFFLINE · GESTIÓN DE ESCUDERÍA',
    menuStoryActive: 'ACTIVA',
    menuStoryTitle: 'Modo Historia',
    menuStoryDesc:
      'Revive el peor día de un piloto y compite para volver a lo alto. Lo que pase después es cosa tuya...',
    menuStoryLoad: 'CARGAR HISTORIA GUARDADA',
    menuStoryReset: 'ELIMINAR Y REINICIAR',
    menuStoryStart: 'COMENZAR MODO HISTORIA',
    menuOnlineLockedBadge: 'BLOQUEADO EN REMODELACIÓN · SOLO ADMIN',
    menuOnlineKickerLocked: 'MODO EN REMODELACIÓN · PRÓXIMAMENTE',
    menuOnlineKickerOpen: 'LIGAS L–V · COMUNIDAD 24/7 · RANKED',
    menuOnlineClosed: 'ACCESO CERRADO',
    menuOnlineLevel: 'NVL ONLINE',
    menuOnlineTitle: 'Modo Online',
    menuOnlineDescLocked:
      'Estamos rediseñando y limpiando el modo multijugador Online para ofrecer una experiencia mucho más pulida. Disponible solo para administración.',
    menuOnlineDescOpen:
      'Compite en ligas diarias con horarios reales, carreras infinitas de comunidad, foro en vivo, práctica, clasificación y podio.',
    menuOnlineBtnLocked: 'MODO ONLINE BLOQUEADO',
    menuOnlineBtnOpen: 'ENTRAR AL MODO ONLINE',
    menuDonations: 'Donaciones',
    menuDonationsTitle: 'Apoyo voluntario para mantener vivo uRacerManager',
    // Online car / league intel
    onlineCarIntelLabel: 'Puntos de Inteligencia',
    onlineCarIntelLeagueHint:
      'Exclusivos de tu liga activa: se reinician al terminar la temporada o salir de la liga.',
    onlineCarNoLeagueBanner:
      'Únete a una liga para ganar e invertir Puntos de Inteligencia. Al salir o terminar la temporada se resetean para mantener la igualdad.',
    // Category select
    catKicker: 'Selección de disciplina · Modo Historia',
    catTitle: 'Elige tu categoría',
    catDesc:
      'Revive el peor día de tu vida como piloto y lucha por recuperar tu estatus como mánager.',
    // PWA & Mobile
    pwaInstallShort: 'APP',
    pwaInstallBtn: 'Instalar App',
    pwaInstalledLabel: 'App instalada en este dispositivo',
    pwaPanelTitle: 'APLICACIÓN MÓVIL / PWA',
    pwaPanelHint: 'Añade uRacer a tu pantalla de inicio para jugar a pantalla completa en horizontal.',
    pwaPanelManualHint: 'Puedes jugarlo directo aquí o añadirlo desde el menú de tu navegador («Añadir a pantalla de inicio»).',
    pwaIosTitle: 'Instalar en iPhone / iPad',
    pwaIosStep1: 'Pulsa el botón Compartir en la barra de Safari.',
    pwaIosStep2: 'Desplaza hacia abajo y elige «Añadir a pantalla de inicio».',
    pwaIosStep3: 'Ábrelo desde el icono para jugar a pantalla completa en horizontal.',
    pwaIosClose: 'Entendido',
    pwaOfflineNotice: 'Sin conexión · Modo Historia disponible con datos locales.',
    rotateTitle: 'Gira tu móvil a horizontal',
    rotateDesc: 'El circuito 3D y el muro de boxes se juegan mejor en pantalla apaisada.',
    rotateDismiss: 'Continuar igualmente',
  },
  en: {
    // Header
    headerSubtitle: 'PADDOCK COMMAND',
    headerBack: 'Back',
    headerLevel: 'LVL',
    headerSettings: 'SETTINGS',
    headerLogout: 'LOGOUT',
    headerPatchNotes: 'Patch notes',
    headerMute: 'Mute audio',
    headerUnmute: 'Enable audio',
    // Settings
    settingsTitle: 'SETTINGS',
    settingsSubtitle: 'LANGUAGE, AUDIO & GRAPHICS',
    settingsClose: 'Close settings',
    settingsLangSection: 'LANGUAGE / IDIOMA',
    settingsLangLabel: 'INTERFACE LANGUAGE',
    settingsLangHint: 'Applies immediately to the menu, header, and main panels.',
    settingsAudioSection: 'AUDIO & MUSIC',
    settingsAudioOn: 'AUDIO ON',
    settingsAudioOff: 'MUTED',
    settingsMusicVol: 'MUSIC VOLUME',
    settingsSfxVol: 'SFX VOLUME',
    settingsGraphicsSection: '3D ENGINE & CAMERA',
    settingsQualityLabel: '3D RENDER QUALITY',
    settingsQualityLow: 'LOW',
    settingsQualityMedium: 'MEDIUM',
    settingsQualityHigh: 'HIGH',
    settingsCamLabel: 'DEFAULT RACE CAMERA',
    settingsCamSat: 'SATELLITE 3D',
    settingsCamFollow: 'FOLLOW DRIVER',
    // Main Menu
    menuKicker: 'MAIN PADDOCK SELECTION',
    menuTitle: 'Choose your mode',
    menuCustomStory: 'Design your story',
    menuCustomActive: 'ACTIVE',
    menuStoryKicker: 'OFFLINE CAMPAIGN · TEAM MANAGEMENT',
    menuStoryActive: 'ACTIVE',
    menuStoryTitle: 'Story Mode',
    menuStoryDesc:
      'Relive a driver’s worst day and fight your way back to the top. What happens next is up to you...',
    menuStoryLoad: 'LOAD SAVED STORY',
    menuStoryReset: 'DELETE & RESTART',
    menuStoryStart: 'START STORY MODE',
    menuOnlineLockedBadge: 'LOCKED FOR REWORK · ADMIN ONLY',
    menuOnlineKickerLocked: 'MODE UNDER REWORK · COMING SOON',
    menuOnlineKickerOpen: 'MON–FRI LEAGUES · 24/7 COMMUNITY · RANKED',
    menuOnlineClosed: 'ACCESS CLOSED',
    menuOnlineLevel: 'ONLINE LVL',
    menuOnlineTitle: 'Online Mode',
    menuOnlineDescLocked:
      'We are redesigning and cleaning up Online multiplayer for a much more polished experience. Currently available to admins only.',
    menuOnlineDescOpen:
      'Compete in daily scheduled leagues, endless community races, live paddock chat, practice, qualifying, and podiums.',
    menuOnlineBtnLocked: 'ONLINE MODE LOCKED',
    menuOnlineBtnOpen: 'ENTER ONLINE MODE',
    menuDonations: 'Donations',
    menuDonationsTitle: 'Voluntary support to keep uRacerManager alive',
    // Online car / league intel
    onlineCarIntelLabel: 'Intelligence Points',
    onlineCarIntelLeagueHint:
      'Active league only: points and upgrades reset when the season ends or you leave the league.',
    onlineCarNoLeagueBanner:
      'Join a league to earn and spend Intelligence Points. Leaving or finishing a season resets them to keep competition fair.',
    // Category select
    catKicker: 'Discipline selection · Story Mode',
    catTitle: 'Choose your category',
    catDesc:
      'Relive the worst day of your racing career and fight back to earn your status as a team manager.',
    // PWA & Mobile
    pwaInstallShort: 'APP',
    pwaInstallBtn: 'Install App',
    pwaInstalledLabel: 'App installed on this device',
    pwaPanelTitle: 'MOBILE APP / PWA',
    pwaPanelHint: 'Add uRacer to your home screen for fullscreen landscape play.',
    pwaPanelManualHint: 'Play directly in your browser or add it from your browser menu (“Add to Home Screen”).',
    pwaIosTitle: 'Install on iPhone / iPad',
    pwaIosStep1: 'Tap the Share button in Safari.',
    pwaIosStep2: 'Scroll down and tap “Add to Home Screen”.',
    pwaIosStep3: 'Launch from the icon for fullscreen landscape play.',
    pwaIosClose: 'Got it',
    pwaOfflineNotice: 'Offline · Story Mode remains available using local data.',
    rotateTitle: 'Rotate your phone to landscape',
    rotateDesc: 'The 3D track and pit wall are designed for horizontal play.',
    rotateDismiss: 'Continue anyway',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.es;

export function useTranslation() {
  const { settings } = useGame();
  const lang: AppLanguage = settings.language === 'en' ? 'en' : 'es';
  const t = (key: TranslationKey): string => TRANSLATIONS[lang][key] ?? TRANSLATIONS.es[key];
  return { lang, t };
}
