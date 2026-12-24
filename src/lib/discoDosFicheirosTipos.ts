/** O que o `discoDosFicheiros` das duas plataformas troca com o estado (24/12, "Your files"). */
export type Escolhido = { nome: string; tamanho: number; ler: () => Promise<Uint8Array>; largar?: () => void };
export type SessaoDosFicheiros = { token: string; versao: string; aparelho: string };
/** O estado HTTP (0: sem rede), o código do erro e os segundos que o servidor pede para esperar. */
export type RespostaDoServidor = { estado: number; erro: string | null; espera: number | null };
