// main.js - No-edit version.
// Uses a public CORS proxy (api.allorigins.win) so you can upload the ZIP and publish immediately.
// Warning: public proxy may be rate limited; works for casual use.
const PROXY = "https://api.allorigins.win/raw?url=";
const YAHOO_BASE_QUOTE = "https://query1.finance.yahoo.com/v7/finance/quote?symbols=";
const YAHOO_BASE_CHART = "https://query1.finance.yahoo.com/v8/finance/chart/"; // SYMBOL?range=...&interval=...
const TIMEFRAME_MAP = { "1d":"1d", "5d":"5d", "1mo":"1mo" };

// Watchlist: large caps, small caps, ETFs
const WATCHLIST = [
  "AAPL","MSFT","GOOGL","AMZN","NVDA","TSLA","JPM","V","META","XOM", // large
  "PLTR","FSLY","SPCE","NIO","RBLX","UPWK","APPF", // small / speculative examples
  "VOO","SPY","QQQ","IWM","DIA" // ETFs
];

const tbody = document.getElementById('stockBody');
const searchEl = document.getElementById('search');
const sectorFilter = document.getElementById('sectorFilter');
const capFilter = document.getElementById('capFilter');
const priceFilter = document.getElementById('priceFilter');
const timeframeEl = document.getElementById('timeframe');
const refreshBtn = document.getElementById('refreshBtn');
const status = document.getElementById('status');

let stocks = [];
let chartsCache = {};

function fmtCap(n){
  if(!n) return '';
  if(n>=1e12) return (n/1e12).toFixed(2)+'T';
  if(n>=1e9) return (n/1e9).toFixed(2)+'B';
  if(n>=1e6) return (n/1e6).toFixed(2)+'M';
  return n.toString();
}
function setStatus(msg){ status.textContent = msg; }

async function fetchQuotes(symbols){
  setStatus('Fetching quotes...');
  try{
    const url = PROXY + encodeURIComponent(YAHOO_BASE_QUOTE + symbols.join(','));
    const res = await fetch(url);
    if(!res.ok) throw new Error('proxy error '+res.status);
    const j = await res.json();
    return j.quoteResponse && j.quoteResponse.result ? j.quoteResponse.result : [];
  }catch(err){
    console.error('fetchQuotes error', err);
    return [];
  }finally{
    setStatus('');
  }
}

