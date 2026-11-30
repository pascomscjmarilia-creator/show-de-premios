/**
 * Show de Prêmios — Apps Script ÚNICO (planilha "Patrocinadores_Show_de_Premio").
 * Atende: painel, cadastro, verificador, datashow e patrocinadores.
 * Substitui o script antigo (cartelas, patrocinadores) e o videos.gs.
 * Convive com o Auth.gs (login): este arquivo tem o único doGet e chama handleRequest() do Auth.gs.
 *
 * Como publicar:
 *  1. Abra a planilha → Extensões → Apps Script → apague o código que estiver lá e cole este arquivo.
 *  2. Implantar → Nova implantação → App da Web
 *     Executar como: Eu · Quem tem acesso: Qualquer pessoa.
 *  3. Copie a URL terminada em /exec e envie para atualizar as telas.
 *  4. Ao editar depois: Implantar → Gerenciar implantações → Editar → Nova versão (a URL não muda).
 *
 * Abas usadas (os cabeçalhos são lidos pelo nome, a ordem das colunas não importa):
 *   Cartelas:        id_cartela, comprador_nome, comprador_telefone, paga, data_venda,
 *                    numeros_json, grade_json, data_cadastro, sorteada
 *   Lista_Patrocinio: Número, Nome do Patrocinador, Telefone, Link, Mensagem, Ativo
 *   Videos:          id, titulo, url_youtube, ativo
 */
/* Mude a VERSAO a cada edição. Ela aparece no cadastro, no verificador e no painel
 * ("API: ..."), então dá para conferir se a nova versão foi mesmo publicada.
 * Changelog:
 *   2.12.0 (2026-11-29) — QR Code só na Série A: o código secreto de cada cartela Nº fica apenas na linha da Série A (posicao 1); as linhas B, C e D ficam com codigo_qr vazio. Planilhas antigas (código nas 4 linhas) continuam valendo e são acertadas sozinhas.
 *   2.11.0 (2026-11-29) — modelo do caderno: o número vendido é a CARTELA Nº (coluna serie), com Séries A–D (posicao 1–4) de números iguais. Numeração começa em 1000 (NUMERO_INICIAL). Ação reformarCartelas (equipe): simula e, com confirmar=sim, copia a grade da Série A para B, C e D de cada cartela e renumera a partir de 1000, mantendo compradores e códigos do QR. Mensagens falam em "cartela".
 *   2.10.0 (2026-11-29) — caderno A–D: cada GRUPO (coluna serie) tem 4 séries A, B, C e D (posicao 1–4) com a MESMA grade; gerar em lote cria uma grade por grupo (sem repetir entre grupos). Dados do evento (data, local, preço, prêmios de cada série) na aba "Evento": lerEvento (pública) e salvarEvento (equipe). Mensagens falam em "grupo".
 *   2.9.0 (2026-11-01) — cadastro pelo comprador via QR Code: cada série tem um código secreto (coluna codigo_qr); listarCodigosQR (equipe) entrega os códigos; consultarSerieQR e cadastrarPorQR são PÚBLICAS e só funcionam com o código certo da série. Nunca sobrescrevem venda; entram como "a receber".
 *   2.8.0 (2026-11-01) — perfil de vendedor: CPFs listados na aba "Vendedores" só podem consultar série, vender, ver as próprias vendas e desfazer a última venda (desfazerVenda); as demais ações são recusadas. Nova ação meuPerfil.
 *   2.7.0 (2026-11-01) — painel do vendedor: situacaoSeries (livre/vendida, sem dados pessoais), venderSerie (recusa série já vendida, valida celular, grava log na aba Vendas_log) e minhasVendas.
 *   2.6.0 (2026-10-29) — ganhadores: o sorteio de séries também é registrado (fase "sorteio", com prêmio) e listarGanhadores alimenta a tela ganhadores.html.
 *   2.5.0 (2026-10-29) — sorteio por série: marcarSerieSorteada (marca as 4 cartelas) e "sorteada" na lista de séries.
 *   2.4.0 (2026-10-29) — vendas por série: listar (uma linha por série), vender várias séries de uma vez,
 *                        liberar série, coluna vendedor.
 *   2.3.0 (2026-10-28) — registro de ganhadores por rodada e fase (aba "Ganhadores", criada sozinha).
 *   2.2.0 (2026-10-28) — séries: folha com 4 cartelas (colunas serie/posicao); vender por série,
 *                        gerar séries em lote, organizar cartelas existentes, listar para impressão.
 *   2.1.1 (2026-10-28) — ação pública "_info": nome da planilha ligada e nº de linhas por aba (sem dados).
 *   2.1.0 (2026-10-28) — token de acesso (assinado) para ações que gravam ou mostram dados
 *                        pessoais. Desligado por padrão: ligue EXIGIR_TOKEN depois de testar.
 *   2.0.1 (2026-10-26) — doGet único: repassa ?action= (login) para o Auth.gs.
 *   2.0.0 (2026-10-26) — script único na planilha nova: cartelas, patrocinadores e vídeos. */
var VERSAO = '2.12.0 (29/11/2026)';

/* ── Proteção de acesso ───────────────────────────────────────────────
 * false = tudo aberto como antes (modo de transição).
 * true  = as ações em PROTEGIDAS só respondem com um token válido, obtido no login.
 * O token é assinado com um segredo guardado nas "Propriedades do script" (criado sozinho). */
var EXIGIR_TOKEN = true;
var PROTEGIDAS = {
  listarCartelas: 1, buscarCartela: 1, atualizarCartela: 1, cadastrarCartela: 1,
  cadastrarCartelasEmLote: 1, marcarSorteada: 1, resetarSorteios: 1,
  adicionarVideo: 1, removerVideo: 1,
  buscarSerie: 1, atualizarSerie: 1, cadastrarSeriesEmLote: 1, organizarSeries: 1, listarSeries: 1,
  registrarGanhador: 1, listarVendas: 1, liberarSerie: 1, marcarSerieSorteada: 1, listarGanhadores: 1,
  situacaoSeries: 1, venderSerie: 1, minhasVendas: 1, desfazerVenda: 1, meuPerfil: 1,
  listarCodigosQR: 1, salvarEvento: 1, reformarCartelas: 1
};
/* Ações PÚBLICAS (sem login): consultarSerieQR e cadastrarPorQR. Ficam fora de PROTEGIDAS de propósito e dependem do código secreto da série. */
/* Ações que um VENDEDOR (CPF listado na aba "Vendedores") pode usar. Todas as outras protegidas são recusadas para ele. */
var ACOES_VENDEDOR = { situacaoSeries: 1, venderSerie: 1, minhasVendas: 1, desfazerVenda: 1, meuPerfil: 1 };
var ABA_VENDEDORES = 'Vendedores';
var MINUTOS_DESFAZER = 10;
var VENDEDOR_QR = 'Cadastro pelo comprador (QR)';
var LIMITE_QR_POR_MINUTO = 120;
var TOKEN_HORAS_ADMIN = 12; /* administradores não têm prazo de acesso: o token vale 12 h */
var ABA_CARTELAS = 'Cartelas';
var ABA_PATROCINIO = 'Lista_Patrocinio';
var ABA_VIDEOS = 'Videos';
var ABA_GANHADORES = 'Ganhadores';
var ABA_VENDAS_LOG = 'Vendas_log';
var ABA_EVENTO = 'Evento';

