/**
 * O desenho do pano, em Metal. Compila-se no iPhone, uma vez por arranque e fora da thread principal.
 *
 * O meio (`CORPO_DO_PANO`) está escrito com o que o Metal e o GLSL têm em comum, e o que é de cada um
 * passa pelos `#define`. Não é capricho: aqui não há Mac, e o `scripts/ensaio-do-pano.mjs` tira este
 * texto do ficheiro, desenha-o num browser e confirma que compila e que dá o que se aprovou na
 * maquete. O que se vê lá é o que o iPhone desenha.
 *
 * Os valores (`U`, 13 grupos de 4) são os do `valoresDoPano` (`DuotonePanoView.swift`).
 */
let CABECA_DO_PANO = #"""
#include <metal_stdlib>
using namespace metal;
#define COM_U constant float4 *U
#define COM_UV constant float4 *U,
#define DAR_U U
#define DAR_UV U,
#define COM_FOTO , texture2d<float> foto, sampler am
#define DAR_FOTO , foto, am
#define FOTO(p) foto.sample(am, p).rgb
#define FOTO_LOD(p, l) foto.sample(am, p, level(l)).rgb
"""#

let CORPO_DO_PANO = #"""
#define uC U[0].x
#define uR U[0].y
#define uTh U[0].z
#define uLift U[0].w
#define uOnda U[1].x
#define uT U[1].y
#define uL U[1].z
#define uMole U[1].w
#define uFase U[2].x
#define uH U[2].y
#define uEcra U[2].zw
#define uVeu U[3].x
#define uForca U[3].y
#define uRazao U[3].z
#define uFios U[3].w
#define uAdivinha U[4].x
/* 0: a frente do pano é uma fotografia; 1: é a mesma seda, com uma capa impressa (as playlists). */
#define uFrente U[4].y
/* Quanto da capa impressa se vê. */
#define uCapa U[4].z
/* 1: a seda leva mais da cor (o artista e as playlists); 0: a do perfil. */
#define uViva U[4].w
#define uC1 U[8].xyz
#define uC2 U[9].xyz
/* No cartão do Discover: quanto a seda escurece, e quanto a luz roda. A 0 (o perfil e as páginas), nada. */
#define uEscura U[8].w
#define uGiro U[9].w
/* E quanto a sombra da bainha desce, para acabar mesmo debaixo dela: numa capa branca via-se onde começa. */
#define uFolga U[10].w
#define uC3 U[10].xyz
#define uTint U[11].xyz
#define uCrop U[12]
#define PI 3.14159265

struct Ponto { float4 pos; float3 n; float2 uv; float3 p; float w; float sombra; float borda; float len; };

float q2(float x) { return x * x; }
float bainha(COM_UV float u) { return uL + 13.0 * sin(u / 440.0 * 3.7 + 0.5) + 5.0 * sin(u / 61.0); }
/* A linha da dobra não é uma régua: cede, como pano. */
float dobraEm(COM_UV float t) {
  return uC * cos(uTh) + uMole * (8.0 * sin(t / 92.0 + 0.6 + uFase * 0.35) + 3.0 * sin(t / 41.0 + uFase * 0.6));
}
/* As pregas: compridas, a correr de lado, com a crista mais viva do que o fundo. */
float prega(COM_UV float t, float d) {
  float g = t + 34.0 * sin(d / 83.0 + uFase * 0.4) + 20.0 * sin(t / 88.0 - d / 120.0 + uFase * 0.3);
  float a = g / 39.0 + d / 33.0 + uFase * 0.7;
  float b = g / 21.0 + d / 24.0 + 1.7 * sin(t / 140.0 + 1.0) - uFase * 0.5;
  float m = 0.62 + 0.38 * sin(t / 122.0 - d / 150.0 + uFase * 0.4 + 0.4);
  float s = sin(a + 0.42 * sin(a));
  return m * s + 0.24 * (1.15 - m) * sin(b);
}
float raioEm(COM_UV float t) { return uR * (1.0 + uMole * 0.26 * prega(DAR_UV t, uC)); }