async function fetchChart(symbol, range){
  try{
    const url = PROXY + encodeURIComponent(YAHOO_BASE_CHART + symbol + '?range=' + range + '&interval=5m');
    const res = await fetch(url);
    if(!res.ok) throw new Error('proxy error '+res.status);
    const j = await res.json();
    if(!j.chart || !j.chart.result || !j.chart.result[0]) return [];
    const r = j.chart.result[0];
    const prices = (r.indicators && r.indicators.adjclose && r.indicators.adjclose[0] && r.indicators.adjclose[0].adjclose)
      || (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || [];
    return (prices || []).filter(v=>v!==null && v!==undefined).slice(-60);
  }catch(err){
    console.warn('fetchChart error', symbol, err);
    return [];
  }
}

function drawSpark(canvas, data){
  if(!canvas || !data || data.length===0) return;
  canvas.width = canvas.clientWidth * devicePixelRatio;
  canvas.height = canvas.clientHeight * devicePixelRatio;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const w = canvas.width, h = canvas.height;
  const max = Math.max(...data), min = Math.min(...data);
  const range = max===min?1:(max-min);
  ctx.lineWidth = 2*devicePixelRatio;
  ctx.strokeStyle = data[data.length-1] >= data[0] ? '#7fe39a' : '#ff7b7b';
  ctx.beginPath();
  data.forEach((v,i)=>{
    const x = (i/(data.length-1))*(w-4*devicePixelRatio) + 2*devicePixelRatio;
    const y = h - ((v-min)/range)*(h-4*devicePixelRatio) - 2*devicePixelRatio;
    if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.stroke();
}

async function render(){
  const q = searchEl.value.trim().toLowerCase();
  let filtered = stocks.filter(s=>s && s.symbol);
  filtered = filtered.filter(s=>{
    if(q && !(s.symbol.toLowerCase().includes(q) || (s.shortName && s.shortName.toLowerCase().includes(q)))) return false;
    if(capFilter.value){
      const cap = s.marketCap || 0;
      if(capFilter.value==='mega' && cap < 200e9) return false;
      if(capFilter.value==='large' && (cap < 10e9 || cap >= 200e9)) return false;
      if(capFilter.value==='mid' && (cap < 2e9 || cap >= 10e9)) return false;
      if(capFilter.value==='small' && cap >= 2e9) return false;
    }
    if(priceFilter.value){
      const p = s.regularMarketPrice || 0;
      if(priceFilter.value==='p1' && p>=20) return false;
      if(priceFilter.value==='p2' && (p<20||p>100)) return false;
      if(priceFilter.value==='p3' && (p<100||p>500)) return false;
      if(priceFilter.value==='p4' && p<=500) return false;
    }
    return true;
  });

  const tbodyEl = document.getElementById('stockBody');
  tbodyEl.innerHTML = '';
  for(const s of filtered){
    const tr = document.createElement('tr');
    const ch = s.regularMarketChange !== undefined ? s.regularMarketChange.toFixed(2) : '';
    const chp = s.regularMarketChangePercent !== undefined ? s.regularMarketChangePercent.toFixed(2) : '';
    const vol = s.regularMarketVolume ? (s.regularMarketVolume).toLocaleString() : '';
    tr.innerHTML = `
      <td><strong>${s.symbol}</strong></td>
      <td>${s.shortName || ''}</td>
      <td>${s.regularMarketPrice!==undefined? s.regularMarketPrice.toFixed(2): ''}</td>
      <td style="color:${ch>=0? '#7fe39a':'#ff7b7b'}">${ch}</td>
      <td style="color:${chp>=0? '#7fe39a':'#ff7b7b'}">${chp}%</td>
      <td>${fmtCap(s.marketCap)}</td>
      <td>${vol}</td>
      <td><canvas class="spark" data-symbol="${s.symbol}"></canvas></td>
    `;
    tbodyEl.appendChild(tr);
  }

  // draw sparklines
  document.querySelectorAll('canvas.spark').forEach(async canvas=>{
    const sym = canvas.dataset.symbol;
    const data = chartsCache[sym];
    if(data && data.length>0) drawSpark(canvas, data);
    else{
      const arr = await fetchChart(sym, TIMEFRAME_MAP[timeframeEl.value] || '1d');
      chartsCache[sym] = arr;
      drawSpark(canvas, arr);
    }
  });
}

function populateSectors(){
  const sectors = Array.from(new Set(stocks.map(s=>s.sector).filter(Boolean))).sort();
  sectorFilter.innerHTML = '<option value="">All sectors</option>';
  sectors.forEach(sec=>{
    const o = document.createElement('option'); o.value = sec; o.textContent = sec; sectorFilter.appendChild(o);
  });
}

async function refreshAll(){
  setStatus('Refreshing...');
  chartsCache = {};
  const batchSize = 10;
  let results = [];
  for(let i=0;i< WATCHLIST.length;i+=batchSize){
    const batch = WATCHLIST.slice(i,i+batchSize);
    const r = await fetchQuotes(batch);
    results = results.concat(r);
  }
  stocks = results.map(r=>({
    symbol: r.symbol,
    shortName: r.shortName,
    regularMarketPrice: r.regularMarketPrice,
    regularMarketChange: r.regularMarketChange,
    regularMarketChangePercent: r.regularMarketChangePercent,
    regularMarketVolume: r.regularMarketVolume,
    marketCap: r.marketCap,
    sector: r.sector || r.industry || ''
  }));
  populateSectors();
  await render();
  setStatus('Last updated: ' + new Date().toLocaleTimeString());
}

refreshBtn.addEventListener('click', refreshAll);
searchEl.addEventListener('input', render);
capFilter.addEventListener('change', render);
priceFilter.addEventListener('change', render);
timeframeEl.addEventListener('change', ()=>{ chartsCache={}; render(); });

// initial load
refreshAll();
