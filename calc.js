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
export function acertar(pessoas, despesas, quitacoes = []) {
  const r = Object.fromEntries(pessoas.map((p) => [p.id, { pagou: 0, deve: 0 }]));
  let total = 0;
  const entre = {}; // entre["quem>pagador"] = valor em cada despesa
  for (const [n, d] of despesas.entries()) {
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
        if (id !== d.pagador_id) {
          const par = (entre[`${id}>${d.pagador_id}`] ||= {});
          par[n] = (par[n] || 0) + v;
        }
        if (i.valor > 0) consumo[id] = (consumo[id] || 0) + v;
      }
    }
  }
  // Se dois devem um ao outro, abate e sobra um Pix só entre eles.
  const soma = (o) => Object.values(o || {}).reduce((x, y) => x + y, 0);
  const pix = [], feitos = new Set();
  const pago = {};
  for (const q of quitacoes) pago[`${q.de_id}>${q.para_id}`] = (pago[`${q.de_id}>${q.para_id}`] || 0) + q.valor;
  for (const chave of new Set([...Object.keys(entre), ...Object.keys(pago)])) {
    const [a, b] = chave.split(">");
    if (feitos.has(`${b}>${a}`)) continue;
    feitos.add(chave);
    let de = a, para = b, valor = soma(entre[chave]) - soma(entre[`${b}>${a}`]) - (pago[chave] || 0) + (pago[`${b}>${a}`] || 0);
    if (!valor) continue;
    if (valor < 0) [de, para, valor] = [b, a, -valor];
    const detalhes = [
      ...Object.entries(entre[`${de}>${para}`] || {}).map(([n, v]) => ({ titulo: despesas[n].titulo, valor: v })),
      ...Object.entries(entre[`${para}>${de}`] || {}).map(([n, v]) => ({ titulo: despesas[n].titulo, valor: -v })),
      { titulo: "Já pago", valor: -(pago[`${de}>${para}`] || 0) },
      { titulo: "Devolução", valor: pago[`${para}>${de}`] || 0 },
    ].filter((x) => x.valor);
    pix.push({ de, para, valor, detalhes });
  }
  return { total, porPessoa: r, pix };
}