/* Um ponto do tecido estendido, no sítio onde está depois de enrolado. */
float3 dobrar(COM_UV float2 a) {
  float2 q = float2(a.x - 220.0, a.y);
  float2 n = float2(sin(uTh), cos(uTh));
  float2 e = float2(cos(uTh), -sin(uTh));
  float d = dot(q, n);
  float t = dot(q, e);
  float c = dobraEm(DAR_UV t);
  float R = raioEm(DAR_UV t);
  float w = d - c;
  float z = 0.0;
  float d2 = d;
  float len = max(1.0, bainha(DAR_UV a.x) * cos(uTh) + q.x * sin(uTh) - c - PI * R);
  if (w > 0.0) {
    float an = w / R;
    if (an < PI) {
      d2 = c + R * sin(an);
      z = R * (1.0 - cos(an));
    } else {
      float ww = w - PI * R;
      float k = clamp(ww / len, 0.0, 1.0);
      d2 = c - ww * (1.0 - 0.04 * k);
      z = 2.0 * R + uLift * sin(k * 2.2) * min(len, 190.0) * 0.5;
    }
  }
  /* As pregas: fortes no avesso solto, quase nada na fotografia parada. */
  float solto = smoothstep(PI * R * 0.35, PI * R + 46.0, w);
  float pr = prega(DAR_UV t, d);
  z += solto * (11.0 + pr * (8.6 + 4.6 * min(1.0, len / 160.0)));
  z += exp(-max(0.0, -w) / 52.0) * (1.0 - solto) * 1.7 * uMole * pr;
  z += uOnda * (1.0 - 0.45 * solto) * smoothstep(-20.0, 240.0, a.y)
    * (sin(d / 47.0 - uT * 7.0 + t / 160.0) * 5.0 + sin(d / 29.0 + t / 73.0 - uT * 9.0) * 2.0);
  /* Os toques: um anel que abre e se apaga. */
  for (int i = 0; i < 3; i++) {
    float4 gota = U[5 + i];
    if (gota.z > 0.0) {
      float r = length(a - gota.xy);
      z += gota.z * sin(r / 15.0 - gota.w * 21.0) * exp(-r / 130.0)
        * (1.0 - smoothstep(gota.w * 520.0 - 60.0, gota.w * 520.0 + 40.0, r)) * smoothstep(0.0, 26.0, r + 6.0);
    }
  }
  float2 p = q + n * (d2 - d);
  return float3(p.x + 220.0, p.y, z);
}

/* A malha (0 a 1 nos dois lados) posta no ecrã. A profundidade sai de 0 a 1, como no Metal. */
Ponto vertice(COM_UV float2 aP) {
  Ponto o;
  float u = mix(-64.0, 504.0, aP.x);
  float v = mix(-70.0, bainha(DAR_UV u), aP.y);
  float2 a = float2(u, v);
  float3 P = dobrar(DAR_UV a);
  float3 A = dobrar(DAR_UV a + float2(1.2, 0.0)) - dobrar(DAR_UV a - float2(1.2, 0.0));
  float3 B = dobrar(DAR_UV a + float2(0.0, 1.2)) - dobrar(DAR_UV a - float2(0.0, 1.2));
  o.n = normalize(cross(A, B));
  o.uv = a;
  o.p = P;
  o.borda = bainha(DAR_UV u) - v;
  float2 q = float2(a.x - 220.0, a.y);
  float d = dot(q, float2(sin(uTh), cos(uTh)));
  float t = dot(q, float2(cos(uTh), -sin(uTh)));
  float c = dobraEm(DAR_UV t);
  float R = raioEm(DAR_UV t);
  o.w = (d - c) / R;
  o.len = bainha(DAR_UV a.x) * cos(uTh) + q.x * sin(uTh) - c - PI * R;
  o.sombra = (c - o.len) - d;
  float k = (1050.0 - P.z) / 1050.0;
  float2 olho = float2(220.0, 150.0);
  float2 s = (P.xy - olho) / uEcra * 2.0;
  float2 c0 = olho / uEcra * 2.0 - float2(1.0, 1.0);
  o.pos = float4(s.x + c0.x * k, -(s.y + c0.y * k), (0.5 - P.z / 1000.0) * k, k);
  return o;
}