/* ───────────── entrada ───────────── */
function doGet(e) {
  var p = (e && e.parameter) || {};
  /* Login e administração de usuários (parâmetro "action") ficam no Auth.gs.
     Este é o ÚNICO doGet do projeto: apague o doGet do Auth.gs (mantenha doPost e handleRequest). */
  if (p.action) return handleRequest(e);
  var out;
  try {
    if (EXIGIR_TOKEN && PROTEGIDAS[p.acao] && !verificarToken_(p.token)) {
      return responder_({
        sucesso: false,
        dados: { mensagem: 'Não autorizado. Faça login novamente.', naoAutorizado: true }
      }, p.callback);
    }
    if (EXIGIR_TOKEN && PROTEGIDAS[p.acao] && !ACOES_VENDEDOR[p.acao]) {
      var quemChama = verificarToken_(p.token);
      if (quemChama && !quemChama.a && ehVendedor_(quemChama.c)) {
        return responder_({
          sucesso: false,
          dados: { mensagem: 'Seu acesso é só para registrar vendas.', perfilRestrito: true }
        }, p.callback);
      }
    }
    switch (p.acao) {
      case 'listarCartelas':          out = ok(listarCartelas_(p)); break;
      case 'buscarCartela':           out = ok(buscarCartela_(p.id)); break;
      case 'atualizarCartela':        out = ok(atualizarCartela_(p)); break;
      case 'cadastrarCartela':        out = ok(cadastrarCartela_(p)); break;
      case 'cadastrarCartelasEmLote': out = ok(cadastrarLote_(p.quantidade)); break;
      case 'buscarSerie':             out = ok(buscarSerie_(p.serie)); break;
      case 'atualizarSerie':          out = ok(atualizarSerie_(p)); break;
      case 'cadastrarSeriesEmLote':   out = ok(cadastrarSeriesLote_(p.quantidade)); break;
      case 'organizarSeries':         out = ok(organizarSeries_(p)); break;
      case 'listarSeries':            out = ok(listarSeries_(p)); break;
      case 'registrarGanhador':       out = ok(registrarGanhador_(p)); break;
      case 'listarGanhadores':        out = ok(listarGanhadores_()); break;
      case 'situacaoSeries':          out = ok(situacaoSeries_(p)); break;
      case 'venderSerie':             out = ok(venderSerie_(p)); break;
      case 'minhasVendas':            out = ok(minhasVendas_(p)); break;
      case 'desfazerVenda':           out = ok(desfazerVenda_(p)); break;
      case 'meuPerfil':               out = ok(meuPerfil_(p)); break;
      case 'listarCodigosQR':         out = ok(listarCodigosQR_(p)); break;
      case 'consultarSerieQR':        out = ok(consultarSerieQR_(p)); break;
      case 'cadastrarPorQR':          out = ok(cadastrarPorQR_(p)); break;
      case 'listarVendas':            out = ok(listarVendas_()); break;
      case 'liberarSerie':            out = ok(liberarSerie_(p)); break;
      case 'marcarSerieSorteada':     out = ok(marcarSerieSorteada_(p.serie)); break;
      case 'marcarSorteada':          out = ok(marcarSorteada_(p.id)); break;
      case 'resetarSorteios':         out = ok(resetarSorteios_()); break;
      case '_info':                   out = ok(info_()); break;
      case 'reformarCartelas':        out = ok(reformarCartelas_(p)); break;
      case 'lerEvento':               out = ok(lerEvento_()); break;
      case 'salvarEvento':            out = ok(salvarEvento_(p)); break;
      case 'listarPatrocinios':       out = listarPatrocinios_(); break;
      case 'listarVideos':            out = ok({ videos: listarVideos_() }); break;
      case 'adicionarVideo':          out = ok(adicionarVideo_(p.titulo, p.videoId)); break;
      case 'removerVideo':            out = ok(removerVideo_(p.videoId)); break;
      default:                        out = { sucesso: true, versao: VERSAO + (EXIGIR_TOKEN ? ' · protegido' : ' · aberto') };
    }
  } catch (err) {
    out = erro(String(err && err.message || err));
  }
  return responder_(out, p.callback);
}

/* ───────────── token de acesso ─────────────
 * Formato: base64url(JSON{c:cpf, a:admin, e:expiraEm}) + '.' + base64url(HMAC-SHA256).
 * gerarToken_ é chamado pelo login (Auth.gs); verificarToken_ confere nas ações protegidas. */
function segredoToken_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('TOKEN_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('TOKEN_SECRET', s);
  }
  return s;
}

function b64url_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function assinar_(texto) {
  return b64url_(Utilities.computeHmacSha256Signature(texto, segredoToken_()));
}

/* expiraEm em milissegundos; sem valor (administrador) = agora + TOKEN_HORAS_ADMIN horas. */
function gerarToken_(cpf, isAdmin, expiraEm) {
  var exp = expiraEm || (Date.now() + TOKEN_HORAS_ADMIN * 3600 * 1000);
  var corpo = b64url_(Utilities.newBlob(JSON.stringify({ c: String(cpf), a: isAdmin ? 1 : 0, e: exp })).getBytes());
  return corpo + '.' + assinar_(corpo);
}

/* Devolve { c, a, e } se o token for autêntico e não tiver expirado; senão null. */
function verificarToken_(token) {
  try {
    var partes = String(token || '').split('.');
    if (partes.length !== 2) return null;
    var esperado = assinar_(partes[0]), dado = partes[1], dif = esperado.length ^ dado.length;
    for (var i = 0; i < esperado.length && i < dado.length; i++) dif |= esperado.charCodeAt(i) ^ dado.charCodeAt(i);
    if (dif !== 0) return null;
    var bytes = Utilities.base64DecodeWebSafe(partes[0] + '===='.slice(partes[0].length % 4 || 4));
    var info = JSON.parse(Utilities.newBlob(bytes).getDataAsString());
    return (info && info.e > Date.now()) ? info : null;
  } catch (err) { return null; }
}

function ok(dados) { return { sucesso: true, dados: dados }; }
function erro(msg) { return { sucesso: false, dados: { mensagem: msg } }; }

/* JSONP quando vier ?callback= (como as telas chamam); JSON puro nos demais casos. */
function responder_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback && /^[A-Za-z0-9_$.]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/* ───────────── utilitários de planilha ───────────── */
function aba_(nome) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!sh) throw new Error('Aba "' + nome + '" não encontrada na planilha.');
  return sh;
}

/* { colunas: {nome: índice 0-based}, linhas: matriz de valores (sem cabeçalho) } */
function ler_(sh) {
  var ult = sh.getLastRow(), larg = sh.getLastColumn();
  if (larg < 1) return { colunas: {}, linhas: [] };
  var tudo = sh.getRange(1, 1, Math.max(ult, 1), larg).getValues();
  var colunas = {};
  tudo[0].forEach(function (h, i) { colunas[String(h).trim()] = i; });
  return { colunas: colunas, linhas: tudo.slice(1) };
}

function col_(d, nome) {
  if (!(nome in d.colunas)) throw new Error('Coluna "' + nome + '" não existe no cabeçalho.');
  return d.colunas[nome];
}

function simNao_(v) {
  var s = String(v).trim().toUpperCase();
  return !(s === 'NAO' || s === 'NÃO' || s === 'FALSE' || s === '0');
}
function bool_(v) { return v === true || String(v).trim().toUpperCase() === 'TRUE'; }
function dataTxt_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Sao_Paulo', 'yyyy-MM-dd');
  return String(v || '');
}
function json_(v, padrao) { try { return JSON.parse(v); } catch (e) { return padrao; } }

function comLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/* Diagnóstico: qual planilha está ligada a este script e quantas linhas (sem o cabeçalho) cada aba tem. */
function info_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    planilha: ss.getName(),
    abas: ss.getSheets().map(function (s) {
      return { nome: s.getName(), linhas: Math.max(0, s.getLastRow() - 1) };
    })
  };
}

/* ───────────── cartelas ───────────── */
function cartelaDeLinha_(d, l) {
  var c = d.colunas;
  return {
    id: Number(l[c.id_cartela]),
    comprador: String(l[c.comprador_nome] || ''),
    telefone: String(l[c.comprador_telefone] || ''),
    paga: bool_(l[c.paga]),
    dataVenda: dataTxt_(l[c.data_venda]),
    numeros: json_(l[c.numeros_json], []),
    grade: json_(l[c.grade_json], []),
    sorteada: bool_(l[c.sorteada]),
    serie: c.serie === undefined ? null : (Number(l[c.serie]) || null),
    posicao: c.posicao === undefined ? null : (Number(l[c.posicao]) || null),
    vendedor: c.vendedor === undefined ? '' : String(l[c.vendedor] || '')
  };
}

function listarCartelas_(p) {
  var d = ler_(aba_(ABA_CARTELAS));
  var idc = col_(d, 'id_cartela');
  var linhas = d.linhas.filter(function (l) { return l[idc] !== ''; });
  var limite = Math.max(1, Math.min(1000, parseInt(p.limite, 10) || 500));
  var pagina = Math.max(1, parseInt(p.pagina, 10) || 1);
  var total = linhas.length;
  var totalPaginas = Math.max(1, Math.ceil(total / limite));
  var fatia = linhas.slice((pagina - 1) * limite, pagina * limite);
  return {
    cartelas: fatia.map(function (l) { return cartelaDeLinha_(d, l); }),
    totalCartelas: total,
    totalPaginas: totalPaginas,
    pagina: pagina,
    temProxima: pagina < totalPaginas
  };
}

