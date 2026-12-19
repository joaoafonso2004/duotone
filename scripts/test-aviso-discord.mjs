// O aviso de versão nova no Discord (scripts/avisar-discord.mjs): a
// obrigatoriedade lê-se como na app, e as notas chegam limpas.
import assert from 'node:assert/strict';
import { montarMensagem, obrigatoriedade, notasParaDiscord } from './avisar-discord.mjs';

const NOTAS = [
  'Your 2026 comes alive on Home.',
  '',
  'Duotone for iPhone 7.8.1',
  '',
  'New',
  '- The Your 2026 card on Home has holographic ribbons.',
  '',
  'Fixed',
  '- A song that cannot be loaded no longer stops the queue.',
  '',
  'Minimum version: 7.8.0',
  '',
  'Full changelog: https://github.com/x/y/compare/ios-v7.8.0...ios-v7.8.1',
].join('\r\n');

// A obrigatoriedade.
assert.deepEqual(obrigatoriedade(NOTAS, '7.8.1'), { tipo: 'abaixo', minima: '7.8.0', horas: null });
assert.deepEqual(obrigatoriedade(NOTAS, '7.8.0'), { tipo: 'obrigatoria', minima: '7.8.0', horas: null });
assert.deepEqual(obrigatoriedade('- Fixed X', '7.8.1'), { tipo: 'opcional', minima: null, horas: null });
// Com prazo (19/12): obriga passadas as horas, e a linha também sai das notas.
assert.deepEqual(obrigatoriedade('Minimum version: 8.9.0 in 5 hours', '8.9.0'), { tipo: 'obrigatoria', minima: '8.9.0', horas: 5 });
assert.match(montarMensagem({ plataforma: 'ios', versao: '8.9.0', notas: 'Minimum version: 8.9.0 in 5 hours' }).embeds[0].fields[0].value, /Required in 5 hours/);
assert.ok(!/minimum version/i.test(notasParaDiscord('- X\nMinimum version: 8.9.0 in 5 hours', 'ios', '8.9.0')));
assert.equal(obrigatoriedade('Minimum version: 7.10.0', '7.9.0').tipo, 'obrigatoria');

// As notas: sem a mínima, sem o changelog, sem o título repetido, com as secções a negrito.
const limpas = notasParaDiscord(NOTAS, 'ios', '7.8.1');
assert.ok(!/minimum version/i.test(limpas), limpas);
assert.ok(!/full changelog/i.test(limpas), limpas);
assert.ok(!/Duotone for iPhone 7\.8\.1/.test(limpas), limpas);
assert.ok(limpas.includes('**New**') && limpas.includes('**Fixed**'), limpas);
assert.ok(limpas.startsWith('Your 2026 comes alive on Home.'), limpas);
assert.ok(!limpas.includes('\r'), 'sem CR');
assert.ok(notasParaDiscord('x'.repeat(5000), 'ios', '1.0.0').length <= 4096);

// A mensagem.
const m = montarMensagem({ plataforma: 'windows', versao: '7.8.0', notas: 'New\n- X\n\nMinimum version: 7.8.0', releaseUrl: 'https://exemplo/r' });
assert.equal(m.embeds[0].title, 'Duotone for Windows 7.8.0');
assert.equal(m.embeds[0].url, 'https://exemplo/r');
assert.match(m.embeds[0].fields[0].value, /Required/);
assert.deepEqual(m.allowed_mentions, { parse: [] });
assert.match(montarMensagem({ plataforma: 'ios', versao: '7.8.1', notas: NOTAS }).embeds[0].fields[0].value, /below 7\.8\.0/);
assert.match(montarMensagem({ plataforma: 'ios', versao: '7.8.1', notas: '' }).embeds[0].fields[0].value, /^🟢 Optional\.$/);
assert.throws(() => montarMensagem({ plataforma: 'android', versao: '1.0.0', notas: '' }));

console.log('✓ aviso no Discord');