float ruido(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
/* A fotografia inteira na altura, sem a esticar; o que passa dela continua em espelho. No Edit profile
   é só o recorte (`uCrop`: o centro e o tamanho, na fotografia), que é o que vai ficar gravado. */
float2 naFoto(COM_UV float2 a) {
  float2 p = abs(float2(0.5 + (a.x - 220.0) / (uH * uRazao), a.y / uH));
  p = float2(1.0, 1.0) - abs(float2(1.0, 1.0) - p);
  p = clamp(p, float2(0.002, 0.002), float2(0.998, 0.998));
  return uCrop.xy + (p - float2(0.5, 0.5)) * uCrop.zw;
}
/* O estúdio da Seda da app: uma janela branca, uma luz da cor viva e um recorte por trás. */
float3 estudio(COM_UV float3 r) {
  float az = atan2(r.x, r.z);
  float el = asin(clamp(-r.y, -1.0, 1.0));
  float3 c = float3(0.006, 0.006, 0.006) + uC2 * 0.22 * smoothstep(-0.1, 0.9, -el);
  c += mix(float3(0.95, 0.95, 0.95), uTint, 0.22 + 0.40 * uViva) * (1.9 - 0.65 * uViva) * exp(-q2((az - 0.60) / 0.20) - q2((el - 0.18) / 0.75));
  float media = dot(uC1, float3(0.333, 0.333, 0.333));
  c += mix(uC1, float3(media, media, media), 0.25 - 0.10 * uViva) * (0.85 + 0.10 * uViva) * exp(-q2((az + 0.70) / 0.27) - q2((el - 0.02) / 0.8));
  c += mix(float3(0.5, 0.5, 0.5), uC3, 0.6) * 0.085 * exp(-q2((az - 0.1) / 0.42));
  c += float3(0.42, 0.42, 0.42) * smoothstep(0.5, 1.15, el);
  c += uC3 * 0.3 * exp(-q2((abs(az) - 1.6) / 0.4));
  return c;
}
float3 acabar(float3 x) {
  float3 c = max(x, float3(0.0, 0.0, 0.0));
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
  return pow(c, float3(0.4545, 0.4545, 0.4545));
}

/* Um corte liso da mesma seda, pendurado: as pregas, o estúdio e a trama são os do pano. `c` é o corte
   (a fase, o ângulo, o tamanho das pregas e a altura delas) e `giro` o que a luz anda à volta. */
float alturaDoCorte(float2 a, float4 c) {
  float t = (cos(c.y) * a.x + sin(c.y) * a.y) * c.z;
  float d = (cos(c.y) * a.y - sin(c.y) * a.x) * c.z;
  float g = t + 34.0 * sin(d / 83.0 + c.x * 0.4) + 20.0 * sin(t / 88.0 - d / 120.0 + c.x * 0.3);
  float x = g / 39.0 + d / 33.0 + c.x * 0.7;
  float y = g / 21.0 + d / 24.0 + 1.7 * sin(t / 140.0 + 1.0) - c.x * 0.5;
  float m = 0.62 + 0.38 * sin(t / 122.0 - d / 150.0 + c.x * 0.4 + 0.4);
  return (m * sin(x + 0.42 * sin(x)) + 0.24 * (1.15 - m) * sin(y)) * c.w / c.z;
}
float3 sedaLisa(COM_UV float2 a, float2 meio, float4 c, float giro, float luz, float3 malha) {
  float dx = alturaDoCorte(a - float2(1.0, 0.0), c) - alturaDoCorte(a + float2(1.0, 0.0), c);
  float dy = alturaDoCorte(a - float2(0.0, 1.0), c) - alturaDoCorte(a + float2(0.0, 1.0), c);
  float3 n = normalize(float3(dx, dy, 2.0));
  n = normalize(float3(n.xy + malha.xy, n.z));
  float3 V = normalize(float3((meio - a) * 0.9, 900.0));
  float3 r = reflect(-V, n);
  float3 lado = float3(cos(c.y + 1.32), sin(c.y + 1.32), 0.0);
  float3 fio = normalize(lado - n * dot(n, lado));
  float3 s = float3(0.0, 0.0, 0.0);
  float peso = 0.0;
  int fios = int(uFios);
  for (int j = -fios; j <= fios; j++) {
    float f = float(j) / uFios;
    float w = exp(-f * f * 2.0);
    float3 q = normalize(r + fio * f * 0.24);
    s += estudio(DAR_UV float3(q.x * cos(giro) - q.z * sin(giro), q.y, q.z * cos(giro) + q.x * sin(giro))) * w;
    peso += w;
  }
  s /= peso;
  float3 F0 = mix(float3(0.95, 0.95, 0.95), uTint, 0.72);
  float3 k = s * (F0 + (float3(1.0, 1.0, 1.0) - F0) * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0)) + uC2 * 0.10;
  k *= 1.0 + (ruido(float2(floor(a.x * 2.2), floor(a.y * 0.12))) - 0.5) * 0.05 + (ruido(floor(a * 2.0)) - 0.5) * 0.03;
  /* O fundo das pregas fica escuro. */
  k *= 0.72 + 0.28 * smoothstep(-1.0, 0.4, clamp(alturaDoCorte(a, c) * c.z / c.w, -1.0, 1.0));
  return acabar(k * luz);
}
/* A capa impressa no pano: um quadrado de 188 com os cantos redondos, a 120 do topo (`CAPA_NO_PANO` em
   src/lib/panoDoPerfil.ts). Negativo é dentro. */
