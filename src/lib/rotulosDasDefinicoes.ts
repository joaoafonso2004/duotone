/**
 * Os NOMES das opções das Definições, iguais no PC e no iPhone (5/10,
 * auditoria de consistência P1). A mesma opção chamava-se "Message banners"
 * num lado e "Message notifications" no outro, "Show song length in lists" e
 * "Song length in lists"... As frases do que cada opção está a fazer agora já
 * eram partilhadas (`lib/efeitoDasDefinicoes.ts`); os nomes não.
 *
 * O "Send/Save playback report" fica diferente de propósito: no iPhone vai
 * pela folha de partilha, no PC é um ficheiro. Sem imports.
 */
export const ROTULOS = {
  smartShuffle: 'Smart shuffle',
  crossfade: 'Crossfade',
  automix: 'AutoMix',
  refraoNaBarra: 'Chorus on the progress bar',
  velocidade: 'Playback speed',
  /** Manter o tom ao mudar a velocidade (20/12, `state/tomDaVelocidade.ts`): desligada de origem. */
  manterTom: 'Keep original pitch',
  temporizador: 'Sleep timer',
  autoplay: 'Autoplay similar music',
  /** As versões explícitas (1/12, `lib/explicitas.ts`): ligada de origem. */
  explicitas: 'Allow explicit content',
  /** As intros e os finais que não são música (7/12, `state/partesSemMusica.ts`): ligada de origem. */
  semMusica: 'Skip non-music parts',
  equalizador: 'Equaliser',
  /** O "Auto pre-amp" (2/12, `lib/equalizer.ts`): desligado de origem, de cada aparelho. */
  preAmp: 'Auto pre-amp',
  acento: 'Accent',
  /** A língua da interface (15/11, src/i18n): English por omissão, ou Français. */
  idioma: 'Language',
  duracao: 'Song length in lists',
  recuo: '15-second skip',
  /** Só no PC (19/12): a secção dos atalhos do teclado, procurável ("shortcut", "keys"). */
  atalhos: 'Keyboard shortcuts',
  mensagens: 'Message notifications',
  /** O ecrã ambiente do PC (25/11): o modo limpo sozinho, em ecrã inteiro. */
  ecraAmbiente: 'Ambient full screen',
  /** O outro aparelho a tocar (15/11): cada um nomeia o outro. */
  outroAparelhoNoIphone: 'Show what your PC is playing',
  outroAparelhoNoPc: 'Show what your iPhone is playing',
  /** As Liked Songs no iPhone (15/11), todas e as que vierem. */
  descarregarGostadas: 'Download Liked Songs',
  recomendacoes: 'Recommendations',
  identificar: 'Identify library',
  libraryCheck: 'Library check',
  atualizarImportadas: 'Update imported playlists',
  /** A conta do Spotify (11/11): ligar, importar, desligar. */
  contaDoSpotify: 'Spotify account',
  email: 'Email',
  reporPassword: 'Reset password',
  sair: 'Sign out',
  apagarConta: 'Delete account',
  versao: 'Version',
  /** A página de privacidade e termos (11/11), no About das duas e ao entrar. */
  privacidade: 'Privacy & terms',
  /** O relato com uma descrição (15/11), que chega ao João (supabase/relatar-problema.sql). */
  relatarProblema: 'Report a problem',
  /** Uma cópia da biblioteca em JSON e CSV (16/11, lib/exportarBiblioteca.ts). */
  exportarBiblioteca: 'Export library',
  /** As doações (11/11): o Ko-fi do João, para pagar o servidor. */
  apoiar: 'Support Duotone',
} as const;

/** A página de doações (11/11): o que entra paga o plano do Supabase. */
export const ENDERECO_DO_APOIO = 'https://ko-fi.com/zjoaoafonso';
/** A página do Duotone no portfólio, com a estrela no topo (22/12, `JanelaDoApoio`). */
export const ENDERECO_DO_PROJETO = 'https://joaoafonso.vercel.app/work/duotone/';

/**
 * Onde vive a página de privacidade e termos (11/11): no portfólio, de onde
 * também vêm os downloads (`public/duotone/privacy.html` no repositório dele).
 */
export const ENDERECO_DA_PRIVACIDADE = 'https://joaoafonso.vercel.app/duotone/privacy';
