
// ═══════════════════════════════════════════
// PDF / EXCEL
// ═══════════════════════════════════════════
// Todo documento criado salva com nome sem acento: com "Ã", "Ç" etc. o navegador baixava como "download"
function nomeArquivo(n){
  return String(n||'arquivo').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\\/:*?"<>|]+/g,' ').replace(/\s{2,}/g,' ').trim();
}
const _JsPDFOriginal=window.jspdf.jsPDF;
const jsPDF=function(...args){
  const d=new _JsPDFOriginal(...args);
  const sv=d.save;
  d.save=function(nome,opts){return sv.call(this,nomeArquivo(nome),opts);};
  return d;
};
jsPDF.API=_JsPDFOriginal.API;
(function(){
  const xls=()=>{if(window.XLSX&&XLSX.writeFile&&!XLSX.__otNome){const wf=XLSX.writeFile;XLSX.writeFile=function(wb,nome,o){return wf.call(this,wb,nomeArquivo(nome),o);};XLSX.__otNome=1;}};
  xls();setTimeout(xls,3000);
})();
// ═══════════════════════════════════════════════════════════════
// PDF DESIGN SYSTEM CORPORATIVO — ObraTech v1
// Paleta, utilitários de layout e tipografia profissional
// ═══════════════════════════════════════════════════════════════
// hexToRgb e corEmpresa estão em utils.js

const PX = {
  blue:   [25, 70, 150],
  ink:    [15, 15, 15],
  gray:   [100, 106, 120],
  lgray:  [170, 175, 185],
  silver: [218, 220, 225],
  bg:     [246, 247, 249],
  white:  [255, 255, 255],
  green:  [30, 120, 60],
  amber:  [160, 100, 10],
  red:    [160, 30, 30],
  // aliases para compatibilidade
  cyan:   [25, 70, 150],
  purple: [25, 70, 150],
  light:  [246, 247, 249],
  muted:  [218, 220, 225],
  border: [218, 220, 225],
  pale:   [170, 175, 185],
};
// navy e dark sao dinamicos — seguem a cor da empresa
Object.defineProperty(PX,'navy',{get:function(){return corEmpresa();},enumerable:true});
Object.defineProperty(PX,'dark',{get:function(){return corEmpresa();},enumerable:true});

// ── Cache de imagens para PDF (evita downloads síncronos repetidos a cada página)
let _logoPdf = null; // {src, data, w, h}
let _logoPdfLoading = null;
const _pdfFotoCache = new Map(); // fotos do RDO já processadas (URL -> dataURL)
try { const c = JSON.parse(localStorage.getItem('_ot_logo_pdf') || 'null'); if (c && c.data) _logoPdf = c; } catch (e) {}

// Carrega imagem (URL ou dataURL), reduz para maxPx e devolve {data,w,h}
function _pdfCarregarImg(src, maxPx, fmt, q) {
  return new Promise((resolve, reject) => {
    const desenhar = (img, revoke) => {
      try {
        let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) throw new Error('Imagem vazia');
        const esc = Math.min(1, maxPx / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * esc)), ch = Math.max(1, Math.round(h * esc));
        const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
        const ctx = cv.getContext('2d');
        if (fmt === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve({ data: cv.toDataURL(fmt === 'jpeg' ? 'image/jpeg' : 'image/png', q || 0.8), w: cw, h: ch });
      } catch (e) { reject(e); } finally { if (revoke) URL.revokeObjectURL(revoke); }
    };
    const viaImg = (url, cors, revoke) => {
      const img = new Image();
      if (cors) img.crossOrigin = 'anonymous';
      img.onload = () => desenhar(img, revoke);
      img.onerror = () => { if (revoke) URL.revokeObjectURL(revoke); reject(new Error('Falha ao carregar imagem')); };
      img.src = url;
    };
    if (src.startsWith('data:') || src.startsWith('blob:')) { viaImg(src, false); return; }
    fetch(src).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
      .then(b => { const u = URL.createObjectURL(b); viaImg(u, false, u); })
      .catch(() => viaImg(src, true));
  });
}

// Recorta a imagem para a proporção pedida, centralizando (equivalente a object-fit: cover)
function _pdfRecorteCover(src, prop, largPx, q) {
  // Uma única decodificação: recorta no centro (object-fit: cover) e já reduz ao tamanho final
  const desenhar = (fonte, iw, ih) => {
    const W = largPx, H = Math.round(largPx / prop);
    let sw, sh, sx, sy;
    if (iw / ih > prop) { sh = ih; sw = ih * prop; sx = (iw - sw) / 2; sy = 0; }
    else { sw = iw; sh = iw / prop; sx = 0; sy = (ih - sh) / 2; }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(fonte, sx, sy, sw, sh, 0, 0, W, H);
    return cv.toDataURL('image/jpeg', q || 0.85);
  };
  const viaImg = url => new Promise((ok, err) => {
    const img = new Image(); if (!/^(data|blob):/.test(url)) img.crossOrigin = 'anonymous';
    img.onload = () => { try { ok(desenhar(img, img.naturalWidth, img.naturalHeight)); } catch (e) { err(e); } };
    img.onerror = () => err(new Error('Imagem inválida')); img.src = url;
  });
  // Endereço da internet: baixa como blob (evita bloqueio de CORS no canvas); dataURL/blob: direto
  if (/^https?:/.test(src)) {
    return fetch(src).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
      .then(blob => { const u = URL.createObjectURL(blob); return viaImg(u).finally(() => URL.revokeObjectURL(u)); })
      .catch(() => viaImg(src));
  }
  return viaImg(src);
}

// Prepara a logo da empresa uma única vez (reduzida) para uso rápido nos PDFs
function prepararLogoPDF() {
  const src = (typeof _empresaLogo !== 'undefined') ? _empresaLogo : null;
  if (!src) { _logoPdf = null; return Promise.resolve(null); }
  if (_logoPdf && _logoPdf.src === src && _logoPdf.v === 2) return Promise.resolve(_logoPdf);
  if (_logoPdfLoading && _logoPdfLoading.src === src) return _logoPdfLoading.p;
  const p = _pdfCarregarImg(src, 1000, 'png').then(r => {
    _logoPdf = { src, data: r.data, w: r.w, h: r.h, v: 2 };
    try { localStorage.setItem('_ot_logo_pdf', JSON.stringify(_logoPdf)); } catch (e) {}
    return _logoPdf;
  }).catch(e => { console.warn('Logo PDF:', e); return null; })
    .finally(() => { _logoPdfLoading = null; });
  _logoPdfLoading = { src, p };
  return p;
}
setTimeout(prepararLogoPDF, 2500);
setTimeout(() => _pdfCarregarFontes(), 4000);   // fontes prontas antes do 1º PDF
setTimeout(prepararLogoPDF, 8000);

// ── Fontes da marca nos PDFs (Manrope + Tenor Sans) — embutidas no arquivo
// Em teste: por enquanto só o RDO chama _pdfUsarFontesMarca(doc). Os demais relatórios seguem em Helvetica.
const _PDF_FONTES = {
  'Manrope-Regular': 'brand/fonts/Manrope-Regular.ttf',
  'Manrope-SemiBold': 'brand/fonts/Manrope-SemiBold.ttf',
  'TenorSans-Regular': 'brand/fonts/TenorSans-Regular.ttf',
  // Manrope Medium e Bold estão em brand/fonts, mas não são usados (não baixamos à toa)
};
let _pdfFontesB64 = null, _pdfFontesProm = null;
function _pdfCarregarFontes() {
  if (_pdfFontesB64) return Promise.resolve(_pdfFontesB64);
  if (_pdfFontesProm) return _pdfFontesProm;
  _pdfFontesProm = Promise.all(Object.entries(_PDF_FONTES).map(async ([nome, url]) => {
    const r = await fetch(url); if (!r.ok) throw new Error('Fonte ' + url + ' HTTP ' + r.status);
    const by = new Uint8Array(await r.arrayBuffer()); let bin = '';
    for (let i = 0; i < by.length; i += 0x8000) bin += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000));
    return [nome, btoa(bin)];
  })).then(arr => (_pdfFontesB64 = Object.fromEntries(arr)))
    .catch(e => { console.warn('Fontes do PDF indisponíveis, usando Helvetica:', e.message); _pdfFontesProm = null; return null; });
  return _pdfFontesProm;
}
// Registra as fontes no documento. Estilos: normal=Regular, bold=SemiBold
// (Manrope não tem itálico: 'italic' usa o Regular). Tenor Sans tem um único peso.
async function _pdfUsarFontesMarca(doc) {
  const f = await _pdfCarregarFontes(); if (!f) return false;
  const reg = (arq, familia, estilo) => { doc.addFileToVFS(arq + '.ttf', f[arq]); doc.addFont(arq + '.ttf', familia, estilo); };
  reg('Manrope-Regular', 'Manrope', 'normal'); reg('Manrope-Regular', 'Manrope', 'italic');
  reg('Manrope-SemiBold', 'Manrope', 'bold');
  reg('TenorSans-Regular', 'TenorSans', 'normal'); reg('TenorSans-Regular', 'TenorSans', 'bold');
  doc.__fonte = true; doc.setFont('Manrope', 'normal');
  return true;
}
// Versão síncrona: registra as fontes se já estiverem carregadas (o carregamento começa ao abrir o sistema)
function _pdfUsarFontesMarcaSync(doc) {
  const f = _pdfFontesB64; if (!f) return false;
  const reg = (arq, familia, estilo) => { doc.addFileToVFS(arq + '.ttf', f[arq]); doc.addFont(arq + '.ttf', familia, estilo); };
  reg('Manrope-Regular', 'Manrope', 'normal'); reg('Manrope-Regular', 'Manrope', 'italic');
  reg('Manrope-SemiBold', 'Manrope', 'bold');
  reg('TenorSans-Regular', 'TenorSans', 'normal'); reg('TenorSans-Regular', 'TenorSans', 'bold');
  doc.__fonte = true; doc.setFont('Manrope', 'normal');
  return true;
}
// Seleção de fonte que respeita o documento: com fontes da marca usa Manrope/Tenor, senão Helvetica
function _pdfSans(doc, estilo) { doc.setFont(doc.__fonte ? 'Manrope' : 'helvetica', estilo || 'normal'); }
function _pdfTitulo(doc) { if (doc.__fonte) doc.setFont('TenorSans', 'normal'); else doc.setFont('helvetica', 'bold'); }

// ── Cabeçalho corporativo — cor da empresa, logo se disponivel
function pHdr(doc, title, sub, _accent) {
  title=title||'Relatório'; sub=sub||'';
  const W = doc.internal.pageSize.getWidth();
  const hdrH = 30;
  const ce = corEmpresa();
  // Tons claros derivados da cor da empresa (RGB — 4 números seria CMYK e sairia preto)
  const claro = f => ce.map(c => Math.round(255 - (255 - c) * f));
  // Fundo com cor da empresa
  doc.setFillColor(...ce); doc.rect(0, 0, W, hdrH, 'F');

  const sepX = W * 0.45;
  const emitido = doc.__emitido || ('Emitido em ' + new Date().toLocaleDateString('pt-BR'));   // documento com data escolhida (ex.: OC direta)
  let temLogo = false;

  // Logo — ocupa toda a área à esquerda do separador, mantendo a proporção
  if (_empresaLogo) {
    try {
      const lp = (_logoPdf && _logoPdf.src === _empresaLogo && _logoPdf.v === 2) ? _logoPdf : null;
      if (!lp) prepararLogoPDF();
      const props = lp ? { width: lp.w, height: lp.h } : doc.getImageProperties(_empresaLogo);
      const ratio = props.width / props.height;
      const boxX = 10, boxY = 4, boxW = sepX - boxX - 6, boxH = hdrH - 8;
      let drawW = boxW, drawH = boxW / ratio;
      if (drawH > boxH) { drawH = boxH; drawW = boxH * ratio; }
      const drawY = boxY + (boxH - drawH) / 2;
      doc.addImage(lp ? lp.data : _empresaLogo, 'PNG', boxX, drawY, drawW, drawH, 'emp_logo', 'FAST');
      temLogo = true;
    } catch(e) { temLogo = false; }
  }

  // Sem logo: nome da empresa à esquerda
  if (!temLogo) {
    const nomeEmp = localStorage.getItem('_ot_empresa_nome') || 'OBRATECH';
    _pdfTitulo(doc); doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(nomeEmp.toUpperCase(), 10, hdrH / 2 + 1.5);
  }

  // Separador vertical
  doc.setDrawColor(...claro(0.45)); doc.setLineWidth(0.3);
  doc.line(sepX, 6, sepX, hdrH - 6);

  // Direita: título, subtítulo e data de emissão
  _pdfTitulo(doc); doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(title.toUpperCase(), W - 10, sub ? hdrH / 2 - 3.5 : hdrH / 2 - 1, { align: 'right' });
  _pdfSans(doc, 'normal');
  if (sub) {
    doc.setFontSize(8); doc.setTextColor(...claro(0.18));
    doc.text(String(sub).substring(0, 70), W - 10, hdrH / 2 + 2.5, { align: 'right' });
  }
  doc.setFontSize(6.5); doc.setTextColor(...claro(0.3));
  doc.text(emitido, W - 10, sub ? hdrH / 2 + 8 : hdrH / 2 + 4.5, { align: 'right' });

  doc.setTextColor(...PX.ink); doc.setLineWidth(0.2);
  return hdrH + 6;
}

// ── Rodapé discreto — linha fina + texto cinza pequeno
function pFtr(doc) {
  const n = doc.internal.getNumberOfPages();
  const W = doc.internal.pageSize.getWidth();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.3);
    doc.line(9, 285, W - 9, 285);
    _pdfSans(doc, 'normal'); doc.setFontSize(6.5);
    doc.setTextColor(...PX.lgray);
    doc.text('ObraTech — Sistema de Gestão de Obras', 9, 290);
    doc.text('Pag. ' + i + ' / ' + n, W / 2, 290, { align: 'center' });
    doc.text(new Date().toLocaleDateString('pt-BR'), W - 9, 290, { align: 'right' });
    doc.setLineWidth(0.2);
  }
}

// ── hStyle: cabeçalho de tabela — cor da empresa, texto branco
function hStyle(_c) {
  return {
    fillColor: corEmpresa(),
    textColor: [255, 255, 255],
    fontStyle: 'bold',
    fontSize: 8,
    cellPadding: { top: 2.2, bottom: 2.2, left: 4, right: 4 }
  };
}
// ── bStyle: corpo de tabela — texto preto, padding compacto
function bStyle() {
  return {
    fontSize: 8,
    cellPadding: { top: 2.5, bottom: 2.5, left: 5, right: 5 },
    textColor: PX.ink,
    lineColor: PX.silver,
    lineWidth: 0.2
  };
}
function altRow()  { return { fillColor: PX.bg }; }
function totRow()  { return { fillColor: corEmpresa(), textColor: [255,255,255], fontStyle: 'bold', fontSize: 7.5 }; }

// ── pKpi: card de indicador — borda cinza, topo azul escuro, valores em preto
function pKpi(doc, x, y, w, h, label, value, sub, _valColor) {
  label=label||''; value=value||'—'; sub=sub||'';
  doc.setFillColor(...PX.white);
  doc.rect(x, y, w, h, 'F');
  doc.setDrawColor(...PX.silver); doc.setLineWidth(0.25);
  doc.rect(x, y, w, h, 'S');
  // topo com cor da empresa
  doc.setFillColor(...corEmpresa()); doc.rect(x, y, w, 1.5, 'F');
  // label
  _pdfSans(doc, 'normal'); doc.setFontSize(6.5);
  doc.setTextColor(...PX.gray);
  doc.text(label.toUpperCase(), x + 4, y + 8);
  // valor
  _pdfTitulo(doc); doc.setFontSize(11);
  doc.setTextColor(...PX.ink);
  doc.text(String(value), x + 4, y + 17);
  // sub
  if (sub) {
    _pdfSans(doc, 'normal'); doc.setFontSize(6.5);
    doc.setTextColor(...PX.lgray);
    doc.text(String(sub).substring(0, 22), x + 4, y + 23);
  }
  doc.setTextColor(...PX.ink); doc.setLineWidth(0.2);
}

// ── pSec: título de seção — linha azul + rótulo caixa alta preto
function pSec(doc, y, title, _color, pw) {
  const W = pw || 210;
  doc.setFillColor(...corEmpresa()); doc.rect(9, y, 3, 8, 'F');
  _pdfTitulo(doc); doc.setFontSize(8);
  doc.setTextColor(...PX.ink);
  doc.text(title.toUpperCase(), 15, y + 6);
  doc.setDrawColor(...PX.silver); doc.setLineWidth(0.25);
  doc.line(9, y + 9, W - 9, y + 9);
  doc.setTextColor(...PX.ink); doc.setLineWidth(0.2);
  return y + 14;
}