/* Retorna {sh, d, linha(1-based na planilha)} ou lança erro. */
function achar_(id) {
  var sh = aba_(ABA_CARTELAS);
  var d = ler_(sh);
  var idc = col_(d, 'id_cartela');
  for (var i = 0; i < d.linhas.length; i++) {
    if (String(d.linhas[i][idc]) === String(id)) return { sh: sh, d: d, i: i, linha: i + 2 };
  }
  throw new Error('Cartela #' + id + ' não encontrada.');
}

function buscarCartela_(id) {
  var r = achar_(id);
  return { cartela: cartelaDeLinha_(r.d, r.d.linhas[r.i]) };
}

function atualizarCartela_(p) {
  return comLock_(function () {
    var r = achar_(p.id);
    gravarVenda_(r.sh, r.linha, r.d.colunas, p);
    return { id: Number(p.id) };
  });
}

function marcarSorteada_(id) {
  return comLock_(function () {
    var r = achar_(id);
    var col = col_(r.d, 'sorteada') + 1;
    r.sh.getRange(r.linha, col).setValue(true);
    return { id: Number(id) };
  });
}

function resetarSorteios_() {
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    var col = col_(d, 'sorteada') + 1;
    var n = d.linhas.length;
    if (n > 0) {
      var falsos = [];
      for (var i = 0; i < n; i++) falsos.push([false]);
      sh.getRange(2, col, n, 1).setValues(falsos);
    }
    return { mensagem: n + ' cartelas voltaram a ficar disponíveis.' };
  });
}

function proximoId_(d) {
  var idc = col_(d, 'id_cartela');
  var max = 10000;
  d.linhas.forEach(function (l) { var v = Number(l[idc]); if (v > max) max = v; });
  return max + 1;
}

function linhaNova_(d, id, numeros, grade, serie, posicao) {
  var linha = new Array(Object.keys(d.colunas).length);
  for (var i = 0; i < linha.length; i++) linha[i] = '';
  var c = d.colunas;
  linha[c.id_cartela] = id;
  linha[c.paga] = false;
  linha[c.numeros_json] = JSON.stringify(numeros);
  linha[c.grade_json] = JSON.stringify(grade);
  linha[c.data_cadastro] = new Date().toISOString();
  linha[c.sorteada] = false;
  if (serie && c.serie !== undefined) linha[c.serie] = serie;
  if (posicao && c.posicao !== undefined) linha[c.posicao] = posicao;
  return linha;
}

function cadastrarCartela_(p) {
  return comLock_(function () {
    var numeros = json_(p.numeros, null), grade = json_(p.grade, null);
    if (!numeros || numeros.length !== 24 || !grade || grade.length !== 5) {
      throw new Error('Cartela inválida: precisa de 24 números e grade 5x5.');
    }
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    var id = proximoId_(d);
    sh.appendRow(linhaNova_(d, id, numeros, grade));
    return { id: id };
  });
}

/* Gera 5 colunas (B 1-15, I 16-30, N 31-45, G 46-60, O 61-75); centro vazio. */
function gerarCartela_() {
  var cols = [];
  for (var c = 0; c < 5; c++) {
    var pool = [];
    for (var n = c * 15 + 1; n <= c * 15 + 15; n++) pool.push(n);
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    cols.push(pool.slice(0, c === 2 ? 4 : 5));
  }
  var grade = [], numeros = [];
  for (var r = 0; r < 5; r++) {
    var linha = [];
    for (var cc = 0; cc < 5; cc++) {
      var v;
      if (cc === 2) v = r === 2 ? null : cols[2][r < 2 ? r : r - 1];
      else v = cols[cc][r];
      linha.push(v);
      if (v !== null) numeros.push(v);
    }
    grade.push(linha);
  }
  numeros.sort(function (a, b) { return a - b; });
  return { numeros: numeros, grade: grade };
}

function cadastrarLote_(quantidade) {
  var qtd = parseInt(quantidade, 10);
  if (!qtd || qtd < 1 || qtd > 20000) throw new Error('Quantidade inválida (1 a 20000).');
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    var usadas = {};
    d.linhas.forEach(function (l) { usadas[String(l[d.colunas.numeros_json])] = true; });
    var primeiro = proximoId_(d), id = primeiro, linhas = [], tentativas = 0;
    while (linhas.length < qtd) {
      if (++tentativas > qtd * 20) throw new Error('Não foi possível gerar cartelas únicas.');
      var c = gerarCartela_();
      var chave = JSON.stringify(c.numeros);
      if (usadas[chave]) continue;
      usadas[chave] = true;
      linhas.push(linhaNova_(d, id++, c.numeros, c.grade));
    }
    sh.getRange(sh.getLastRow() + 1, 1, linhas.length, linhas[0].length).setValues(linhas);
    return { total: linhas.length, primeiroId: primeiro, ultimoId: id - 1 };
  });
}

/* ───────────── séries (uma folha impressa = 4 cartelas) ─────────────
 * Colunas "serie" e "posicao" (1 a 4) na aba Cartelas. Cada cartela mantém o próprio número.
 * A venda é feita pela série inteira; quina e cartela cheia continuam por cartela. */
var CARTELAS_POR_SERIE = 4;
var NUMERO_INICIAL = 1000; /* a primeira cartela (caderno) é a Nº 1000 */

/* Grava nome, telefone, pagamento e data da venda numa linha da aba Cartelas. */
function gravarVenda_(sh, linha, c, p) {
  sh.getRange(linha, c.comprador_nome + 1).setValue(p.nome || '');
  sh.getRange(linha, c.comprador_telefone + 1).setNumberFormat('@').setValue(p.telefone || '');
  sh.getRange(linha, c.paga + 1).setValue(String(p.paga) === 'true');
  sh.getRange(linha, c.data_venda + 1).setNumberFormat('@').setValue(p.dataVenda || '');
}

/* Cria as colunas serie e posicao no fim do cabeçalho, se ainda não existirem. */
function garantirColunasSerie_(sh) {
  var d = ler_(sh), col = sh.getLastColumn();
  ['serie', 'posicao'].forEach(function (nome) {
    if (!(nome in d.colunas)) { col++; sh.getRange(1, col).setValue(nome); }
  });
}

function exigirSerie_(d) {
  if (!('serie' in d.colunas) || !('posicao' in d.colunas)) {
    throw new Error('A aba Cartelas ainda não tem cartelas numeradas. Use "Gerar cartelas" no Cadastro.');
  }
}

/* Cartelas de uma série, em ordem de posição. */
function buscarSerie_(serie) {
  var n = Number(serie);
  if (!n) throw new Error('Informe o número da cartela.');
  var d = ler_(aba_(ABA_CARTELAS));
  exigirSerie_(d);
  var cs = d.colunas.serie;
  var cartelas = d.linhas
    .filter(function (l) { return Number(l[cs]) === n; })
    .map(function (l) { return cartelaDeLinha_(d, l); })
    .sort(function (a, b) { return a.posicao - b.posicao; });
  if (!cartelas.length) throw new Error('Cartela ' + n + ' não encontrada.');
  var vendidas = cartelas.filter(function (c) { return c.comprador; }).length;
  return { serie: n, cartelas: cartelas, vendidas: vendidas, completa: cartelas.length === CARTELAS_POR_SERIE };
}

/* Cria uma coluna no fim do cabeçalho se ainda não existir (ex.: vendedor). */
function garantirColuna_(sh, nome) {
  var d = ler_(sh);
  if (!(nome in d.colunas)) sh.getRange(1, sh.getLastColumn() + 1).setValue(nome);
}

/* "7, 12, 15-18" ou "15 a 18" → [7, 12, 15, 16, 17, 18] (sem repetir). */
function parseSeries_(txt) {
  var t = String(txt || '').replace(/\s+a\s+/gi, '-').replace(/\s*-\s*/g, '-');
  var out = [], vistos = {};
  t.split(/[,;\s]+/).forEach(function (parte) {
    if (!parte) return;
    var m = parte.match(/^(\d+)-(\d+)$/);
    if (m) {
      var a = Number(m[1]), b = Number(m[2]);
      if (a < 1 || a > b || b - a > 500) throw new Error('Intervalo inválido: ' + parte);
      for (var i = a; i <= b; i++) if (!vistos[i]) { vistos[i] = 1; out.push(i); }
    } else if (/^\d+$/.test(parte) && Number(parte) > 0) {
      var n = Number(parte);
      if (!vistos[n]) { vistos[n] = 1; out.push(n); }
    } else {
      throw new Error('Número de cartela inválido: ' + parte);
    }
  });
  if (!out.length) throw new Error('Informe o número da cartela.');
  return out;
}

