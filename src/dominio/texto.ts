/** Normaliza texto para comparar nomes: sem acento, minúsculo, espaços simples. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Remove espaços sobrando nas pontas e entre palavras (mantém maiúsculas e acentos). */
export function limparEspacos(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim()
}