// ── pBar: barra de progresso limpa — cinza/azul, % ao lado
function pBar(doc, x, y, w, h, pct, _color) {
  const p = Math.min(Math.max(pct, 0), 100);
  doc.setFillColor(...PX.silver); doc.rect(x, y, w, h, 'F');
  if (p > 0) { doc.setFillColor(...PX.blue); doc.rect(x, y, w * p / 100, h, 'F'); }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7);
  doc.setTextColor(...PX.ink);
  doc.text(p + '%', x + w + 4, y + h - 0.5);
}

// ─────────────────────────────────────────────────────────────────
// 1. RDO — Relatorio Diario de Obra
// ─────────────────────────────────────────────────────────────────

async function gerarRDOPDF(rdo, opts) {
  if (!rdo) { toast('⚠️', 'Sem RDO selecionado!'); return; }
  // Lote: acrescenta este RDO ao documento recebido (nova página), sem salvar nem numerar páginas
  const lote = opts?.doc || null;
  const doc = lote || new jsPDF();
  if (lote) { if (opts.novaPagina) doc.addPage(); }
  else await _pdfUsarFontesMarca(doc);            // Manrope + Tenor Sans (Helvetica se não carregar)
  const FS = doc.__fonte ? 'Manrope' : 'helvetica';
  const numRDO = opts?.numero || rdoNumero(rdo);
  const TIT = 'Relatório Diário de Obra Nº ' + numRDO;
  const W = doc.internal.pageSize.getWidth();
  const M = 14; // margem lateral padrao
  const CW = W - M * 2; // largura util
  const obra = DB.obras.find(o => o.id == rdo.obraId);
  const finalizado = rdo.status === 'finalizado';

  // Helper: checar paginacao
  const checkPage = (need, hdrTitle) => {
    if (y + need > 275) { doc.addPage(); y = pHdr(doc, TIT, (obra?.nome||'-') + '  -  ' + fmtDt(rdo.data)) + 6; }
  };

  // Helper: presenca didParseCell — só vermelho para FALTA
  const presStyle = function(data) {
    if (data.section === 'body') {
      const lastCol = data.table.columns.length - 1;
      if (data.column.index === lastCol) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.halign = 'center';
        if (data.cell.raw === 'FALTA') data.cell.styles.textColor = [200, 30, 30];
      }
      if (data.row.index % 2 === 0) data.cell.styles.fillColor = [250, 251, 253];
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // HEADER
  // ═══════════════════════════════════════════════════════════════
  let y = pHdr(doc, TIT, (obra?.nome || '-') + '  -  ' + fmtDt(rdo.data));
  y += 2;

  // ── Badge de status
  const statusTxt = finalizado ? 'FINALIZADO' : 'RASCUNHO';
  const statusColor = finalizado ? [22, 130, 60] : [180, 90, 0];
  doc.setFillColor(...statusColor);
  doc.setFont(FS, 'bold'); doc.setFontSize(6.5);
  const stW = doc.getTextWidth(statusTxt) + 7;
  doc.roundedRect(M, y, stW, 5.5, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(statusTxt, M + stW / 2, y + 4, { align: 'center' });
  // Data de emissao ao lado
  doc.setFont(FS, 'normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray);
  doc.text('EMISSÃO: ' + new Date().toLocaleDateString('pt-BR'), M + stW + 5, y + 4);
  y += 10;

  // ═══════════════════════════════════════════════════════════════
  // DADOS GERAIS — grid 2x2
  // ═══════════════════════════════════════════════════════════════
  const drawInfoBox = (bx, by, bw, bh, label, value) => {
    doc.setFillColor(250, 251, 253); doc.rect(bx, by, bw, bh, 'F');
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.2); doc.rect(bx, by, bw, bh, 'S');
    doc.setFillColor(...PX.navy); doc.rect(bx, by, bw, 1.2, 'F');
    doc.setFont(FS, 'normal'); doc.setFontSize(6); doc.setTextColor(...PX.gray);
    doc.text(label.toUpperCase(), bx + 5, by + 7);
    _pdfTitulo(doc); doc.setFontSize(9.5); doc.setTextColor(...PX.ink);
    doc.text(String(value).substring(0, 35), bx + 5, by + 14.5);
  };
  const bw1 = CW * 0.5 - 1.5, bw2 = CW * 0.25 - 1, bw3 = CW * 0.25 - 0.5;
  const bh = 19;
  drawInfoBox(M, y, bw1, bh, 'Obra', obra?.nome || '-');
  drawInfoBox(M + bw1 + 3, y, bw2, bh, 'Data', fmtDt(rdo.data));
  drawInfoBox(M + bw1 + bw2 + 6, y, bw3, bh, 'Clima', rdo.clima || '-');
  y += bh + 8;

  // ═══════════════════════════════════════════════════════════════
  // EXECUCAO DO DIA
  // ═══════════════════════════════════════════════════════════════
  y = pSec(doc, y, 'Execução do Dia');
  const execData = [
    ['SERVIÇOS EXECUTADOS', rdo.serv || 'Não informado.'],
    ['OCORRÊNCIAS / OBS.', rdo.obs || 'Nenhuma ocorrência.'],
    ['MATERIAIS RECEBIDOS', rdo.mat || 'Sem recebimentos.']
  ];
  doc.autoTable({
    startY: y,
    head: [['CAMPO', 'DESCRIÇÃO']],
    body: execData,
    theme: 'plain',
    styles: { font: FS },
    tableWidth: CW,
    headStyles: hStyle(),
    bodyStyles: { ...bStyle(), minCellHeight: 12, valign: 'top', cellPadding: {top:3.5,bottom:3.5,left:5,right:5} },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: 'bold', fillColor: [240, 242, 246] },
      1: { fillColor: [255, 255, 255] }
    },
    margin: { left: M, right: M },
    didParseCell: function(data) {
      if (data.section === 'body' && data.column.index === 1 && data.cell.raw && data.cell.raw.indexOf('Não informado') === -1 && data.cell.raw.indexOf('Nenhuma') === -1 && data.cell.raw.indexOf('Sem ') === -1) {
        data.cell.styles.textColor = PX.ink;
      } else if (data.section === 'body' && data.column.index === 1) {
        data.cell.styles.textColor = PX.lgray;
        data.cell.styles.fontStyle = 'italic';
      }
    }
  });
  y = doc.lastAutoTable.finalY + 8;

  // ═══════════════════════════════════════════════════════════════
  // LISTAS DE PRESENÇA — MÃO DE OBRA CIVIL (diaristas) e FUNCIONÁRIOS FIXOS
  // ═══════════════════════════════════════════════════════════════
  const colabsOrdenados = [...DB.colabs].sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
  const linhaPresenca = col => {
    const pt = DB.pontos.find(p => String(p.colabId) === String(col.id) && p.data === rdo.data && p.presente
      && (!p.obraId || !rdo.obraId || String(p.obraId) === String(rdo.obraId)));
    let status = 'FALTA';
    if (pt && pt.tipo === 'meia_diaria') status = 'MEIA DIÁRIA';
    else if (pt) status = 'PRESENTE';
    return [(col.nome||'').toUpperCase(), (col.funcao||'-').toUpperCase(), status];
  };
  const listasPresenca = [
    ['Lista de Presença — Mão de Obra Civil', colabsOrdenados.filter(c => !ehFixo(c)).map(linhaPresenca)],
    ['Lista de Presença — Funcionários Fixos', colabsOrdenados.filter(c => ehFixo(c)).map(linhaPresenca)],
  ];
  for (const [tituloLista, presColabRows] of listasPresenca) {
    if (!presColabRows.length) continue;
    checkPage(20 + presColabRows.length * 7);
    y = pSec(doc, y, tituloLista + ' (' + presColabRows.length + ')');
    doc.autoTable({
      startY: y,
      head: [['Nº', 'NOME', 'FUNÇÃO / CARGO', 'PRESENÇA']],
      body: presColabRows.map((r, i) => [i + 1, ...r]),
      theme: 'plain',
      styles: { font: FS },
      tableWidth: CW,
      headStyles: hStyle(),
      bodyStyles: { ...bStyle(), lineColor: [235, 237, 240], lineWidth: 0.15, cellPadding: {top:3,bottom:3,left:5,right:5} },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { fontStyle: 'bold' },
        2: { },
        3: { cellWidth: 30, halign: 'center' }
      },
      margin: { left: M, right: M },
      didParseCell: presStyle
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // ═══════════════════════════════════════════════════════════════
  // LISTA DE PRESENCA — TERCEIRIZADOS
  // ═══════════════════════════════════════════════════════════════
  const tercsOrdenados = [...DB.terceirizados].sort((a, b) => (a.empresa || '').localeCompare(b.empresa || '') || (a.nome || '').localeCompare(b.nome || ''));
  const presTercRows = [];
  // Terceirizado não é funcionário fixo: só entra no relatório quem esteve na obra no dia (sem "FALTA")
  tercsOrdenados.forEach(t => {
    const pt = (DB.pontosTercs || []).find(p => String(p.tercId) === String(t.id) && p.data === rdo.data && p.presente
      && (!p.obraId || !rdo.obraId || String(p.obraId) === String(rdo.obraId)));
    if (!pt) return;
    presTercRows.push([(t.nome||'').toUpperCase(), (t.funcao||'-').toUpperCase(), (t.empresa||'-').toUpperCase(), 'PRESENTE']);
  });
  if (presTercRows.length) {
    checkPage(20 + presTercRows.length * 7);
    y = pSec(doc, y, 'Lista de Presença — Terceirizados (' + presTercRows.length + ')');
    doc.autoTable({
      startY: y,
      head: [['Nº', 'NOME', 'FUNÇÃO', 'EMPRESA', 'PRESENÇA']],
      body: presTercRows.map((r, i) => [i + 1, ...r]),
      theme: 'plain',
      styles: { font: FS },
      tableWidth: CW,
      headStyles: hStyle(),
      bodyStyles: { ...bStyle(), lineColor: [235, 237, 240], lineWidth: 0.15, cellPadding: {top:3,bottom:3,left:5,right:5} },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { fontStyle: 'bold' },
        2: { },
        3: { },
        4: { cellWidth: 30, halign: 'center' }
      },
      margin: { left: M, right: M },
      didParseCell: presStyle
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // ═══════════════════════════════════════════════════════════════
  // REGISTRO FOTOGRAFICO
  // ═══════════════════════════════════════════════════════════════
  if (rdo.fotos && rdo.fotos.length) {
    // Cada foto é recortada (como object-fit: cover) num quadro 4:3 e comprimida em JPEG 0,85
    const fotosCarregadas = await Promise.all(rdo.fotos.map(foto => {
      const imgSrc = foto.data || foto.url || '';
      if (!imgSrc) return null;
      const chave = 'cover43|' + imgSrc;
      if (_pdfFotoCache.has(chave)) return _pdfFotoCache.get(chave);
      return _pdfRecorteCover(imgSrc, 4 / 3, 1050, 0.85)
        .then(d => { if (_pdfFotoCache.size > 80) _pdfFotoCache.clear(); _pdfFotoCache.set(chave, d); return d; })
        .catch(() => null);
    }));
    const todas = rdo.fotos.map((foto, i) => ({ foto, img: fotosCarregadas[i] })).filter(x => x.img);
    // Serviços executados e materiais recebidos em seções separadas, cada uma com a própria numeração
    const grupos = [
      ['Registro Fotográfico — Serviços Executados', todas.filter(x => x.foto.tipo !== 'material')],
      ['Registro Fotográfico — Materiais Recebidos', todas.filter(x => x.foto.tipo === 'material')],
    ].map(([t, l]) => [t, l.map((x, k) => ({ ...x, i: k }))]).filter(([, l]) => l.length);

    // Medidas (mm): 2 por linha com 3,7 de espaço; quadro 4:3 (~89 x 67); legenda 1,6 abaixo
    const GAP = 3.7, fw = (CW - GAP) / 2, fh = fw * 3 / 4;
    const LEG = 1.6, legH = 3.4, ENTRE = 6;            // altura da legenda e espaço entre linhas
    const linhaH = fh + LEG + legH;                      // conteúdo de uma linha
    const passo = linhaH + ENTRE;
    const LIMITE = 275;                                  // acima do rodapé
    const topoCont = () => pHdr(doc, TIT, (obra?.nome || '-') + '  -  ' + fmtDt(rdo.data)) + 8;
    const linhasQueCabem = y0 => Math.max(0, Math.floor((LIMITE - y0 - linhaH) / passo) + 1);

    for (const [tituloSec, itens] of grupos) {
      // Título da seção só se couber pelo menos uma linha de fotos abaixo dele
      checkPage(14 + linhaH);
      y = pSec(doc, y, tituloSec + ' (' + itens.length + ' foto' + (itens.length > 1 ? 's' : '') + ')');

      // Distribui em páginas por linhas inteiras (nenhuma foto é cortada entre páginas)
      const capCont = linhasQueCabem(44) * 2;           // capacidade de uma página de continuação
      const paginas = [];
      let resto = itens.slice(), primeira = true;
      while (resto.length) {
        const cap = primeira ? Math.max(2, linhasQueCabem(y) * 2) : Math.max(2, capCont);
        paginas.push(resto.splice(0, cap)); primeira = false;
      }
      // Evitar uma foto sozinha na última página: puxa uma da página anterior
      const n = paginas.length;
      if (n > 1 && paginas[n - 1].length === 1 && paginas[n - 2].length > 2) paginas[n - 1].unshift(paginas[n - 2].pop());

      paginas.forEach((fotos, pi) => {
        let py = y;
        if (pi > 0) { doc.addPage(); py = topoCont(); }
        fotos.forEach((it, k) => {
          const col = k % 2;
          if (col === 0 && k > 0) py += passo;
          const x = M + col * (fw + GAP);
          try { doc.addImage(it.img, 'JPEG', x, py, fw, fh, '', 'FAST'); }
          catch (e) { doc.setFillColor(240, 241, 244); doc.rect(x, py, fw, fh, 'F'); }
          doc.setDrawColor(...PX.silver); doc.setLineWidth(0.2); doc.rect(x, py, fw, fh, 'S');
          // Etiqueta #01: cor principal do relatório, texto branco, SemiBold 7,5 pt, a 2,6 mm das bordas
          const tag = '#' + String(it.i + 1).padStart(2, '0');
          doc.setFont(FS, 'bold'); doc.setFontSize(7.5);
          const tw = doc.getTextWidth(tag) + 3.4, th = 4.8;
          doc.setFillColor(...corEmpresa()); doc.roundedRect(x + 2.6, py + 2.6, tw, th, 0.9, 0.9, 'F');
          doc.setTextColor(255, 255, 255);
          doc.text(tag, x + 2.6 + tw / 2, py + 2.6 + th / 2, { align: 'center', baseline: 'middle' });
          // Legenda: Regular 8,5 pt, cinza, 1,6 mm abaixo (com reticências se não couber)
          doc.setFont(FS, 'normal'); doc.setFontSize(8.5); doc.setTextColor(...PX.gray);
          let leg = String(it.foto.desc || it.foto.name || 'Foto ' + (it.i + 1));
          if (doc.getTextWidth(leg) > fw) { while (leg.length > 1 && doc.getTextWidth(leg + '…') > fw) leg = leg.slice(0, -1); leg = leg.trimEnd() + '…'; }
          doc.text(leg, x + fw / 2, py + fh + LEG, { align: 'center', baseline: 'top' });
        });
        y = py + linhaH + 8;
      });
      doc.setTextColor(...PX.ink);
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // ATESTO E ASSINATURA
  // ═══════════════════════════════════════════════════════════════
  checkPage(40);
  y = pSec(doc, y, 'Atesto e Assinatura');
  const sigW = (CW - 4) / 2, sigH = 30;
  const drawSigBox = (bx, by, bw, bh, titulo, conteudo) => {
    doc.setFillColor(250, 251, 253); doc.rect(bx, by, bw, bh, 'F');
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.2); doc.rect(bx, by, bw, bh, 'S');
    doc.setFillColor(...PX.navy); doc.rect(bx, by, bw, 5.5, 'F');
    doc.setFont(FS, 'bold'); doc.setFontSize(6.5); doc.setTextColor(255, 255, 255);
    doc.text(titulo, bx + 5, by + 4);
    doc.setFont(FS, 'normal'); doc.setFontSize(8.5); doc.setTextColor(...PX.ink);
    doc.text(conteudo, bx + 5, by + 14);
    // Linha de assinatura
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.3);
    doc.line(bx + 5, by + bh - 6, bx + bw - 5, by + bh - 6);
    doc.setFont(FS, 'normal'); doc.setFontSize(5.5); doc.setTextColor(...PX.lgray);
    doc.text('ASSINATURA', bx + bw / 2, by + bh - 2, { align: 'center' });
  };
  drawSigBox(M, y, sigW, sigH, 'RESPONSÁVEL TÉCNICO', obra?.resp || '-');
  drawSigBox(M + sigW + 4, y, sigW, sigH, 'LOCAL E DATA', (obra?.local || '-') + ',  ' + fmtDt(rdo.data));
  doc.setLineWidth(0.2);

  if (lote) return doc;                           // o lote numera as páginas e salva no final
  pFtr(doc);
  if(opts?.preview){
    // Retornar o doc para preview inline
    return doc;
  }
  // Nome do arquivo: "RDO NOME DA OBRA DD-MM-AAAA.pdf" (ex.: RDO ALPHA H05 10-08-2026.pdf)
  const nomeObraArq = (obra?.nome || 'OBRA').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  const dataArq = rdo.data ? String(rdo.data).slice(0, 10).split('-').reverse().join('-') : '';
  doc.save(('RDO ' + nomeObraArq + ' ' + dataArq).trim() + '.pdf');
  toast('📄', 'RDO exportado (' + (rdo.fotos?.length || 0) + ' foto(s))!');
}
// ─────────────────────────────────────────────────────────────────
// 2. CRONOGRAMA / GANTT
// ─────────────────────────────────────────────────────────────────
function exportGanttPDF() {
  const cronSel=document.getElementById('cron-obra-sel');
  const obraId=cronSel&&cronSel.value?cronSel.value:null;
  const obra = obraId ? DB.obras.find(o=>o.id===obraId) : getObra();
  const ets  = obra ? DB.etapas.filter(e => e.obraId === obra.id) : DB.etapas;
  if (!ets.length) { toast('⚠️', 'Nenhuma etapa cadastrada para a obra selecionada!'); return; }
  const doc = new jsPDF('landscape');
  const PW  = doc.internal.pageSize.getWidth();
  const conc = ets.filter(e => e.pct >= 100).length;
  const pm   = ets.length ? Math.round(ets.reduce((a,e) => a + Number(e.pct||0), 0) / ets.length) : 0;
  const atrs = ets.filter(e => e.status === 'late').length;
  let y = pHdr(doc, 'Cronograma de Obra', (obra?.nome||'Todas as Obras') + '   —   ' + ets.length + ' etapas');
  y += 4;

  // ── 4 KPIs
  const cw = 67, ch = 24, gap = 3;
  pKpi(doc, 9,              y, cw, ch, 'Total de Etapas', String(ets.length), 'planejadas');
  pKpi(doc, 9+cw+gap,       y, cw, ch, 'Avanco Medio',    pm+'%',            'fisico acumulado');
  pKpi(doc, 9+2*(cw+gap),   y, cw, ch, 'Concluidas',      conc+' / '+ets.length, '100% executadas');
  pKpi(doc, 9+3*(cw+gap),   y, cw, ch, 'Com Atraso',      String(atrs),      atrs ? 'requerem atencao' : 'sem atrasos');
  y += ch + 7;

  // ── Barra de progresso geral
  y = pSec(doc, y, 'Progresso Geral da Obra', null, PW);
  doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray);
  doc.text('Avanco fisico medio: ' + pm + '%', 9, y);
  pBar(doc, 9, y+3, PW-30, 5, pm);
  y += 14;

  // ── Tabela de etapas
  y = pSec(doc, y, 'Detalhamento das Etapas', null, PW);
  const SM = { plan:'Planejado', prog:'Em Andamento', done:'Concluido', late:'Atrasado' };
  doc.autoTable({
    startY: y,
    head: [['No.','Etapa / Atividade','Status','%','Inicio','Termino','Responsavel','Observacoes']],
    body: ets.map((e,i) => [
      i+1, e.nome, SM[e.status]||'—', e.pct+'%',
      e.inicio ? fmtDt(e.inicio) : '—',
      e.fim    ? fmtDt(e.fim)    : '—',
      e.resp||'—', e.obs||'—'
    ]),
    foot: [['','MEDIA GERAL','',pm+'%','','','','']],
    theme: 'striped',
    headStyles: hStyle(),
    footStyles: { ...totRow() },
    bodyStyles: bStyle(),
    alternateRowStyles: altRow(),
    columnStyles: {
      0: { cellWidth: 8,  halign: 'center', textColor: PX.gray },
      1: { cellWidth: 75, fontStyle: 'bold' },
      2: { cellWidth: 28, halign: 'center' },
      3: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 26, halign: 'center' },
      5: { cellWidth: 26, halign: 'center' },
      6: { cellWidth: 45 },
      7: { cellWidth: 57 }
    },
    didParseCell: (d) => {
      if (d.section === 'body' && d.column.index === 2) {
        const t = d.cell.text[0];
        if      (t === 'Atrasado')     { d.cell.styles.textColor = PX.red;   d.cell.styles.fontStyle = 'bold'; }
        else if (t === 'Concluido')    { d.cell.styles.textColor = PX.green; d.cell.styles.fontStyle = 'bold'; }
        else if (t === 'Em Andamento') { d.cell.styles.textColor = PX.blue; }
      }
      if (d.section === 'body' && d.column.index === 3) {
        const v = parseInt(d.cell.text[0]);
        d.cell.styles.textColor = v >= 100 ? PX.green : v >= 50 ? PX.ink : PX.amber;
      }
    },
    margin: { left: 9, right: 9 }
  });

  pFtr(doc);
  doc.save('Cronograma_' + (obra?.nome?.replace(/\s/g,'_')||'Obras') + '.pdf');
  toast('📄', 'Cronograma exportado com sucesso!');
}
// ─────────────────────────────────────────────────────────────────
// 3. FOLHA DE PAGAMENTO
// ─────────────────────────────────────────────────────────────────
function exportFolhaPDF() {
  const rows = window._folhaRows;
  if (!rows?.length) { toast('⚠️', 'Calcule a folha primeiro!'); goPage('equipe'); return; }
  const p     = window._folhaPer;
  const obraId = document.getElementById('fol-obra')?.value;
  const oNome  = obraId ? DB.obras.find(x => x.id == obraId)?.nome : 'Todas as Obras';
  const totDias = rows.reduce((a,r) => a + r.totalDias, 0);
  const totVal  = rows.reduce((a,r) => a + r.total,    0);
  const doc = new jsPDF();
  let y = pHdr(doc, 'Folha de Pagamento', fmtDt(p?.de||'') + ' a ' + fmtDt(p?.ate||'') + '   —   ' + oNome);
  y += 4;

  // ── 4 KPIs
  const cw = 45, ch = 24, gap = 2;
  pKpi(doc, 9,             y, cw, ch, 'Colaboradores',  String(rows.length),            'no periodo');
  pKpi(doc, 9+cw+gap,      y, cw, ch, 'Total de Diarias', totDias%1===0?String(totDias):totDias.toFixed(1), 'dias trabalhados');
  pKpi(doc, 9+2*(cw+gap),  y, cw, ch, 'Media por Diaria', rows.length&&totDias ? fmtR(totVal/totDias) : '—', 'valor medio');
  pKpi(doc, 9+3*(cw+gap),  y, cw, ch, 'Total a Pagar',  fmtR(totVal),                  'valor bruto');
  y += ch + 8;

  // ── Tabela de colaboradores
  y = pSec(doc, y, 'Detalhamento por Colaborador');
  doc.autoTable({
    startY: y,
    head: [['No.','Nome','Funcao','CPF','Diaria','Dias','Meias','Total']],
    body: rows.map((r,i) => [
      i+1, r.col.nome, r.col.funcao||'—', r.col.cpf||'—',
      fmtR(r.diaria), String(r.diasInt||0),
      r.meias ? r.meias+'x 1/2' : '—',
      fmtR(r.total)
    ]),
    foot: [['','TOTAL GERAL','','','',String(totDias%1===0?totDias:totDias.toFixed(1)),'',fmtR(totVal)]],
    theme: 'striped',
    headStyles: hStyle(),
    footStyles: { ...totRow() },
    bodyStyles: bStyle(),
    alternateRowStyles: altRow(),
    columnStyles: {
      0: { cellWidth: 8,  halign: 'center', textColor: PX.gray },
      1: { cellWidth: 46, fontStyle: 'bold' },
      2: { cellWidth: 30 },
      3: { cellWidth: 28 },
      4: { cellWidth: 24, halign: 'right' },
      5: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 22, halign: 'right', fontStyle: 'bold' }
    },
    margin: { left: 9, right: 9 }
  });
  y = doc.lastAutoTable.finalY + 10;

  // ── Recibos de assinatura
  if (y > 228) { doc.addPage(); y = pHdr(doc, 'Folha — Recibos de Pagamento', oNome) + 10; }
  y = pSec(doc, y, 'Recibos de Pagamento');
  const sigW = 89, sigH = 28, sigGap = 13;
  let recY = y;
  rows.forEach((r, i) => {
    if (i > 0 && i % 8 === 0) {
      doc.addPage(); recY = pHdr(doc, 'Folha — Recibos (cont.)', oNome) + 12;
      recY = pSec(doc, recY, 'Recibos (continuacao)');
    }
    const col = i % 2;
    if (col === 0 && i > 0) recY += sigH + 5;
    const rx = col === 0 ? 9 : 9 + sigW + sigGap;
    doc.setFillColor(...PX.bg);  doc.rect(rx, recY, sigW, sigH, 'F');
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.25); doc.rect(rx, recY, sigW, sigH, 'S');
    doc.setFillColor(...PX.navy); doc.rect(rx, recY, sigW, 5.5, 'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(255,255,255);
    doc.text(r.col.nome.substring(0,24), rx+4, recY+4.2);
    doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray);
    doc.text((r.col.funcao||'—') + '  |  ' + (r.diasInt||0) + ' dias + ' + (r.meias||0) + ' meias', rx+4, recY+12);
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...PX.ink);
    doc.text('Total: ' + fmtR(r.total), rx+4, recY+20);
    doc.setDrawColor(...PX.lgray); doc.setLineWidth(0.4);
    doc.line(rx+4, recY+sigH-3, rx+sigW-4, recY+sigH-3);
    doc.setFont('helvetica','normal'); doc.setFontSize(6); doc.setTextColor(...PX.lgray);
    doc.text('Assinatura', rx+4, recY+sigH-0.5);
    doc.setLineWidth(0.2);
  });

  pFtr(doc);
  doc.save('Folha_Pagamento_' + (p?.de||'periodo') + '.pdf');
  toast('📄', 'Folha de Pagamento gerada com sucesso!');
}
// ─────────────────────────────────────────────────────────────────
// 4. DRE — DEMONSTRATIVO FINANCEIRO
// ─────────────────────────────────────────────────────────────────
function _finLancsFiltrados() {
  return DB.lancs.filter(_finPassa);   // mesma regra da tela (js/financeiro.js)
}