float2 naCapa(float2 a) { return clamp((a - float2(126.0, 120.0)) / 188.0, float2(0.002, 0.002), float2(0.998, 0.998)); }
float foraDaCapa(float2 a) {
  float2 q = abs(a - float2(220.0, 214.0)) - float2(82.0, 82.0);
  return length(max(q, float2(0.0, 0.0))) + min(max(q.x, q.y), 0.0) - 12.0;
}

float4 pintar(COM_UV Ponto i, bool frente, float2 px COM_FOTO) {
  float3 n = normalize(i.n);
  if (!frente) { n = -n; }
  if (n.z < 0.0) { n = normalize(float3(n.xy, -n.z)); }
  float3 V = normalize(float3(220.0 - i.p.x, 150.0 - i.p.y, 1050.0 - i.p.z));
  float3 r = reflect(-V, n);
  float3 lado = float3(0.25, 1.0, 0.0);
  float3 fio = normalize(lado - n * dot(n, lado));
  float2 uv = uFrente > 0.5 ? naCapa(i.uv) : naFoto(DAR_UV i.uv);
  float3 f = FOTO(uv);
  float fora = foraDaCapa(i.uv);
  float3 c;
  if (frente) {
    if (uFrente > 0.5) {
      float3 seda = sedaLisa(DAR_UV i.uv, float2(220.0, 238.0), float4(2.3, -0.42, 0.62, 13.0), 0.0, 0.42, n * 0.6);
      seda *= 1.0 - 0.5 * uCapa * exp(-max(0.0, foraDaCapa(i.uv - float2(0.0, 12.0))) / 20.0);
      f = mix(seda, f, uCapa * (1.0 - smoothstep(-0.6, 0.6, fora)));
    }
    float dif = dot(n, normalize(float3(-0.35, -0.5, 0.95))) / 0.82;
    float curva = smoothstep(0.0, 1.5, i.w);
    c = f * mix(1.0, clamp(dif, 0.35, 1.35), 0.9);
    float mexido = clamp((1.0 - n.z) * 9.0, 0.0, 1.0);
    if (mexido > 0.002) {
      float s = 0.0;
      for (int j = -2; j <= 2; j++) {
        float3 h = normalize(r + fio * float(j) * 0.22);
        s += exp(-q2((h.x - 0.34) / 0.2) - q2((h.y + 0.22) / 0.5));
      }
      c += mix(float3(0.8, 0.8, 0.8), uTint, 0.35) * s * 0.2 * mexido;
    }
    c = mix(c, c * 0.32, curva * 0.8);
    /* A sombra que a bainha solta deixa na fotografia. */
    float longe = i.sombra + uFolga;
    float so = longe > 0.0 ? exp(-longe / 24.0) * 0.62 + exp(-longe / 70.0) * 0.2 : 0.75;
    c *= 1.0 - so * (1.0 - smoothstep(-0.6, 0.0, i.w) * 0.4) * smoothstep(-24.0, 34.0, i.len);
  } else {
    float3 s = float3(0.0, 0.0, 0.0);
    float peso = 0.0;
    int fios = int(uFios);
    float3 rl = float3(r.x * cos(uGiro) - r.z * sin(uGiro), r.y, r.z * cos(uGiro) + r.x * sin(uGiro));
    for (int j = -fios; j <= fios; j++) {
      float f = float(j) / uFios;
      float w = exp(-f * f * 2.0);
      s += estudio(DAR_UV normalize(rl + fio * f * 0.24)) * w;
      peso += w;
    }
    s /= peso;
    float ndv = clamp(dot(n, V), 0.0, 1.0);
    float3 F0 = mix(float3(0.95, 0.95, 0.95), uTint, 0.42 + 0.30 * uViva);
    c = s * (F0 + (float3(1.0, 1.0, 1.0) - F0) * pow(1.0 - ndv, 5.0)) + uC2 * (0.02 + 0.08 * uViva);
    c *= 1.0 + (ruido(float2(floor(i.uv.x * 2.2), floor(i.uv.y * 0.12))) - 0.5) * 0.05 + (ruido(floor(i.uv * 2.0)) - 0.5) * 0.03;
    /* O fundo das pregas fica escuro. */
    c *= 1.0 - 0.5 * exp(-max(0.0, i.w - 3.14) * 0.55) * step(3.14, i.w);
    c = acabar(c * (1.0 - uEscura));
    /* Seda impressa: do avesso, a fotografia ainda se adivinha. */
    float3 g = FOTO_LOD(uv, 5.5);
    if (uFrente > 0.5) { g = mix(float3(0.31, 0.31, 0.31), g, uCapa * (1.0 - smoothstep(-26.0, 14.0, fora))); }
    c = mix(c, c * (0.6 + 1.3 * g) + g * 0.03, 0.3 * uAdivinha);
    float b = 1.0 - smoothstep(0.6, 3.2, i.borda);
    c = mix(c, mix(uC1 * (0.7 + 0.5 * n.z), float3(1.0, 1.0, 1.0), 0.35), b * 0.62);
    c *= 1.0 - uVeu * 0.34;
  }
  c += (ruido(px + float2(fract(uT), fract(uT))) - 0.5) / 255.0;
  return float4(c, 1.0);
}