/* { serie: [índices das linhas em d.linhas] } só para as séries pedidas. */
function linhasPorSerie_(d, lista) {
  var quer = {}, mapa = {};
  lista.forEach(function (s) { quer[s] = 1; mapa[s] = []; });
  d.linhas.forEach(function (l, i) {
    var s = Number(l[d.colunas.serie]) || 0;
    if (quer[s]) mapa[s].push(i);
  });
  return mapa;
}

/* Grava (ou limpa) os dados de venda nas linhas indicadas, escrevendo coluna por coluna. */
function aplicarVenda_(sh, d, idx, p) {
  var c = d.colunas, n = d.linhas.length, alvo = {};
  idx.forEach(function (i) { alvo[i] = true; });
  function coluna(col, valor, texto, ehData) {
    var arr = [];
    for (var i = 0; i < n; i++) {
      var v = alvo[i] ? valor : d.linhas[i][col];
      arr.push([ehData && v instanceof Date ? dataTxt_(v) : v]);
    }
    var r = sh.getRange(2, col + 1, n, 1);
    if (texto) r.setNumberFormat('@');
    r.setValues(arr);
  }
  coluna(c.comprador_nome, p.nome || '');
  coluna(c.comprador_telefone, p.telefone || '', true);
  coluna(c.paga, String(p.paga) === 'true');
  coluna(c.data_venda, p.dataVenda || '', true, true);
  if (c.vendedor !== undefined && p.vendedor !== undefined) coluna(c.vendedor, p.vendedor || '');
}

/* Vende (ou atualiza) uma ou várias séries de uma vez: "7", "7, 12", "15-18".
 * Com checar=sim, se alguma já tiver comprador devolve { confirmar: true, jaVendidas } sem gravar;
 * repita com sobrescrever=sim para gravar mesmo assim. */
function atualizarSerie_(p) {
  var lista = parseSeries_(p.serie);
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    if (p.vendedor !== undefined) garantirColuna_(sh, 'vendedor');
    var d = ler_(sh);
    exigirSerie_(d);
    var mapa = linhasPorSerie_(d, lista);
    var faltam = lista.filter(function (s) { return !mapa[s].length; });
    if (faltam.length) throw new Error('Cartela(s) não encontrada(s): ' + faltam.join(', '));
    if (String(p.checar) === 'sim' && String(p.sobrescrever) !== 'sim') {
      var ja = lista.filter(function (s) {
        return mapa[s].some(function (i) { return String(d.linhas[i][d.colunas.comprador_nome]).trim() !== ''; });
      });
      if (ja.length) return { confirmar: true, jaVendidas: ja };
    }
    var idx = [];
    lista.forEach(function (s) { idx = idx.concat(mapa[s]); });
    aplicarVenda_(sh, d, idx, p);
    return {
      series: lista, serie: lista[0],
      cartelas: idx.map(function (i) { return Number(d.linhas[i][d.colunas.id_cartela]); })
    };
  });
}

/* Libera a(s) série(s): apaga comprador, telefone, pagamento, data e vendedor. Não mexe no sorteio. */
function liberarSerie_(p) {
  var lista = parseSeries_(p.serie);
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    exigirSerie_(d);
    var mapa = linhasPorSerie_(d, lista);
    var faltam = lista.filter(function (s) { return !mapa[s].length; });
    if (faltam.length) throw new Error('Cartela(s) não encontrada(s): ' + faltam.join(', '));
    var idx = [];
    lista.forEach(function (s) { idx = idx.concat(mapa[s]); });
    aplicarVenda_(sh, d, idx, { nome: '', telefone: '', paga: 'false', dataVenda: '', vendedor: '' });
    return { series: lista, cartelas: idx.length };
  });
}

/* Sorteio de prêmios por série: marca as cartelas da série como sorteadas (uma série não sai duas vezes). */
function marcarSerieSorteada_(serie) {
  var n = Number(serie);
  if (!n) throw new Error('Informe o número da cartela.');
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    exigirSerie_(d);
    var mapa = linhasPorSerie_(d, [n]);
    if (!mapa[n].length) throw new Error('Cartela ' + n + ' não encontrada.');
    var col = col_(d, 'sorteada') + 1;
    mapa[n].forEach(function (i) { sh.getRange(i + 2, col).setValue(true); });
    return { serie: n, cartelas: mapa[n].map(function (i) { return Number(d.linhas[i][d.colunas.id_cartela]); }) };
  });
}

/* Uma linha por série, para a tela de vendas. */
function listarVendas_() {
  var d = ler_(aba_(ABA_CARTELAS));
  exigirSerie_(d);
  var c = d.colunas, mapa = {}, semSerie = 0;
  d.linhas.forEach(function (l) {
    if (l[c.id_cartela] === '') return;
    var s = Number(l[c.serie]) || 0;
    if (!s) { semSerie++; return; }
    (mapa[s] = mapa[s] || []).push(cartelaDeLinha_(d, l));
  });
  var vend = {};
  var series = Object.keys(mapa).map(Number).sort(function (a, b) { return a - b; }).map(function (s) {
    var cs = mapa[s].sort(function (a, b) { return a.posicao - b.posicao; });
    var comp = cs.filter(function (x) { return x.comprador; });
    var base = comp[0] || cs[0];
    var paga = comp.length > 0 && comp.every(function (x) { return x.paga; });
    var situacao = comp.length === 0 ? 'livre' : comp.length < cs.length ? 'parcial' : (paga ? 'paga' : 'pendente');
    if (comp.length && base.vendedor) vend[base.vendedor] = 1;
    return {
      serie: s, cartelas: cs.map(function (x) { return x.id; }), vendidas: comp.length, total: cs.length,
      comprador: comp.length ? base.comprador : '', telefone: comp.length ? base.telefone : '',
      paga: paga, dataVenda: comp.length ? base.dataVenda : '', vendedor: comp.length ? (base.vendedor || '') : '',
      situacao: situacao,
      sorteada: cs.some(function (x) { return x.sorteada; })
    };
  });
  return { series: series, semSerie: semSerie, vendedores: Object.keys(vend).sort() };
}


/* Reforma a aba Cartelas para o modelo do caderno:
 *  - cada número (coluna serie) fica com as Séries A, B, C e D iguais: B, C e D recebem a grade da Série A (posicao 1);
 *  - os números passam a ser 1000, 1001, ... na ordem atual;
 *  - comprador, telefone, pagamento, vendedor, sorteada e código do QR de cada linha são mantidos.
 * Sem "confirmar=sim" só simula. Linhas sem número (serie vazia) não são tocadas. Rodar de novo não muda nada. */
