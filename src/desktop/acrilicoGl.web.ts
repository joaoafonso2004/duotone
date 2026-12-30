import { malhaDaSeda, malhaDoBloco } from '../lib/acrilico';
import { PROGRAMAS_DO_ACRILICO } from '../lib/shaderDoAcrilico';

/** O relevo da seda faz-se uma vez por imagem, numa textura deste lado. */
const LADO_DO_RELEVO = 384;
const TEX = { capa: 0, nova: 1, letras: 2, relevo: 3 } as const;
type Nome = keyof typeof PROGRAMAS_DO_ACRILICO;
const NOMES: readonly Nome[] = ['relevo', 'seda', 'bloco'];

/**
 * O desenho da capa em acrílico no PC (30/12, `lib/shaderDoAcrilico.ts`), em WebGL 2. Não tem relógio: só
 * desenha quando lho pedem (`CapaAcrilico.web.tsx`). A frente é uma passagem; a seda e o relevo dela só
 * se fazem com o verso à vista.
 */
export class AcrilicoGl {
  private readonly gl: WebGL2RenderingContext;
  private readonly programas = {} as Record<Nome, WebGLProgram>;
  private readonly paralelo: { COMPLETION_STATUS_KHR: number } | null;
  private valores = {} as Record<Nome, WebGLUniformLocation | null>;
  private malhas: Record<'seda' | 'bloco', { va: WebGLVertexArrayObject; n: number }> | null = null;
  private readonly texturas: WebGLTexture[] = [];
  private quadro: WebGLFramebuffer | null = null;
  private vazia: WebGLVertexArrayObject | null = null;
  /** O lado, em píxeis, das imagens que tem: 0 é nenhuma. */
  readonly lados = { capa: 0, nova: 0 };

  /** `null` sem WebGL 2 (ou sem poder escrever numa textura de 16 bits). */
  static criar(tela: HTMLCanvasElement): AcrilicoGl | null {
    const gl = tela.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
    return new AcrilicoGl(gl);
  }
  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.paralelo = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    for (const nome of NOMES) {
      const p = gl.createProgram()!;
      for (const [tipo, fonte] of [[gl.VERTEX_SHADER, PROGRAMAS_DO_ACRILICO[nome].vs], [gl.FRAGMENT_SHADER, PROGRAMAS_DO_ACRILICO[nome].fs]] as const) {
        const s = gl.createShader(tipo)!;
        gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s);
      }
      gl.linkProgram(p);
      this.programas[nome] = p;
    }
  }

  /** `true`: pode desenhar. `false`: a placa ainda está a compilar (perguntar antes prendia a página). `null`: não dá. */
  pronto(): boolean | null {
    const { gl } = this;
    if (gl.isContextLost()) return null;
    if (this.malhas) return true;
    if (this.paralelo) for (const n of NOMES) if (!gl.getProgramParameter(this.programas[n], this.paralelo.COMPLETION_STATUS_KHR)) return false;
    for (const n of NOMES) {
      const p = this.programas[n];
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[acrilico] o shader não compilou:', n, gl.getProgramInfoLog(p)); return null; }
      this.valores[n] = gl.getUniformLocation(p, 'U');
      gl.useProgram(p);
      for (const [nome, i] of [['tCapa', TEX.capa], ['tNova', TEX.nova], ['tLetras', TEX.letras], ['tAltura', TEX.relevo]] as const) {
        const onde = gl.getUniformLocation(p, nome);
        if (onde) gl.uniform1i(onde, i);
      }
    }
    for (let i = 0; i < 4; i++) {
      const t = gl.createTexture()!;
      this.texturas.push(t);
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      if (i === TEX.relevo) gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, LADO_DO_RELEVO, LADO_DO_RELEVO);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    }
    this.quadro = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.quadro);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texturas[TEX.relevo]!, 0);
    const deu = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!deu) return null;
    this.vazia = gl.createVertexArray();
    this.malhas = { bloco: this.malha(malhaDoBloco(), [[0, 3], [1, 3]]), seda: this.malha(malhaDaSeda(), [[2, 2]]) };
    gl.enable(gl.DEPTH_TEST);
    return true;
  }
  private malha(m: { pontos: Float32Array; indices: Uint16Array }, partes: readonly (readonly [number, number])[]) {
    const { gl } = this, va = gl.createVertexArray()!, passo = partes.reduce((s, p) => s + p[1], 0) * 4;
    gl.bindVertexArray(va);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.pontos, gl.STATIC_DRAW);
    let onde = 0;
    for (const [sitio, n] of partes) { gl.enableVertexAttribArray(sitio); gl.vertexAttribPointer(sitio, n, gl.FLOAT, false, passo, onde); onde += n * 4; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { va, n: m.indices.length };
  }

  /** Uma imagem quadrada para a placa, com as versões pequenas dela (sem elas a capa cintilava inclinada). */
  carregar(qual: 'capa' | 'nova' | 'letras', imagem: ImageBitmap | HTMLCanvasElement): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + TEX[qual]);
    gl.bindTexture(gl.TEXTURE_2D, this.texturas[TEX[qual]]!);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagem);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const fino = gl.getExtension('EXT_texture_filter_anisotropic');
    if (fino) gl.texParameterf(gl.TEXTURE_2D, fino.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    if (qual !== 'letras') this.lados[qual] = imagem.width;
  }
  /** A nova já tapou a de antes: passa ela a ser a capa. */
  assentarANova(): void {
    const [a, b] = [this.texturas[TEX.capa]!, this.texturas[TEX.nova]!], { gl } = this;
    this.texturas[TEX.capa] = b; this.texturas[TEX.nova] = a;
    gl.activeTexture(gl.TEXTURE0 + TEX.capa); gl.bindTexture(gl.TEXTURE_2D, b);
    gl.activeTexture(gl.TEXTURE0 + TEX.nova); gl.bindTexture(gl.TEXTURE_2D, a);
    [this.lados.capa, this.lados.nova] = [this.lados.nova, this.lados.capa];
  }

  desenhar(U: Float32Array, verso: boolean): void {
    const { gl, malhas } = this;
    if (!malhas || gl.isContextLost()) return;
    if (verso) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.quadro);
      gl.viewport(0, 0, LADO_DO_RELEVO, LADO_DO_RELEVO);
      gl.disable(gl.DEPTH_TEST);
      // A textura que se escreve não pode estar ligada para ler.
      gl.activeTexture(gl.TEXTURE0 + TEX.relevo); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.useProgram(this.programas.relevo); gl.uniform4fv(this.valores.relevo, U);
      gl.bindVertexArray(this.vazia); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, this.texturas[TEX.relevo]!);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const nome of verso ? (['seda', 'bloco'] as const) : (['bloco'] as const)) {
      gl.useProgram(this.programas[nome]); gl.uniform4fv(this.valores[nome], U);
      gl.bindVertexArray(malhas[nome].va); gl.drawElements(gl.TRIANGLES, malhas[nome].n, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
  /** Devolve o contexto à placa: o browser só aguenta uns poucos. */
  largar(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
