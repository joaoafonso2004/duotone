/**
 * O desenho da capa em acrílico com a seda no verso (30/12), em Metal. Compila-se no iPhone, uma vez
 * por arranque, fora da thread principal, e só com a opção ligada (Customise › Acrylic).
 *
 * **O corpo não se escreve aqui**: é o de `src/lib/shaderDoAcrilico.ts`, copiado pelo
 * `scripts/copiar-acrilico.ts`. O PC desenha com o mesmo texto, e o que se vê lá é o que se vê aqui.
 */
let CABECA_DO_ACRILICO = #"""
#include <metal_stdlib>
using namespace metal;
#define COM_U constant float4 *U
#define COM_UV constant float4 *U,
#define DAR_U U
#define DAR_UV U,
#define COM_T , texture2d<float> tCapa, texture2d<float> tNova, texture2d<float> tLetras, texture2d<float> tAltura, sampler am
#define DAR_T , tCapa, tNova, tLetras, tAltura, am
#define CAPA(p, l) tCapa.sample(am, p, level(l)).rgb
#define NOVA(p, l) tNova.sample(am, p, level(l)).rgb
#define ALTURA(p) tAltura.sample(am, p, level(0.0)).r
#define LETRAS(p) tLetras.sample(am, p).r
"""#

let CORPO_DO_ACRILICO = #"""
#define uM0 U[0].xyz
#define uS U[0].w
#define uM1 U[1].xyz
#define uPersp U[1].w
#define uM2 U[2].xyz
#define uT U[2].w
#define uPivo U[3].xyz
/* 0: a capa lisa, à frente e do tamanho todo (como pousa do voo). 1: dentro do bloco. */
#define uNasce U[3].w
#define uDesvio U[4].xy
#define uMeia U[4].zw
#define uDedo U[5].xy
#define uForca U[5].z
#define uLod U[5].w
#define uPuxa U[6].xy
#define uBalanco U[6].z
#define uTexto U[6].w
#define uOnda U[7]
#define uC1 U[8].xyz
#define uC2 U[9].xyz
/* 1: há letra por cima da seda, e ela escurece para se ler. */
#define uVeu U[9].w
#define uC3 U[10].xyz
/* A capa nova a tapar a de antes, de 0 a 1, e o lado de onde vem. */
#define uTroca U[10].w
#define uTint U[11].xyz
#define uSentido U[11].w
#define uLodNova U[12].x

struct Ponto { float4 pos; float3 o; float3 no; float3 q; float2 uv; };

