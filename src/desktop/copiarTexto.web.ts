/** Copiar para a área de transferência; sem autorização para ela (a janela sem foco), pelo caminho antigo. */
export async function copiarTexto(texto: string): Promise<void> {
  try { await navigator.clipboard.writeText(texto); return; } catch { /* abaixo */ }
  const area = document.createElement('textarea');
  area.value = texto;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  if (!ok) throw new Error('copy');
}