function reformarCartelas_(p) {
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    exigirSerie_(d);
    var c = d.colunas, n = d.linhas.length;
    var porNumero = {}, semNumero = 0;
    d.linhas.forEach(function (l, i) {
      if (l[c.id_cartela] === '') return;
      var s = Number(l[c.serie]) || 0;
      if (!s) { semNumero++; return; }
      (porNumero[s] = porNumero[s] || []).push(i);
    });
    var antigos = Object.keys(porNumero).map(Number).sort(function (a, b) { return a - b; });
    var vendidas = 0, incompletas = [], diferentes = 0, usadas = {}, repetidas = 0;
    antigos.forEach(function (s) {
      var idx = porNumero[s];
      if (idx.some(function (i) { return String(d.linhas[i][c.comprador_nome] || '').trim(); })) vendidas++;
      if (idx.length !== CARTELAS_POR_SERIE) incompletas.push(s);
      var a = idx.filter(function (i) { return Number(d.linhas[i][c.posicao]) === 1; })[0];
      if (a === undefined) a = idx[0];
      if (idx.some(function (i) { return String(d.linhas[i][c.numeros_json]) !== String(d.linhas[a][c.numeros_json]); })) diferentes++;
      var k = String(d.linhas[a][c.numeros_json]);
      if (usadas[k]) repetidas++; else usadas[k] = 1;
    });
    var resumo = {
      simulacao: String(p.confirmar) !== 'sim', total: antigos.length, vendidas: vendidas,
      comNumerosDiferentes: diferentes, incompletas: incompletas, semNumero: semNumero,
      deAntigo: antigos[0] || null, ateAntigo: antigos[antigos.length - 1] || null,
      primeiraNova: antigos.length ? NUMERO_INICIAL : null, ultimaNova: antigos.length ? NUMERO_INICIAL + antigos.length - 1 : null
    };
    if (resumo.simulacao || !antigos.length) return resumo;

    var serieCol = [], numCol = [], gradeCol = [];
    for (var i = 0; i < n; i++) { serieCol.push([d.linhas[i][c.serie]]); numCol.push([d.linhas[i][c.numeros_json]]); gradeCol.push([d.linhas[i][c.grade_json]]); }
    var vistos = {};
    antigos.forEach(function (s, j) {
      var idx = porNumero[s];
      var a = idx.filter(function (x) { return Number(d.linhas[x][c.posicao]) === 1; })[0];
      if (a === undefined) a = idx[0];
      var nums = d.linhas[a][c.numeros_json], grade = d.linhas[a][c.grade_json];
      if (vistos[String(nums)]) { /* duas cartelas com a mesma Série A: a segunda ganha números novos */
        var g; do { g = gerarCartela_(); } while (vistos[JSON.stringify(g.numeros)] || usadas[JSON.stringify(g.numeros)]);
        nums = JSON.stringify(g.numeros); grade = JSON.stringify(g.grade);
      }
      vistos[String(nums)] = 1;
      idx.forEach(function (x) { serieCol[x] = [NUMERO_INICIAL + j]; numCol[x] = [nums]; gradeCol[x] = [grade]; });
    });
    sh.getRange(2, c.serie + 1, n, 1).setValues(serieCol);
    sh.getRange(2, c.numeros_json + 1, n, 1).setValues(numCol);
    sh.getRange(2, c.grade_json + 1, n, 1).setValues(gradeCol);
    return resumo;
  });
}

/* Dá série às cartelas que ainda não têm, em blocos de 4 por ordem de número.
 * Sem "confirmar=sim" só simula (não grava nada). Sobras (menos de 4) ficam sem série. */
function organizarSeries_(p) {
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var confirmar = String(p.confirmar) === 'sim';
    if (confirmar) garantirColunasSerie_(sh);
    var d = ler_(sh);
    var ic = col_(d, 'id_cartela');
    var temColunas = ('serie' in d.colunas) && ('posicao' in d.colunas);
    var maxSerie = 0, livres = [];
    d.linhas.forEach(function (l, i) {
      if (l[ic] === '') return;
      var s = temColunas ? Number(l[d.colunas.serie]) || 0 : 0;
      if (s > maxSerie) maxSerie = s;
      if (!s) livres.push({ i: i, id: Number(l[ic]) });
    });
    livres.sort(function (a, b) { return a.id - b.id; });
    var blocos = Math.floor(livres.length / CARTELAS_POR_SERIE);
    var resumo = {
      simulacao: !confirmar, series: blocos, primeiraSerie: maxSerie + 1,
      ultimaSerie: maxSerie + blocos, cartelasSemSerie: livres.length - blocos * CARTELAS_POR_SERIE
    };
    if (!confirmar || !blocos) return resumo;

    var n = d.linhas.length, cs = d.colunas.serie, cp = d.colunas.posicao;
    var serieCol = [], posCol = [];
    for (var i = 0; i < n; i++) { serieCol.push([d.linhas[i][cs]]); posCol.push([d.linhas[i][cp]]); }
    for (var b = 0; b < blocos; b++) {
      for (var k = 0; k < CARTELAS_POR_SERIE; k++) {
        var x = livres[b * CARTELAS_POR_SERIE + k];
        serieCol[x.i] = [maxSerie + 1 + b];
        posCol[x.i] = [k + 1];
      }
    }
    sh.getRange(2, cs + 1, n, 1).setValues(serieCol);
    sh.getRange(2, cp + 1, n, 1).setValues(posCol);
    codigosQR_(sh, null); /* o QR Code de cada série nasce junto com ela */
    resumo.qrGerados = true;
    return resumo;
  });
}

/* Gera "quantidade" cartelas novas (Nº a partir de 1000). Cada cartela = 4 séries (A, B, C, D) com a MESMA grade; cartelas diferentes nunca repetem a grade. */
function cadastrarSeriesLote_(quantidade) {
  var qtd = parseInt(quantidade, 10);
  if (!qtd || qtd < 1 || qtd > 5000) throw new Error('Quantidade inválida (1 a 5000 cartelas).');
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    garantirColunasSerie_(sh);
    var d = ler_(sh);
    var usadas = {}, maxSerie = 0;
    d.linhas.forEach(function (l) {
      usadas[String(l[d.colunas.numeros_json])] = true;
      var s = Number(l[d.colunas.serie]) || 0;
      if (s > maxSerie) maxSerie = s;
    });
    if (maxSerie < NUMERO_INICIAL - 1) maxSerie = NUMERO_INICIAL - 1;
    var primeiroId = proximoId_(d), id = primeiroId, linhas = [], tentativas = 0;
    for (var s = 1; s <= qtd; s++) {
      var c;
      do {
        if (++tentativas > qtd * 20) throw new Error('Não foi possível gerar cartelas únicas.');
        c = gerarCartela_();
      } while (usadas[JSON.stringify(c.numeros)]);
      usadas[JSON.stringify(c.numeros)] = true;
      for (var pos = 1; pos <= CARTELAS_POR_SERIE; pos++) linhas.push(linhaNova_(d, id++, c.numeros, c.grade, maxSerie + s, pos));
    }
    sh.getRange(sh.getLastRow() + 1, 1, linhas.length, linhas[0].length).setValues(linhas);
    codigosQR_(sh, null); /* o QR Code de cada série nasce junto com ela */
    return {
      qrGerados: true,
      totalSeries: qtd, totalCartelas: linhas.length,
      primeiraSerie: maxSerie + 1, ultimaSerie: maxSerie + qtd, primeiroId: primeiroId, ultimoId: id - 1
    };
  });
}

/* Séries com a grade de cada cartela (para imprimir as folhas). de/ate = intervalo de séries. */
function listarSeries_(p) {
  var d = ler_(aba_(ABA_CARTELAS));
  exigirSerie_(d);
  var de = Number(p.de) || 1, ate = Number(p.ate) || 1e9, mapa = {};
  d.linhas.forEach(function (l) {
    var s = Number(l[d.colunas.serie]) || 0;
    if (!s || s < de || s > ate) return;
    var c = cartelaDeLinha_(d, l);
    (mapa[s] = mapa[s] || []).push({ id: c.id, posicao: c.posicao, grade: c.grade, comprador: c.comprador });
  });
  var series = Object.keys(mapa).map(Number).sort(function (a, b) { return a - b; }).map(function (s) {
    return { serie: s, cartelas: mapa[s].sort(function (a, b) { return a.posicao - b.posicao; }) };
  });
  return { total: series.length, series: series };
}

/* ───────────── dados do evento (aba "Evento": chave | valor) ─────────────
 * Aparecem no caderno impresso e no Painel. lerEvento é pública (são dados de divulgação);
 * salvarEvento é da equipe (vendedor não pode). Chaves fora da lista são ignoradas. */
var EVENTO_PADRAO = {
  titulo: 'SHOW de PRÊMIOS', paroquia: 'PARÓQUIA SAGRADO CORAÇÃO DE JESUS – MARÍLIA / SP',
  dia: 'DOMINGO', data: '', hora: '14H00', local: 'ESPAÇO ELENA GUERRA',
  preco: 'R$ 30,00', premioTotal: 'R$ 8.000,00', quina: 'BRINDE',
  premioA: 'R$ 500,00', premioB: '', premioC: '', premioD: 'R$ 5.000,00'
};
function lerEvento_() {
  var out = {};
  Object.keys(EVENTO_PADRAO).forEach(function (k) { out[k] = EVENTO_PADRAO[k]; });
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_EVENTO);
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (l) {
      var k = String(l[0]).trim();
      if (k in EVENTO_PADRAO) out[k] = String(l[1] == null ? '' : l[1]);
    });
  }
  return { evento: out };
}
function salvarEvento_(p) {
  return comLock_(function () {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(ABA_EVENTO);
    if (!sh) { sh = ss.insertSheet(ABA_EVENTO); sh.getRange(1, 1, 1, 2).setValues([['chave', 'valor']]); }
    var atual = lerEvento_().evento;
    Object.keys(EVENTO_PADRAO).forEach(function (k) {
      if (p[k] !== undefined) atual[k] = limparNome_(p[k]).slice(0, 90);
    });
    var linhas = Object.keys(EVENTO_PADRAO).map(function (k) { return [k, atual[k]]; });
    sh.getRange(2, 1, linhas.length, 2).setNumberFormat('@').setValues(linhas);
    return { evento: atual };
  });
}