float q2(float x) { return x * x; }
float grao(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float3 lin(float3 c) { return pow(c, float3(2.2)); }
float3 sair(float3 c0) {
  float3 c = max(c0, float3(0.0));
  float3 a = min(c, float3(0.8)) + 0.2 * (float3(1.0) - exp(-max(c - float3(0.8), float3(0.0)) / 0.2));
  return pow(a, float3(0.4545));
}
float jan(float x, float c, float m, float s) { return 1.0 - smoothstep(m - s, m + s, abs(x - c)); }
float3 rodar(COM_UV float3 a) { return float3(dot(uM0, a), dot(uM1, a), dot(uM2, a)); }
float3 desrodar(COM_UV float3 a) { return uM0 * a.x + uM1 * a.y + uM2 * a.z; }

float meiaCapa(COM_U) { return mix(0.4998, 0.468, uNasce); }
float cantoDaCapa(COM_U) { return mix(0.005, 0.022, uNasce); }
float fundoDaCapa(COM_U) { return mix(uT - 0.0008, -uT + 0.020, uNasce); }
/* Negativo dentro da capa. */
float recorte(COM_UV float2 p) {
  float r = cantoDaCapa(DAR_U);
  float2 q = abs(p) - float2(meiaCapa(DAR_U) - r);
  return length(max(q, float2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

/* ------------------------------------------------------------ o relevo da seda -- */
float borda(float2 p) { float2 b = min(p, float2(1.0) - p); return smoothstep(0.0, 0.10, b.x) * smoothstep(0.0, 0.10, b.y); }
float2 puxado(COM_UV float2 p0) {
  float2 r = p0 - uDedo;
  float m = borda(p0);
  float2 p = p0 - uPuxa * exp(-dot(r, r) / 0.05) * m;
  p.x -= uBalanco * 0.045 * m * (0.6 + 0.4 * sin(p.y * 5.0));
  return p;
}
float pregas(COM_UV float2 p) {
  float2 a = p * 470.0;
  float fase = 2.35 + uBalanco * 0.55;
  float C = 0.81388, Z = -0.58104;
  float t = C * a.x + Z * a.y;
  float d = C * a.y - Z * a.x;
  float g = t + 34.0 * sin(d / 83.0 + fase * 0.4) + 20.0 * sin(t / 88.0 - d / 120.0 + fase * 0.3);
  float x = g / 39.0 + d / 33.0 + fase * 0.7;
  float y = g / 21.0 + d / 24.0 + 1.7 * sin(t / 140.0 + 1.0) - fase * 0.5;
  float m = 0.62 + 0.38 * sin(t / 122.0 - d / 150.0 + fase * 0.4 + 0.4);
  return m * sin(x + 0.42 * sin(x)) + 0.24 * (1.15 - m) * sin(y);
}
float relevo(COM_UV float2 p0) {
  float2 p = puxado(DAR_UV p0);
  float2 r = p0 - uDedo;
  float l = length(r);
  float h = 0.037 * pregas(DAR_UV p) * (1.0 + 0.35 * abs(uBalanco)) + 0.016;
  float pux = clamp(length(uPuxa) * 9.0, 0.0, 1.5);
  float2 dir = uPuxa / (length(uPuxa) + 0.0001);
  h += uForca * (0.012 * exp(-l * l / 0.05) - 0.030 * exp(-l * l / 0.011));
  float lado = dot(r, float2(-dir.y, dir.x));
  float av = dot(r, dir);
  h += pux * 0.017 * sin(lado * 46.0 + 3.0 * sin(av * 7.0)) * exp(-lado * lado / 0.03) * exp(-av * av / 0.10) * smoothstep(0.0, 0.12, l);
  h += pux * 0.030 * exp(-q2(av - 0.07) / 0.0028 - lado * lado / 0.035);
  if (uOnda.z > 0.001) {
    float ro = length(p0 - uOnda.xy);
    h += uOnda.z * 0.010 * sin(ro * 44.0 - uOnda.w * 17.0) * exp(-ro * 4.0) * (1.0 - smoothstep(uOnda.w * 1.2 - 0.12, uOnda.w * 1.2 + 0.06, ro));
  }
  h *= 1.0 - 0.88 * uTexto * smoothstep(0.80, 0.88, p0.y);
  return h * borda(p0) * uNasce;
}

/* ------------------------------------------------------------------- os pontos -- */
Ponto noEcra(COM_UV float3 p, float3 n, float2 uv) {
  Ponto s;
  float3 q = rodar(DAR_UV p) + uPivo;
  float w = 1.0 - q.z * uS / uPersp;
  s.pos = float4((uDesvio.x + q.x * uS) / uMeia.x, -(uDesvio.y + q.y * uS) / uMeia.y, (0.5 - q.z * 0.25) * w, w);
  s.o = p; s.no = n; s.q = q; s.uv = uv;
  return s;
}
Ponto pontoDaSeda(COM_UV float2 a, float h) {
  float d = 2.0 * meiaCapa(DAR_U);
  return noEcra(DAR_UV float3((0.5 - a.x) * d, (a.y - 0.5) * d, -uT - 0.0012 - max(h + 0.030 * borda(a) * uNasce, 0.0)), float3(0.0, 0.0, -1.0), a);
}
float3 paraQuemVe(COM_UV float3 q) { return normalize(float3(-uDesvio / uS, uPersp / uS) - q); }

/* ---------------------------------------------------------------------- a luz -- */
/* O estúdio da placa: uma janela alta à esquerda, um tubo fino à direita e o céu. */
float3 sala(COM_UV float3 r) {
  float az = atan2(r.x, r.z);
  float el = asin(clamp(-r.y, -1.0, 1.0));
  float3 um = float3(1.0);
  float3 c = uC2 * 0.55 + float3(0.012);
  c += mix(um, uTint, 0.3) * 5.2 * jan(az, -1.02, 0.30, 0.10) * jan(el, 0.40, 0.46, 0.14);
  c += mix(um, uC1, 0.55) * 3.0 * jan(az, 1.62, 0.13, 0.10) * jan(el, 0.35, 0.75, 0.25);
  c += mix(um, uC1, 0.35) * 1.4 * smoothstep(1.0, 1.4, el);
  c += uC3 * 1.1 * jan(az, 2.5, 0.35, 0.2) * jan(el, -0.3, 0.5, 0.3);
  return c;
}
float3 luzDoPano(COM_UV float3 r) {
  float az = atan2(r.x, r.z);
  float el = asin(clamp(-r.y, -1.0, 1.0));
  float3 c = float3(0.01) + uC2 * 0.25 * smoothstep(-0.1, 0.9, -el);
  c += mix(float3(1.0), uTint, 0.35) * 2.7 * exp(-q2((az + 0.66) / 0.22) - q2((el - 0.35) / 0.62));
  c += uC1 * 1.1 * exp(-q2((az - 0.85) / 0.30) - q2((el + 0.05) / 0.8));
  c += float3(0.5) * smoothstep(0.5, 1.15, el) + uC3 * 0.45 * exp(-q2((abs(az) - 1.5) / 0.4));
  return c;
}

/* A capa. Numa troca, a nova entra num disco pelo lado do skip, com a sombra dele à frente. */
float3 capaEm(COM_UV float2 uv0, float mais COM_T) {
  float2 uv = clamp(uv0, float2(0.002), float2(0.998));
  float3 a = lin(CAPA(uv, uLod + mais));
  if (uTroca > 0.0) {
    float2 p = uv - float2(0.5);
    float d = 1.35 - length(p - float2(uSentido * 1.85 * (1.0 - uTroca), 0.0));
    float m = smoothstep(0.0, 0.008, d);
    a = mix(a * (1.0 - 0.62 * exp(-max(-d, 0.0) / 0.10)), lin(NOVA(uv, uLodNova + mais)), m);
  }
  return a;
}
float3 impressa(COM_UV float2 p COM_T) { return capaEm(DAR_UV p / (2.0 * meiaCapa(DAR_U)) + float2(0.5), 0.0 DAR_T); }

/* ------------------------------------------------------------------- o acrílico -- */
#define TINTA float3(0.30, 0.13, 0.10)
/* Um raio dentro do acrílico: dobra ao entrar, bate nos lados, e acaba na capa ou sai. O quarto valor é
   o que passa e deixa ver o fundo do ecrã. */
float4 dentro(COM_UV float3 P0, float3 d0, float ior COM_T) {
  float3 at = float3(1.0);
  float3 H = float3(0.5, 0.5, uT);
  float zp = fundoDaCapa(DAR_U);
  float limite = meiaCapa(DAR_U) - 0.03;
  float3 P = clamp(P0, -H + float3(0.0004), H - float3(0.0004));
  float3 d = d0;
  for (int i = 0; i < 8; i++) {
    float3 s = float3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0);
    float3 t = (s * H - P) / (d + s * 0.000001);
    float tm = min(t.x, min(t.y, t.z));
    float tp = (zp - P.z) / (d.z + s.z * 0.000001);
    if (tp > 0.0001 && tp < tm) {
      float3 c = P + d * tp;
      float f = recorte(DAR_UV c.xy);
      if (f < 0.0) {
        float3 k = impressa(DAR_UV c.xy DAR_T);
        k *= d.z < 0.0 ? mix(1.0, mix(0.80, 1.0, smoothstep(0.0, 0.030, -f)), uNasce) : 0.10;
        return float4(at * exp(-tp * TINTA) * k, 0.0);
      }
    }
    P += d * tm;
    at *= exp(-tm * TINTA);
    float3 n = t.z <= tm + 0.0000001 ? float3(0.0, 0.0, s.z) : (t.x <= tm + 0.0000001 ? float3(s.x, 0.0, 0.0) : float3(0.0, s.y, 0.0));
    float ci = dot(d, n);
    float k2 = 1.0 - ior * ior * (1.0 - ci * ci);
    bool deLado = abs(n.z) < 0.5;
    if (k2 > 0.0) {
      float3 e = ior * d + (sqrt(k2) - ior * ci) * n;
      /* A luz que corre por dentro até à borda leva a cor da capa. */
      float3 perto = impressa(DAR_UV clamp(P.xy, float2(-limite), float2(limite)) DAR_T);
      float b = deLado ? 1.0 : 0.35;
      return float4(at * (sala(DAR_UV rodar(DAR_UV e)) * 0.34 + perto * 0.17) * b, 0.86 * at.g * (deLado ? 0.62 : 1.0));
    }
    d = reflect(d, n);
  }
  return float4(at * impressa(DAR_UV clamp(P.xy, float2(-limite), float2(limite)) DAR_T) * 0.35, 0.1);
}
float4 pintarVidro(COM_UV Ponto e, float3 dx, float3 dy, float2 pixel COM_T) {
  float3 V = paraQuemVe(DAR_UV e.q);
  float3 Vl = desrodar(DAR_UV V);
  float3 n = normalize(e.no);
  /* De costas não se vê, e o meio do verso está tapado pela seda. */
  if (dot(n, Vl) <= 0.0) return float4(-1.0);
  if (n.z < -0.999 && recorte(DAR_UV e.o.xy) < -0.02) return float4(0.0, 0.0, 0.0, 1.0);
  float ior = mix(1.0, 1.49, uNasce);
  float f = (0.04 + 0.96 * pow(1.0 - clamp(dot(n, Vl), 0.0, 1.0), 5.0)) * uNasce;
  float3 rr = refract(-Vl, n, 1.0 / ior);
  float ti = (fundoDaCapa(DAR_U) - e.o.z) / (rr.z - 0.000001);
  float4 g;
  if (n.z > 0.999 && recorte(DAR_UV e.o.xy + rr.xy * ti) < -0.031) {
    /* O meio da capa: um raio chega. */
    g = float4(impressa(DAR_UV e.o.xy + rr.xy * ti DAR_T) * exp(-ti * TINTA), 0.0);
  } else {
    g = 0.25 * (dentro(DAR_UV e.o + dx * 0.125 + dy * 0.375, rr, ior DAR_T) + dentro(DAR_UV e.o - dx * 0.375 + dy * 0.125, rr, ior DAR_T)
      + dentro(DAR_UV e.o + dx * 0.375 - dy * 0.125, rr, ior DAR_T) + dentro(DAR_UV e.o - dx * 0.125 - dy * 0.375, rr, ior DAR_T));
  }
  float3 c = g.xyz;
  if (abs(n.z) < 0.999) {
    float menos = ior - 0.020 * uNasce;
    float mais = ior + 0.026 * uNasce;
    c.x = dentro(DAR_UV e.o, refract(-Vl, n, 1.0 / menos), menos DAR_T).x;
    c.z = dentro(DAR_UV e.o, refract(-Vl, n, 1.0 / mais), mais DAR_T).z;
  }
  c = c * (1.0 - f) + sala(DAR_UV reflect(-V, normalize(rodar(DAR_UV n)))) * f;
  float passa = mix(1.0, g.w, uNasce);
  if (g.w <= 0.0) passa = 0.0;
  float al = 1.0 - passa * (1.0 - f);
  float3 k = sair(c) * (g.w > 0.0 ? uNasce : 1.0);
  al = clamp(max(al, max(k.x, max(k.y, k.z)) * 0.6), 0.0, 1.0);
  return float4(k + float3((grao(pixel) - 0.5) / 255.0) * al, al);
}

/* ---------------------------------------------------------------------- a seda -- */
float4 pintarSeda(COM_UV Ponto e, float2 pixel COM_T) {
  float2 p = e.uv;
  float fora = recorte(DAR_UV (p - float2(0.5)) * 2.0 * meiaCapa(DAR_U));
  if (fora > 0.0) return float4(-1.0);
  float3 V = paraQuemVe(DAR_UV e.q);
  float3 Lz = normalize(float3(-0.46, -0.62, 0.72));
  float3 Ls = normalize(float3(-0.74, -0.50, 0.50));
  float s = 0.0030;
  float h = ALTURA(p);
  float hx = ALTURA(p + float2(s, 0.0)) - ALTURA(p - float2(s, 0.0));
  float hy = ALTURA(p + float2(0.0, s)) - ALTURA(p - float2(0.0, s));
  float3 nl = normalize(float3(hx / (2.0 * s), -hy / (2.0 * s), -1.0));
  float2 fi = p * 560.0;
  nl = normalize(nl + float3((grao(floor(fi * float2(1.0, 0.08))) - 0.5) * 0.024, (grao(floor(fi.yx * float2(1.0, 0.08))) - 0.5) * 0.024, 0.0));
  float3 n = normalize(rodar(DAR_UV nl));
  if (dot(n, V) < 0.0) n = reflect(n, V);
  float3 ll = desrodar(DAR_UV Ls);
  float2 ld = float2(-ll.x, ll.y) / max(-ll.z, 0.22);
  float so = 0.0;
  for (int i = 1; i <= 6; i++) {
    float k = float(i) * 0.0205;
    so = max(so, (ALTURA(p + ld * k) - h - k * 0.60) / (0.005 + k * 0.18));
  }
  so = 1.0 - 0.70 * clamp(so, 0.0, 1.0);
  float dif = max(dot(n, Ls), 0.0) / 0.62;
  float fundo = mix(0.40, 1.0, smoothstep(-0.028, 0.036, h + (1.0 - borda(p)) * 0.03));
  float2 sitio = puxado(DAR_UV p) + float2(-nl.x, nl.y) * 0.020;
  float3 a = capaEm(DAR_UV sitio, 0.0 DAR_T);
  a = max(mix(float3(dot(a, float3(0.3, 0.6, 0.1))), a, 1.15), float3(0.0));
  float3 r = reflect(-V, n);
  float3 lado = normalize(float3(0.35, 1.0, 0.0));
  float3 fio = normalize(lado - n * dot(n, lado));
  float3 brilho = float3(0.0);
  float peso = 0.0;
  for (int j = -2; j <= 2; j++) {
    float g = float(j) / 2.0;
    float w = exp(-g * g * 2.0);
    brilho += luzDoPano(DAR_UV normalize(r + fio * g * 0.30)) * w;
    peso += w;
  }
  brilho = brilho / peso;
  float nv = clamp(dot(n, V), 0.0, 1.0);
  float3 F0 = mix(float3(0.11), a * 0.7 + float3(0.05), 0.6);
  float3 c = a * (float3(0.09) + uC1 * 0.05 + float3(0.70 * min(dif, 1.35) * so)) * fundo;
  c += brilho * (F0 + (float3(1.0) - F0) * pow(1.0 - nv, 5.0)) * mix(0.45, 1.0, so) * 0.80 * fundo;
  c *= smoothstep(0.0, 0.018, -fora) * 0.35 + 0.65;
  c *= 1.0 - 0.93 * uVeu;
  float tx = LETRAS(puxado(DAR_UV p) + float2(-nl.x, nl.y) * 0.004) * uTexto;
  c *= 1.0 - 0.80 * smoothstep(0.66, 0.95, p.y) * uTexto;
  c = mix(c, float3(0.95), tx);
  /* Antes de o bloco nascer, o verso é a capa lisa. */
  c = mix(a * (0.30 + 0.62 * max(dot(n, Lz), 0.0)), c, uNasce);
  return float4(sair(c) + float3((grao(pixel) - 0.5) / 255.0), 1.0);
}
"""#

let PONTAS_DO_ACRILICO = #"""
struct NoEcra { float4 pos [[position]]; float3 o; float3 no; float3 q; float2 uv; };
struct NoRelevo { float4 pos [[position]]; float2 uv; };

NoEcra sai(Ponto p) {
  NoEcra s;
  s.pos = p.pos; s.o = p.o; s.no = p.no; s.q = p.q; s.uv = p.uv;
  return s;
}
Ponto entra(NoEcra p) {
  Ponto s;
  s.pos = p.pos; s.o = p.o; s.no = p.no; s.q = p.q; s.uv = p.uv;
  return s;
}

/* O relevo da seda, uma vez por imagem. Aqui a primeira linha de uma textura é a de cima. */
vertex NoRelevo relevoVertice(uint id [[vertex_id]]) {
  float2 q = float2(float((id << 1) & 2), float(id & 2));
  NoRelevo s;
  s.uv = q;
  s.pos = float4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
  return s;
}
fragment float4 relevoFragmento(NoRelevo e [[stage_in]], constant float4 *U [[buffer(1)]]) {
  return float4(relevo(U, e.uv), 0.0, 0.0, 1.0);
}

vertex NoEcra blocoVertice(uint id [[vertex_id]], constant packed_float3 *malha [[buffer(0)]], constant float4 *U [[buffer(1)]]) {
  return sai(noEcra(U, float3(malha[id * 2]), float3(malha[id * 2 + 1]), float2(0.0)));
}
fragment float4 blocoFragmento(NoEcra e [[stage_in]], constant float4 *U [[buffer(1)]], texture2d<float> tCapa [[texture(0)]],
                               texture2d<float> tNova [[texture(1)]], texture2d<float> tLetras [[texture(2)]],
                               texture2d<float> tAltura [[texture(3)]], sampler am [[sampler(0)]]) {
  float4 c = pintarVidro(U, entra(e), dfdx(e.o), dfdy(e.o), e.pos.xy DAR_T);
  if (c.w < -0.5) discard_fragment();
  return c;
}

vertex NoEcra sedaDoVersoVertice(uint id [[vertex_id]], constant packed_float2 *malha [[buffer(0)]], constant float4 *U [[buffer(1)]],
                                 texture2d<float> tAltura [[texture(3)]], sampler am [[sampler(0)]]) {
  float2 a = float2(malha[id]);
  return sai(pontoDaSeda(U, a, ALTURA(a)));
}
fragment float4 sedaDoVersoFragmento(NoEcra e [[stage_in]], constant float4 *U [[buffer(1)]], texture2d<float> tCapa [[texture(0)]],
                                     texture2d<float> tNova [[texture(1)]], texture2d<float> tLetras [[texture(2)]],
                                     texture2d<float> tAltura [[texture(3)]], sampler am [[sampler(0)]]) {
  float4 c = pintarSeda(U, entra(e), e.pos.xy DAR_T);
  if (c.w < -0.5) discard_fragment();
  return c;
}
"""#
