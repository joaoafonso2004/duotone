import { useFlip } from './useFlip.web';
import { ICONES } from '../lib/icones';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { sessoesDeAmigos } from '../api/ouvirJuntos';
import type { Friendship } from '../api/social';
import { FriendAvatar } from '../components/FriendAvatar';
import { DiscoDePlay } from '../components/PlayDeMetal';
import { displayArtist, tituloDaFaixa } from '../lib/artistName';
import { amigosNaLateral, ligarOsAmigos, musicaDoAmigo } from '../lib/amigosNaLateral';
import { useAuth } from '../state/auth';
import { posicaoDoAmigo } from '../lib/posicaoDoAmigo';
import { ouvirComAmigo } from '../state/ouvirComAmigo';
import { agoraNoServidor, useSocial } from '../state/social';
import type { Route } from './rotas';
import { COR, ESP, FONT, TIPO } from './tokens.web';
import { TextoQueRola } from './TextoQueRola.web';
import { comDica, marcar } from './ui.web';
import { ConfirmarRemoverAmigo, MenuDoAmigo } from './MenuDoAmigo.web';
import { refDoAlvo } from './Arrastar.web';
import { alvoDoAmigo } from './alvosDeLargar.web';
import { SeparadorDosAmigos } from './SeparadorDosAmigos.web';
import { useSaida } from './useSaida.web';

/**
 * Os amigos que estão na app, por baixo da tua conta (26/9, pedido do João:
 * "no espaço livre abaixo do meu perfil"). Quem está a ouvir mostra a música e
 * o progresso; quem está só na app diz "Online". Com o rato numa linha aparece
 * o ▶ para ouvires com ele (state/ouvirComAmigo.ts); clicar na linha abre a
 * conversa. Sem ninguém online não aparece nada -- nem o título.
 *
 * O ▶ mostra-se pelo CSS (`amigo`/`amigo-ouvir`, no casca.web.tsx) e não pelo
 * `hovered` do RNW: é clicável dentro de uma linha clicável, e o hover do pai
 * cai quando o rato entra no filho (ver "O movimento do PC" no CLAUDE.md).
 *
 * **Tem um teto** (20/11, o João: "quando tenho muitos amigos online o pinned quase que
 * desaparece"): a caixa cresce até `--dt-amigos` da zona que divide com os atalhos (45 % de origem)
 * e daí em diante as linhas rolam por baixo do título, que fica. A pega no fundo dela
 * (`SeparadorDosAmigos.web.tsx`) muda essa divisão, como as das barras mudam as larguras.
 *
 * **A caixa chega e vai sem saltar** (8/12, o João: "só dá snap"): o primeiro amigo
 * online fazia-a nascer de uma vez e os atalhos fixados saltavam para baixo, e o último
 * a sair fazia-a sumir. Agora a altura abre e fecha (`amigos-caixa` no casca.web.tsx) e,
 * a sair, mostra os últimos que lá estavam até fechar (`useSaida`). Dentro dela, as
 * linhas já entravam e trocavam a deslizar (`useFlip`).
 */
/** O metal do fio e dos anéis de quem ouve junto (o da maquete, 10/12). */
const METAL_DO_FIO = '#C4C7CE';
/** O intervalo entre as linhas: o fio atravessa-o. */
const GAP_DAS_LINHAS = 2;

/**
 * O anel de quem ouve junto (10/12): por fora da cara, com 2 px de ar
 * transparente (um contorno e não uma sombra, para o ar ficar certo no hover).
 */
export function AnelDeLigado({ lado }: { lado: number }) {
  return <View pointerEvents="none" style={{ position: 'absolute', left: -3.5, top: -3.5, width: lado + 7, height: lado + 7,
    borderRadius: (lado + 7) / 2, borderWidth: 1.5, borderColor: METAL_DO_FIO }} />;
}