/* ───────────── painel do vendedor ─────────────
 * Três ações para a tela vendedor.html: ver se a série está livre (sem mostrar dados de ninguém),
 * vender (nunca sobrescreve uma venda existente) e listar as vendas de um vendedor. */
function limparNome_(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }
function soDigitos_(t) { return String(t == null ? '' : t).replace(/\D/g, ''); }
function semAcento_(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
function formatarTelefone_(dig) {
  if (dig.length === 11) return '(' + dig.slice(0, 2) + ') ' + dig.slice(2, 7) + '-' + dig.slice(7);
  return '(' + dig.slice(0, 2) + ') ' + dig.slice(2, 6) + '-' + dig.slice(6);
}
function temComprador_(d, i) { return String(d.linhas[i][d.colunas.comprador_nome]).trim() !== ''; }

/* Para cada série pedida: existe? livre, parcial ou vendida? quais cartelas. Sem nome nem telefone. */
function situacaoSeries_(p) {
  var lista = parseSeries_(p.serie);
  if (lista.length > 50) throw new Error('Consulte até 50 cartelas por vez.');
  var d = ler_(aba_(ABA_CARTELAS));
  exigirSerie_(d);
  var mapa = linhasPorSerie_(d, lista);
  return {
    series: lista.map(function (s) {
      var idx = mapa[s];
      if (!idx.length) return { serie: s, existe: false };
      var vend = idx.filter(function (i) { return temComprador_(d, i); }).length;
      return {
        serie: s, existe: true,
        situacao: vend === 0 ? 'livre' : vend < idx.length ? 'parcial' : 'vendida',
        cartelas: idx.map(function (i) { return Number(d.linhas[i][d.colunas.id_cartela]); })
      };
    })
  };
}

function abaVendasLog_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ABA_VENDAS_LOG);
  if (!sh) {
    sh = ss.insertSheet(ABA_VENDAS_LOG);
    sh.appendRow(['data_hora', 'series', 'cartelas', 'comprador', 'telefone', 'vendedor', 'pago', 'registrado_por']);
    sh.setFrozenRows(1);
  }
  return sh;
}

/* Registra a venda de uma ou mais séries. Tudo ou nada: se alguma série não existir ou já tiver
 * comprador, nada é gravado. Não sobrescreve venda existente (para isso, use Vendas por Série). */
function venderSerie_(p) {
  var nome = limparNome_(p.nome), vendedor = limparNome_(p.vendedor), dig = soDigitos_(p.telefone);
  if (!nome) throw new Error('Informe o nome do comprador.');
  if (nome.length > 80) throw new Error('O nome do comprador pode ter até 80 letras.');
  if (/^[=+\-@]/.test(nome) || /^[=+\-@]/.test(vendedor)) throw new Error('O nome não pode começar com = + - ou @.');
  if (dig.length < 10 || dig.length > 11) throw new Error('Celular inválido. Digite o DDD e o número (10 ou 11 dígitos).');
  if (!vendedor) throw new Error('Informe o nome do vendedor.');
  if (vendedor.length > 60) throw new Error('O nome do vendedor pode ter até 60 letras.');
  var paga = String(p.paga);
  if (paga !== 'true' && paga !== 'false') throw new Error('Informe se o pagamento já foi recebido.');
  var lista = parseSeries_(p.serie);
  if (lista.length > 20) throw new Error('Registre até 20 cartelas por vez.');
  var telefone = formatarTelefone_(dig);
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    garantirColuna_(sh, 'vendedor');
    var d = ler_(sh);
    exigirSerie_(d);
    var mapa = linhasPorSerie_(d, lista);
    var faltam = lista.filter(function (s) { return !mapa[s].length; });
    if (faltam.length) throw new Error('Cartela(s) não encontrada(s): ' + faltam.join(', ') + '. Nada foi gravado.');
    var ocupadas = lista.filter(function (s) { return mapa[s].some(function (i) { return temComprador_(d, i); }); });
    if (ocupadas.length) throw new Error('Cartela(s) já vendida(s): ' + ocupadas.join(', ') + '. Nada foi gravado. Confira o número ou fale com a coordenação.');
    var idx = [];
    lista.forEach(function (s) { idx = idx.concat(mapa[s]); });
    var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
    aplicarVenda_(sh, d, idx, { nome: nome, telefone: telefone, paga: paga, dataVenda: hoje, vendedor: vendedor });
    var cartelas = idx.map(function (i) { return Number(d.linhas[i][d.colunas.id_cartela]); });
    var info = verificarToken_(p.token);
    var quem = info ? '***' + String(info.c).slice(-4) : '';
    abaVendasLog_().appendRow([
      Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'),
      lista.join(', '), cartelas.join(' · '), nome, telefone, vendedor, paga === 'true' ? 'sim' : 'não', quem
    ]);
    return { series: lista, cartelas: cartelas, comprador: nome, telefone: telefone, vendedor: vendedor, paga: paga === 'true', dataVenda: hoje };
  });
}

/* Séries vendidas por um vendedor (nome sem acento nem maiúsculas), mais recentes primeiro. */
function minhasVendas_(p) {
  var quem = semAcento_(p.vendedor);
  if (!quem) throw new Error('Informe o vendedor.');
  var minhas = listarVendas_().series.filter(function (s) { return s.comprador && semAcento_(s.vendedor) === quem; });
  minhas.sort(function (a, b) { return a.dataVenda < b.dataVenda ? 1 : a.dataVenda > b.dataVenda ? -1 : b.serie - a.serie; });
  var pagas = minhas.filter(function (s) { return s.paga; }).length;
  return {
    vendedor: limparNome_(p.vendedor), total: minhas.length, pagas: pagas, aReceber: minhas.length - pagas,
    series: minhas.map(function (s) { return { serie: s.serie, cartelas: s.cartelas, comprador: s.comprador, telefone: s.telefone, paga: s.paga, dataVenda: s.dataVenda }; })
  };
}

/* Perfil: CPF listado na aba "Vendedores" (coluna cpf) = vendedor. Administrador nunca é restrito. */
function abaVendedores_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ABA_VENDEDORES);
  if (!sh) {
    sh = ss.insertSheet(ABA_VENDEDORES);
    sh.appendRow(['cpf', 'nome']);
    sh.setFrozenRows(1);
  }
  return sh;
}
function ehVendedor_(cpf) {
  var dig = soDigitos_(cpf);
  if (!dig) return false;
  var cache = null, chave = 'vend_' + dig;
  try { cache = CacheService.getScriptCache(); var c = cache.get(chave); if (c !== null) return c === '1'; } catch (e) { cache = null; }
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_VENDEDORES);
  var eh = false;
  if (sh && sh.getLastRow() > 1) {
    var v = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues();
    for (var i = 0; i < v.length; i++) if (soDigitos_(v[i][0]) === dig) { eh = true; break; }
  }
  try { if (cache) cache.put(chave, eh ? '1' : '0', 60); } catch (e) {}
  return eh;
}
function meuPerfil_(p) {
  abaVendedores_(); /* cria a aba na primeira vez, para o coordenador encontrá-la pronta */
  var info = verificarToken_(p.token);
  var vend = !!(info && !info.a && ehVendedor_(info.c));
  return { perfil: vend ? 'vendedor' : 'equipe' };
}

/* "dd/MM/yyyy HH:mm:ss" (horário de Brasília) → minutos desde 1970, para comparar sem depender do fuso do projeto. */
function minutosDoTexto_(t) {
  var m = String(t).match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6])) / 60000;
}

/* Desfaz a venda que o PRÓPRIO vendedor acabou de registrar (até MINUTOS_DESFAZER minutos depois).
 * Vendas antigas ou de outras pessoas só a coordenação libera (Vendas por Série). */
