# Verificar a 8.9.0 (iPhone e Windows)

**É obrigatória nas duas** (o João, 19/12). Windows: `Minimum version: 8.9.0`, obriga já. iPhone: `Minimum version: 8.9.0 in 5 hours`, obriga 5 h depois de a release sair. Sem Rust nem Swift novos. Antes de lançar: a suite inteira numa cópia dos ficheiros com CRLF. Nenhum "Report a problem" novo desde os dois de 17/12 (já corrigidos na 8.7.0).

**SQL por correr:** `supabase/artista-do-catalogo.sql` (vem da 8.8.0; a app aguenta-se sem ele).

## iPhone: a contagem até obrigar (`29f5f1f3`)

Quem está na 8.8.0 corre o código antigo, que não lê o prazo. Durante as 5 h vê o aviso normal de versão nova, com "Not now", e nas notas a frase "Required update: …" e a linha "Minimum version: 8.9.0 in 5 hours". A contagem ao vivo só aparece a partir das versões que saírem depois desta.

1. **No GitHub Actions**, o run da `ios-v8.9.0` tem um segundo job, `obrigar-no-prazo`, que fica à espera cerca de 5 h. No fim, a release passa a ter `Minimum version: 8.9.0` (sem o "in 5 hours") e o log diz "a versão mínima obriga a partir de agora" e "Portfólio avisado". O `versions.json` do portfólio fica com a linha nova.
2. **Depois disso**, um iPhone na 8.8.0 que abra a app (ou volte à frente, no máximo de 6 em 6 h) vê o "Update required", que não se fecha.
3. **O aviso no Discord** da release diz "Required in 5 hours".

## Windows

1. **A Seda da Home** (`a3d5456e`): mais lisa e sem serrilhado (também onde a fita passa por cima de si própria), a 60 fps. O rato já não a torce, e a luz anda sozinha. As bordas vão na cor da capa, sem o arco-íris (a B · Só a viva de `docs/seda-bordas-maquete.html`). Com a janela sem foco, a 30 fps. Sair da Home deixa-a parada no último fotograma. Ver o peso no Gestor de Tarefas (GPU) com música: deve ficar como o da 8.8.0.
2. **A capa do Discover** (`47c92f43`): com a "3D cover" ligada, inclina-se no máximo 7° para o lado do rato e chega lá devagar, sem saltar. Sem a "3D cover", parada e plana.
3. **O Discord** (`0b6da1e9`): depois de pausar, o "A ouvir" sai ao fim de um minuto. Ao abrir a app com a última música reposta, sem tocar, não aparece nada. Voltar a tocar põe-no de volta.
4. **Obrigatória**: um PC na 8.8.0 vê o "Update required" com o "Update now".