export function AmigosNaLateral({ navigate, notify, compacta = false }: { navigate: (r: Route) => void; notify: (texto: string) => void;
  /** Na régua de ícones da lateral (31/10): só as caras, com o nome e a música numa legenda. */
  compacta?: boolean }) {
  const amigos = useSocial((s) => s.friends);
  // O botão direito num amigo abre o menu dele onde está o rato (2/10).
  const [menu, setMenu] = useState<{ amigoId: string; rato: { x: number; y: number } } | null>(null);
  const [aRemover, setARemover] = useState<Friendship | null>(null);
  const fecharMenu = useCallback(() => setMenu(null), []);
  const atuais = useMemo(() => amigosNaLateral(amigos), [amigos]);
  const temAlguem = atuais.visiveis.length > 0;
  const { montado, aSair } = useSaida(temAlguem, SAIR_MS);
  const ultimos = useRef(atuais);
  if (temAlguem) ultimos.current = atuais;
  const { visiveis, resto, online } = temAlguem ? atuais : ultimos.current;
  // Os amigos entram, saem e trocam de lugar a deslizar, e não aos saltos (22/11, useFlip).
  const lista = useFlip<any>();
  const aOuvir = visiveis.filter((a) => musicaDoAmigo(a)).length;
  // Quem ouve junto fica ligado (10/12, a A · Fio com a H2 da docs/amigos-juntos-maquete.html).
  const euId = useAuth((s) => s.session?.user.id ?? null);
  const linhas = useMemo(() => ligarOsAmigos(visiveis, euId), [visiveis, euId]);

  // As sessões abertas, para "ouvir com" entrar no jam dele em vez de só tocar
  // a mesma música. Pergunta-se quando muda quem está a ouvir, não de contínuo.
  const [sessoes, setSessoes] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!aOuvir) { setSessoes(new Map()); return; }
    let vivo = true;
    void sessoesDeAmigos().then((m) => { if (vivo) setSessoes(m); }).catch(() => {});
    return () => { vivo = false; };
  }, [aOuvir]);

  // As barras andam de segundo a segundo, e só enquanto alguém está a ouvir.
  const [, setTique] = useState(0);
  useEffect(() => {
    if (!aOuvir) return;
    const id = setInterval(() => setTique((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [aOuvir]);

  // O menu segue o amigo pela lista atual (a música dele pode mudar com ele aberto).
  const amigoDoMenu = menu ? amigos.find((a) => a.friendId === menu.amigoId) ?? null : null;
  const menus = (
    <>
      {menu && amigoDoMenu ? (
        <MenuDoAmigo key={`${menu.amigoId}:${menu.rato.x}:${menu.rato.y}`} amigo={amigoDoMenu} sessaoDele={sessoes.get(amigoDoMenu.friendId) ?? null}
          rato={menu.rato} aoFechar={fecharMenu} aoPedirRemover={setARemover} notify={notify} />
      ) : null}
      <ConfirmarRemoverAmigo amigo={aRemover} aoFechar={() => setARemover(null)} notify={notify} />
    </>
  );

  if (!montado || !visiveis.length) return menus;
  const caixa = marcar('amigos-caixa', aSair ? 'a-sair' : '');
  const agora = agoraNoServidor();

  // A régua (31/10): uma cara por amigo, com o ponto verde; o nome e a música ficam na legenda.
  if (compacta) {
    return (
      <View ref={lista} {...caixa} style={[CAIXA, { paddingTop: ESP.md, paddingBottom: ESP.sm }]}>
        {/* Sem o indicador: na régua de 72 px empurrava as caras para fora do eixo dos ícones. */}
        <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', gap: 6 }}>
          {linhas.map(({ amigo: a, papel }) => {
            const faixa = musicaDoAmigo(a);
            const nome = a.name || a.username;
            return (
              <Pressable key={a.friendId}
                {...({ dataSet: { ...comDica(faixa ? `${nome} · ${tituloDaFaixa(faixa)}` : `${nome} · Online`, undefined, 'amigo').dataSet, chave: a.friendId } } as any)}
                accessibilityLabel={faixa ? `${nome}, listening to ${tituloDaFaixa(faixa)}. Open chat` : `${nome}, online. Open chat`}
                onPress={() => navigate({ name: 'social', friendId: a.friendId })}
                onContextMenu={((e: any) => { e.preventDefault(); setMenu({ amigoId: a.friendId, rato: { x: e.clientX, y: e.clientY } }); }) as any}
                ref={refDoAlvo(`lateral-amigo:${a.friendId}`, alvoDoAmigo({ id: a.friendId, nome })) as any}
                style={{ width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 32, height: 32 }}>
                  {papel ? <AnelDeLigado lado={32} /> : null}
                  <FriendAvatar avatarUrl={a.avatarUrl} name={nome} size={32} />
                  <View style={{ position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: 5, backgroundColor: COR.ok, borderWidth: 2, borderColor: COR.painel }} />
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        {menus}
        <SeparadorDosAmigos />
      </View>
    );
  }

  return (
    <View ref={lista} {...caixa} style={[CAIXA, { paddingHorizontal: ESP.md, paddingTop: ESP.md, paddingBottom: ESP.sm }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: ESP.sm, paddingBottom: ESP.sm }}>
        <Text style={{ ...TIPO.micro, color: COR.textoFraco }}>FRIENDS</Text>
        <Text style={{ ...TIPO.micro, color: COR.textoFraco }}>{online} ONLINE</Text>
      </View>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: GAP_DAS_LINHAS }}>
        {linhas.map(({ amigo: a, papel, anfitriao, ultimo }) => {
          // Com a app à frente ou a tocar no bolso (8/11): quem ouve com o ecrã
          // bloqueado também aparece, com a música e o ponto verde.
          const faixa = musicaDoAmigo(a);
          const nome = a.name || a.username;
          // Quem ouve com outro diz com quem, sem repetir a música nem a barra (10/12).
          const ligado = papel === 'ligado' || papel === 'comigo';
          const onde = ligado ? null : posicaoDoAmigo(faixa, agora);
          // O ▶ de um ligado junta-se ao anfitrião; quem ouve contigo não tem (seguias quem te segue).
          const alvo = anfitriao ?? a;
          const nomeDoAlvo = alvo.name || alvo.username;
          return (
            <Pressable
              key={a.friendId}
              {...({ dataSet: { dt: 'amigo', chave: a.friendId } } as any)}
              // Sem papel de botão: o ▶ lá dentro é que o é, e um <button> dentro
              // de outro é HTML inválido (o browser apanhou-o no ensaio de 26/9).
              accessibilityLabel={faixa ? `${nome}, listening to ${tituloDaFaixa(faixa)}. Open chat` : `${nome}, online. Open chat`}
              onPress={() => navigate({ name: 'social', friendId: a.friendId })}
              onContextMenu={((e: any) => { e.preventDefault(); setMenu({ amigoId: a.friendId, rato: { x: e.clientX, y: e.clientY } }); }) as any}
              // Largar uma música num amigo manda-lha (24/10).
              ref={refDoAlvo(`lateral-amigo:${a.friendId}`, alvoDoAmigo({ id: a.friendId, nome })) as any}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: ESP.sm, borderRadius: 8 }}
            >
              {/* O fio de metal (a A): do centro da cara do anfitrião ao do último ligado,
                  por baixo das caras e pelo intervalo de 2 px entre as linhas. */}
              {papel === 'anfitriao' || papel === 'ligado' ? (
                /* A cara está ao centro da linha (alignItems), por isso o meio é 50 %. */
                <View pointerEvents="none" style={{ position: 'absolute', left: ESP.sm + 15, width: 2, backgroundColor: METAL_DO_FIO,
                  top: papel === 'anfitriao' ? '50%' : -GAP_DAS_LINHAS,
                  bottom: papel === 'ligado' && ultimo ? '50%' : -GAP_DAS_LINHAS }} />
              ) : null}
              <View style={{ width: 32, height: 32 }}>
                {papel ? <AnelDeLigado lado={32} /> : null}
                <FriendAvatar avatarUrl={a.avatarUrl} name={nome} size={32} />
                <View style={{ position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: 5, backgroundColor: COR.ok, borderWidth: 2, borderColor: COR.painel }} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontFamily: FONT.body, fontSize: 13, fontWeight: '600', color: COR.texto }}>{nome}</Text>
                {/* Com o rato em cima, o nome que não cabe anda para se ler todo (2/10). */}
                {ligado ? (
                  <Text numberOfLines={1} style={{ ...TIPO.legenda, marginTop: 1, color: COR.textoMedio }}>
                    {papel === 'comigo' ? 'Listening with you' : `Listening with ${nomeDoAlvo}`}
                  </Text>
                ) : faixa ? (
                  <TextoQueRola
                    texto={`${tituloDaFaixa(faixa)} · ${displayArtist(faixa)}`}
                    style={{ ...TIPO.legenda, marginTop: 1, color: COR.textoMedio }}
                  />
                ) : (
                  <Text numberOfLines={1} style={{ ...TIPO.legenda, marginTop: 1, color: COR.textoFraco }}>Online</Text>
                )}
                {/* Só o fio (27/9: o João experimentou com os tempos e preferiu
                    sem eles). Anda por `scaleX` e não por `width` (28/9), e aos
                    passos de um segundo, SEM transição (22/11): com uma de 1 s
                    nunca parava, e a GPU desenhava a janela a cada fotograma
                    (~5 % do PC na 7.0.0). Com a transição e `width`, a
                    largura refazia o layout a cada fotograma -- ~450 vezes por
                    segundo com 8 amigos, medido; a escala fica no compositor. */}
                {onde ? (
                  <View style={{ height: 2, borderRadius: 1, backgroundColor: 'rgba(233,234,238,0.14)', marginTop: 5, overflow: 'hidden' }}>
                    <View style={{ height: 2, width: '100%', transform: [{ scaleX: Math.round(onde.fracao * 1000) / 1000 }], transformOrigin: 'left', backgroundColor: COR.texto } as any} />
                  </View>
                ) : null}
              </View>
              {faixa && papel !== 'comigo' ? (
                <Pressable
                  {...marcar('amigo-ouvir')}
                  accessibilityRole="button"
                  accessibilityLabel={sessoes.has(alvo.friendId) ? `Join ${nomeDoAlvo}'s session` : `Listen along with ${nomeDoAlvo}`}
                  onPress={(e: any) => { e?.stopPropagation?.(); void ouvirComAmigo(alvo, sessoes.get(alvo.friendId)); }}
                  style={{ width: 26, height: 26, borderRadius: 13 }}
                >
                  {/* O disco de metal (10/12, o João: "tenho o botão metálico ativado"): no PC o
                      play é sempre o de metal, com o triângulo da barra do leitor, que fica ao
                      centro à vista sem margens (a de 8/12 deixava-o 1,5 px à direita). */}
                  <DiscoDePlay lado={26} icone={sessoes.has(alvo.friendId) ? ICONES.jam : undefined} />
                </Pressable>
              ) : null}
            </Pressable>
          );
        })}
        {resto > 0 ? (
          <Pressable {...marcar('amigo')} onPress={() => navigate({ name: 'social' })}
            style={{ paddingVertical: 6, paddingHorizontal: ESP.sm, borderRadius: 8 }}>
            <Text style={{ fontFamily: FONT.body, fontSize: 12, color: COR.textoFraco }}>{`+${resto} more online`}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {menus}
      <SeparadorDosAmigos />
    </View>
  );
}

/**
 * A caixa dos amigos: até `--dt-amigos` da zona (uma percentagem da altura dela) e, se a janela
 * apertar, encolhe antes dos atalhos. O título fica; as linhas rolam.
 */
const CAIXA = { maxHeight: 'var(--dt-amigos, 45%)', flexShrink: 1 } as any;
/** O fecho da caixa, o mesmo do `dt-amigos-fecha` no casca.web.tsx. */
const SAIR_MS = 220;