function desfazerVenda_(p) {
  var lista = parseSeries_(p.serie);
  var quem = semAcento_(p.vendedor);
  if (!quem) throw new Error('Informe o vendedor.');
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    var d = ler_(sh);
    exigirSerie_(d);
    var mapa = linhasPorSerie_(d, lista);
    var faltam = lista.filter(function (s) { return !mapa[s].length; });
    if (faltam.length) throw new Error('Cartela(s) não encontrada(s): ' + faltam.join(', ') + '.');
    var log = abaVendasLog_();
    var linhasLog = log.getLastRow() > 1 ? log.getRange(2, 1, log.getLastRow() - 1, 7).getDisplayValues() : [];
    var agora = minutosDoTexto_(Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'));
    var motivo = 'Só dá para desfazer a sua própria venda, em até ' + MINUTOS_DESFAZER + ' minutos. Fale com a coordenação.';
    lista.forEach(function (s) {
      var idx = mapa[s];
      var meus = idx.every(function (i) { return semAcento_(d.linhas[i][d.colunas.vendedor]) === quem && temComprador_(d, i); });
      if (!meus) throw new Error('A cartela ' + s + ' não é uma venda sua. ' + motivo);
      var recente = false;
      for (var k = linhasLog.length - 1; k >= 0 && !recente; k--) {
        var l = linhasLog[k];
        if (l[6] === 'desfeita') continue;
        var series = String(l[1]).split(/[,\s]+/).filter(Boolean).map(Number);
        if (series.indexOf(s) < 0) continue;
        var t = minutosDoTexto_(l[0]);
        recente = semAcento_(l[5]) === quem && t !== null && agora !== null && agora - t <= MINUTOS_DESFAZER;
        break; /* só a venda mais recente dessa série conta */
      }
      if (!recente) throw new Error('A venda da cartela ' + s + ' passou do prazo. ' + motivo);
    });
    var idxs = [];
    lista.forEach(function (s) { idxs = idxs.concat(mapa[s]); });
    aplicarVenda_(sh, d, idxs, { nome: '', telefone: '', paga: 'false', dataVenda: '', vendedor: '' });
    var info = verificarToken_(p.token);
    log.appendRow([
      Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'),
      lista.join(', '), '', '', '', limparNome_(p.vendedor), 'desfeita', info ? '***' + String(info.c).slice(-4) : ''
    ]);
    return { series: lista, desfeita: true };
  });
}

/* ───────────── cadastro pelo comprador (QR Code) ─────────────
 * Cada cartela Nº ganha um código secreto de 12 caracteres (coluna codigo_qr, só na linha da Série A). O QR Code
 * impresso na folha leva a comprador.html?s=<série>&c=<código>. Sem o código certo, nada funciona. */
/* Linha da Série A (posicao 1) de uma cartela; sem ela, a primeira linha. É a única que guarda o código do QR. */
function linhaSerieA_(d, idx) {
  var cp = d.colunas.posicao;
  for (var k = 0; k < idx.length; k++) if (cp !== undefined && Number(d.linhas[idx[k]][cp]) === 1) return idx[k];
  return idx[0];
}

function novoCodigoQR_() {
  var u = '';
  try { u = String(Utilities.getUuid()).replace(/-/g, '').toLowerCase(); } catch (e) { u = ''; }
  while (u.length < 12) u += Math.floor(Math.random() * 36).toString(36);
  u = u.slice(0, 12);
  /* sempre começa com letra: a planilha não pode confundir o código com um número */
  if (/^\d/.test(u)) u = String.fromCharCode(97 + Number(u.charAt(0))) + u.slice(1);
  return u;
}
function codigoQRValido_(c) { return /^[a-z0-9]{12}$/.test(String(c == null ? '' : c)); }
function igualConstante_(a, b) {
  a = String(a); b = String(b);
  var dif = a.length ^ b.length;
  for (var i = 0; i < a.length && i < b.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}
function limiteQR_() {
  try {
    var c = CacheService.getScriptCache(), v = Number(c.get('qr_rate') || 0);
    if (v >= LIMITE_QR_POR_MINUTO) return false;
    c.put('qr_rate', String(v + 1), 60);
  } catch (e) {}
  return true;
}

/* Equipe: devolve (e cria, se faltar) o código de cada série pedida. Sem "serie", devolve de todas. */
function listarCodigosQR_(p) {
  return comLock_(function () {
    var sh = aba_(ABA_CARTELAS);
    return codigosQR_(sh, String(p.serie || '').trim() ? parseSeries_(p.serie) : null);
  });
}
/* Garante o código de cada série (todas, se lista for null). O chamador já deve estar com o lock.
 * É chamada também ao GERAR séries, para o QR Code já nascer com a série. */
function codigosQR_(sh, listaPedida) {
  {
    garantirColuna_(sh, 'codigo_qr');
    var d = ler_(sh);
    exigirSerie_(d);
    var c = d.colunas, n = d.linhas.length;
    var lista = listaPedida;
    if (!lista) {
      var vistos = {};
      d.linhas.forEach(function (l) { var s = Number(l[c.serie]) || 0; if (s) vistos[s] = 1; });
      lista = Object.keys(vistos).map(Number).sort(function (a, b) { return a - b; });
    }
    var mapa = linhasPorSerie_(d, lista);
    var faltam = lista.filter(function (s) { return !mapa[s].length; });
    if (faltam.length) throw new Error('Cartela(s) não encontrada(s): ' + faltam.join(', ') + '.');
    var col = c.codigo_qr, novos = {}, saida = [], mudou = false;
    lista.forEach(function (s) {
      var idx = mapa[s], a = linhaSerieA_(d, idx), cod = '';
      var va = String(d.linhas[a][col] || '').trim();
      if (codigoQRValido_(va)) cod = va;
      idx.forEach(function (i) { var v = String(d.linhas[i][col] || '').trim(); if (!cod && codigoQRValido_(v)) cod = v; });
      if (!cod) cod = novoCodigoQR_();
      /* o código fica só na Série A; B, C e D ficam vazias */
      idx.forEach(function (i) {
        var quer = i === a ? cod : '';
        if (String(d.linhas[i][col] == null ? '' : d.linhas[i][col]).trim() !== quer) { novos[i] = quer; mudou = true; }
      });
      saida.push({ serie: s, codigo: cod });
    });
    if (mudou) {
      var arr = [];
      for (var i = 0; i < n; i++) arr.push([novos[i] !== undefined ? novos[i] : (d.linhas[i][col] === undefined ? '' : d.linhas[i][col])]);
      var r = sh.getRange(2, col + 1, n, 1);
      r.setNumberFormat('@');
      r.setValues(arr);
    }
    return { series: saida };
  }
}

/* Confere série + código. Mesma mensagem para série inexistente e código errado (não ajuda a adivinhar). */
function serieDoQR_(p) {
  var n = Number(p.serie), cod = String(p.codigo == null ? '' : p.codigo).trim().toLowerCase();
  var invalido = 'Link inválido. Peça ajuda a quem vendeu a folha.';
  if (!n || n < 1 || n !== Math.floor(n) || !codigoQRValido_(cod)) throw new Error(invalido);
  if (!limiteQR_()) throw new Error('Muitas tentativas agora. Aguarde um minuto e tente de novo.');
  var sh = aba_(ABA_CARTELAS);
  var d = ler_(sh);
  if (!('serie' in d.colunas) || !('codigo_qr' in d.colunas)) throw new Error(invalido);
  var mapa = linhasPorSerie_(d, [n]);
  var idx = mapa[n];
  if (!idx.length) throw new Error(invalido);
  var ok = igualConstante_(String(d.linhas[linhaSerieA_(d, idx)][d.colunas.codigo_qr] || '').trim().toLowerCase(), cod);
  if (!ok) throw new Error(invalido);
  return { sh: sh, d: d, idx: idx, serie: n };
}

/* PÚBLICA: o comprador abre o link e vê a série (sem dados de ninguém). */
function consultarSerieQR_(p) {
  var r = serieDoQR_(p);
  var vend = r.idx.filter(function (i) { return temComprador_(r.d, i); }).length;
  return {
    serie: r.serie,
    cartelas: r.idx.map(function (i) { return Number(r.d.linhas[i][r.d.colunas.id_cartela]); }),
    situacao: vend === 0 ? 'livre' : 'cadastrada'
  };
}

/* PÚBLICA: o comprador informa nome e celular. Só grava se a série ainda estiver livre; entra como "a receber". */
function cadastrarPorQR_(p) {
  if (String(p.site || '') !== '') throw new Error('Não foi possível concluir.'); /* campo-armadilha para robôs */
  var nome = limparNome_(p.nome), dig = soDigitos_(p.telefone);
  if (!nome) throw new Error('Digite o seu nome.');
  if (nome.length < 3 || nome.length > 80) throw new Error('Digite o nome completo (de 3 a 80 letras).');
  if (!/^[\p{L}][\p{L}\p{M}\s.'’\-]*$/u.test(nome)) throw new Error('O nome pode ter só letras, espaços, ponto, apóstrofo e hífen.');
  if (dig.length < 10 || dig.length > 11) throw new Error('Celular inválido. Digite o DDD e o número.');
  if (String(p.aceite) !== 'sim') throw new Error('Marque a autorização para usarmos seus dados no sorteio.');
  var telefone = formatarTelefone_(dig);
  return comLock_(function () {
    var r = serieDoQR_(p);
    var ocupada = r.idx.some(function (i) { return temComprador_(r.d, i); });
    if (ocupada) throw new Error('Esta cartela já foi cadastrada. Se for sua, procure a coordenação.');
    garantirColuna_(r.sh, 'vendedor');
    var d = ler_(r.sh);
    var idx = linhasPorSerie_(d, [r.serie])[r.serie];
    var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
    aplicarVenda_(r.sh, d, idx, { nome: nome, telefone: telefone, paga: 'false', dataVenda: hoje, vendedor: VENDEDOR_QR });
    var cartelas = idx.map(function (i) { return Number(d.linhas[i][d.colunas.id_cartela]); });
    abaVendasLog_().appendRow([
      Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'),
      String(r.serie), cartelas.join(' · '), nome, telefone, VENDEDOR_QR, 'não', 'QR'
    ]);
    return { serie: r.serie, cartelas: cartelas, nome: nome };
  });
}

/* ───────────── ganhadores ─────────────
 * Cada quina ou cartela cheia confirmada no Verificador, e cada série sorteada no Painel, vira
 * uma linha na aba Ganhadores (criada sozinha). Quina/cheia não duplicam: a mesma cartela na
 * mesma rodada e fase só entra uma vez. Sorteio: fase "sorteio", coluna "cartela" com a lista das 4 cartelas. */
var COLUNAS_GANHADORES = ['data_hora', 'rodada', 'fase', 'padrao', 'serie', 'cartela', 'comprador', 'telefone', 'registrado_por', 'premio'];

function abaGanhadores_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ABA_GANHADORES);
  if (!sh) {
    sh = ss.insertSheet(ABA_GANHADORES);
    sh.appendRow(COLUNAS_GANHADORES);
    sh.setFrozenRows(1);
    return sh;
  }
  /* abas criadas na versão anterior não têm a coluna "premio" */
  var cab = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  if (cab.indexOf('premio') < 0) sh.getRange(1, COLUNAS_GANHADORES.length).setValue('premio');
  return sh;
}

function registrarGanhador_(p) {
  var fase = String(p.fase) === 'cheia' ? 'cheia' : String(p.fase) === 'sorteio' ? 'sorteio' : 'quina';
  var cartela = fase === 'sorteio' ? String(p.cartela || '') : (Number(p.cartela) || 0);
  if (fase === 'sorteio') { if (!Number(p.serie)) throw new Error('Informe a cartela.'); }
  else if (!cartela) throw new Error('Informe a cartela.');
  var rodada = Number(p.rodada) || 0;
  return comLock_(function () {
    var sh = abaGanhadores_();
    var n = sh.getLastRow() - 1;
    if (n > 0 && fase !== 'sorteio') {
      var v = sh.getRange(2, 1, n, 6).getValues();
      for (var i = 0; i < v.length; i++) {
        if (Number(v[i][1]) === rodada && String(v[i][2]) === fase && Number(v[i][5]) === cartela) return { duplicado: true };
      }
    }
    var info = verificarToken_(p.token);
    var quem = info ? '***' + String(info.c).slice(-4) : '';
    sh.appendRow([
      Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'),
      rodada || '', fase, String(p.padrao || ''), Number(p.serie) || '', cartela,
      String(p.comprador || ''), String(p.telefone || ''), quem, String(p.premio || '')
    ]);
    return { registrado: true };
  });
}

/* Lista para a tela de ganhadores (mais recentes primeiro). Lê o texto como aparece na planilha. */
function listarGanhadores_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_GANHADORES);
  if (!sh || sh.getLastRow() < 2) return { total: 0, ganhadores: [] };
  var cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  var linhas = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getDisplayValues();
  var ix = {};
  cab.forEach(function (nome, i) { ix[String(nome).trim()] = i; });
  var get = function (l, k) { return ix[k] === undefined ? '' : String(l[ix[k]]).trim(); };
  var lista = [];
  linhas.forEach(function (l, i) {
    if (!get(l, 'fase') && !get(l, 'serie') && !get(l, 'cartela')) return;
    lista.push({
      linha: i + 2, dataHora: get(l, 'data_hora'), rodada: Number(get(l, 'rodada')) || 0,
      fase: get(l, 'fase'), padrao: get(l, 'padrao'), serie: Number(get(l, 'serie')) || 0,
      cartela: get(l, 'cartela'), comprador: get(l, 'comprador'), telefone: get(l, 'telefone'),
      premio: get(l, 'premio')
    });
  });
  lista.reverse();
  return { total: lista.length, ganhadores: lista };
}