// ── Exportar lançamentos financeiros (filtros atuais) para Excel
function exportFinXLS() {
  if (typeof XLSX === 'undefined') { toast('⚠️', 'Biblioteca de Excel ainda carregando. Tente novamente.'); return; }
  const lans = _finLancsFiltrados().filter(l => l.tipo === 'Despesa');
  if (!lans.length) { toast('⚠️', 'Nenhum lancamento nos filtros atuais!'); return; }
  const obraNome = id => (DB.obras.find(o => o.id == id)?.nome) || '—';
  const ordenados = [...lans].sort((a, b) => String(b.data||'').localeCompare(String(a.data||'')));
  const wb = XLSX.utils.book_new();

  const head = ['Data', 'Tipo', 'Descrição', 'Obra', 'Categoria', 'Centro de Custo', 'Fornecedor', 'NF', 'Forma de pagamento', 'Valor (R$)'];
  const body = ordenados.map(l => [
    l.data ? fmtDt(l.data) : '—', l.tipo || '—', l.desc || '—', obraNome(l.obraId),
    l.cat || '—', l.cc || '—', l.forn || '—', l.nf || '—', l.forma || '—', Number(l.valor || 0)
  ]);
  const totDesp = lans.filter(l => l.tipo === 'Despesa').reduce((a, l) => a + Number(l.valor || 0), 0);
  const rodape = [[], ['', '', 'TOTAL DESPESAS', '', '', '', '', '', '', totDesp]];
  const ws = XLSX.utils.aoa_to_sheet([head, ...body, ...rodape]);
  ws['!cols'] = [{wch:12},{wch:10},{wch:40},{wch:25},{wch:20},{wch:18},{wch:28},{wch:12},{wch:18},{wch:15}];
  ws['!autofilter'] = { ref: 'A1:J' + (body.length + 1) };
  for (let r = 1; r < body.length + rodape.length + 1; r++) {
    const c = ws[XLSX.utils.encode_cell({ r, c: 9 })];
    if (c && typeof c.v === 'number') c.z = '#,##0.00';
  }
  XLSX.utils.book_append_sheet(wb, ws, 'Lancamentos');

  const cats = {};
  lans.filter(l => l.tipo === 'Despesa').forEach(l => { const k = l.cat || 'Sem Categoria'; cats[k] = (cats[k] || 0) + Number(l.valor || 0); });
  const catRows = Object.entries(cats).sort((a, b) => b[1] - a[1])
    .map(([c, v]) => [c, v, totDesp > 0 ? +(v / totDesp * 100).toFixed(2) : 0]);
  const wsCat = XLSX.utils.aoa_to_sheet([['Categoria', 'Valor (R$)', '% do Total'], ...catRows, [], ['TOTAL', totDesp, 100]]);
  wsCat['!cols'] = [{wch:30},{wch:16},{wch:12}];
  for (let r = 1; r <= catRows.length + 2; r++) { const c = wsCat[XLSX.utils.encode_cell({ r, c: 1 })]; if (c) c.z = '#,##0.00'; }
  XLSX.utils.book_append_sheet(wb, wsCat, 'Resumo por Categoria');

  const obras = {};
  lans.filter(l => l.tipo === 'Despesa').forEach(l => { const k = obraNome(l.obraId); obras[k] = (obras[k] || 0) + Number(l.valor || 0); });
  const obraRows = Object.entries(obras).sort((a, b) => b[1] - a[1]);
  const wsObra = XLSX.utils.aoa_to_sheet([['Obra', 'Despesas (R$)'], ...obraRows]);
  wsObra['!cols'] = [{wch:30},{wch:16}];
  for (let r = 1; r <= obraRows.length; r++) { const c = wsObra[XLSX.utils.encode_cell({ r, c: 1 })]; if (c) c.z = '#,##0.00'; }
  XLSX.utils.book_append_sheet(wb, wsObra, 'Resumo por Obra');

  XLSX.writeFile(wb, 'Financeiro_ObraTech_' + hojeISO() + '.xlsx');
  toast('📊', 'Planilha financeira exportada (' + lans.length + ' lancamentos)!');
}