/* A sombra do rolo no que passa por baixo. */
float4 chao(COM_UV float2 a) {
  float2 q = float2(a.x - 220.0, a.y);
  float d = dot(q, float2(sin(uTh), cos(uTh)));
  float t = dot(q, float2(cos(uTh), -sin(uTh)));
  float x = d - dobraEm(DAR_UV t) - raioEm(DAR_UV t) * 0.6;
  float s = x < 0.0 ? 1.0 : exp(-x / 9.0) * 0.55 + exp(-x / 38.0) * 0.45;
  return float4(0.0, 0.0, 0.0, s * uForca * step(-14.0, x));
}

/* A seda por trás do topo da Home e no mini leitor (`DuotoneSedaView`). Os valores são outros:
   U[0] o corte; U[1] o tamanho do tecido, o giro da luz e a luz; U[2].x para onde se apaga. */
float4 sedaSolta(COM_UV float2 a) {
  float2 q = a / U[1].xy;
  float3 c = sedaLisa(DAR_UV a, U[1].xy * 0.5, U[0], U[1].z, U[1].w, float3(0.0, 0.0, 0.0));
  float v;
  if (U[2].x < 0.5) {
    /* Para baixo: cheia em cima, e some-se antes do fim. Com um véu, para o que está por cima se ler. */
    v = q.y < 0.45 ? mix(1.0, 0.72, clamp((q.y - 0.2) / 0.25, 0.0, 1.0))
      : q.y < 0.72 ? mix(0.72, 0.3, (q.y - 0.45) / 0.27) : mix(0.3, 0.0, clamp((q.y - 0.72) / 0.28, 0.0, 1.0));
    float veu = a.y < 300.0 ? mix(0.38, 0.5, a.y / 300.0) : mix(0.5, 0.0, clamp((a.y - 300.0) / 260.0, 0.0, 1.0));
    c = mix(c, float3(0.039, 0.039, 0.051), veu);
  } else {
    /* Para a direita: o nome e o artista ficam sobre o vidro de sempre. */
    v = clamp((q.x - 0.3) / 0.7, 0.0, 1.0);
    c *= 0.8;
  }
  c += (ruido(a * 3.0) - 0.5) / 255.0;
  return float4(max(c, float3(0.0, 0.0, 0.0)) * v, v);
}
"""#

let PONTAS_DO_PANO = #"""
struct NoEcra {
  float4 pos [[position]];
  float3 n; float2 uv; float3 p; float w; float sombra; float borda; float len;
};
struct NoChao { float4 pos [[position]]; float2 a; };

