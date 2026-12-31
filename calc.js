// Rateio em centavos, em partes iguais (o peso só é usado no desconto).
export function dividir(valor, participantes) {
  const soma = participantes.reduce((s, p) => s + (p.peso ?? 1), 0);
  if (!soma) return {};
  const sinal = valor < 0 ? -1 : 1, v = Math.abs(valor);
  const partes = participantes.map((p) => ({ id: p.id, base: Math.floor(v * (p.peso ?? 1) / soma), resto: (v * (p.peso ?? 1)) % soma }));
  let sobra = v - partes.reduce((s, p) => s + p.base, 0);
  [...partes].sort((a, b) => b.resto - a.resto).forEach((p) => { if (sobra > 0) { p.base++; sobra--; } });
  return Object.fromEntries(partes.map((p) => [p.id, sinal * p.base]));
}
export function acertar(pessoas, despesas) {
  const r = Object.fromEntries(pessoas.map((p) => [p.id, { pagou: 0, deve: 0 }]));
  let total = 0;
  for (const d of despesas) {
    const consumo = {};
    // Descontos vão por último, pra saber quanto cada um consumiu nessa despesa.
    for (const i of [...d.itens].sort((a, b) => b.valor - a.valor)) {
      total += i.valor;
      r[d.pagador_id].pagou += i.valor;
      let quem = i.todos ? pessoas : pessoas.filter((p) => i.pessoas.includes(p.id));
      // Desconto marcado como "Todos": só ganha quem consumiu, na proporção do que consumiu.
      if (i.valor < 0 && i.todos && Object.keys(consumo).length) quem = Object.entries(consumo).map(([id, v]) => ({ id, peso: v }));
      for (const [id, v] of Object.entries(dividir(i.valor, quem))) {
        r[id].deve += v;
        if (i.valor > 0) consumo[id] = (consumo[id] || 0) + v;
      }
    }
  }
  const saldos = pessoas.map((p) => ({ id: p.id, s: r[p.id].pagou - r[p.id].deve }));
  const cred = saldos.filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  const devs = saldos.filter((x) => x.s < 0).map((x) => ({ id: x.id, s: -x.s })).sort((a, b) => b.s - a.s);
  const pix = [];
  for (let i = 0, j = 0; i < devs.length && j < cred.length;) {
    const v = Math.min(devs[i].s, cred[j].s);
    pix.push({ de: devs[i].id, para: cred[j].id, valor: v });
    devs[i].s -= v; cred[j].s -= v;
    if (!devs[i].s) i++;
    if (!cred[j].s) j++;
  }
  return { total, porPessoa: r, pix };
}