// Gráfico de barras do gasto de cada mês da obra + linha do acumulado em % do orçamento + quadro-resumo
function _pdfGraficoMensal(doc, y, o) {
  const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  const porMes = {};
  o.lans.forEach(l => { const d = _dataISO(l.data); if (!d) return; const k = d.slice(0,7); porMes[k] = (porMes[k] || 0) + Number(l.valor || 0); });
  const corte = (o.fim || '').slice(0,7);                       // fim do período filtrado: nada depois dele
  let chaves = Object.keys(porMes).sort().filter(k => !corte || k <= corte);
  if (!chaves.length) return y;
  // meses contínuos (mês sem gasto aparece zerado) até o fim do período do relatório
  const ultimo = corte || chaves[chaves.length-1];
  const meses = []; let [a, m] = chaves[0].split('-').map(Number);
  while (true) { const k = a + '-' + String(m).padStart(2,'0'); meses.push([k, porMes[k] || 0]); if (k >= ultimo || meses.length > 120) break; m++; if (m > 12) { m = 1; a++; } }
  const rotulo = k => MESES[+k.slice(5,7)-1] + '/' + k.slice(2,4);
  const noPeriodo = k => o.ini && k >= o.ini.slice(0,7) && k <= (o.fim || o.ini).slice(0,7);

  const W = doc.internal.pageSize.getWidth(), M = o.M, CW = o.CW;
  const ALT = 132;                                   // seção + gráfico + legenda + resumo
  if (y + ALT > 278) { doc.addPage(); y = pHdr(doc, o.TIT, o.SUB) + 6; }
  y = pSec(doc, y, 'Gasto Mensal da Obra');

  const temOrc = o.orc > 0;
  const gx = M + 16, gy = y + 10, gw = CW - (temOrc ? 30 : 18), gh = 76;
  const maior = Math.max(...meses.map(x => x[1]), 1);
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); for (const f of [1,1.2,1.5,2,2.5,3,4,5,6,8,10]) if (f*p >= v) return f*p; return 10*p; };
  const topo = nice(maior * 1.18);
  const milhar = v => v >= 1000 ? 'R$ ' + (v/1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : 'R$ ' + Math.round(v);
  doc.setDrawColor(230,232,236); doc.setLineWidth(0.2); _pdfSans(doc,'normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.gray);
  for (let i = 0; i <= 4; i++) { const yy = gy + gh - gh*i/4; doc.line(gx, yy, gx+gw, yy); doc.text(milhar(topo*i/4), gx - 2, yy + 1, { align: 'right' }); }

  const n = meses.length, slot = gw / n, bw = slot * (n > 12 ? 0.7 : 0.56);
  const COR = corEmpresa().map(c => Math.round(c + (255 - c) * 0.15)), LAR = [238, 90, 36];
  const fVal = n <= 8 ? 7 : n <= 12 ? 6 : n <= 18 ? 5 : 4.2, fMes = n <= 12 ? 7.5 : n <= 18 ? 6 : 5;
  const totalAc = meses.reduce((s, x) => s + x[1], 0);
  const pAc = totalAc / o.orc * 100;
  const pmax = temOrc ? (pAc <= 20 ? 20 : Math.ceil(pAc / 20) * 20) : 0;   // múltiplo de 20: eixo com 0/25/50/75/100% da escala em números redondos
  let ac = 0; const pts = [], rots = [];
  meses.forEach(([k, v], i) => {
    const x = gx + slot*i + (slot - bw)/2, h = gh * v / topo, yy = gy + gh - h, dst = noPeriodo(k);
    if (h > 0) { doc.setFillColor(...(dst ? LAR : COR)); doc.roundedRect(x, yy, bw, h, Math.min(1, h/2), Math.min(1, h/2), 'F'); if (h > 1.5) doc.rect(x, yy + 1.5, bw, h - 1.5, 'F'); }
    // Com muitos meses o valor vai resumido ("96 mil") para não encostar no vizinho
    if (v > 0) rots.push([n > 12 ? Math.round(v/1000).toLocaleString('pt-BR') + ' mil' : (v >= 100000 && n > 8 ? milhar(v).replace('R$ ', '') : fmtR(v).replace(',00', '')), x + bw/2, yy - 2, dst]);
    _pdfSans(doc, dst ? 'bold' : 'normal'); doc.setFontSize(fMes); doc.setTextColor(...(dst ? LAR : PX.gray));
    doc.text(rotulo(k).toUpperCase(), x + bw/2, gy + gh + 5, { align: 'center' });
    ac += v; if (temOrc) pts.push([x + bw/2, gy + gh - gh * Math.min(1, ac / o.orc * 100 / pmax)]);
  });
  if (temOrc) {
    _pdfSans(doc,'normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.gray);
    for (let i = 0; i <= 4; i++) { const yy = gy + gh - gh*i/4; doc.text(Math.round(pmax*i/4) + '%', gx + gw + 2, yy + 1); }
    doc.setDrawColor(...PX.gray); doc.setLineWidth(0.5); doc.setLineDashPattern([1.2, 1], 0);
    for (let i = 1; i < pts.length; i++) doc.line(pts[i-1][0], pts[i-1][1], pts[i][0], pts[i][1]);
    doc.setLineDashPattern([], 0);
    pts.forEach(([x, yy]) => { doc.setFillColor(255,255,255); doc.circle(x, yy, n > 18 ? 0.7 : 1.1, 'F'); doc.setDrawColor(...PX.gray); doc.circle(x, yy, n > 18 ? 0.7 : 1.1, 'S'); });
  }
  // valores sobre as barras, com fundo branco (por cima da linha)
  rots.forEach(([t, x, yy, dst]) => { _pdfSans(doc,'bold'); doc.setFontSize(fVal); const tw = doc.getTextWidth(t) + 2.4;
    doc.setFillColor(255,255,255); doc.roundedRect(x - tw/2, yy - fVal*0.42, tw, fVal*0.55, 0.6, 0.6, 'F'); doc.setTextColor(...(dst ? LAR : PX.ink)); doc.text(t, x, yy, { align: 'center' }); });

  // legenda
  const ly = gy + gh + 12; let lx = gx;
  const leg = (cor, txt, linha) => { if (linha) { doc.setDrawColor(...cor); doc.setLineWidth(0.5); doc.setLineDashPattern([1.2,1],0); doc.line(lx, ly-1, lx+6, ly-1); doc.setLineDashPattern([],0); lx += 8; }
    else { doc.setFillColor(...cor); doc.rect(lx, ly-3, 3.5, 3.5, 'F'); lx += 5.5; }
    _pdfSans(doc,'normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray); doc.text(txt, lx, ly); lx += doc.getTextWidth(txt) + 8; };
  leg(COR, 'Gasto no mês');
  if (o.ini) { const sel = meses.filter(x => noPeriodo(x[0])).map(x => rotulo(x[0])); leg(LAR, (sel.length > 1 ? 'Período deste relatório (' + sel[0] + ' a ' + sel[sel.length-1] + ')' : 'Mês deste relatório (' + (sel[0] || '') + ')')); }
  if (temOrc) leg(PX.gray, 'Acumulado em % do orçamento (eixo à direita)', true);

  // quadro-resumo
  const comGasto = meses.filter(x => x[1] > 0);
  const maiorM = comGasto.reduce((a, x) => x[1] > a[1] ? x : a, comGasto[0]), menorM = comGasto.reduce((a, x) => x[1] < a[1] ? x : a, comGasto[0]);
  doc.autoTable({ ...o.tab, startY: ly + 7,
    head: [['MÉDIA MENSAL', 'MAIOR MÊS', 'MENOR MÊS', 'ACUMULADO'].concat(temOrc ? ['% DO ORÇAMENTO'] : [])],
    body: [[fmtR(totalAc / n), rotulo(maiorM[0]) + ' · ' + fmtR(maiorM[1]), rotulo(menorM[0]) + ' · ' + fmtR(menorM[1]), fmtR(totalAc)].concat(temOrc ? [(totalAc / o.orc * 100).toFixed(1).replace('.', ',') + '%'] : [])],
    didParseCell: d => { d.cell.styles.halign = 'center'; }
  });
  doc.setTextColor(...PX.ink); doc.setLineWidth(0.2);
  return doc.lastAutoTable.finalY + 8;
}

async function exportFinPDF() {
  // Período filtrado: lançamentos detalhados e formas de pagamento
  const lans = _finLancsFiltrados().filter(l => l.tipo === 'Despesa');
  if (!lans.length) { toast('⚠️', 'Nenhum lançamento nos filtros atuais!'); return; }

  const dep  = lans.reduce((a,l) => a+Number(l.valor||0), 0);
  const nDep = lans.length;

  // Obra(s) do relatório: vai para o cabeçalho (sem coluna "Obra" na tabela)
  const idsObra = _finFiltros.obra ? [..._finFiltros.obra].map(String) : [...new Set(lans.map(l => String(l.obraId||'')))].filter(Boolean);
  const obrasRel = idsObra.map(id => DB.obras.find(o => String(o.id) === id)).filter(Boolean);
  const umaObra = obrasRel.length === 1 ? obrasRel[0] : null;
  const nomeObras = umaObra ? umaObra.nome : (obrasRel.length ? obrasRel.length + ' obras' : 'Todas as obras');

  // Com filtro de datas: o acumulado (desde o início da obra) usa as mesmas obras, sem o período
  const temPeriodo = !!(_finFiltros.dataIni || _finFiltros.dataFim);
  // ... e só até o fim do período: um relatório de novembro não inclui gastos de dezembro
  const lansGeral = temPeriodo
    ? DB.lancs.filter(l => l.tipo === 'Despesa' && (!idsObra.length || idsObra.includes(String(l.obraId)))
        && (!_finFiltros.dataFim || (_dataISO(l.data) && _dataISO(l.data) <= _finFiltros.dataFim)))
    : lans;
  const depGeral = lansGeral.reduce((a,l) => a+Number(l.valor||0), 0);
  const datasGeral = lansGeral.map(l => _dataISO(l.data)).filter(Boolean).sort();
  const datas = lans.map(l => _dataISO(l.data)).filter(Boolean).sort();
  const ini = _finFiltros.dataIni || datas[0] || '', fim = _finFiltros.dataFim || datas[datas.length-1] || '';
  // "Novembro/2026" quando o período é um mês inteiro
  const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const mesInteiro = (() => { if (!ini || !fim || ini.slice(0,7) !== fim.slice(0,7) || ini.slice(8) !== '01') return '';
    const [a, m] = ini.split('-').map(Number); return new Date(a, m, 0).getDate() === Number(fim.slice(8)) ? MESES[m-1] + '/' + a : ''; })();
  const periodo = mesInteiro || (ini ? fmtDt(ini) + ' a ' + fmtDt(fim) : '');

  const doc = new jsPDF();
  await _pdfUsarFontesMarca(doc);
  const FS = doc.__fonte ? 'Manrope' : 'helvetica';
  const TIT = 'DRE Financeiro';
  const SUB = 'Obra: ' + nomeObras + (periodo ? '  -  ' + (temPeriodo ? 'Período: ' : '') + periodo : '');
  let y = pHdr(doc, TIT, SUB) + 2;

  // Faixa com a obra, bem visível abaixo do cabeçalho
  const W = doc.internal.pageSize.getWidth(), M = 9, CW = W - M*2;
  doc.setFillColor(...PX.bg); doc.setDrawColor(...PX.silver); doc.setLineWidth(0.2);
  doc.rect(M, y, CW, 13, 'FD');
  doc.setFillColor(...corEmpresa()); doc.rect(M, y, 2.2, 13, 'F');
  _pdfSans(doc, 'normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.gray);
  doc.text(umaObra ? 'OBRA' : 'OBRAS', M + 6, y + 5);
  _pdfTitulo(doc); doc.setFontSize(12); doc.setTextColor(...PX.ink);
  doc.text(umaObra ? umaObra.nome.toUpperCase() : obrasRel.map(o => o.nome).join(', ').toUpperCase().substring(0, 90) || 'TODAS AS OBRAS', M + 6, y + 10.5);
  _pdfSans(doc, 'normal'); doc.setFontSize(7.5); doc.setTextColor(...PX.gray);
  if (temPeriodo) {
    doc.text('Período do relatório: ' + periodo + '   ·   ' + nDep + ' lançamento' + (nDep > 1 ? 's' : ''), W - M - 4, y + 5.6, { align: 'right' });
    doc.text('Acumulado de ' + (datasGeral[0] ? fmtDt(datasGeral[0]) : 'o início') + ' a ' + fmtDt(_finFiltros.dataFim || datasGeral[datasGeral.length-1] || hojeISO()) + '   ·   ' + lansGeral.length + ' lançamentos', W - M - 4, y + 10, { align: 'right' });
  } else if (periodo) {
    doc.text('Período: ' + periodo + '   ·   ' + nDep + ' lançamento' + (nDep > 1 ? 's' : ''), W - M - 4, y + 8, { align: 'right' });
  }
  y += 19;

  // ── Indicadores: despesa geral (acumulada) e do período; orçamento e saldo sobre a despesa geral
  const obraFiltro = umaObra || (_finFiltros.obra ? DB.obras.find(o=>_finFiltros.obra.has(String(o.id))) : null);
  const orc = obraFiltro ? Number(obraFiltro.orc||0) : obrasRel.reduce((a,o)=>a+Number(o.orc||0),0);
  const saldoOrc = orc - depGeral;
  const pctOrc = orc > 0 ? ' · ' + (depGeral/orc*100).toFixed(1).replace('.', ',') + '% do orçamento' : '';
  if (temPeriodo) {
    const cw = (CW - 6) / 4, ch = 24, gap = 2;
    pKpi(doc, M, y, cw, ch, 'Despesa Geral (acumulada)', fmtR(depGeral), _finFiltros.dataFim ? 'do início até ' + fmtDt(_finFiltros.dataFim) : 'desde o início da obra');
    pKpi(doc, M+(cw+gap), y, cw, ch, 'Despesa do Período', fmtR(dep), nDep + ' lançamentos');
    pKpi(doc, M+2*(cw+gap), y, cw, ch, 'Orçamento Geral', fmtR(orc), orc>0 ? 'previsto' : 'não informado');
    pKpi(doc, M+3*(cw+gap), y, cw, ch, 'Saldo Orçamentário', fmtR(saldoOrc), saldoOrc>=0 ? 'sobre a despesa geral' : 'acima do orçado');
  } else {
    const cw = (CW - 4) / 3, ch = 24, gap = 2;
    pKpi(doc, M, y, cw, ch, 'Total de Despesas', fmtR(dep), nDep + ' lançamentos');
    pKpi(doc, M+cw+gap, y, cw, ch, 'Orçamento', fmtR(orc), orc>0 ? 'previsto' : 'não informado');
    pKpi(doc, M+2*(cw+gap), y, cw, ch, 'Saldo Orçamentário', fmtR(saldoOrc), saldoOrc>=0 ? 'Dentro do orçado' : 'Acima do orçado');
  }
  y += 24 + (pctOrc && temPeriodo ? 4 : 8);
  if (pctOrc && temPeriodo) { _pdfSans(doc, 'normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray); doc.text('Executado até agora: ' + fmtR(depGeral) + pctOrc.replace(' · ', ' (') + ')', M, y + 1); y += 8; }

  const tab = { theme: 'plain', styles: { font: FS, overflow: 'linebreak' }, headStyles: hStyle(),
    bodyStyles: { ...bStyle(), lineColor: [235, 237, 240], lineWidth: 0.15, cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 }, valign: 'middle' },
    margin: { left: M, right: M, top: 40 }, tableWidth: CW, rowPageBreak: 'avoid' };   // linha nunca se divide entre páginas
  const zebra = d => { if (d.section === 'body' && d.row.index % 2 === 0) d.cell.styles.fillColor = [250, 251, 253]; };
  // Colunas de valores: título e números centralizados na mesma linha vertical
  const centra = (cols) => d => { if (cols.includes(d.column.index) && d.cell.colSpan === 1) d.cell.styles.halign = 'center'; };
  const pct = (v, t) => t > 0 ? (v/t*100).toFixed(2).replace('.', ',') + '%' : '0,00%';

  // ── Resumo por categoria: no período e acumulado (geral)
  y = pSec(doc, y, temPeriodo ? 'Resumo por Categoria — Período e Acumulado' : 'Resumo por Categoria');
  const m2Obra = obraFiltro ? Number(obraFiltro.m2||0) : obrasRel.reduce((a,o)=>a+Number(o.m2||0),0);
  const soma = (lista, cat) => lista.filter(l => (l.cat||'Sem Categoria')===cat).reduce((a,l)=>a+Number(l.valor||0),0);
  const catsData = [...new Set(lansGeral.map(l => l.cat||'Sem Categoria'))].map(cat => ({ cat, per: soma(lans, cat), ger: soma(lansGeral, cat) }))
    .sort((a,b) => b.ger - a.ger);
  const totStyle = d => { d.cell.styles.fillColor = corEmpresa(); d.cell.styles.textColor = [255,255,255]; d.cell.styles.fontStyle = 'bold'; };
  if (temPeriodo) {
    doc.autoTable({ ...tab, startY: y,
      head: [[{ content: 'CATEGORIA', rowSpan: 2, styles: { valign: 'middle' } }, { content: 'NO PERÍODO' + (mesInteiro ? ' (' + mesInteiro.toUpperCase() + ')' : ''), colSpan: 2, styles: { halign: 'center', valign: 'middle' } }, { content: 'ACUMULADO (GERAL)', colSpan: 3, styles: { halign: 'center', valign: 'middle' } }],
             ['VALOR (R$)', '%', 'VALOR (R$)', 'R$/M²', '%']],
      body: [
        ...catsData.map(c => [c.cat, c.per ? fmtR(c.per) : '—', c.per ? pct(c.per, dep) : '—', fmtR(c.ger), m2Obra>0 ? fmtR(c.ger/m2Obra) : '—', pct(c.ger, depGeral)]),
        ['TOTAL', fmtR(dep), '100,00%', fmtR(depGeral), m2Obra>0 ? fmtR(depGeral/m2Obra) : '—', '100,00%']
      ],
      columnStyles: { 0: {}, 1: { cellWidth: 30, fontStyle: 'bold' }, 2: { cellWidth: 18 }, 3: { cellWidth: 32, fontStyle: 'bold' }, 4: { cellWidth: 24 }, 5: { cellWidth: 18 } },
      didParseCell: d => { zebra(d); if (d.section !== 'head' || d.row.index === 1) centra([1,2,3,4,5])(d);
        if (d.section === 'body' && d.row.index === catsData.length) totStyle(d);
        else if (d.section === 'body' && d.column.index <= 2 && d.column.index >= 1) d.cell.styles.fillColor = d.row.index % 2 === 0 ? [244, 246, 248] : [248, 249, 251];
        if (d.section === 'body' && d.column.index === 3) d.cell.styles.lineWidth = { left: 0.5, top: 0.15, bottom: 0.15, right: 0.15 }; }
    });
  } else {
    doc.autoTable({ ...tab, startY: y,
      head: [['CATEGORIA', 'VALOR (R$)', 'R$/M²', '% DO TOTAL']],
      body: [
        ...catsData.map(c => [c.cat, fmtR(c.ger), m2Obra>0 ? fmtR(c.ger/m2Obra) : '—', pct(c.ger, depGeral)]),
        ['TOTAL GERAL', fmtR(depGeral), m2Obra>0 ? fmtR(depGeral/m2Obra) : '—', '100,00%']
      ],
      columnStyles: { 0: {}, 1: { cellWidth: 40, fontStyle: 'bold' }, 2: { cellWidth: 32 }, 3: { cellWidth: 30 } },
      didParseCell: d => { zebra(d); centra([1,2,3])(d); if (d.section === 'body' && d.row.index === catsData.length) totStyle(d); }
    });
  }
  y = doc.lastAutoTable.finalY + 9;

  // ── Lançamentos detalhados: do mais antigo para o mais recente, sem cortar textos
  if (y > 230) { doc.addPage(); y = pHdr(doc, TIT, SUB) + 6; }
  y = pSec(doc, y, temPeriodo ? 'Lançamentos Detalhados — ' + periodo : 'Lançamentos Detalhados');
  const ordenados = lans.slice().sort((a,b) => _dataISO(a.data).localeCompare(_dataISO(b.data)) || String(a.desc||'').localeCompare(String(b.desc||''), 'pt-BR'));
  doc.autoTable({ ...tab, startY: y,
    head: [['DATA', 'DESCRIÇÃO', 'CATEGORIA', 'FORNECEDOR', 'PAGAMENTO', 'VALOR (R$)']],
    // Textos dos lançamentos em maiúsculas (padrão do relatório)
    body: ordenados.map(l => [fmtDt(l.data), String(l.desc||'—').toUpperCase(), String(l.cat||'—').toUpperCase(), String(l.forn||'—').toUpperCase(), String(l.forma||'—').toUpperCase(), fmtR(Number(l.valor||0))]),
    foot: [[{ content: 'TOTAL', colSpan: 5, styles: { halign: 'right' } }, { content: fmtR(dep), styles: { halign: 'center' } }]],
    footStyles: { ...totRow(), font: FS, fontSize: 8, cellPadding: { top: 2.6, bottom: 2.6, left: 3, right: 3 } },
    showFoot: 'lastPage',
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' },              // data numa linha só
      1: { },                                              // descrição: largura que sobrar, quebra só entre palavras
      2: { },
      3: { },
      4: { cellWidth: 36, halign: 'center' },              // "CARTÃO DE CRÉDITO" numa linha
      5: { cellWidth: 30, fontStyle: 'bold' }
    },
    didParseCell: d => { zebra(d); if (d.section !== 'foot') centra([0,4,5])(d); },
    didDrawPage: d => { if (d.pageNumber > 1) pHdr(doc, TIT, SUB); }
  });
  y = doc.lastAutoTable.finalY + 10;

  // ── Resumo por forma de pagamento: só as formas que têm lançamentos (sem forma = "Não informado")
  const porForma = {};
  lans.forEach(l => { const f = l.forma || 'Não informado'; (porForma[f] = porForma[f] || { n: 0, v: 0 }); porForma[f].n++; porForma[f].v += Number(l.valor || 0); });
  const formas = Object.entries(porForma).sort((a, b) => (a[0] === 'Não informado') - (b[0] === 'Não informado') || b[1].v - a[1].v);
  if (formas.length) {
    if (y + 22 + formas.length * 9 > 275) { doc.addPage(); y = pHdr(doc, TIT, SUB) + 6; }
    y = pSec(doc, y, temPeriodo ? 'Resumo por Forma de Pagamento — ' + periodo : 'Resumo por Forma de Pagamento');
    doc.autoTable({ ...tab, startY: y,
      head: [['FORMA DE PAGAMENTO', 'LANÇAMENTOS', 'VALOR (R$)', '% DO TOTAL']],
      body: [
        ...formas.map(([f, x]) => [f, String(x.n), fmtR(x.v), dep > 0 ? (x.v / dep * 100).toFixed(2).replace('.', ',') + '%' : '0,00%']),
        ['TOTAL', String(nDep), fmtR(dep), '100,00%']
      ],
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { cellWidth: 32 }, 2: { cellWidth: 45, fontStyle: 'bold' }, 3: { cellWidth: 32 } },
      didParseCell: d => { zebra(d); centra([1,2,3])(d);
        if (d.section === 'body' && d.row.index === formas.length) { d.cell.styles.fillColor = corEmpresa(); d.cell.styles.textColor = [255,255,255]; d.cell.styles.fontStyle = 'bold'; }
        else if (d.section === 'body' && d.row.raw[0] === 'Não informado') { d.cell.styles.textColor = PX.gray; d.cell.styles.fontStyle = 'italic'; } },
      didDrawPage: d => { if (d.pageNumber > 1) pHdr(doc, TIT, SUB); }
    });
    // Barra de proporção por forma (mesma cor da empresa, tons diferentes)
    y = doc.lastAutoTable.finalY + 5;
    if (dep > 0 && y + 12 < 278) {
      let x = M; const cor = corEmpresa();
      formas.forEach(([f, v], i) => {
        const w = CW * v.v / dep; if (w <= 0) return;
        const t = Math.min(0.85, i * 0.22); doc.setFillColor(...cor.map(c => Math.round(c + (255 - c) * t)));
        doc.rect(x, y, w, 4, 'F'); x += w;
      });
      let lx = M; _pdfSans(doc, 'normal'); doc.setFontSize(6.8);
      formas.forEach(([f, v], i) => {
        const t = Math.min(0.85, i * 0.22); doc.setFillColor(...corEmpresa().map(c => Math.round(c + (255 - c) * t)));
        doc.rect(lx, y + 7, 3, 3, 'F'); doc.setTextColor(...PX.gray);
        const rot = f + ' ' + (v.v / dep * 100).toFixed(0) + '%'; doc.text(rot, lx + 4.5, y + 9.4); lx += doc.getTextWidth(rot) + 11;
      });
      doc.setTextColor(...PX.ink);
      y += 16;
    }
  }

  // ── Gasto mensal da obra (todos os meses, desde o início) com o mês do relatório em destaque
  y = _pdfGraficoMensal(doc, y + 4, { lans: lansGeral, orc, ini: temPeriodo ? ini : '', fim: temPeriodo ? fim : '', TIT, SUB, FS, M, CW, tab });

  pFtr(doc);
  const hoje = hojeISO().split('-').reverse().join('-');
  doc.save('DRE Financeiro ' + (umaObra ? umaObra.nome.toUpperCase() + ' ' : '') + hoje + '.pdf');
  toast('📄', 'DRE Financeiro exportado com sucesso!');
}
// ─────────────────────────────────────────────────────────────────
// 5. QUALIDADE — NAO CONFORMIDADES
// ─────────────────────────────────────────────────────────────────
function exportQualPDF() {
  // Mesmo filtro de obra da tela de Qualidade
  const fObra = document.getElementById('qual-obra-filter')?.value || '';
  const NCS = fObra ? DB.ncs.filter(n => String(n.obraId) === String(fObra)) : DB.ncs;
  if (!NCS.length) { toast('⚠️', 'Nenhuma NC registrada!'); return; }
  const total = NCS.length;
  const ab    = NCS.filter(n => n.status !== 'Fechada').length;
  const alta  = NCS.filter(n => n.grau === 'Alta').length;
  const venc  = NCS.filter(n => n.status !== 'Fechada' && n.prazo && String(n.prazo).slice(0,10) < hojeISO()).length;
  const doc   = new jsPDF();
  let y = pHdr(doc, 'Relatorio de Qualidade', total + ' nao conformidades   —   ' + new Date().toLocaleDateString('pt-BR'));
  y += 4;

  // ── 4 KPIs
  const cw = 45, ch = 24, gap = 2;
  pKpi(doc, 9,             y, cw, ch, 'Total de NCs',  String(total), 'registradas');
  pKpi(doc, 9+cw+gap,      y, cw, ch, 'NCs Abertas',   String(ab),   ab ? 'pendentes de acao' : 'nenhuma pendente');
  pKpi(doc, 9+2*(cw+gap),  y, cw, ch, 'Grau Alto',     String(alta), alta ? 'criticas' : 'nenhuma critica');
  pKpi(doc, 9+3*(cw+gap),  y, cw, ch, 'Prazo Vencido', String(venc), venc ? 'atencao imediata' : 'todos no prazo');
  y += ch + 8;

  // ── NCs criticas abertas
  const ncsAlta = NCS.filter(n => n.grau === 'Alta' && n.status !== 'Fechada');
  if (ncsAlta.length) {
    y = pSec(doc, y, 'NCs Criticas — Grau Alto (Abertas)');
    doc.autoTable({
      startY: y,
      head: [['No.','Obra','Etapa','Descricao','Prazo','Responsavel','Status']],
      body: ncsAlta.map(n => {
        const o = DB.obras.find(x => x.id == n.obraId);
        return [String(n.numero||'—'), (o?.nome||'—').substring(0,14), (n.etapa||'—').substring(0,12),
          (n.desc||'—').substring(0,40), n.prazo ? fmtDt(n.prazo) : '—',
          (n.resp||'—').substring(0,14), n.status];
      }),
      theme: 'plain',
      headStyles: hStyle(),
      bodyStyles: { ...bStyle(), minCellHeight: 10 },
      columnStyles: {
        0: { cellWidth: 8,  halign: 'center', textColor: PX.gray },
        1: { cellWidth: 28 },
        2: { cellWidth: 24 },
        3: { cellWidth: 52 },
        4: { cellWidth: 24, halign: 'center' },
        5: { cellWidth: 28 },
        6: { cellWidth: 28, halign: 'center' }
      },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 6) {
          if (d.cell.text[0] === 'Aberta')       d.cell.styles.textColor = PX.red;
          if (d.cell.text[0] === 'Em andamento') d.cell.styles.textColor = PX.amber;
        }
      },
      margin: { left: 9, right: 9 }
    });
    y = doc.lastAutoTable.finalY + 9;
  }

  // ── Listagem completa
  if (y > 200) { doc.addPage(); y = pHdr(doc, 'Qualidade — Listagem Completa', 'Continuacao') + 8; }
  y = pSec(doc, y, 'Listagem Completa de Nao Conformidades');
  doc.autoTable({
    startY: y,
    head: [['No.','Obra','Etapa','Descricao','Prazo','Grau','Responsavel','Status']],
    body: NCS.map(n => {
      const o = DB.obras.find(x => x.id == n.obraId);
      return [String(n.numero||'—'), (o?.nome||'—').substring(0,13), (n.etapa||'—').substring(0,11),
        (n.desc||'—').substring(0,36), n.prazo ? fmtDt(n.prazo) : '—',
        n.grau||'Baixa', (n.resp||'—').substring(0,13), n.status];
    }),
    theme: 'striped',
    headStyles: hStyle(),
    bodyStyles: bStyle(),
    alternateRowStyles: altRow(),
    columnStyles: {
      0: { cellWidth: 8,  halign: 'center', textColor: PX.gray },
      1: { cellWidth: 27 },
      2: { cellWidth: 23 },
      3: { cellWidth: 47 },
      4: { cellWidth: 22, halign: 'center' },
      5: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      6: { cellWidth: 27 },
      7: { cellWidth: 22, halign: 'center' }
    },
    didParseCell: (d) => {
      if (d.section === 'body') {
        if (d.column.index === 5) {
          if (d.cell.text[0]==='Alta')  { d.cell.styles.textColor = PX.red;   d.cell.styles.fontStyle = 'bold'; }
          if (d.cell.text[0]==='Media')   d.cell.styles.textColor = PX.amber;
        }
        if (d.column.index === 7) {
          if (d.cell.text[0]==='Fechada')  { d.cell.styles.textColor = PX.green; d.cell.styles.fontStyle = 'bold'; }
          if (d.cell.text[0]==='Aberta')     d.cell.styles.textColor = PX.red;
        }
      }
    },
    margin: { left: 9, right: 9 }
  });

  pFtr(doc);
  doc.save('Qualidade_NCs_ObraTech.pdf');
  toast('📄', 'Relatorio de Qualidade exportado com sucesso!');
}
// RDOs em lote: cada RDO completo (fotos, presenças, assinaturas), igual ao individual, num PDF único
async function exportRDOsLote(){
  const oId  = document.getElementById('rel-obra')?.value || '';
  const de   = document.getElementById('rel-de')?.value || '';
  const ate  = document.getElementById('rel-ate')?.value || '';
  const rdos = DB.rdos.filter(r =>
    (!oId || String(r.obraId) === String(oId)) &&
    (!de  || String(r.data||'') >= de)    &&
    (!ate || String(r.data||'') <= ate)   &&
    r.status === 'finalizado'
  ).sort((a,b) => String(a.data||'').localeCompare(String(b.data||'')));
  if (!rdos.length) { toast('⚠️','Nenhum RDO finalizado no período!'); return; }
  const doc = new jsPDF();
  await _pdfUsarFontesMarca(doc);
  for (let i = 0; i < rdos.length; i++) {
    toast('⏳', 'Gerando RDO ' + (i+1) + ' de ' + rdos.length + '...');
    await gerarRDOPDF(rdos[i], { doc, novaPagina: i > 0 });
  }
  pFtr(doc);
  const ob = oId ? DB.obras.find(o => String(o.id) === String(oId)) : null;
  const br = d => d ? d.split('-').reverse().join('-') : '';
  doc.save(('RDOs ' + (ob ? ob.nome.toUpperCase() + ' ' : '') + (de||ate ? br(de) + (ate ? ' a ' + br(ate) : '') : '')).trim() + '.pdf');
  const nf = rdos.reduce((a, r) => a + (r.fotos?.length || 0), 0);
  toast('📄', rdos.length + ' RDO(s) exportados (' + nf + ' foto(s))!');
}
// ══════════════════════════════════════════════
// CUSTO POR M²
// ══════════════════════════════════════════════
function abrirRelCustoM2(){
  goPage('relatorios');
  const painel=document.getElementById('rel-m2-painel');
  if(painel)painel.style.display='block';
  setTimeout(()=>{
    const sel=document.getElementById('m2-obra-sel');
    if(sel){
      sel.innerHTML='<option value="">— Selecione a obra —</option>'+
        DB.obras.map(o=>`<option value="${o.id}">${o.nome}${o.m2?' ('+o.m2+' m²)':' sem m²'}</option>`).join('');
      if(DB.sel)sel.value=DB.sel;
    }
    renderCustoM2();
  },80);
}

function calcCustoM2Data(obraId){
  const obra=DB.obras.find(o=>o.id==obraId);
  if(!obra)return null;
  const m2=Number(obra.m2)||0;
  const lancs=DB.lancs.filter(l=>l.obraId==obraId&&l.tipo==='Despesa');
  const totalGeral=lancs.reduce((a,l)=>a+Number(l.valor),0);

  // Por Categoria
  const catSet=[...new Set(lancs.map(l=>l.cat||'Sem Categoria'))].sort();
  const porCat=catSet.map(cat=>{
    const vs=lancs.filter(l=>(l.cat||'Sem Categoria')===cat);
    const total=vs.reduce((a,l)=>a+Number(l.valor),0);
    return{cat,total,pct:totalGeral?Math.round(total/totalGeral*100):0,m2val:m2?total/m2:0,qtd:vs.length};
  }).sort((a,b)=>b.total-a.total);

  // Por Etapa
  const etapas=DB.etapas.filter(e=>e.obraId==obraId);
  const porEtapa=etapas.map(et=>{
    const vs=lancs.filter(l=>l.etapa===et.nome||l.etapa===String(et.id));
    const total=vs.reduce((a,l)=>a+Number(l.valor),0);
    return{etapa:et.nome,total,pct:totalGeral?Math.round(total/totalGeral*100):0,m2val:m2?total/m2:0,pctFisico:et.pct||0};
  }).filter(e=>e.total>0).sort((a,b)=>b.total-a.total);

  return{obra,m2,totalGeral,porCat,porEtapa,custoM2Geral:m2?totalGeral/m2:0};
}

// Bloco "Custo por categoria" — identidade OBRATECH (mesmos dados, cálculos, ordem e arredondamento)
function _m2BlocoCategorias(d) {
  const temM2 = !!d.m2;
  const nLanc = d.porCat.reduce((a, r) => a + r.qtd, 0);
  const linhas = d.porCat.map(r => {
    const m2 = temM2 ? fmtR(r.m2val) + '/m²' : '—';
    const lanc = r.qtd + ' lanç.';
    return `<div class="ocat-row" tabindex="0">
      <div class="ocat-nome"><span>${escHtml(r.cat)}</span><small class="ocat-num">${lanc}</small></div>
      <div class="ocat-part"><div class="ocat-trilha"><div class="ocat-barra" style="width:max(4px, ${r.pct}%)"></div></div><span class="ocat-num ocat-sec ocat-pct">${r.pct}%</span></div>
      <div class="ocat-num ocat-dir">${fmtR(r.total)}</div>
      <div class="ocat-num ocat-dir ocat-sec">${m2}</div>
      <div class="ocat-tip" role="tooltip">
        <strong>${escHtml(r.cat)}</strong>
        <span><em>Total</em><b class="ocat-num">${fmtR(r.total)}</b></span>
        <span><em>Participação</em><b class="ocat-num">${r.pct}%</b></span>
        <span><em>Lançamentos</em><b class="ocat-num">${r.qtd}</b></span>
        <span><em>R$/m²</em><b class="ocat-num">${m2}</b></span>
      </div>
    </div>`;
  }).join('');
  return `<section class="ocat">
    <div class="ocat-head">
      <div>
        <div class="ocat-eyebrow"><i></i>Custo por categoria</div>
        <h3 class="ocat-titulo">Por categoria</h3>
      </div>
      <div class="ocat-resumo">
        <div><span>Total</span><b class="ocat-num">${fmtR(d.totalGeral)}</b></div>
        <div><span>Por m²</span><b class="ocat-num">${temM2 ? fmtR(d.custoM2Geral) : '—'}</b></div>
        <div><span>Lançamentos</span><b class="ocat-num">${nLanc}</b></div>
      </div>
    </div>
    ${d.porCat.length ? `<div class="ocat-tabela">
      <div class="ocat-cols"><span>Categoria</span><span>Participação</span><span class="ocat-dir">Total</span><span class="ocat-dir">R$/m²</span></div>
      ${linhas}
    </div>` : '<div class="t-empty">Nenhuma despesa lançada nesta obra.</div>'}
  </section>`;
}

function renderCustoM2(){
  const obraId=document.getElementById('m2-obra-sel')?.value;
  const el=document.getElementById('m2-content');
  if(!obraId){if(el)el.innerHTML='<div class="t-empty">Selecione uma obra acima.</div>';return;}
  const d=calcCustoM2Data(obraId);
  if(!d){if(el)el.innerHTML='<div class="t-empty">Obra não encontrada.</div>';return;}

  const semM2=!d.m2;
  const aviso=semM2?`<div class="al w" style="margin-bottom:11px"><span><svg class=ot-i><use href=#i-triangle-alert></use></svg></span><span>Esta obra não tem m² cadastrado. <button class="btn sm" onclick="openModal('obra','${d.obra.id}')"><svg class=ot-i><use href=#i-pencil></use></svg> Editar obra</button></span></div>`:'';

  const barHtml=(pct,cor)=>`<div style="flex:1;background:var(--bg3);border-radius:3px;height:7px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${cor};border-radius:3px"></div></div>`;
  const CORES=['#5b8ff9','#f4a623','#18a84d','#d94040','#a855f7','#ec4899','#14b8a6','#f97316'];

  el.innerHTML=aviso+`
  <div class="g g4" style="margin-bottom:14px">
    <div class="kpi" style="border-color:rgba(244,166,35,.4)">
      <div class="kl"><svg class=ot-i><use href=#i-ruler></use></svg> Área Total</div>
      <div class="kv" style="color:var(--accent)">${d.m2?d.m2+' m²':'—'}</div>
      <div class="kd neu">${d.obra.tipo||'—'}</div>
    </div>
    <div class="kpi">
      <div class="kl"><svg class=ot-i><use href=#i-receipt></use></svg> Total Despesas</div>
      <div class="kv" style="color:var(--red)">${fmtR(d.totalGeral)}</div>
      <div class="kd neu">${d.porCat.length} categorias</div>
    </div>
    <div class="kpi" style="border-color:rgba(244,166,35,.4)">
      <div class="kl"><svg class=ot-i><use href=#i-chart-column></use></svg> Custo/m² Realizado</div>
      <div class="kv" style="color:var(--accent)">${d.m2?fmtR(d.custoM2Geral)+'/m²':'—'}</div>
      <div class="kd neu">sobre ${d.totalGeral>0?d.porCat.reduce((a,r)=>a+r.qtd,0)+' lançamentos':'sem dados'}</div>
    </div>
    <div class="kpi">
      <div class="kl"><svg class=ot-i><use href=#i-target></use></svg> Orçado/m²</div>
      <div class="kv" style="color:${d.obra.orc&&d.m2?(d.custoM2Geral>d.obra.orc/d.m2?'var(--red)':'var(--green)'):'var(--txt3)'}">${d.obra.orc&&d.m2?fmtR(d.obra.orc/d.m2)+'/m²':'—'}</div>
      <div class="kd ${d.obra.orc&&d.m2&&d.custoM2Geral>d.obra.orc/d.m2?'dn':'up'}">${d.obra.orc&&d.m2?(d.custoM2Geral<=d.obra.orc/d.m2?'<svg class=ot-i><use href=#i-check></use></svg> Dentro do orçamento':'<svg class=ot-i><use href=#i-triangle-alert></use></svg> Acima do orçado'):'—'}</div>
    </div>
  </div>

  ${_m2BlocoCategorias(d)}

  <div class="card" style="margin-bottom:14px">
    <div>
      <div style="font-size:12px;font-weight:700;margin-bottom:10px;color:var(--txt)"><svg class=ot-i><use href=#i-hard-hat></use></svg> Por Etapa Construtiva</div>
      ${d.porEtapa.length?d.porEtapa.map((r,i)=>`
        <div style="margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;margin-bottom:3px">
            <span style="font-size:11px;font-weight:600">${r.etapa}</span>
            <span style="font-size:10px;color:var(--txt3)">${r.pct}% gasto · ${r.pctFisico}% físico</span>
          </div>
          <div style="display:flex;align-items:center;gap:7px">
            ${barHtml(r.pct,'var(--primary)')}
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:2px">
            <span style="font-size:10px;color:var(--txt3)">${fmtR(r.total)}</span>
            <span style="font-size:11px;font-weight:700;color:var(--accent)">${d.m2?fmtR(r.m2val)+'/m²':'—'}</span>
          </div>
        </div>`).join('')
      :'<div class="t-empty" style="padding:10px 0;font-size:11px">Nenhum lançamento vinculado a etapas.<br>Use o campo <strong>Etapa</strong> ao registrar despesas.</div>'}
  </div>

`;
}


function exportCustoM2XLS(){
  const obraId=document.getElementById('m2-obra-sel')?.value;
  if(!obraId){toast('⚠️','Selecione uma obra!');return;}
  const d=calcCustoM2Data(obraId);if(!d){return;}
  const wb=XLSX.utils.book_new();
  // Aba 1 — Por Categoria
  const ws1=XLSX.utils.aoa_to_sheet([
    [`CUSTO POR M² — ${d.obra.nome}`],
    [`Área: ${d.m2||'—'} m²   |   Total: ${fmtR(d.totalGeral)}   |   Custo/m²: ${d.m2?fmtR(d.custoM2Geral):'—'}`],
    [],
    ['Categoria','Total Gasto (R$)','% do Total','Custo por m²','Qtd Lançamentos'],
    ...d.porCat.map(r=>[r.cat,r.total,r.pct/100,d.m2?r.m2val:0,r.qtd]),
    [],
    ['TOTAL',d.totalGeral,1,d.m2?d.custoM2Geral:0,d.porCat.reduce((a,r)=>a+r.qtd,0)]
  ]);
  ws1['!cols']=[{wch:24},{wch:16},{wch:12},{wch:16},{wch:14}];
  XLSX.utils.book_append_sheet(wb,ws1,'Por Categoria');
  // Aba 2 — Por Etapa
  if(d.porEtapa.length){
    const ws2=XLSX.utils.aoa_to_sheet([
      ['Etapa','Total Gasto (R$)','% do Total','Custo/m²','% Físico Concluído'],
      ...d.porEtapa.map(r=>[r.etapa,r.total,r.pct/100,d.m2?r.m2val:0,r.pctFisico/100])
    ]);
    ws2['!cols']=[{wch:28},{wch:16},{wch:12},{wch:16},{wch:20}];
    XLSX.utils.book_append_sheet(wb,ws2,'Por Etapa');
  }
  // Aba 3 — Lançamentos detalhados
  const lDet=DB.lancs.filter(l=>l.obraId==obraId&&l.tipo==='Despesa');
  const ws3=XLSX.utils.aoa_to_sheet([
    ['Data','Descrição','Categoria','Centro de Custo','Etapa','Fornecedor','NF','Valor (R$)','Custo/m²'],
    ...lDet.sort((a,b)=>a.data.localeCompare(b.data)).map(l=>[
      fmtDt(l.data),l.desc,l.cat||'—',l.cc||'—',l.etapa||'—',l.forn||'—',l.nf||'—',
      Number(l.valor),d.m2?Number(l.valor)/d.m2:0
    ])
  ]);
  ws3['!cols']=[{wch:10},{wch:30},{wch:18},{wch:16},{wch:20},{wch:18},{wch:10},{wch:14},{wch:12}];
  XLSX.utils.book_append_sheet(wb,ws3,'Lançamentos');
  XLSX.writeFile(wb,`CustoM2_${d.obra.nome.replace(/\s/g,'_')}.xlsx`);
  toast('📊','Excel gerado com 3 abas: Categoria, Etapa, Lançamentos!');
}


// ─────────────────────────────────────────────────────────────────
// 6. CUSTO POR M²
// ─────────────────────────────────────────────────────────────────
function exportCustoM2PDF() {
  const obraId = document.getElementById('m2-obra-sel')?.value;
  if (!obraId) { toast('⚠️','Selecione uma obra!'); return; }
  const d = calcCustoM2Data(obraId); if (!d) { return; }
  const orcM2 = d.m2 && d.obra.orc ? d.obra.orc / d.m2 : 0;
  const acima = orcM2 && d.custoM2Geral > orcM2;

  const doc = new jsPDF();
  let y = pHdr(doc, 'Analise de Custo por m2', d.obra.nome + '   —   ' + (d.m2||'—') + ' m2');
  y += 4;

  // ── 4 KPIs
  const cw = 45, ch = 24, gap = 2;
  pKpi(doc, 9,             y, cw, ch, 'Area Total',      (d.m2||'—')+' m2',       d.obra.tipo||'—');
  pKpi(doc, 9+cw+gap,      y, cw, ch, 'Total Despesas',  fmtR(d.totalGeral),       d.porCat.length+' categorias');
  pKpi(doc, 9+2*(cw+gap),  y, cw, ch, 'Custo Realiz./m2',d.m2 ? fmtR(d.custoM2Geral)+'/m2' : '—',
    acima ? 'Acima do orcado' : (orcM2 ? 'Dentro do orcado' : '—'));
  pKpi(doc, 9+3*(cw+gap),  y, cw, ch, 'Orcado/m2',       orcM2 ? fmtR(orcM2)+'/m2' : '—',
    d.obra.orc ? fmtR(d.obra.orc) : 'Orcamento nao informado');
  y += ch + 8;

  // ── Comparativo realizado vs orcado
  if (orcM2 && d.custoM2Geral) {
    y = pSec(doc, y, 'Comparativo Realizado vs Orcado por m2');
    const maxV = Math.max(orcM2, d.custoM2Geral) * 1.12;
    const bw   = 175;
    doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray);
    doc.text('Orcado: ' + fmtR(orcM2) + '/m2', 9, y);
    pBar(doc, 9, y+3, bw*(orcM2/maxV), 5, 100);
    doc.text('Realizado: ' + fmtR(d.custoM2Geral) + '/m2', 9, y+12);
    pBar(doc, 9, y+15, bw*(d.custoM2Geral/maxV), 5, 100);
    y += 26;
  }

  // ── Por categoria — barras visuais + valor total
  y = pSec(doc, y, 'Custo por Categoria');
  const barW = 150;
  d.porCat.forEach(r => {
    if (y > 268) { doc.addPage(); y = pHdr(doc,'Analise de Custo por m2',d.obra.nome) + 8; }
    // Nome + lançamentos + custo/m²
    doc.setFont('helvetica','bold'); doc.setFontSize(7.5); doc.setTextColor(...PX.ink);
    doc.text(r.cat, 9, y+4);
    doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.gray);
    doc.text(r.qtd+' lanç. · '+r.pct+'%', 9+70, y+4);
    if(d.m2) doc.text(fmtR(r.m2val)+'/m²', 9+barW+14, y+4, {align:'right'});
    // Valor
    doc.setFont('helvetica','bold'); doc.setFontSize(8); doc.setTextColor(...PX.ink);
    doc.text(fmtR(r.total), 9, y+10);
    // Barra
    const pct = r.pct||0;
    doc.setFillColor(...PX.silver); doc.rect(9, y+12, barW, 3.5, 'F');
    if(pct>0){ doc.setFillColor(...PX.blue); doc.rect(9, y+12, barW*pct/100, 3.5, 'F'); }
    y += 20;
  });
  // Total geral em destaque
  y += 3;
  if(y > 272){ doc.addPage(); y = pHdr(doc,'Analise de Custo por m2',d.obra.nome) + 8; }
  doc.setFillColor(...PX.navy); doc.rect(9, y, 192, 11, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(255,255,255);
  doc.text('VALOR TOTAL GASTO', 14, y+8);
  doc.text(fmtR(d.totalGeral), 196, y+8, {align:'right'});
  if(d.m2){ doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(...PX.lgray); doc.text(fmtR(d.custoM2Geral)+'/m²  ·  '+d.porCat.reduce((a,r)=>a+r.qtd,0)+' lançamentos', 125, y+8); }
  y += 17;

  // ── Por etapa
  if (d.porEtapa.length) {
    if (y > 215) { doc.addPage(); y = pHdr(doc, 'Custo/m2 — Por Etapa', d.obra.nome) + 8; }
    y = pSec(doc, y, 'Custo por Etapa Construtiva');
    doc.autoTable({
      startY: y,
      head: [['Etapa','Total Gasto (R$)','% do Total','Custo/m2','% Fisico']],
      body: d.porEtapa.map(r => [r.etapa, fmtR(r.total), r.pct+'%', d.m2 ? fmtR(r.m2val)+'/m2' : '—', r.pctFisico+'%']),
      theme: 'striped', headStyles: hStyle(), bodyStyles: bStyle(), alternateRowStyles: altRow(),
      columnStyles: {
        0: { cellWidth: 58 },
        1: { cellWidth: 36, halign: 'right' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: 32, halign: 'right', fontStyle: 'bold' },
        4: { cellWidth: 22, halign: 'center' }
      },
      margin: { left: 9, right: 9 }
    });
    y = doc.lastAutoTable.finalY + 9;
  }

  doc.setFont('helvetica','italic'); doc.setFontSize(6.5); doc.setTextColor(...PX.lgray);
  doc.text('* Valores baseados nos lancamentos de despesa registrados. Area: '+(d.m2||'—')+' m2 conforme cadastro da obra.', 9, Math.min(y+4, 280));

  pFtr(doc);
  doc.save('CustoM2_' + d.obra.nome.replace(/\s/g,'_') + '.pdf');
  toast('📄', 'Analise Custo/m2 exportada com sucesso!');
}
// ─────────────────────────────────────────────────────────────────
// 7. RELATORIO GERENCIAL EXECUTIVO
// ─────────────────────────────────────────────────────────────────
function exportMovsPDF(){
  // (usa o jsPDF global, que salva com nome sem acento)
  const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  const PX={blue:[25,70,150],ink:[15,15,15],gray:[100,106,120],lgray:[170,175,185],silver:[218,220,225],bg:[246,247,249],white:[255,255,255],green:[22,101,52],amber:[120,53,15],red:[153,27,27]};Object.defineProperty(PX,'navy',{get:function(){return corEmpresa();},enumerable:true});
  const W=doc.internal.pageSize.getWidth();
  const H=doc.internal.pageSize.getHeight();
  const ml=14,mr=14,cw=W-ml-mr;

  // Filtros ativos na tela
  const oId=document.getElementById('mov-filtro-obra')?.value||'';
  const tipo=document.getElementById('mov-filtro-tipo')?.value||'';
  const mat=(document.getElementById('mov-filtro-mat')?.value||'').toLowerCase();
  let movs=DB.movs.slice();
  if(oId) movs=movs.filter(m=>String(m.obraId)===oId);
  if(tipo) movs=movs.filter(m=>m.tipo===tipo);
  if(mat) movs=movs.filter(m=>(DB.estoque.find(x=>x.id===m.estId)?.material||'').toLowerCase().includes(mat));
  movs.sort((a,b)=>b.data.localeCompare(a.data));

  if(!movs.length){toast('⚠️','Nenhuma movimentação para exportar!');return;}

  const obra=oId?DB.obras.find(o=>String(o.id)===oId):null;
  const totEnt=movs.filter(m=>m.tipo==='Entrada').reduce((a,m)=>a+Number(m.qtd),0);
  const totSai=movs.filter(m=>m.tipo==='Saida').reduce((a,m)=>a+Number(m.qtd),0);
  const today=new Date().toLocaleDateString('pt-BR');

  // ── CABEÇALHO ──────────────────────────────────────────────────
  function pHdr(pg){
    doc.setPage(pg);
    doc.setFillColor(...PX.navy);
    doc.rect(0,0,W,20,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(13);doc.setTextColor(...PX.white);
    doc.text('RELATÓRIO DE MOVIMENTAÇÕES DE ESTOQUE',ml,13);
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(...PX.lgray);
    doc.text(obra?obra.nome:'Todas as obras',W-mr,8,{align:'right'});
    doc.text('Emitido em '+today,W-mr,14,{align:'right'});
  }
  function pFtr(pg,tot){
    doc.setPage(pg);
    doc.setDrawColor(...PX.silver);doc.setLineWidth(0.3);
    doc.line(ml,H-8,W-mr,H-8);
    doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.setTextColor(...PX.lgray);
    doc.text('ObraTech — Sistema de Gestão de Obras',ml,H-4);
    doc.text('Página '+pg+' de '+tot,W-mr,H-4,{align:'right'});
  }

  pHdr(1);
  let y=26;

  // ── KPIs ────────────────────────────────────────────────────────
  const kpis=[
    {l:'Total de Movimentos',v:String(movs.length),c:PX.ink},
    {l:'Entradas',v:totEnt.toFixed(2)+' un',c:PX.green},
    {l:'Saídas',v:totSai.toFixed(2)+' un',c:PX.red},
    {l:'Saldo Líquido',v:(totEnt-totSai).toFixed(2)+' un',c:(totEnt-totSai)>=0?PX.green:PX.red}
  ];
  const kw=(cw-9)/4;
  kpis.forEach((k,i)=>{
    const kx=ml+i*(kw+3);
    doc.setFillColor(...PX.white);doc.setDrawColor(...PX.silver);doc.setLineWidth(0.3);
    doc.rect(kx,y,kw,14,'FD');
    doc.setFillColor(...k.c);doc.rect(kx,y,kw,1.5,'F');
    doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(...PX.gray);
    doc.text(k.l,kx+kw/2,y+6,{align:'center'});
    doc.setFont('helvetica','bold');doc.setFontSize(10);doc.setTextColor(...k.c);
    doc.text(k.v,kx+kw/2,y+12,{align:'center'});
  });
  y+=19;

  // ── FILTROS APLICADOS ───────────────────────────────────────────
  if(obra||tipo||mat){
    doc.setFont('helvetica','italic');doc.setFontSize(7.5);doc.setTextColor(...PX.gray);
    let fText='Filtros: ';
    if(obra) fText+='Obra: '+obra.nome+'  ';
    if(tipo) fText+=tipo+'s apenas  ';
    if(mat) fText+='Material contém: "'+mat+'"';
    doc.text(fText,ml,y);
    y+=6;
  }

  // ── TABELA PRINCIPAL ─────────────────────────────────────────────
  doc.setFont('helvetica','bold');doc.setFontSize(9);doc.setTextColor(...PX.ink);
  doc.setFillColor(...PX.navy);doc.rect(ml,y,cw,1.5,'F');
  doc.text('Detalhamento das Movimentações',ml,y-1.5);
  y+=4;

  // Cabeçalhos
  const cols=[
    {h:'Data',w:22,a:'center'},
    {h:'Material',w:52,a:'left'},
    {h:'Obra',w:42,a:'left'},
    {h:'Tipo',w:18,a:'center'},
    {h:'Qtd',w:18,a:'right'},
    {h:'Un',w:12,a:'center'},
    {h:'NF / Ref.',w:26,a:'left'},
    {h:'Observação',w:W-ml-mr-22-52-42-18-18-12-26-6,a:'left'}
  ];
  const hH=7;
  doc.setFillColor(...PX.navy);doc.rect(ml,y,cw,hH,'F');
  doc.setFont('helvetica','bold');doc.setFontSize(7);doc.setTextColor(...PX.white);
  let cx=ml+2;
  cols.forEach(col=>{doc.text(col.h,col.a==='right'?cx+col.w-2:col.a==='center'?cx+col.w/2:cx,y+hH-1.5,{align:col.a});cx+=col.w;});
  y+=hH;

  // Linhas
  doc.setFont('helvetica','normal');doc.setFontSize(7);
  const rH=6.5;
  let pg=1;
  movs.forEach((m,idx)=>{
    if(y+rH>H-14){
      pFtr(pg,1);doc.addPage();pg++;pHdr(pg);y=26;
      // Repetir cabeçalho
      doc.setFillColor(...PX.navy);doc.rect(ml,y,cw,hH,'F');
      doc.setFont('helvetica','bold');doc.setFontSize(7);doc.setTextColor(...PX.white);
      let cx2=ml+2;cols.forEach(col=>{doc.text(col.h,col.a==='right'?cx2+col.w-2:col.a==='center'?cx2+col.w/2:cx2,y+hH-1.5,{align:col.a});cx2+=col.w;});
      y+=hH;
      doc.setFont('helvetica','normal');doc.setFontSize(7);
    }
    const est=DB.estoque.find(x=>x.id===m.estId);
    const obra2=DB.obras.find(x=>String(x.id)===String(m.obraId));
    const isEnt=m.tipo==='Entrada';
    if(idx%2===0){doc.setFillColor(...PX.bg);doc.rect(ml,y,cw,rH,'F');}
    doc.setDrawColor(...PX.silver);doc.setLineWidth(0.15);
    doc.line(ml,y+rH,ml+cw,y+rH);
    // Linhas verticais
    let vx=ml;cols.forEach(col=>{vx+=col.w;doc.line(vx,y,vx,y+rH);});
    doc.setTextColor(...PX.ink);
    const vals=[
      m.data?new Date(m.data+'T12:00').toLocaleDateString('pt-BR'):'—',
      (est?.material||'—').substring(0,30),
      (obra2?.nome||'—').substring(0,24),
      m.tipo==='Entrada'?'↑ Entrada':'↓ Saída',
      Number(m.qtd).toFixed(2),
      est?.un||'—',
      (m.nf||'—').substring(0,16),
      (m.obs||'—').substring(0,28)
    ];
    // Cor do tipo
    cx=ml+2;
    vals.forEach((v,vi)=>{
      if(vi===3){
        doc.setTextColor(...(isEnt?PX.green:PX.red));
        doc.setFont('helvetica','bold');
      } else if(vi===4){
        doc.setTextColor(...(isEnt?PX.green:PX.red));
        doc.setFont('helvetica','bold');
      } else {
        doc.setTextColor(...PX.ink);
        doc.setFont('helvetica','normal');
      }
      const col=cols[vi];
      doc.text(v,col.a==='right'?cx+col.w-2:col.a==='center'?cx+col.w/2:cx,y+rH-1.5,{align:col.a});
      cx+=col.w;
    });
    doc.setFont('helvetica','normal');
    y+=rH;
  });

  // ── RODAPÉ TOTAL ─────────────────────────────────────────────────
  y+=3;
  if(y+8>H-14){pFtr(pg,1);doc.addPage();pg++;pHdr(pg);y=26;}
  doc.setFillColor(...PX.bg);doc.setDrawColor(...PX.silver);doc.setLineWidth(0.3);
  doc.rect(ml,y,cw,8,'FD');
  doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(...PX.navy);
  doc.text('RESUMO FINAL',ml+3,y+5.5);
  doc.setTextColor(...PX.green);
  doc.text('Total Entradas: '+totEnt.toFixed(2)+' un',ml+50,y+5.5);
  doc.setTextColor(...PX.red);
  doc.text('Total Saídas: '+totSai.toFixed(2)+' un',ml+110,y+5.5);
  doc.setTextColor(...((totEnt-totSai)>=0?PX.green:PX.red));
  doc.text('Saldo Líquido: '+(totEnt-totSai).toFixed(2)+' un',ml+170,y+5.5);

  // Corrigir total de páginas
  const totalPg=doc.getNumberOfPages();
  for(let p=1;p<=totalPg;p++) pFtr(p,totalPg);

  doc.save('Movimentacoes_Estoque_'+today.replace(/\//g,'-')+'.pdf');
  toast('📄','Relatório PDF gerado!');
}

function exportContratosPDF(){
  const CTS=typeof _contFiltrados==='function'?_contFiltrados():DB.contratos;   // mesmos filtros da tela
  if(!CTS.length){toast('⚠️','Nenhum contrato nos filtros atuais!');return;}
  const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  const W=297, H=210, ml=9, mr=9, cw=279;
  const today=new Date().toLocaleDateString('pt-BR');

  const totalValor=CTS.reduce((a,ct)=>a+Number(ct.valor||0),0);
  const totalPago =CTS.reduce((a,ct)=>a+_contPago(ct.id),0);
  const devedor   =totalValor-totalPago;
  const atrasados =CTS.filter(ct=>contStatus(ct)==='atrasado').length;
  const pctPago   =totalValor>0?Math.round(totalPago/totalValor*100):0;

  let pg=1, y=0;

  function drawHdr(){
    doc.setFillColor(...PX.navy); doc.rect(0,0,W,22,'F');
    doc.setFillColor(...PX.blue); doc.rect(0,22,W,1.5,'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(255,255,255);
    doc.text('RELATÓRIO DE CONTRATOS',ml,14);
    doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...PX.lgray);
    doc.text(CTS.length+' contratos  ·  Emitido em '+today, W-mr, 10, {align:'right'});
    doc.text('ObraTech — Sistema de Gestão de Obras', W-mr, 17, {align:'right'});
    y=28;
  }

  function drawFtr(){
    const n=doc.getNumberOfPages();
    for(let i=1;i<=n;i++){
      doc.setPage(i);
      doc.setDrawColor(...PX.silver); doc.setLineWidth(0.3);
      doc.line(ml,H-7,W-mr,H-7);
      doc.setFont('helvetica','normal'); doc.setFontSize(6); doc.setTextColor(...PX.lgray);
      doc.text('ObraTech — Gestão de Obras',ml,H-3);
      doc.text('Pág. '+i+' / '+n,W/2,H-3,{align:'center'});
      doc.text(today,W-mr,H-3,{align:'right'});
    }
  }

  function checkPage(need){
    if(y+need>H-12){doc.addPage();pg++;drawHdr();}
  }

  function secTitle(title){
    checkPage(18);
    doc.setFillColor(...PX.navy); doc.rect(ml,y,3,7,'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(...PX.ink);
    doc.text(title,ml+6,y+5.2);
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.25);
    doc.line(ml,y+8,W-mr,y+8);
    y+=12;
  }

  drawHdr();

  // ── KPIs ──────────────────────────────────────────────────────────
  const kw=(cw-9)/4, kh=22;
  [[ml+0*(kw+3),'Total Contratos',String(CTS.length),'cadastrados',false],
   [ml+1*(kw+3),'Valor Total',String(fmtR(totalValor)),'contratado',false],
   [ml+2*(kw+3),'Total Pago',String(fmtR(totalPago)),pctPago+'% quitado',false],
   [ml+3*(kw+3),'Saldo Devedor',String(fmtR(devedor)),atrasados?atrasados+' em atraso':'Sem atrasos',atrasados>0]
  ].forEach(([kx,label,val,sub,warn])=>{
    doc.setFillColor(255,255,255); doc.setDrawColor(...PX.silver); doc.setLineWidth(0.3);
    doc.rect(kx,y,kw,kh,'FD');
    doc.setFillColor(...(warn?PX.red:PX.navy)); doc.rect(kx,y,kw,2,'F');
    doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.gray);
    doc.text(label,kx+kw/2,y+9,{align:'center'});
    doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(...(warn?PX.red:PX.ink));
    doc.text(val,kx+kw/2,y+16,{align:'center'});
    doc.setFont('helvetica','normal'); doc.setFontSize(6); doc.setTextColor(...PX.gray);
    doc.text(sub,kx+kw/2,y+20.5,{align:'center'});
  });
  y+=kh+8;

  // ── Barra de progresso ────────────────────────────────────────────
  doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray);
  doc.text('Progresso de pagamento: '+pctPago+'%',ml,y);
  doc.setFillColor(...PX.silver); doc.rect(ml,y+2,cw,4,'F');
  if(pctPago>0){doc.setFillColor(...PX.blue); doc.rect(ml,y+2,cw*Math.min(pctPago,100)/100,4,'F');}
  y+=12;

  // ── TABELA CONTRATOS via autoTable ────────────────────────────────
  secTitle('CONTRATOS');

  const ST={ativo:'Ativo',quitado:'Quitado',atrasado:'Atrasado'};
  const ctRows=CTS.slice().sort((a,b)=>ordAlfa(DB.obras.find(o=>String(o.id)===String(a.obraId))?.nome,DB.obras.find(o=>String(o.id)===String(b.obraId))?.nome)||ordAlfa(a.numero,b.numero)).map(ct=>{
    const pago=_contPago(ct.id);
    const dev=Number(ct.valor||0)-pago;
    const obra=DB.obras.find(o=>o.id==ct.obraId);
    const st=contStatus(ct);
    return [
      String(ct.numero||'—'),
      String((ct.descricao||'—').substring(0,32)),
      String((ct.forn||'—').substring(0,22)),
      String((obra?.nome||'—').substring(0,20)),
      String((ct.cat||'—').substring(0,16)),
      String(ct.assinatura?new Date(ct.assinatura+'T12:00').toLocaleDateString('pt-BR'):'—'),
      String(ct.prazo?new Date(ct.prazo+'T12:00').toLocaleDateString('pt-BR'):'—'),
      String(ST[st]||'Ativo'),
      String(fmtR(Number(ct.valor||0))),
      String(fmtR(pago)),
      String(fmtR(dev)),
      {st, dev}
    ];
  });

  doc.autoTable({
    startY: y,
    head: [['Nº','Descrição','Fornecedor','Obra','Categoria','Assinatura','Prazo','Status','Valor (R$)','Pago (R$)','Saldo Dev.']],
    body: ctRows.map(r=>r.slice(0,11)),
    foot: [['','','','','','','','TOTAL',fmtR(totalValor),fmtR(totalPago),fmtR(devedor)]],
    theme: 'striped',
    headStyles: hStyle(),
    footStyles: {...totRow(), halign:'right'},
    bodyStyles: {...bStyle(), fontSize:6.5},
    alternateRowStyles: altRow(),
    columnStyles:{
      0:{cellWidth:12, halign:'center'},
      1:{cellWidth:42},
      2:{cellWidth:34},
      3:{cellWidth:30},
      4:{cellWidth:26},
      5:{cellWidth:22, halign:'center'},
      6:{cellWidth:22, halign:'center'},
      7:{cellWidth:18, halign:'center'},
      8:{cellWidth:26, halign:'right', fontStyle:'bold'},
      9:{cellWidth:26, halign:'right', fontStyle:'bold'},
      10:{cellWidth:21, halign:'right', fontStyle:'bold'},
    },
    didParseCell:(d)=>{
      if(d.section==='body'){
        const meta=ctRows[d.row.index]?.[11];
        if(!meta) return;
        if(d.column.index===7){
          const stc=meta.st==='atrasado'?PX.red:meta.st==='quitado'?PX.green:PX.blue;
          d.cell.styles.textColor=stc; d.cell.styles.fontStyle='bold';
        }
        if(d.column.index===10){
          d.cell.styles.textColor=meta.dev>0?PX.red:PX.green;
        }
        if(d.column.index===9){d.cell.styles.textColor=PX.green;}
      }
      if(d.section==='foot'){
        if(d.column.index===10) d.cell.styles.textColor=devedor>0?[200,40,40]:[30,140,70];
        if(d.column.index===9)  d.cell.styles.textColor=[30,140,70];
      }
    },
    margin:{left:ml, right:mr},
  });
  y=doc.lastAutoTable.finalY+10;

  // ── HISTÓRICO DE PAGAMENTOS ───────────────────────────────────────
  if(DB.pgtos.length){
    checkPage(20);
    secTitle('HISTÓRICO DE PAGAMENTOS');

    const pgRows=DB.pgtos.sort((a,b)=>b.data.localeCompare(a.data)).map(p=>{
      const ctP=DB.contratos.find(x=>x.id===p.contratoId);
      const oP=DB.obras.find(x=>x.id==p.obraId);
      return[
        String(p.data?new Date(p.data+'T12:00').toLocaleDateString('pt-BR'):'—'),
        String(ctP?.numero||'—'),
        String((p.forn||ctP?.forn||'—').substring(0,24)),
        String((p.desc||'—').substring(0,34)),
        String((oP?.nome||'—').substring(0,22)),
        String((p.cat||ctP?.cat||'—').substring(0,18)),
        String((p.nf||'—').substring(0,14)),
        String(fmtR(Number(p.valor||0))),
      ];
    });
    const totalPgtos=DB.pgtos.reduce((a,p)=>a+Number(p.valor||0),0);

    doc.autoTable({
      startY: y,
      head: [['Data','Contrato','Fornecedor','Descrição','Obra','Categoria','NF','Valor (R$)']],
      body: pgRows,
      foot: [['','','','','','','TOTAL',fmtR(totalPgtos)]],
      theme: 'striped',
      headStyles: {...hStyle(), fillColor:PX.blue},
      footStyles: {...totRow(), halign:'right'},
      bodyStyles: {...bStyle(), fontSize:6.5},
      alternateRowStyles: altRow(),
      columnStyles:{
        0:{cellWidth:22, halign:'center'},
        1:{cellWidth:20, halign:'center'},
        2:{cellWidth:36},
        3:{cellWidth:50},
        4:{cellWidth:34},
        5:{cellWidth:28},
        6:{cellWidth:22},
        7:{cellWidth:67, halign:'right', fontStyle:'bold', textColor:PX.red},
      },
      margin:{left:ml, right:mr},
    });
    y=doc.lastAutoTable.finalY+10;
  }

  drawFtr();
  doc.save('Contratos_'+today.replace(/\//g,'-')+'.pdf');
  toast('📄','Relatório de Contratos gerado!');
}

function exportEstoquePDF(){
  // (usa o jsPDF global, que salva com nome sem acento)
  const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  const W=doc.internal.pageSize.getWidth();
  const H=doc.internal.pageSize.getHeight();
  const ml=9, mr=9, cw=W-ml-mr;
  const today=new Date().toLocaleDateString('pt-BR');

  // Filtros ativos — ler o filtro global do estoque (let, não window)
  if(_estObrasFiltro!==null&&_estObrasFiltro.size===0){toast('⚠️','Nenhuma obra selecionada no filtro.');return;}
  const obras=_estObrasFiltro===null
    ? DB.obras
    : DB.obras.filter(o=>_estObrasFiltro.has(String(o.id)));
  const obraIds=obras.map(o=>o.id);

  // Calcular saldo por material por obra
  function saldoObraItem(estId,obraId){
    return DB.movs.filter(m=>String(m.estId)===String(estId)&&m.obraId===obraId).reduce((a,m)=>a+(m.tipo==='Entrada'?m.qtd:-m.qtd),0);
  }
  function saldoTotal(estId){
    return DB.movs.filter(m=>String(m.estId)===String(estId)&&obraIds.includes(m.obraId)).reduce((a,m)=>a+(m.tipo==='Entrada'?m.qtd:-m.qtd),0);
  }

  const itens=DB.estoque.filter(e=>{
    return obraIds.some(oId=>saldoObraItem(e.id,oId)>0)||saldoTotal(e.id)>0;
  });

  // ── CABEÇALHO ───────────────────────────────────────────────────
  function drawHdr(pg){
    doc.setPage(pg);
    doc.setFillColor(...PX.navy); doc.rect(0,0,W,20,'F');
    doc.setFillColor(...PX.blue); doc.rect(0,20,W,1,'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(13); doc.setTextColor(255,255,255);
    doc.text('RELATÓRIO DE ESTOQUE',ml,13);
    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(...PX.lgray);
    doc.text(obras.length===DB.obras.length?'Todas as obras':obras.map(o=>o.nome).join(', ').substring(0,70), W-mr, 8, {align:'right'});
    doc.text('Emitido em '+today, W-mr, 14, {align:'right'});
  }
  function drawFtr(pg,tot){
    doc.setPage(pg);
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.3);
    doc.line(ml,H-8,W-mr,H-8);
    doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.lgray);
    doc.text('ObraTech — Sistema de Gestão de Obras',ml,H-4);
    doc.text('Pág. '+pg+' de '+tot,W-mr,H-4,{align:'right'});
  }

  drawHdr(1);
  let y=26, pg=1;

  // ── KPIs ─────────────────────────────────────────────────────────
  const totalItens=DB.estoque.length;
  const itensCritcos=DB.estoque.filter(e=>{const s=saldoTotal(e.id);return s>0&&s<=Number(e.min||0);}).length;
  const totalMovs=DB.movs.filter(m=>obraIds.includes(m.obraId)).length;
  const totalEnt=DB.movs.filter(m=>obraIds.includes(m.obraId)&&m.tipo==='Entrada').reduce((a,m)=>a+Number(m.qtd),0);
  const kpis=[
    {l:'Materiais no Catálogo',v:String(totalItens)},{l:'Itens com Estoque',v:String(itens.length)},
    {l:'Abaixo do Mínimo',v:String(itensCritcos),warn:itensCritcos>0},{l:'Total de Movimentos',v:String(totalMovs)}
  ];
  const kw=(cw-9)/4;
  kpis.forEach((k,i)=>{
    const kx=ml+i*(kw+3);
    doc.setFillColor(255,255,255); doc.setDrawColor(...PX.silver); doc.setLineWidth(0.3);
    doc.rect(kx,y,kw,14,'FD');
    doc.setFillColor(...(k.warn?PX.red:PX.navy)); doc.rect(kx,y,kw,1.5,'F');
    doc.setFont('helvetica','normal'); doc.setFontSize(6.5); doc.setTextColor(...PX.gray);
    doc.text(k.l,kx+kw/2,y+6,{align:'center'});
    doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(...(k.warn?PX.red:PX.ink));
    doc.text(k.v,kx+kw/2,y+12,{align:'center'});
  });
  y+=19;

  // ── POR OBRA ─────────────────────────────────────────────────────
  obras.forEach(obra=>{
    const itensObra=DB.estoque.filter(e=>saldoObraItem(e.id,obra.id)!==0);
    if(!itensObra.length) return;
    if(y>H-30){doc.addPage();pg++;drawHdr(pg);y=26;}
    // Seção por obra
    doc.setFillColor(...PX.navy); doc.rect(ml,y,3,8,'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...PX.ink);
    doc.text(obra.nome.toUpperCase(),ml+6,y+5.5);
    doc.setFont('helvetica','normal'); doc.setFontSize(7); doc.setTextColor(...PX.gray);
    doc.text(itensObra.length+' materiais com movimentação',ml+6,y+11);
    doc.setDrawColor(...PX.silver); doc.setLineWidth(0.25);
    doc.line(ml,y+13,W-mr,y+13);
    y+=17;
    // Cabeçalho tabela
    const cols=[
      {h:'Material',w:65,a:'left'},{h:'Unid.',w:15,a:'center'},
      {h:'Saldo Atual',w:28,a:'right'},{h:'Mínimo',w:22,a:'right'},
      {h:'Status',w:25,a:'center'},{h:'Entradas',w:24,a:'right'},
      {h:'Saídas',w:24,a:'right'},{h:'Últ. Movim.',w:30,a:'center'},
      {h:'Fornecedor',w:W-ml-mr-65-15-28-22-25-24-24-30,a:'left'}
    ];
    const hH=6.5;
    doc.setFillColor(...PX.navy); doc.rect(ml,y,cw,hH,'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(6.5); doc.setTextColor(255,255,255);
    let cx=ml+1;
    cols.forEach(col=>{doc.text(col.h,col.a==='right'?cx+col.w-2:col.a==='center'?cx+col.w/2:cx,y+hH-1.5,{align:col.a});cx+=col.w;});
    y+=hH;
    const rH=5.8;
    itensObra.forEach((e,idx)=>{
      if(y+rH>H-14){doc.addPage();pg++;drawHdr(pg);y=26;
        doc.setFillColor(...PX.navy); doc.rect(ml,y,cw,hH,'F');
        doc.setFont('helvetica','bold'); doc.setFontSize(6.5); doc.setTextColor(255,255,255);
        let cx2=ml+1; cols.forEach(col=>{doc.text(col.h,col.a==='right'?cx2+col.w-2:col.a==='center'?cx2+col.w/2:cx2,y+hH-1.5,{align:col.a});cx2+=col.w;}); y+=hH;
      }
      const saldo=saldoObraItem(e.id,obra.id);
      const entradas=DB.movs.filter(m=>m.estId===e.id&&m.obraId===obra.id&&m.tipo==='Entrada').reduce((a,m)=>a+Number(m.qtd),0);
      const saidas=DB.movs.filter(m=>m.estId===e.id&&m.obraId===obra.id&&m.tipo==='Saida').reduce((a,m)=>a+Number(m.qtd),0);
      const movList=DB.movs.filter(m=>m.estId===e.id&&m.obraId===obra.id).sort((a,b)=>b.data.localeCompare(a.data));
      const ultMov=movList[0]?.data?new Date(movList[0].data+'T12:00').toLocaleDateString('pt-BR'):'—';
      const abaixoMin=Number(e.min||0)>0&&saldo<=Number(e.min);
      const semSaldo=saldo===0;
      if(idx%2===0){doc.setFillColor(...PX.bg); doc.rect(ml,y,cw,rH,'F');}
      doc.setDrawColor(...PX.silver); doc.setLineWidth(0.1);
      doc.line(ml,y+rH,ml+cw,y+rH);
      const vals=[
        (e.material||'—').substring(0,34), e.un||'—',
        saldo.toFixed(2), Number(e.min||0).toFixed(0),
        abaixoMin?'Crítico':semSaldo?'Zerado':'OK',
        entradas.toFixed(2), saidas.toFixed(2), ultMov,
        (e.forn||'—').substring(0,22)
      ];
      const colors=[PX.ink,PX.gray,abaixoMin?PX.red:semSaldo?PX.gray:PX.green,PX.gray,
        abaixoMin?PX.red:semSaldo?PX.gray:PX.green,PX.green,PX.red,PX.gray,PX.gray];
      cx=ml+1;
      vals.forEach((v,vi)=>{
        doc.setFont('helvetica',vi===0||vi===2?'bold':'normal');
        doc.setFontSize(6.5); doc.setTextColor(...colors[vi]);
        const col=cols[vi];
        doc.text(String(v),col.a==='right'?cx+col.w-2:col.a==='center'?cx+col.w/2:cx,y+rH-1.5,{align:col.a});
        cx+=col.w;
      });
      y+=rH;
    });
    // Sub-total obra
    y+=2;
    const totalSaldoObra=itensObra.reduce((a,e)=>a+saldoObraItem(e.id,obra.id)*Number(e.preco||0),0);
    if(totalSaldoObra>0){
      doc.setFillColor(...PX.bg); doc.setDrawColor(...PX.silver); doc.setLineWidth(0.2);
      doc.rect(ml,y,cw,6,'FD');
      doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(...PX.navy);
      doc.text('Valor Estoque '+obra.nome+':',ml+3,y+4.5);
      doc.text(fmtR(totalSaldoObra),W-mr-3,y+4.5,{align:'right'});
      y+=8;
    }
    y+=4;
  });

  const totalPg=doc.getNumberOfPages();
  for(let p=1;p<=totalPg;p++) drawFtr(p,totalPg);
  doc.save('Estoque_'+today.replace(/\//g,'-')+'.pdf');
  toast('📄','Relatório de Estoque gerado!');
}

function gerarRelGerencial() {
  const obras = DB.obras;
  if (!obras.length) { toast('⚠️','Nenhuma obra cadastrada!'); return; }

  const dep    = DB.lancs.filter(l=>l.tipo==='Despesa').reduce((a,l)=>a+Number(l.valor),0);
  const orc    = obras.reduce((a,o)=>a+Number(o.orc||0),0);
  const saldo  = orc - dep;
  const avMed  = obras.length ? Math.round(obras.reduce((a,o)=>a+obraPct(o),0)/obras.length) : 0;
  const ncsAb  = DB.ncs.filter(n=>n.status!=='Fechada').length;

  const doc = new jsPDF();
  let y = pHdr(doc, 'Relatorio Gerencial Executivo', obras.length+' obra(s)   —   '+new Date().toLocaleDateString('pt-BR'));
  y += 4;

  // ── 8 KPIs em 2 linhas de 4
  const cw = 46, ch = 24, gap = 2;
  const kpis = [
    { l:'Total de Obras',    v:String(obras.length),            s:'cadastradas' },
    { l:'Avanco Medio',      v:avMed+'%',                       s:'todas as obras' },
    { l:'Orcamento Total',   v:fmtR(orc),                       s:'soma dos orcamentos' },
    { l:'Total Despesas',    v:fmtR(dep),                       s: dep>orc ? 'acima orcado' : 'dentro orcado' },
    { l:'Saldo Orcamentario',v:fmtR(saldo),                     s: saldo>=0 ? 'dentro do orcado' : 'acima do orcado' },
    { l:'% Orcamento Gasto', v:(orc>0?Math.round(dep/orc*100):0)+'%', s:'despesas / orcamento' },
    { l:'Colaboradores',     v:String(DB.colabs.length),        s:'equipe ativa' },
    { l:'NCs Abertas',       v:String(ncsAb),                   s: ncsAb ? 'requerem atencao' : 'nenhuma pendente' },
  ];
  kpis.forEach((k,i) => {
    const col = i%4, row = Math.floor(i/4);
    pKpi(doc, 9+col*(cw+gap), y+row*(ch+4), cw, ch, k.l, k.v, k.s);
  });
  y += 2*(ch+4) + 8;

  // ── Tabela de obras
  y = pSec(doc, y, 'Status das Obras');
  doc.autoTable({
    startY: y,
    head: [['Obra','Tipo','Orcamento','m2','Custo/m2','Avanco','Entrega','Status']],
    body: obras.map(o => {
      const odep = DB.lancs.filter(l=>String(l.obraId)===String(o.id)&&l.tipo==='Despesa').reduce((a,l)=>a+Number(l.valor),0);
      return [
        o.nome, o.tipo||'—', fmtR(o.orc||0),
        o.m2 ? o.m2+'m2' : '—',
        o.m2 && odep ? fmtR(odep/o.m2)+'/m2' : '—',
        obraPct(o)+'%', o.dataFim ? fmtDt(o.dataFim) : '—',
        obraLabel(o)
      ];
    }),
    theme: 'striped', headStyles: hStyle(), bodyStyles: bStyle(), alternateRowStyles: altRow(),
    columnStyles: {
      0: { cellWidth: 44, fontStyle:'bold' },
      1: { cellWidth: 20, halign:'center' },
      2: { cellWidth: 30, halign:'right' },
      3: { cellWidth: 14, halign:'center' },
      4: { cellWidth: 26, halign:'right' },
      5: { cellWidth: 16, halign:'center', fontStyle:'bold' },
      6: { cellWidth: 24, halign:'center' },
      7: { cellWidth: 18, halign:'center' }
    },
    didParseCell: (d) => {
      if (d.section==='body') {
        if (d.column.index===7) {
          const t = d.cell.text[0];
          if (t==='Atrasado')    { d.cell.styles.textColor = PX.red;   d.cell.styles.fontStyle = 'bold'; }
          else if (t==='Concluido') { d.cell.styles.textColor = PX.green; d.cell.styles.fontStyle = 'bold'; }
          else if (t==='Em andamento') d.cell.styles.textColor = PX.blue;
        }
        if (d.column.index===5) {
          const v = parseInt(d.cell.text[0]);
          d.cell.styles.textColor = v>=80 ? PX.green : v>=40 ? PX.ink : PX.amber;
        }
      }
    },
    margin: { left: 9, right: 9 }
  });
  y = doc.lastAutoTable.finalY + 9;

  // ── Resumo financeiro por categoria
  if (DB.lancs.length) {
    if (y > 215) { doc.addPage(); y = pHdr(doc, 'Gerencial — Financeiro', 'Continuacao') + 8; }
    y = pSec(doc, y, 'Resumo Financeiro por Categoria');
    const cats = [...new Set(DB.lancs.filter(l=>l.tipo==='Despesa').map(l=>l.cat||'Sem Categoria'))]
      .map(cat => ({ cat, v: DB.lancs.filter(l=>(l.cat||'Sem Categoria')===cat&&l.tipo==='Despesa').reduce((a,l)=>a+Number(l.valor),0) }))
      .sort((a,b) => b.v - a.v);
    doc.autoTable({
      startY: y,
      head: [['Categoria','Despesas (R$)','% do Total']],
      body: [
        ...cats.map(c => [c.cat, fmtR(c.v), dep>0 ? (c.v/dep*100).toFixed(2)+'%' : '0.00%']),
        ['TOTAL GERAL', fmtR(dep), '100.00%']
      ],
      theme: 'striped', headStyles: hStyle(), bodyStyles: bStyle(), alternateRowStyles: altRow(),
      columnStyles: {
        0: { cellWidth: 102 },
        1: { cellWidth: 50, halign:'right', fontStyle:'bold' },
        2: { cellWidth: 40, halign:'center' }
      },
      didParseCell: (d) => {
        if (d.section==='body') {
          if (d.row.index===cats.length) {
            d.cell.styles.fillColor = PX.navy; d.cell.styles.textColor = [255,255,255]; d.cell.styles.fontStyle = 'bold';
          }
        }
      },
      margin: { left: 9, right: 9 }
    });
    y = doc.lastAutoTable.finalY + 9;
  }

  // ── NCs criticas
  const ncsAlta = DB.ncs.filter(n=>n.status!=='Fechada'&&n.grau==='Alta');
  if (ncsAlta.length) {
    if (y > 228) { doc.addPage(); y = pHdr(doc, 'Gerencial — NCs Criticas', 'Continuacao') + 8; }
    y = pSec(doc, y, 'Nao Conformidades Criticas — Grau Alto');
    doc.autoTable({
      startY: y,
      head: [['Obra','Descricao','Prazo','Responsavel','Status']],
      body: ncsAlta.map(n => {
        const o = DB.obras.find(x=>x.id==n.obraId);
        return [(o?.nome||'—').substring(0,18), (n.desc||'—').substring(0,45),
          n.prazo ? fmtDt(n.prazo) : '—', (n.resp||'—').substring(0,18), n.status];
      }),
      theme: 'plain', headStyles: hStyle(), bodyStyles: bStyle(),
      columnStyles: {
        0: { cellWidth: 40 },
        1: { cellWidth: 72 },
        2: { cellWidth: 26, halign:'center' },
        3: { cellWidth: 34 },
        4: { cellWidth: 20, halign:'center' }
      },
      didParseCell: (d) => {
        if (d.section==='body' && d.column.index===4) {
          if (d.cell.text[0]==='Aberta')       d.cell.styles.textColor = PX.red;
          if (d.cell.text[0]==='Em andamento') d.cell.styles.textColor = PX.amber;
        }
      },
      margin: { left: 9, right: 9 }
    });
  }

  pFtr(doc);
  doc.save('Relatorio_Gerencial_ObraTech.pdf');
  toast('📄', 'Relatorio Gerencial Executivo exportado com sucesso!');
}
// BACKUP / RESTAURAR
// ═══════════════════════════════════════════



// fmtR, fmtDt, toast estão em utils.js

// ═══════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════
