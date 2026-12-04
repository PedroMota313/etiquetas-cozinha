/**
 * Converte os pixels RGBA para preto ou branco puros (1 bit), como a impressora térmica imprime.
 * A biblioteca da B1 imprime qualquer pixel que não seja branco puro, então isto é obrigatório:
 * sem limiarizar, as bordas suavizadas do texto sairiam como borrões pretos.
 *
 * @param limiar luminância abaixo da qual o pixel vira preto (0–255; 140 é o padrão do niim.blue)
 * @param linhasEmBrancoNoRodape linhas finais forçadas em branco (a B1 não imprime a última linha)
 */
export function binarizarPixels(
  pixels: Uint8ClampedArray,
  largura: number,
  altura: number,
  limiar = 140,
  linhasEmBrancoNoRodape = 0,
): void {
  const inicioRodape = Math.max(0, altura - linhasEmBrancoNoRodape) * largura * 4
  for (let i = 0; i < pixels.length; i += 4) {
    let v = 255
    if (i < inicioRodape) {
      // Pixel transparente conta como branco (compõe sobre fundo branco).
      const a = pixels[i + 3] / 255
      const r = pixels[i] * a + 255 * (1 - a)
      const g = pixels[i + 1] * a + 255 * (1 - a)
      const b = pixels[i + 2] * a + 255 * (1 - a)
      v = 0.299 * r + 0.587 * g + 0.114 * b < limiar ? 0 : 255
    }
    pixels[i] = v
    pixels[i + 1] = v
    pixels[i + 2] = v
    pixels[i + 3] = 255
  }
}
