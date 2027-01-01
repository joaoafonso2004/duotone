import { displayArtist, tituloDaFaixa } from './artistName';
import { capaParaLista, urlsDaCapaQuadrada } from './capaDoEcraBloqueado';
import { ENQUADRAMENTO_DE_VIDEO, imagemPequenaDoVideo, videoDaImagem, type Enquadramento } from './fotoDoArtista';
import type { Metal } from './metal';
import {
  chaveDoMes, duracaoEmTexto, fraseDeComparar, fraseDoCalendario, horaEmTexto, tempoGrande, tipoDeOuvinte,
  type MusicaDeUmMomento, type ResumoDoMes,
} from './resumoDoMes';

/**
 * O que se manda à página do resumo do mês (`src/wrapped/mes.html`), já escrito e
 * traduzido: ela só desenha. Lógica pura (`scripts/test-resumo-do-mes.ts`).
 *
 * `t` é o `traduzir` da app: a página é uma WebView no iPhone e um iframe no PC, onde
 * o tradutor da interface não chega. Os títulos e os artistas não passam por ele.
 */
export type FotoParaAPagina = { url: string } & Partial<Enquadramento>;
export type OpcoesDaPagina = {
  modo: 'telefone' | 'pc';
  metal: Metal;
  lingua: string;
  reduzido: boolean;
  margens: { topo: number };
  t: (texto: string) => string;
  /** A foto de um artista que a app já sabe: a escolhida (com o enquadramento) ou a oficial. */
  foto: (nome: string) => FotoParaAPagina | null;
};

const SEMANA = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** A cara costuma estar no terço de cima: é o que fica quando a foto não cabe inteira. */
const DE_ORIGEM: Enquadramento = { x: 0.5, y: 0.2, z: 1 };

const limpa = (m: { titulo: string; artista: string | null; source: string }) => {
  const f = { source: m.source, title: m.titulo, artist: m.artista };
  return { titulo: tituloDaFaixa(f), artista: displayArtist(f) };
};
const so = (l: (string | null)[]): string[] => l.filter((u): u is string => !!u);

export function dadosDaPagina(r: ResumoDoMes, o: OpcoesDaPagina) {
  const { t } = o;
  const tempo = tempoGrande(r.minutos);
  const n = (v: number) => (o.lingua === 'en' ? v.toLocaleString('en') : v.toLocaleString('en').replace(/,/g, '\u00a0'));
  const nome = t(r.nome);
  const capaDe = (m: MusicaDeUmMomento) => ({ k: `${m.source}:${m.sourceId}`, capas: so([capaParaLista(m.capa)]) });
  const hora = r.hora ?? 0;
  return {
    modo: o.modo, metal: o.metal, lingua: o.lingua, reduzido: o.reduzido, margens: o.margens,
    // As três primeiras letras do mês, em relevo por baixo da seda, e o ano em dois algarismos.
    letras: nome.slice(0, 3).toUpperCase(),
    ano: String(r.mes.ano % 100).padStart(2, '0'),
    abre: t(fraseDoCalendario(r)),
    tempo: { valor: n(Number(tempo.valor)), unidade: t(`${tempo.unidade} of music`), comparar: t(fraseDeComparar(r)) },
    semana: SEMANA.map((d) => t(d)[0]!.toUpperCase()),
    primeiroDia: r.primeiroDia,
    dias: r.porDia.map((min, i) => {
      const m = min > 0 ? r.musicaDoDia[i] : null;
      return {
        min: m ? min : 0,
        rotulo: `${t(SEMANA[(i + r.primeiroDia) % 7]!)} ${i + 1}`,
        tempo: m ? duracaoEmTexto(min) : t('No music'),
        ...(m ? { ...limpa(m), ...capaDe(m) } : { titulo: '', artista: '', k: '', capas: [] }),
      };
    }),
    artistas: r.artistas.map((a) => {
      const f = o.foto(a.nome);
      const video = videoDaImagem(f?.url);
      const origem = video ? ENQUADRAMENTO_DE_VIDEO : DE_ORIGEM;
      return {
        nome: a.nome,
        escutas: t(`${n(a.escutas)} ${a.escutas === 1 ? 'play' : 'plays'}`),
        parte: t(`${a.parte}% of your month`),
        fotos: f ? so([f.url, video && imagemPequenaDoVideo(video)]) : [],
        foco: { x: f?.x ?? origem.x, y: f?.y ?? origem.y, z: f?.z ?? origem.z },
      };
    }),
    musicas: r.musicas.map((m) => {
      const plays = `${n(m.escutas)} ${m.escutas === 1 ? 'play' : 'plays'}`;
      return {
        ...limpa(m), k: `${m.source}:${m.sourceId}`, capas: urlsDaCapaQuadrada(m.capa),
        linha: t(m.minutos > 0 ? `${plays} · about ${duracaoEmTexto(m.minutos)}` : plays),
      };
    }),
    hora,
    ouvinte: t(tipoDeOuvinte(hora)),
    horas: r.porHora.map((quantas, h) => {
      const m = quantas > 0 ? r.musicaDaHora[h] : null;
      return {
        n: quantas,
        rotulo: o.lingua === 'en' ? horaEmTexto(h) : `${h}\u00a0h`,
        linha: m ? t(`${n(quantas)} ${quantas === 1 ? 'song' : 'songs'}, mostly`) : t('No music at this hour'),
        titulo: m ? limpa(m).titulo : '',
      };
    }),
    fim: { mes: nome, numeros: [[n(Number(tempo.valor)), t(tempo.unidade)], [n(r.escutas), t('songs')]] },
    ficheiro: `${chaveDoMes(r.mes)}-on-duotone.jpg`,
    textos: {
      artistas: t('Top artists'), musicas: t('Top songs'), partilhar: t('Share'), feito: t('Done'), tocar: t(`Play your top ${r.musicas.length}`),
      fechar: t('Close'), anterior: t('Previous'), seguinte: t('Next page'),
    },
  };
}
export type DadosDaPaginaDoMes = ReturnType<typeof dadosDaPagina>;
