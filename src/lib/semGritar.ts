/**
 * O nome de uma playlist todo em maiúsculas, com maiúscula só na primeira letra (22/12, a Home:
 * "CUIDADO COM O CÃO" gritava ao lado dos outros e partia em duas linhas). Só com duas palavras
 * ou mais e uma delas comprida: uma sigla ("R&B", "GYM") fica como se escreveu.
 */
export function semGritar(nome: string): string {
  const palavras = nome.trim().split(/\s+/);
  if (palavras.length < 2 || nome !== nome.toUpperCase() || nome === nome.toLowerCase()) return nome;
  if (!palavras.some((p) => (p.match(/\p{L}/gu) ?? []).length >= 4)) return nome;
  const baixo = nome.toLowerCase();
  return baixo.replace(/\p{L}/u, (l) => l.toUpperCase());
}