/* ───────────── patrocinadores ───────────── */
function listarPatrocinios_() {
  var d = ler_(aba_(ABA_PATROCINIO));
  var c = d.colunas;
  var lista = [];
  d.linhas.forEach(function (l) {
    var num = l[col_(d, 'Número')];
    var nome = String(l[col_(d, 'Nome do Patrocinador')] || '').trim();
    if (num === '' || !nome) return;
    if (c['Ativo'] !== undefined && !simNao_(l[c['Ativo']])) return;
    var tel = String(l[col_(d, 'Telefone')] || '');
    var msg = String(l[col_(d, 'Mensagem')] || '');
    lista.push({
      id: Number(num), num: Number(num),
      nome: nome, name: nome,
      telefone: tel, phone: tel,
      mensagem: msg, msg: msg,
      link: String(l[col_(d, 'Link')] || '')
    });
  });
  /* Formatos aceitos por cada tela: dados.patrocinadores e patrocinios no topo. */
  return { sucesso: true, patrocinios: lista, dados: { patrocinadores: lista } };
}

/* ───────────── vídeos ───────────── */
function listarVideos_() {
  var d = ler_(aba_(ABA_VIDEOS));
  var vistos = {}, lista = [];
  d.linhas.forEach(function (l) {
    var id = extrairId_(l[col_(d, 'url_youtube')]);
    if (!id || vistos[id] || !simNao_(l[col_(d, 'ativo')])) return;
    vistos[id] = true;
    lista.push({ titulo: String(l[col_(d, 'titulo')] || id), videoId: id });
  });
  return lista;
}

function adicionarVideo_(titulo, videoId) {
  var id = extrairId_(videoId);
  if (!id) throw new Error('videoId inválido');
  return comLock_(function () {
    var sh = aba_(ABA_VIDEOS);
    var d = ler_(sh);
    var max = 0;
    d.linhas.forEach(function (l) {
      if (extrairId_(l[col_(d, 'url_youtube')]) === id) throw new Error('Este vídeo já está na lista.');
      var n = Number(l[col_(d, 'id')]); if (n > max) max = n;
    });
    var linha = new Array(Object.keys(d.colunas).length);
    for (var i = 0; i < linha.length; i++) linha[i] = '';
    linha[d.colunas.id] = max + 1;
    linha[d.colunas.titulo] = titulo || id;
    linha[d.colunas.url_youtube] = 'https://youtu.be/' + id;
    linha[d.colunas.ativo] = 'SIM';
    sh.appendRow(linha);
    return { videoId: id };
  });
}

function removerVideo_(videoId) {
  var id = extrairId_(videoId);
  return comLock_(function () {
    var sh = aba_(ABA_VIDEOS);
    var d = ler_(sh);
    for (var i = d.linhas.length - 1; i >= 0; i--) {
      if (extrairId_(d.linhas[i][col_(d, 'url_youtube')]) === id) sh.deleteRow(i + 2);
    }
    return { videoId: id };
  });
}

/* Aceita o ID puro (11 caracteres) ou um link do YouTube. */
function extrairId_(v) {
  var s = String(v || '').trim();
  var m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : '';
}
