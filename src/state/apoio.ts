import { useEffect, useRef, useState } from 'react';
import { ESPERA_DO_APOIO_MS, podePedirApoio } from '../lib/apoio';
import { getApoioVisto, setApoioVisto } from '../lib/prefs';
import { guardarJaNaConta, prefsDaConta } from '../lib/prefsSync';
import { useAbertura } from './abertura';
import { useAuth } from './auth';
import { useConnectivity } from './connectivity';
import { useSaved } from './saved';

/**
 * Quando aparece a janela "Enjoying Duotone?" (22/12, `lib/apoio.ts`). O iPhone e o PC partilham
 * isto e cada um desenha a sua. `livre` diz se há alguma coisa por cima da Home nesse instante
 * (o leitor, um menu, outra janela): se houver, espera-se outra vez.
 */
export function useJanelaDoApoio(naHome: boolean, livre: () => boolean): { aberta: boolean; fechar: () => void } {
  const userId = useAuth((s) => s.session?.user.id ?? null);
  const bibliotecaLida = useSaved((s) => s.loaded);
  const guardadas = useSaved((s) => s.keys.size);
  const aberturaAFrente = useAbertura((s) => s.aFrente);
  const semRede = useConnectivity((s) => s.offline);
  const [visto, setVisto] = useState<boolean | null>(null);
  const [aberta, setAberta] = useState(false);
  const livreAgora = useRef(livre);
  livreAgora.current = livre;

  // As guardadas ao abrir, e não as de agora: chegar às dez a meio não a faz saltar.
  const aoAbrir = useRef<{ conta: string; n: number } | null>(null);
  if (userId && bibliotecaLida && aoAbrir.current?.conta !== userId) aoAbrir.current = { conta: userId, n: guardadas };

  // Como nas boas-vindas: espera-se pela conta, que traz o "visto" do outro aparelho.
  useEffect(() => {
    setVisto(null);
    setAberta(false);
    if (!userId) return;
    let vivo = true;
    void prefsDaConta(userId).then((lida) => (lida ? getApoioVisto() : null)).then((v) => { if (vivo) setVisto(v); });
    return () => { vivo = false; };
  }, [userId]);

  const pode = podePedirApoio({
    visto, aberturaAFrente, semRede, naHome,
    guardadasAoAbrir: userId && aoAbrir.current?.conta === userId ? aoAbrir.current.n : null,
  });
  useEffect(() => {
    if (!pode || aberta) return;
    let vivo = true;
    let t: ReturnType<typeof setTimeout>;
    const esperar = () => { t = setTimeout(() => void tentar(), ESPERA_DO_APOIO_MS); };
    const tentar = async () => {
      if (!livreAgora.current()) { esperar(); return; }
      // Lê-se outra vez: entretanto pode ter chegado o "visto" do outro aparelho.
      const ja = await getApoioVisto();
      if (!vivo) return;
      if (ja) { setVisto(true); return; }
      // Conta como vista ao aparecer: fechar a app com ela aberta não a traz outra vez.
      void guardarJaNaConta(setApoioVisto());
      setAberta(true);
    };
    esperar();
    return () => { vivo = false; clearTimeout(t); };
  }, [pode, aberta]);

  return { aberta, fechar: () => { setAberta(false); setVisto(true); } };
}