vertex NoEcra panoVertice(uint id [[vertex_id]], const device packed_float2 *malha [[buffer(0)]], constant float4 *U [[buffer(1)]]) {
  Ponto o = vertice(U, float2(malha[id]));
  NoEcra s;
  s.pos = o.pos; s.n = o.n; s.uv = o.uv; s.p = o.p; s.w = o.w; s.sombra = o.sombra; s.borda = o.borda; s.len = o.len;
  return s;
}
fragment float4 panoFragmento(NoEcra e [[stage_in]], bool frente [[front_facing]], constant float4 *U [[buffer(1)]],
                              texture2d<float> foto [[texture(0)]], sampler am [[sampler(0)]]) {
  Ponto o;
  o.pos = e.pos; o.n = e.n; o.uv = e.uv; o.p = e.p; o.w = e.w; o.sombra = e.sombra; o.borda = e.borda; o.len = e.len;
  return pintar(U, o, frente, e.pos.xy, foto, am);
}
vertex NoChao chaoVertice(uint id [[vertex_id]], constant float4 *U [[buffer(1)]]) {
  float2 q = float2(float(id & 1), float(id >> 1));
  NoChao s;
  s.pos = float4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.99, 1.0);
  s.a = q * U[2].zw;
  return s;
}
fragment float4 chaoFragmento(NoChao e [[stage_in]], constant float4 *U [[buffer(1)]]) {
  return chao(U, e.a);
}
vertex NoChao sedaVertice(uint id [[vertex_id]], constant float4 *U [[buffer(1)]]) {
  float2 q = float2(float(id & 1), float(id >> 1));
  NoChao s;
  s.pos = float4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
  s.a = q * U[1].xy;
  return s;
}
fragment float4 sedaFragmento(NoChao e [[stage_in]], constant float4 *U [[buffer(1)]]) {
  return sedaSolta(U, e.a);
}
/* O que vai impresso no cartão do Discover: a capa, a que a substitui (a grande) e o videoclipe, cada um
   com o seu recorte (o centro e o tamanho). M[3]: quanto se vê da segunda e do vídeo. */
vertex NoChao misturaVertice(uint id [[vertex_id]]) {
  float2 q = float2(float(id & 1), float(id >> 1));
  NoChao s;
  s.pos = float4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
  s.a = q;
  return s;
}
fragment float4 misturaFragmento(NoChao e [[stage_in]], constant float4 *M [[buffer(0)]], texture2d<float> um [[texture(0)]],
                                 texture2d<float> dois [[texture(1)]], texture2d<float> video [[texture(2)]], sampler am [[sampler(0)]]) {
  float2 q = e.a - float2(0.5, 0.5);
  float3 c = um.sample(am, M[0].xy + q * M[0].zw).rgb;
  c = mix(c, dois.sample(am, M[1].xy + q * M[1].zw).rgb, M[3].x);
  c = mix(c, video.sample(am, M[2].xy + q * M[2].zw).rgb, M[3].y);
  return float4(c, 1.0);
}
"""#
