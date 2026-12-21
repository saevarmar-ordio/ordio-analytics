/* ordio.is/usa — eftirfylgni með háskólum í USA fyrir Köru (árgangur 2028) */
const { useState, useEffect, useMemo, useRef, useCallback } = React;

/* ── Fastar ───────────────────────────────────────────── */
const STATUSES = [
  { id: 'interest', label: 'Áhugavert', c: 'var(--s-interest)' },
  { id: 'contact', label: 'Hafa samband', c: 'var(--s-contact)' },
  { id: 'sent', label: 'Sendur póstur', c: 'var(--s-sent)' },
  { id: 'reply', label: 'Svar komið', c: 'var(--s-reply)' },
  { id: 'visit', label: 'Heimsókn', c: 'var(--s-visit)' },
  { id: 'offer', label: 'Tilboð', c: 'var(--s-offer)' },
  { id: 'out', label: 'Út', c: 'var(--s-out)' },
];
const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
const STATUS_ORDER = ['none', ...STATUSES.map((s) => s.id)];
const CONTACT_TYPES = [
  { id: 'email', label: 'Póstur sendur', c: 'var(--s-sent)' },
  { id: 'reply', label: 'Svar barst', c: 'var(--s-reply)' },
  { id: 'form', label: 'Eyðublað fyllt út', c: 'var(--s-contact)' },
  { id: 'call', label: 'Símtal / myndfundur', c: 'var(--s-interest)' },
  { id: 'visit', label: 'Heimsókn', c: 'var(--s-visit)' },
  { id: 'offer', label: 'Tilboð', c: 'var(--s-offer)' },
  { id: 'other', label: 'Annað', c: 'var(--ink)' },
];
const CT = Object.fromEntries(CONTACT_TYPES.map((s) => [s.id, s]));
// Samskipti sem færa stöðu sjálfkrafa áfram (bara áfram, aldrei aftur á bak)
const AUTO_STATUS = { email: 'sent', reply: 'reply', call: 'reply', visit: 'visit', offer: 'offer' };
const PEOPLE = ['Kara', 'Sævar'];
const MILESTONES = [
  { date: '2027-01-06', label: 'fyrstu póstarnir fara' },
  { date: '2027-04-01', label: 'Íslandsmótið hefst' },
  { date: '2027-11-01', label: 'undirritun getur hafist' },
  { date: '2028-08-01', label: 'undirbúningstímabilið' },
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maí', 'jún', 'júl', 'ágú', 'sep', 'okt', 'nóv', 'des'];
const TIER_INFO = { A: 'Stóru deildirnar', B: 'Raunhæf markmið', C: 'Öruggari kostir', D2: 'Varaplan D2', NAIA: 'NAIA (bætt við vegna Íslendinga)' };

/* ── Hjálparföll ──────────────────────────────────────── */
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const parseISO = (s) => (s ? new Date(s + 'T12:00:00') : null);
const daysUntil = (s) => Math.round((parseISO(s) - parseISO(todayISO())) / 86400000);
function fmtDate(s, withYear) {
  const d = parseISO(s); if (!d) return '';
  const y = d.getFullYear() !== new Date().getFullYear() || withYear ? ' ' + d.getFullYear() : '';
  return `${d.getDate()}. ${MONTHS[d.getMonth()]}${y}`;
}
function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'rétt í þessu';
  if (s < 3600) return `fyrir ${Math.round(s / 60)} mín`;
  if (s < 86400) return `fyrir ${Math.round(s / 3600)} klst`;
  const d = Math.round(s / 86400);
  if (d === 1) return 'í gær';
  if (d < 14) return `fyrir ${d} dögum`;
  const dt = new Date(t);
  return fmtDate(dt.toISOString().slice(0, 10));
}
function dueClass(s) { if (!s) return ''; const d = daysUntil(s); return d < 0 ? 'late' : d <= 3 ? 'soon' : ''; }
function dueLabel(s) {
  if (!s) return ''; const d = daysUntil(s);
  if (d === 0) return 'Í dag'; if (d === 1) return 'Á morgun'; if (d === -1) return 'Í gær';
  if (d < 0) return `${fmtDate(s)} · ${-d} d. síðan`;
  return fmtDate(s);
}
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const coachLast = (name) => { if (!name) return null; const n = name.replace(/\(.*?\)/g, '').trim().split(/\s+/); return n[n.length - 1]; };
// Íslensk eintala gildir fyrir tölur sem enda á 1 nema 11
const plural = (n, one, many) => (n % 10 === 1 && n % 100 !== 11 ? one : many);
const initial = (n) => (n || '?').trim().charAt(0).toUpperCase();

/* ── API ──────────────────────────────────────────────── */
async function api(path, opts = {}) {
  const res = await fetch(path, { credentials: 'same-origin', ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
  if (res.status === 401) { location.href = '/usa/login.html'; throw new Error('Ekki innskráð'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Villa ' + res.status);
  return data;
}

/* ── Hash-leiðir ──────────────────────────────────────── */
function useRoute() {
  const read = () => {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, query] = h.split('?');
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    return { page: parts[0] || 'yfirlit', sub: parts[1] || null, query: new URLSearchParams(query || '') };
  };
  const [route, setRoute] = useState(read);
  useEffect(() => { const f = () => setRoute(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return route;
}
const go = (h) => { location.hash = h; };

/* ── Tákn ─────────────────────────────────────────────── */
const STATE_EN = { 'Flórída': 'Florida', 'Georgía': 'Georgia', 'Havaí': 'Hawaii', 'Kalifornía': 'California', 'Norður-Karólína': 'North Carolina', 'Nýja-Mexíkó': 'New Mexico', 'Pennsylvanía': 'Pennsylvania', 'Suður-Dakóta': 'South Dakota', 'Suður-Karólína': 'South Carolina', 'Vestur-Virginía': 'West Virginia', 'Virginía': 'Virginia' };
const MAPS_NAME = { 'California': 'UC Berkeley', 'Southern California': 'University of Southern California', 'Ga. Southern': 'Georgia Southern University', 'Science & Arts of Oklahoma (Drovers)': 'University of Science and Arts of Oklahoma' };
function mapsUrl(s) {
  let n = MAPS_NAME[s.name];
  if (!n) n = s.name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\bSt\.$/, 'State').replace(/\bSt\. /, 'State ').trim();
  if (!MAPS_NAME[s.name] && !/universit|college/i.test(n)) n += ' university';
  const st = STATE_EN[s.state] || s.state || '';
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(n + (st ? ', ' + st : '') + ', USA');
}const I = {
  pin: () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>,
  star: (p) => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>,
  heart: (p) => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3 1.7-1.8 3.2-3 5.3-3 3.7 0 5.8 3.8 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>,
  search: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>,
  x: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18"/></svg>,
  check: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>,
  ext: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/></svg>,
  sun: () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#E0890B" strokeWidth="2.2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>,
  out: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 4h4a1 1 0 011 1v14a1 1 0 01-1 1h-4M10 17l5-5-5-5M15 12H3"/></svg>,
  mail: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>,
  dl: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>,
};

/* ── Smáhlutir ────────────────────────────────────────── */
function Tier({ t }) { return <span className={'tier tier-' + t} title={TIER_INFO[t]}>{t}</span>; }
function StatusPill({ s }) {
  if (!s || !STATUS[s]) return <span className="status none">Óflokkað</span>;
  return <span className="status" style={{ '--c': STATUS[s].c }}>{STATUS[s].label}</span>;
}
function Stars({ value = 0, onChange, sm }) {
  return (
    <span className={'stars' + (onChange ? ' edit' : '') + (sm ? ' sm' : '')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={'star' + (n <= value ? ' on' : '')} disabled={!onChange}
          onClick={(e) => { e.stopPropagation(); onChange && onChange(n === value ? 0 : n); }} title={onChange ? `${n} af 5` : undefined}>
          <I.star width={sm ? 12 : 16} height={sm ? 12 : 16} />
        </button>
      ))}
    </span>
  );
}
function Fav({ on, onClick }) {
  return <button type="button" className={'fav icon-btn' + (on ? ' on' : '')} onClick={(e) => { e.stopPropagation(); onClick(); }} title={on ? 'Taka af stuttlista' : 'Setja á stuttlista'}><I.heart /></button>;
}
function Avatar({ name }) { return <span className={'avatar' + (name === 'Kara' ? ' k' : '')}>{initial(name)}</span>; }

/* ── Aðalforrit ───────────────────────────────────────── */
function App() {
  const route = useRoute();
  const [bundle, setBundle] = useState(null);
  const [state, setState] = useState({ schools: {}, todos: {}, checks: {}, meta: {}, log: [] });
  const [error, setError] = useState(null);
  const [sync, setSync] = useState('ok');
  const [toast, setToast] = useState(null);
  const [me, setMe] = useState(() => localStorage.getItem('usa_me') || '');
  const pending = useRef({}); // "kind:id" -> tími staðbundinnar breytingar
  const toastTimer = useRef();

  const showToast = useCallback((text, err) => {
    clearTimeout(toastTimer.current);
    setToast({ text, err });
    toastTimer.current = setTimeout(() => setToast(null), err ? 5000 : 2200);
  }, []);

  const refresh = useCallback(async () => {
    const started = Date.now();
    try {
      const s = await api('/api/usa/state');
      setState((cur) => {
        const next = { ...s };
        for (const k of Object.keys(pending.current)) {
          if (pending.current[k] < started - 15000) { delete pending.current[k]; continue; }
          const [kind, ...rest] = k.split(':'); const id = rest.join(':');
          const map = { school: 'schools', todo: 'todos', check: 'checks', meta: 'meta' }[kind];
          next[map] = { ...next[map] };
          if (cur[map][id] === undefined) delete next[map][id]; else next[map][id] = cur[map][id];
        }
        return next;
      });
      setSync('ok');
    } catch (e) { setSync('err'); }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [b] = await Promise.all([api('/api/usa/data'), refresh()]);
        setBundle(b);
      } catch (e) { setError(e.message); }
    })();
    const iv = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 30000);
    const vis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [refresh]);

  const save = useCallback(async (kind, id, value, logText) => {
    const map = { school: 'schools', todo: 'todos', check: 'checks', meta: 'meta' }[kind];
    pending.current[kind + ':' + id] = Date.now();
    setState((cur) => {
      const m = { ...cur[map] };
      if (value === null) delete m[id]; else m[id] = value;
      const log = logText ? [{ t: Date.now(), by: me, kind, id, text: logText }, ...cur.log] : cur.log;
      return { ...cur, [map]: m, log };
    });
    setSync('busy');
    try {
      await api('/api/usa/state', { method: 'POST', body: JSON.stringify({ kind, id, value, log: logText ? { by: me, text: logText } : undefined }) });
      setSync('ok');
    } catch (e) {
      setSync('err');
      showToast('Vistaðist ekki: ' + e.message, true);
    }
  }, [me, showToast]);

  const schoolsById = useMemo(() => Object.fromEntries((bundle?.schools || []).map((s) => [s.id, s])), [bundle]);
  const track = (id) => state.schools[id] || {};
  // Ref svo að tvær breytingar í röð (áður en React endurteiknar) skrifi ekki yfir hvor aðra
  const schoolsRef = useRef(state.schools);
  schoolsRef.current = state.schools;
  const updateSchool = useCallback((id, patch, logText) => {
    const cur = schoolsRef.current[id] || {};
    const val = { ...cur, ...patch, updated: Date.now(), by: me };
    schoolsRef.current = { ...schoolsRef.current, [id]: val };
    save('school', id, val, logText);
  }, [save, me]);

  useEffect(() => {
    const k = (e) => {
      if (e.key === 'Escape' && route.page === 'skolar' && route.sub) go('#/skolar');
      if (e.key === 'Escape' && route.query.get('s')) go('#/' + route.page + (route.sub ? '/' + route.sub : ''));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [route]);

  if (error) return <div className="err-box"><div className="h3">Gat ekki hlaðið síðunni</div><p className="muted mt8">{error}</p><button className="btn mt16" onClick={() => location.reload()}>Reyna aftur</button></div>;
  if (!bundle) return <div className="loading">Hleð skólum…</div>;

  const ctx = { bundle, schoolsById, state, track, save, updateSchool, me, showToast, route };
  const openSchoolId = route.query.get('s');
  const openSchool = openSchoolId && schoolsById[openSchoolId];
  const counts = {
    skolar: bundle.schools.length,
    ferli: bundle.schools.filter((s) => { const st = track(s.id).status; return st && st !== 'out'; }).length,
    verkefni: Object.values(state.todos).filter((t) => !t.done).length,
  };

  return (
    <>
      <header className="top">
        <div className="top-in">
          <a className="brand" href="#/yfirlit">
            <img src="/assets/ordio-logo.png" alt="Ordio" />
            <span className="brand-sep" />
            <span className="brand-tag"><b>USA</b> · Kara 2028</span>
          </a>
          <nav className="tabs">
            {[['yfirlit', 'Yfirlit'], ['skolar', 'Skólar'], ['kort', 'Kort'], ['ferli', 'Ferli'], ['verkefni', 'Verkefni'], ['leidarvisir', 'Leiðarvísir']].map(([id, label]) => (
              <a key={id} href={'#/' + id} className={'tab' + (route.page === id ? ' on' : '')}>
                {label}{counts[id] !== undefined && <span className="count">{counts[id]}</span>}
              </a>
            ))}
          </nav>
          <div className="me">
            <span className={'sync ' + (sync === 'busy' ? 'busy' : sync === 'err' ? 'err' : '')} title={sync === 'err' ? 'Samstilling mistókst' : sync === 'busy' ? 'Vista…' : 'Allt vistað'} />
            <button className="me-chip" onClick={() => setMe('')} title="Skipta um notanda"><Avatar name={me} />{me || '…'}</button>
            <a className="icon-btn" href="/api/usa/logout" title="Skrá út"><I.out /></a>
          </div>
        </div>
      </header>

      <main className="page">
        {route.page === 'yfirlit' && <Overview ctx={ctx} />}
        {route.page === 'skolar' && <Schools ctx={ctx} />}
        {route.page === 'kort' && <MapView ctx={ctx} />}
        {route.page === 'ferli' && <Board ctx={ctx} />}
        {route.page === 'verkefni' && <Todos ctx={ctx} />}
        {route.page === 'leidarvisir' && <Guide ctx={ctx} />}
      </main>

      {openSchool && <SchoolDrawer ctx={ctx} school={openSchool} onClose={() => go('#/' + route.page + (route.sub ? '/' + route.sub : ''))} />}
      {!me && <WhoModal onPick={(n) => { localStorage.setItem('usa_me', n); setMe(n); }} />}
      {toast && <div className={'toast' + (toast.err ? ' err' : '')}>{toast.text}</div>}
    </>
  );
}

const openHref = (route, id) => '#/' + route.page + (route.sub ? '/' + route.sub : '') + '?s=' + encodeURIComponent(id);

function WhoModal({ onPick }) {
  const [other, setOther] = useState('');
  return (
    <div className="modal">
      <div className="modal-box">
        <div className="eyebrow">Fyrsta heimsókn á þessu tæki</div>
        <div className="h2 mt8">Hver ert þú?</div>
        <p className="muted mt8">Svo við sjáum hver gerði hvað. Þetta er bara munað á þessu tæki.</p>
        <div className="who-grid">
          {PEOPLE.map((p) => <button key={p} onClick={() => onPick(p)}><Avatar name={p} />{p}</button>)}
          <button onClick={() => other.trim() && onPick(other.trim())} style={{ justifyContent: 'center' }}>
            <input className="input" placeholder="Annað nafn" value={other} onChange={(e) => setOther(e.target.value)} onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.key === 'Enter' && other.trim() && onPick(other.trim())} style={{ textAlign: 'center', padding: '6px' }} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Yfirlit ──────────────────────────────────────────── */
function currentPhase(phases) {
  const t = todayISO();
  let idx = phases.findIndex((p) => t >= p.start && t <= p.end);
  if (idx === -1) idx = t < phases[0].start ? 0 : phases.length - 1;
  return idx;
}

function Overview({ ctx }) {
  const { bundle, state, track, schoolsById, route, save, me } = ctx;
  const phases = bundle.guide.phases;
  const pIdx = currentPhase(phases);
  const phase = phases[pIdx];
  const t = todayISO();
  const ms = MILESTONES.find((m) => m.date >= t) || MILESTONES[MILESTONES.length - 1];
  const days = daysUntil(ms.date);
  const phaseProgress = (() => {
    const a = parseISO(phase.start), b = parseISO(phase.end), n = parseISO(t);
    return Math.max(0, Math.min(100, ((n - a) / (b - a)) * 100));
  })();

  const counts = {};
  for (const s of bundle.schools) { const st = track(s.id).status; if (st) counts[st] = (counts[st] || 0) + 1; }
  const tracked = Object.values(counts).reduce((a, b) => a + b, 0);

  const nextSteps = bundle.schools
    .map((s) => ({ s, tr: track(s.id) }))
    .filter(({ tr }) => tr.next && tr.next.text && tr.status !== 'out')
    .sort((a, b) => (a.tr.next.date || '9999').localeCompare(b.tr.next.date || '9999'))
    .slice(0, 8);
  const todos = Object.entries(state.todos).filter(([, v]) => !v.done)
    .sort((a, b) => (a[1].due || '9999').localeCompare(b[1].due || '9999')).slice(0, 6);
  const favs = bundle.schools.filter((s) => track(s.id).fav)
    .sort((a, b) => (track(b.id).rating || 0) - (track(a.id).rating || 0));
  const checked = phase.items.filter((i) => state.checks[i.id]).length;

  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">Kara · árgangur 2028 · {phase.title}</div>
          <h1 className="h1 mt12">Leiðin <em>vestur</em></h1>
          <p className="lede">
            {tracked === 0
              ? `${bundle.schools.length} skólar á listanum og enginn kominn í ferli ennþá. Byrjaðu á að merkja þá sem heilla í skólalistanum.`
              : `${tracked} af ${bundle.schools.length} skólum komnir í ferli, ${favs.length} á stuttlistanum. Núna: ${phase.subtitle.toLowerCase()}.`}
          </p>
          <div className="phases" title={phases.map((p) => p.title).join(' → ')}>
            {phases.map((p, i) => <div key={p.id} className={'phase-seg' + (i < pIdx ? ' done' : i === pIdx ? ' now' : '')} style={i === pIdx ? { '--p': phaseProgress + '%' } : null} />)}
          </div>
          <div className="phase-labels"><span>des 2026</span><span>Íslandsmót 2027</span><span>tilboð</span><span>ágú 2028</span></div>
        </div>
        <div className="hero-stat">
          <div className="hero-num">{Math.abs(days)}<small>{days === 1 ? 'dagur' : 'dagar'}</small></div>
          <div className="muted">{days >= 0 ? 'þar til ' : 'síðan '}{ms.label}</div>
        </div>
      </section>

      <div className="funnel">
        {STATUSES.map((s) => (
          <button key={s.id} style={{ '--c': s.c }} onClick={() => go('#/skolar?status=' + s.id)}>
            <div className="n">{counts[s.id] || 0}</div>
            <div className="l"><span className="dot" style={{ '--c': s.c }} />{s.label}</div>
          </button>
        ))}
      </div>

      <div className="grid g-over mt24">
        <div className="grid">
          <section className="card">
            <div className="card-h"><div className="h2">Næstu skref</div><a className="btn sm ghost" href="#/ferli">Ferlið →</a></div>
            <div className="card-b">
              {nextSteps.length === 0 && <div className="empty">Engin næstu skref skráð. Opnaðu skóla og skráðu „næsta skref“ með dagsetningu, þá birtist það hér.</div>}
              <div className="rows">
                {nextSteps.map(({ s, tr }) => (
                  <a key={s.id} className="row linkish" href={openHref(route, s.id)} style={{ textDecoration: 'none' }}>
                    <Tier t={s.tier} />
                    <div className="row-main"><div className="row-title">{s.name}</div><div className="row-sub">{tr.next.text}</div></div>
                    {tr.next.date && <span className={'date-pill ' + dueClass(tr.next.date)}>{dueLabel(tr.next.date)}</span>}
                  </a>
                ))}
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-h"><div className="h2">Verkefni</div><a className="btn sm ghost" href="#/verkefni">Öll verkefni →</a></div>
            <div className="card-b">
              <QuickTodo ctx={ctx} />
              {todos.length === 0 && <div className="empty">Ekkert opið verkefni.</div>}
              <div className="mt8">{todos.map(([id, v]) => <TodoRow key={id} id={id} v={v} ctx={ctx} />)}</div>
            </div>
          </section>

          <section className="card">
            <div className="card-h">
              <div><div className="eyebrow">Leiðarvísir · {phase.title}</div><div className="h2 mt8">{phase.subtitle}</div></div>
              <span className="mono muted" style={{ fontSize: 12 }}>{checked}/{phase.items.length}</span>
            </div>
            <div className="card-b">
              {phase.items.map((it) => <GuideItem key={it.id} it={it} ctx={ctx} />)}
              <a className="btn sm mt12" href="#/leidarvisir/timalina">Öll tímalínan →</a>
            </div>
          </section>
        </div>

        <div className="grid">
          <section className="card">
            <div className="card-h"><div className="h2">Stuttlistinn</div><span className="mono muted" style={{ fontSize: 12 }}>{favs.length}</span></div>
            <div className="card-b">
              {favs.length === 0 && <div className="empty">Smelltu á hjartað við skóla til að setja hann á stuttlistann.</div>}
              <div className="rows">
                {favs.slice(0, 12).map((s) => (
                  <a key={s.id} className="row linkish" href={openHref(route, s.id)} style={{ textDecoration: 'none' }}>
                    <Tier t={s.tier} />
                    <div className="row-main"><div className="row-title">{s.name}</div><div className="row-sub">{s.state} · {s.conf}</div></div>
                    <StatusPill s={track(s.id).status} />
                  </a>
                ))}
              </div>
              {favs.length > 12 && <a className="btn sm mt12" href="#/skolar?fav=1">Sjá alla {favs.length}</a>}
            </div>
          </section>

          <section className="card">
            <div className="card-h"><div className="h2">Nýlegt</div></div>
            <div className="card-b">
              {state.log.length === 0 && <div className="empty">Hér birtist allt sem er gert, hver gerði það og hvenær.</div>}
              <div className="rows">
                {state.log.slice(0, 14).map((l, i) => {
                  const s = l.kind === 'school' ? schoolsById[l.id] : null;
                  return (
                    <div key={i} className="row" style={{ alignItems: 'flex-start' }}>
                      <Avatar name={l.by} />
                      <div className="row-main">
                        <div style={{ fontSize: 13.5 }}>
                          {s ? <a href={openHref(route, s.id)} style={{ fontWeight: 600, textDecoration: 'none' }}>{s.name}: </a> : null}{l.text}
                        </div>
                        <div className="row-sub">{l.by} · {ago(l.t)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

/* ── Skólalisti ───────────────────────────────────────── */
const SORTS = {
  rank: { label: 'Röðun (RPI)', fn: (a, b) => tierRank(a) - tierRank(b) },
  name: { label: 'Nafn', fn: (a, b) => a.name.localeCompare(b.name, 'is') },
  rating: { label: 'Einkunn', fn: (a, b, tr) => (tr(b.id).rating || 0) - (tr(a.id).rating || 0) || tierRank(a) - tierRank(b) },
  status: { label: 'Staða', fn: (a, b, tr) => STATUS_ORDER.indexOf(tr(b.id).status || 'none') - STATUS_ORDER.indexOf(tr(a.id).status || 'none') || tierRank(a) - tierRank(b) },
  updated: { label: 'Síðast breytt', fn: (a, b, tr) => (tr(b.id).updated || 0) - (tr(a.id).updated || 0) },
  isl: { label: 'Íslendingar fyrst', fn: (a, b) => (b.isl ? (islNow(b) ? 2 : 1) : 0) - (a.isl ? (islNow(a) ? 2 : 1) : 0) || tierRank(a) - tierRank(b) },
  intl: { label: 'Hlutfall erlendra', fn: (a, b) => (capInfo(b).pct ?? -1) - (capInfo(a).pct ?? -1) },
};
function tierRank(s) { return ({ D2: 1000, NAIA: 2000 }[s.tier] || 0) + (s.rank || 999); }
const islNow = (s) => (s.isl || []).some((p) => p.when !== 'adur');
const islText = (s) => (s.isl || []).map((p) => p.name + (p.when === 'nu' ? ' (núna)' : p.when === 'adur' ? ' (áður)' : '')).join(', ');
function IslBadge({ s }) {
  if (!s.isl) return null;
  return <span className={'isl' + (islNow(s) ? '' : ' past')} title={'Íslendingar: ' + islText(s)}>IS{s.isl.length > 1 ? <b>{s.isl.length}</b> : null}</span>;
}

function Schools({ ctx }) {
  const { bundle, track, updateSchool, route } = ctx;
  const q0 = route.query;
  const [q, setQ] = useState('');
  const [tiers, setTiers] = useState([]);
  const [statuses, setStatuses] = useState(q0.get('status') ? [q0.get('status')] : []);
  const [regions, setRegions] = useState([]);
  const [warm, setWarm] = useState(false);
  const [favOnly, setFavOnly] = useState(q0.get('fav') === '1');
  const [hasEmail, setHasEmail] = useState(false);
  const [islOnly, setIslOnly] = useState(q0.get('isl') === '1');
  const [caps, setCaps] = useState([]);
  const [hideOut, setHideOut] = useState(true);
  const [sort, setSort] = useState('rank');
  const searchRef = useRef();

  useEffect(() => {
    const k = (e) => { if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const regionList = useMemo(() => [...new Set(bundle.schools.map((s) => s.region).filter(Boolean))], [bundle]);
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const list = useMemo(() => {
    const nq = norm(q);
    return bundle.schools.filter((s) => {
      const tr = track(s.id);
      const st = tr.status || 'none';
      if (tiers.length && !tiers.includes(s.tier)) return false;
      if (statuses.length && !statuses.includes(st)) return false;
      if (!statuses.length && hideOut && st === 'out') return false;
      if (regions.length && !regions.includes(s.region)) return false;
      if (warm && !s.warm) return false;
      if (favOnly && !tr.fav) return false;
      if (hasEmail && !(tr.coach?.email || s.coach?.email)) return false;
      if (islOnly && !s.isl) return false;
      if (caps.length && !caps.includes(capInfo(s).lvl)) return false;
      if (nq) {
        const hay = norm([s.name, s.state, s.conf, s.business, s.coach?.name, tr.coach?.name, s.note, islText(s)].join(' '));
        if (!hay.includes(nq)) return false;
      }
      return true;
    }).sort((a, b) => SORTS[sort].fn(a, b, track));
  }, [bundle, q, tiers, statuses, regions, warm, favOnly, hasEmail, islOnly, caps, hideOut, sort, ctx.state.schools]);

  const anyFilter = q || tiers.length || statuses.length || regions.length || warm || favOnly || hasEmail || islOnly || caps.length;
  const reset = () => { setQ(''); setTiers([]); setStatuses([]); setRegions([]); setWarm(false); setFavOnly(false); setHasEmail(false); setIslOnly(false); setCaps([]); };

  return (
    <div className="schools">
      <aside className="filters">
        <div className="search"><I.search /><input ref={searchRef} placeholder="Leita… (ýttu á /)" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="f-group">
          <span className="eyebrow">Flokkur</span>
          <div className="f-chips">{['A', 'B', 'C', 'D2', 'NAIA'].map((t) => <button key={t} className={'chip' + (tiers.includes(t) ? ' on' : '')} onClick={() => toggle(tiers, setTiers, t)} title={TIER_INFO[t]}>{t} <span className="muted" style={{ fontWeight: 400, color: 'inherit', opacity: .6 }}>{bundle.schools.filter((s) => s.tier === t).length}</span></button>)}</div>
        </div>
        <div className="f-group">
          <span className="eyebrow">Staða</span>
          <div className="f-chips">
            <button className={'chip' + (statuses.includes('none') ? ' on' : '')} onClick={() => toggle(statuses, setStatuses, 'none')}>Óflokkað</button>
            {STATUSES.map((s) => <button key={s.id} className={'chip' + (statuses.includes(s.id) ? ' on' : '')} onClick={() => toggle(statuses, setStatuses, s.id)}><span className="dot" style={{ '--c': s.c }} />{s.label}</button>)}
          </div>
        </div>
        <div className="f-group">
          <span className="eyebrow">Svæði</span>
          <div className="f-chips">{regionList.map((r) => <button key={r} className={'chip' + (regions.includes(r) ? ' on' : '')} onClick={() => toggle(regions, setRegions, r)}>{r}</button>)}</div>
        </div>
        <div className="f-group">
          <span className="eyebrow">Erlendir 2026 · <a href="#/leidarvisir/thak" style={{ color: 'inherit' }}>þak 2029</a></span>
          <div className="f-chips">{Object.entries(CAP_LVL).map(([k, v]) => <button key={k} className={'chip' + (caps.includes(k) ? ' on' : '')} onClick={() => toggle(caps, setCaps, k)}><span className="dot" style={{ '--c': v.c }} />{v.label} <span className="muted" style={{ fontWeight: 400, color: 'inherit', opacity: .6 }}>{bundle.schools.filter((s) => capInfo(s).lvl === k).length}</span></button>)}</div>
        </div>
        <div className="f-group" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="eyebrow" style={{ marginBottom: 0 }}>Annað</span>
          <label className="toggle"><input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} />Bara stuttlistinn</label>
          <label className="toggle"><input type="checkbox" checked={islOnly} onChange={(e) => setIslOnly(e.target.checked)} />Íslendingur í liðinu <span className="muted">{bundle.schools.filter((s) => s.isl).length}</span></label>
          <label className="toggle"><input type="checkbox" checked={warm} onChange={(e) => setWarm(e.target.checked)} />Sól og hlýtt</label>
          <label className="toggle"><input type="checkbox" checked={hasEmail} onChange={(e) => setHasEmail(e.target.checked)} />Netfang þjálfara þekkt</label>
          <label className="toggle"><input type="checkbox" checked={hideOut} onChange={(e) => setHideOut(e.target.checked)} />Fela skóla sem eru „Út“</label>
        </div>
        {anyFilter ? <button className="btn sm" onClick={reset}>Hreinsa síur</button> : null}
      </aside>

      <section>
        <div className="list-head">
          <div><span className="h2">{list.length}</span> <span className="muted">{plural(list.length, 'skóli', 'skólar')}</span></div>
          <div className="flex">
            <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button className="btn sm" onClick={() => exportCsv(bundle, track)} title="Sækja sem CSV (afrit)"><I.dl />CSV</button>
          </div>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 40 }}></th>
              <th style={{ width: 70 }} className={sort === 'rank' ? 'sorted' : ''} onClick={() => setSort('rank')}>Sæti</th>
              <th className={sort === 'name' ? 'sorted' : ''} onClick={() => setSort('name')}>Skóli</th>
              <th className="hide-md">Loftslag</th>
              <th className={'hide-sm' + (sort === 'intl' ? ' sorted' : '')} onClick={() => setSort('intl')}>Erlendir</th>
              <th className={sort === 'status' ? 'sorted' : ''} onClick={() => setSort('status')}>Staða</th>
              <th className={'hide-sm' + (sort === 'rating' ? ' sorted' : '')} onClick={() => setSort('rating')}>Einkunn</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => {
              const tr = track(s.id);
              return (
                <tr key={s.id} className={q0.get('s') === s.id ? 'sel' : ''} onClick={() => go(openHref(route, s.id))}>
                  <td style={{ paddingRight: 0 }}><Fav on={tr.fav} onClick={() => updateSchool(s.id, { fav: !tr.fav }, tr.fav ? 'tekinn af stuttlista' : 'settur á stuttlista')} /></td>
                  <td><div className="flex"><Tier t={s.tier} /><span className="t-rank">{s.rank}</span></div></td>
                  <td>
                    <div className="t-name">{s.name}<IslBadge s={s} /></div>
                    <div className="t-sub"><a className="maplink" href={mapsUrl(s)} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} title="Sjá á Google Maps"><I.pin />{s.state}</a> · {s.conf}{tr.next?.text ? <> · <span style={{ color: 'var(--ink-soft)' }}>{tr.next.text}</span></> : null}</div>
                  </td>
                  <td className="hide-md"><div className="flex" style={{ gap: 6, fontSize: 13 }}>{s.warm && <I.sun />}<span>{s.region}</span></div></td>
                  <td className="hide-sm"><CapTag s={s} /></td>
                  <td><StatusPill s={tr.status} /></td>
                  <td className="hide-sm"><Stars sm value={tr.rating || 0} onChange={(n) => updateSchool(s.id, { rating: n }, n ? `einkunn ${n}/5` : 'einkunn fjarlægð')} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <div className="empty" style={{ textAlign: 'center' }}>Enginn skóli passar við síurnar.</div>}
      </section>
    </div>
  );
}

function exportCsv(bundle, track) {
  const head = ['Flokkur', 'Sæti', 'Skóli', 'Ríki', 'Deild', 'Svæði', 'Staða', 'Einkunn', 'Stuttlisti', 'Íslendingar', 'Erlendir %', 'Þak 2029', 'Þjálfari', 'Netfang', 'Næsta skref', 'Dags.', 'Samskipti', 'Athugasemdir'];
  const rows = bundle.schools.map((s) => {
    const t = track(s.id);
    return [s.tier, s.rank, s.name, s.state, s.conf, s.region, t.status ? STATUS[t.status]?.label : '', t.rating || '', t.fav ? 'já' : '', islText(s), pctTxt(capInfo(s)), CAP_LVL[capInfo(s).lvl].short,
      t.coach?.name || s.coach?.name || '', t.coach?.email || s.coach?.email || '', t.next?.text || '', t.next?.date || '',
      (t.contacts || []).map((c) => `${c.date} ${CT[c.type]?.label}: ${c.text}`).join(' | '),
      (t.notes || []).map((n) => n.text).join(' | ')];
  });
  const csv = [head, ...rows].map((r) => r.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `kara-skolar-${todayISO()}.csv`;
  a.click();
}

/* ── Skólaspjald ──────────────────────────────────────── */
function SchoolDrawer({ ctx, school: s, onClose }) {
  const { track, updateSchool, me, showToast } = ctx;
  const tr = track(s.id);
  const coach = { ...(s.coach || {}), ...(tr.coach || {}) };
  const [next, setNext] = useState(tr.next || { text: '', date: '' });
  const [coachEdit, setCoachEdit] = useState({ name: coach.name || '', email: coach.email || '', cc: coach.cc || '' });
  const [cType, setCType] = useState('email');
  const [cDate, setCDate] = useState(todayISO());
  const [cText, setCText] = useState('');
  const [note, setNote] = useState('');
  const [mail, setMail] = useState(false);

  useEffect(() => { setNext(tr.next || { text: '', date: '' }); }, [s.id, tr.next?.text, tr.next?.date]);
  useEffect(() => { setCoachEdit({ name: coach.name || '', email: coach.email || '', cc: coach.cc || '' }); }, [s.id]);

  const saveNext = () => {
    const a = tr.next || { text: '', date: '' };
    if (a.text === next.text && (a.date || '') === (next.date || '')) return;
    updateSchool(s.id, { next: next.text ? next : null }, next.text ? `næsta skref: ${next.text}${next.date ? ' (' + fmtDate(next.date) + ')' : ''}` : 'næsta skref klárað');
  };
  const saveCoach = () => {
    const base = s.coach || {};
    const o = {};
    for (const k of ['name', 'email', 'cc']) if ((coachEdit[k] || '') !== (base[k] || '')) o[k] = coachEdit[k];
    const prev = tr.coach || {};
    if (JSON.stringify(o) === JSON.stringify(prev)) return;
    updateSchool(s.id, { coach: o }, 'uppfærði upplýsingar um þjálfara');
  };
  const setStatus = (st) => updateSchool(s.id, { status: st === tr.status ? null : st }, st === tr.status ? 'staða fjarlægð' : `staða → ${STATUS[st].label}`);
  const addContact = () => {
    if (!cText.trim() && cType === 'other') return;
    const c = { id: uid(), type: cType, date: cDate, text: cText.trim(), by: me, t: Date.now() };
    const contacts = [c, ...(tr.contacts || [])].sort((a, b) => b.date.localeCompare(a.date) || b.t - a.t);
    const patch = { contacts, lastContact: contacts[0].date };
    const auto = AUTO_STATUS[cType];
    const curIdx = STATUS_ORDER.indexOf(tr.status || 'none');
    if (auto && tr.status !== 'out' && STATUS_ORDER.indexOf(auto) > curIdx) patch.status = auto;
    updateSchool(s.id, patch, `${CT[cType].label.toLowerCase()}${cText.trim() ? ': ' + cText.trim().slice(0, 80) : ''}${patch.status ? ' (staða → ' + STATUS[patch.status].label + ')' : ''}`);
    setCText('');
    if (patch.status) showToast('Staða færð í „' + STATUS[patch.status].label + '“');
  };
  const delContact = (id) => { if (!confirm('Eyða þessari færslu?')) return; const contacts = (tr.contacts || []).filter((c) => c.id !== id); updateSchool(s.id, { contacts, lastContact: contacts[0]?.date || null }); };
  const addNote = () => { if (!note.trim()) return; updateSchool(s.id, { notes: [{ id: uid(), t: Date.now(), by: me, text: note.trim() }, ...(tr.notes || [])] }, 'ný athugasemd: ' + note.trim().slice(0, 80)); setNote(''); };
  const delNote = (id) => { if (!confirm('Eyða athugasemd?')) return; updateSchool(s.id, { notes: (tr.notes || []).filter((n) => n.id !== id) }); };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={s.name}>
        <div className="d-head">
          <div className="d-top">
            <div className="flex"><Tier t={s.tier} /><span className="eyebrow">{TIER_INFO[s.tier]}{s.rank ? <> · {s.tier === 'D2' ? 'D2-sæti' : 'RPI'} {s.rank}</> : null}</span></div>
            <div className="flex">
              <Fav on={tr.fav} onClick={() => updateSchool(s.id, { fav: !tr.fav }, tr.fav ? 'tekinn af stuttlista' : 'settur á stuttlista')} />
              <button className="icon-btn" onClick={onClose} title="Loka (Esc)"><I.x /></button>
            </div>
          </div>
          <div className="d-name">{s.name}</div>
          <div className="d-meta"><span>{s.state}</span><span>{s.conf}</span>{s.warm && <span className="flex" style={{ gap: 4 }}><I.sun />Sól og hlýtt</span>}{tr.updated && <span>Breytt {ago(tr.updated)} af {tr.by}</span>}</div>
          <div className="d-links">
            {s.url && <a className="btn sm" href={s.url} target="_blank" rel="noopener">Heimasíða <I.ext /></a>}
            <a className="btn sm" href={mapsUrl(s)} target="_blank" rel="noopener"><I.pin />Kort</a>
            {s.coach?.page && <a className="btn sm" href={s.coach.page} target="_blank" rel="noopener">Lið og þjálfarar <I.ext /></a>}
            {s.coach?.form && <a className="btn sm" href={s.coach.form} target="_blank" rel="noopener">Recruiting-eyðublað <I.ext /></a>}
            <button className="btn sm accent" onClick={() => setMail(true)}><I.mail />Skrifa póst</button>
          </div>
        </div>

        <div className="d-body">
          <div className="d-sec">
            <span className="eyebrow">Staða</span>
            <div className="statusbar">
              {STATUSES.map((st) => <button key={st.id} className={tr.status === st.id ? 'on' : ''} style={{ '--c': st.c }} onClick={() => setStatus(st.id)}><span className="dot" style={{ '--c': st.c }} />{st.label}</button>)}
            </div>
            <div className="flex mt16" style={{ gap: 14 }}>
              <span className="muted" style={{ fontSize: 13 }}>Einkunn</span>
              <Stars value={tr.rating || 0} onChange={(n) => updateSchool(s.id, { rating: n }, n ? `einkunn ${n}/5` : 'einkunn fjarlægð')} />
            </div>
          </div>

          <div className="d-sec">
            <span className="eyebrow">Næsta skref</span>
            <div className="two" style={{ gridTemplateColumns: '1fr 150px' }}>
              <input className="input" placeholder="t.d. Fylgja eftir með nýju myndbroti" value={next.text || ''} onChange={(e) => setNext({ ...next, text: e.target.value })} onBlur={saveNext} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
              <input className="input" type="date" value={next.date || ''} onChange={(e) => setNext({ ...next, date: e.target.value })} onBlur={saveNext} />
            </div>
            {tr.next?.text && <button className="btn sm mt8" onClick={() => { setNext({ text: '', date: '' }); updateSchool(s.id, { next: null }, 'kláraði: ' + tr.next.text); }}><I.check />Klárað</button>}
          </div>

          <div className="d-sec">
            <span className="eyebrow">Um skólann</span>
            <div className="facts">
              <div className="fact wide"><div className="k">Loftslag og fjarlægð</div><div className="v">{s.climate || '–'}</div></div>
              <div className="fact"><div className="k">Viðskiptadeild</div><div className="v">{s.business || '–'}</div></div>
              <div className="fact"><div className="k">Erlendir leikmenn 2026</div><div className="v">{s.intl || '–'}{capInfo(s).lvl !== 'unknown' && <div className="mt8"><CapTag s={s} full /> <a href="#/leidarvisir/thak" style={{ fontSize: 12 }}>Um þakið 2029</a></div>}</div></div>
              {s.isl && <div className="fact wide isl-fact"><div className="k">Íslendingar</div><div className="v">{s.isl.map((p, i) => <span key={i} className="isl-p">{p.name}{p.when && <em>{p.when === 'nu' ? 'núna' : 'áður'}</em>}</span>)}</div></div>}
              {s.note && <div className="fact wide"><div className="k">Athugasemd</div><div className="v">{s.note}</div></div>}
            </div>
          </div>

          <div className="d-sec">
            <span className="eyebrow">Þjálfari</span>
            <div className="grid" style={{ gap: 10 }}>
              <div className="field"><label>Aðalþjálfari</label><input className="input" value={coachEdit.name} onChange={(e) => setCoachEdit({ ...coachEdit, name: e.target.value })} onBlur={saveCoach} placeholder="Nafn" /></div>
              <div className="two">
                <div className="field"><label>Netfang</label><input className="input" type="email" value={coachEdit.email} onChange={(e) => setCoachEdit({ ...coachEdit, email: e.target.value })} onBlur={saveCoach} placeholder="Ekki fundið ennþá" /></div>
                <div className="field"><label>Afrit (nýliðun / aðstoðarþjálfari)</label><input className="input" type="email" value={coachEdit.cc} onChange={(e) => setCoachEdit({ ...coachEdit, cc: e.target.value })} onBlur={saveCoach} placeholder="valfrjálst" /></div>
              </div>
              <div className="muted" style={{ fontSize: 12 }}>Upplýsingar af vef liðanna í des. 2026. Þjálfarar skipta oft um starf, gott að staðfesta áður en póstur fer.</div>
            </div>
          </div>

          <div className="d-sec">
            <span className="eyebrow">Samskipti</span>
            <div className="card" style={{ padding: 14, boxShadow: 'none' }}>
              <div className="two" style={{ gridTemplateColumns: '1fr 150px' }}>
                <select className="input" value={cType} onChange={(e) => setCType(e.target.value)}>{CONTACT_TYPES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
                <input className="input" type="date" value={cDate} onChange={(e) => setCDate(e.target.value)} />
              </div>
              <textarea className="textarea mt8" placeholder="Hvað var sent eða sagt? (valfrjálst)" value={cText} onChange={(e) => setCText(e.target.value)} />
              <div className="flex mt8"><span className="muted" style={{ fontSize: 12 }}>Staðan færist sjálfkrafa áfram ef við á.</span><span className="spacer" /><button className="btn sm primary" onClick={addContact}>Skrá</button></div>
            </div>
            {(tr.contacts || []).length > 0 && (
              <div className="log mt16">
                {tr.contacts.map((c) => (
                  <div key={c.id} className="log-item" style={{ '--c': CT[c.type]?.c }}>
                    <div className="log-top"><span className="log-type">{CT[c.type]?.label}</span><span className="log-when">{fmtDate(c.date, true)} · {c.by}</span><button className="log-del" onClick={() => delContact(c.id)}>eyða</button></div>
                    {c.text && <div className="log-text">{c.text}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="d-sec">
            <span className="eyebrow">Athugasemdir</span>
            <textarea className="textarea" placeholder="Hughrif, spurningar, hvað Köru finnst…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && addNote()} />
            <div className="flex mt8"><span className="muted" style={{ fontSize: 12 }}><span className="kbd">Ctrl</span> + <span className="kbd">Enter</span></span><span className="spacer" /><button className="btn sm primary" onClick={addNote} disabled={!note.trim()}>Vista athugasemd</button></div>
            <div className="grid mt12" style={{ gap: 8 }}>
              {(tr.notes || []).map((n) => (
                <div key={n.id} className="note">
                  <div className="note-meta"><Avatar name={n.by} /><span>{n.by} · {ago(n.t)}</span><span className="spacer" /><button className="log-del" style={{ opacity: 1 }} onClick={() => delNote(n.id)}>eyða</button></div>
                  <div className="note-text">{n.text}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
      {mail && <MailModal ctx={ctx} school={s} coach={coach} onClose={() => setMail(false)} />}
    </>
  );
}

/* ── Tölvupóstsniðmát ─────────────────────────────────── */
function fillTemplate(body, school, coach, profile) {
  let t = body;
  const rep = (a, b) => { if (b) t = t.split(a).join('⟦' + b + '⟧'); };
  if (school) rep('[University]', school.name);
  rep('[Coach last name]', coachLast(coach?.name));
  rep('[Last name]', profile.lastName);
  rep('NCAA ID: [number]', profile.ncaaId && 'NCAA ID: ' + profile.ncaaId);
  rep('[YouTube link]', profile.highlights);
  rep('Highlights: [link]', profile.highlights && 'Highlights: ' + profile.highlights);
  rep('Full match: [link]', profile.fullMatch && 'Full match: ' + profile.fullMatch);
  rep('#[number]', profile.jersey && '#' + profile.jersey);
  return t;
}
function TemplateText({ text }) {
  const parts = text.split(/(⟦[^⟧]*⟧|\[[^\]]+\])/g);
  return <pre>{parts.map((p, i) => p.startsWith('⟦') ? <span key={i} className="filled">{p.slice(1, -1)}</span> : p.startsWith('[') ? <mark key={i}>{p}</mark> : p)}</pre>;
}
const plain = (t) => t.replace(/[⟦⟧]/g, '');
function splitSubject(t) {
  const m = t.match(/^Subject: (.*)\n\n?([\s\S]*)$/);
  return m ? { subject: m[1], body: m[2] } : { subject: '', body: t };
}

function TemplateCard({ tpl, school, coach, profile, showToast }) {
  const filled = fillTemplate(tpl.body, school, coach, profile);
  const txt = plain(filled);
  const { subject, body } = splitSubject(txt);
  const left = (txt.match(/\[[^\]]+\]/g) || []).length;
  const copy = async (s, what) => { try { await navigator.clipboard.writeText(s); showToast(what + ' afritað'); } catch { showToast('Gat ekki afritað', true); } };
  const mailto = 'mailto:' + encodeURIComponent(coach?.email || '') + '?subject=' + encodeURIComponent(subject) + (coach?.cc ? '&cc=' + encodeURIComponent(coach.cc) : '') + '&body=' + encodeURIComponent(body);
  return (
    <div className="tpl">
      <div className="tpl-head">
        <div><div className="h3">{tpl.title}</div><div className="muted" style={{ fontSize: 12.5 }}>{tpl.when}{left ? ` · ${left} reitir eftir að fylla út` : ''}</div></div>
        <div className="flex wrap">
          <button className="btn sm" onClick={() => copy(subject, 'Efnislína')}>Afrita efnislínu</button>
          <button className="btn sm" onClick={() => copy(body, 'Texti')}>Afrita texta</button>
          <a className="btn sm primary" href={mailto}><I.mail />Opna í pósti</a>
        </div>
      </div>
      <TemplateText text={filled} />
    </div>
  );
}

function MailModal({ ctx, school, coach, onClose }) {
  const { bundle, state, showToast } = ctx;
  const [tid, setTid] = useState(() => ((ctx.track(school.id).contacts || []).some((c) => c.type === 'reply') ? 't4' : (ctx.track(school.id).contacts || []).some((c) => c.type === 'email') ? 't2' : 't1'));
  const tpl = bundle.guide.templates.find((t) => t.id === tid);
  return (
    <div className="modal" onClick={onClose} style={{ zIndex: 70 }}>
      <div className="modal-box" style={{ width: 'min(760px,100%)', maxHeight: '90vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex"><div><div className="eyebrow">Póstur til {school.name}</div><div className="h2 mt8">{coach?.name ? 'Coach ' + coachLast(coach.name) : 'Aðalþjálfari'}</div></div><span className="spacer" /><button className="icon-btn" onClick={onClose}><I.x /></button></div>
        <div className="f-chips mt16">{bundle.guide.templates.map((t) => <button key={t.id} className={'chip' + (t.id === tid ? ' on' : '')} onClick={() => setTid(t.id)}>{t.title}</button>)}</div>
        <p className="muted mt12" style={{ fontSize: 12.5 }}>Grænt er fyllt út sjálfkrafa, appelsínugult þarf að skrifa. Skrifaðu alltaf eina setningu sem á bara við þennan skóla. Eftir að pósturinn fer: skráðu hann undir „Samskipti“.</p>
        {!coach?.email && <p className="mt8" style={{ fontSize: 12.5, color: 'var(--orange-deep)' }}>Netfang þjálfara vantar. Finndu það á síðu liðsins og skráðu það í spjaldið.</p>}
        <TemplateCard tpl={tpl} school={school} coach={coach} profile={state.meta.profile || {}} showToast={showToast} />
      </div>
    </div>
  );
}

/* ── Ferli (kanban) ───────────────────────────────────── */
function Board({ ctx }) {
  const { bundle, track, updateSchool, route } = ctx;
  const [over, setOver] = useState(null);
  const [drag, setDrag] = useState(null);
  const cols = STATUSES.map((st) => ({ ...st, items: bundle.schools.filter((s) => track(s.id).status === st.id).sort((a, b) => (track(b.id).rating || 0) - (track(a.id).rating || 0) || tierRank(a) - tierRank(b)) }));
  const drop = (st) => {
    setOver(null);
    if (!drag) return;
    if (track(drag).status !== st) updateSchool(drag, { status: st }, `staða → ${STATUS[st].label}`);
    setDrag(null);
  };
  const total = cols.reduce((a, c) => a + c.items.length, 0);
  return (
    <>
      <div className="flex wrap" style={{ alignItems: 'flex-end', marginBottom: 22 }}>
        <div><div className="eyebrow">Ferlið</div><h1 className="h1 mt8" style={{ fontSize: 38 }}>{total} {plural(total, 'skóli', 'skólar')} í <em>ferli</em></h1></div>
        <span className="spacer" />
        <p className="muted" style={{ maxWidth: 340, fontSize: 13 }}>Dragðu spjald á milli dálka til að breyta stöðu. Skólar fara hingað þegar þeir fá stöðu í skólalistanum.</p>
      </div>
      <div className="board">
        {cols.map((c, ci) => (
          <div key={c.id} className={'col' + (over === c.id ? ' over' : '')}
            onDragOver={(e) => { e.preventDefault(); setOver(c.id); }} onDragLeave={() => setOver(null)} onDrop={() => drop(c.id)}>
            <div className="col-h"><span className="dot" style={{ '--c': c.c }} />{c.label}<span className="n">{c.items.length}</span></div>
            {c.items.map((s) => {
              const tr = track(s.id);
              return (
                <div key={s.id} className={'kcard' + (drag === s.id ? ' dragging' : '')} draggable
                  onDragStart={(e) => { setDrag(s.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { setDrag(null); setOver(null); }}
                  onClick={() => go(openHref(route, s.id))}>
                  <div className="kcard-top"><Tier t={s.tier} /><span className="kcard-name">{s.name}</span>{tr.fav && <span className="fav on" style={{ display: 'grid' }}><I.heart width="12" height="12" /></span>}</div>
                  {(tr.rating || 0) > 0 && <div className="mt8"><Stars sm value={tr.rating} /></div>}
                  {tr.next?.text && <div className="kcard-next">{tr.next.date && <span className={'date-pill ' + dueClass(tr.next.date)}>{dueLabel(tr.next.date)}</span>}<span>{tr.next.text}</span></div>}
                  {!tr.next?.text && tr.lastContact && <div className="kcard-next muted">Síðast: {fmtDate(tr.lastContact)}</div>}
                  <div className="kmove">
                    {ci > 0 && <button title={'Færa í ' + STATUSES[ci - 1].label} onClick={(e) => { e.stopPropagation(); updateSchool(s.id, { status: STATUSES[ci - 1].id }, `staða → ${STATUSES[ci - 1].label}`); }}>‹ {STATUSES[ci - 1].label}</button>}
                    <span className="spacer" />
                    {ci < STATUSES.length - 1 && <button title={'Færa í ' + STATUSES[ci + 1].label} onClick={(e) => { e.stopPropagation(); updateSchool(s.id, { status: STATUSES[ci + 1].id }, `staða → ${STATUSES[ci + 1].label}`); }}>{STATUSES[ci + 1].label} ›</button>}
                  </div>
                </div>
              );
            })}
            {c.items.length === 0 && <div className="muted" style={{ fontSize: 12, padding: '8px 4px' }}>Tómt</div>}
          </div>
        ))}
      </div>
    </>
  );
}

/* ── Verkefni ─────────────────────────────────────────── */
function SchoolPicker({ ctx, value, onChange, placeholder = 'Tengja við skóla (valfrjálst)' }) {
  const { bundle, schoolsById } = ctx;
  const [text, setText] = useState(value ? schoolsById[value]?.name || '' : '');
  useEffect(() => { setText(value ? schoolsById[value]?.name || '' : ''); }, [value]);
  const listId = useMemo(() => 'sl-' + uid(), []);
  return (
    <>
      <input className="input" list={listId} placeholder={placeholder} value={text}
        onChange={(e) => { setText(e.target.value); const m = bundle.schools.find((s) => s.name === e.target.value); onChange(m ? m.id : ''); }} />
      <datalist id={listId}>{bundle.schools.map((s) => <option key={s.id} value={s.name}>{s.tier} · {s.state}</option>)}</datalist>
    </>
  );
}

function QuickTodo({ ctx }) {
  const [text, setText] = useState('');
  const add = () => { if (!text.trim()) return; ctx.save('todo', uid(), { text: text.trim(), created: Date.now(), by: ctx.me, done: false }, 'nýtt verkefni: ' + text.trim()); setText(''); };
  return (
    <div className="flex"><input className="input" placeholder="Nýtt verkefni… (Enter)" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="btn" onClick={add} disabled={!text.trim()}>Bæta við</button></div>
  );
}

function TodoRow({ id, v, ctx }) {
  const { save, me, schoolsById, route } = ctx;
  const s = v.school && schoolsById[v.school];
  const toggleDone = () => save('todo', id, { ...v, done: !v.done, doneBy: me, doneAt: Date.now() }, (v.done ? 'opnaði aftur: ' : 'kláraði: ') + v.text);
  return (
    <div className={'todo' + (v.done ? ' done' : '')}>
      <button className={'check' + (v.done ? ' on' : '')} onClick={toggleDone}>{v.done && <I.check />}</button>
      <div className="row-main">
        <div className="todo-text">{v.text}</div>
        <div className="todo-meta">
          {v.due && !v.done && <span className={'date-pill ' + dueClass(v.due)}>{dueLabel(v.due)}</span>}
          {s && <a href={openHref(route, s.id)} className="flex" style={{ gap: 5, textDecoration: 'none' }}><Tier t={s.tier} />{s.name}</a>}
          {v.assignee && <span>→ {v.assignee}</span>}
          {v.done ? <span>{v.doneBy} kláraði {ago(v.doneAt)}</span> : <span>{v.by}</span>}
        </div>
      </div>
      <button className="log-del" style={{ opacity: .7 }} onClick={() => confirm('Eyða verkefni?') && save('todo', id, null)}>eyða</button>
    </div>
  );
}

function Todos({ ctx }) {
  const { state, save, me } = ctx;
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const [school, setSchool] = useState('');
  const [assignee, setAssignee] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [who, setWho] = useState('');
  const all = Object.entries(state.todos).filter(([, v]) => !who || v.assignee === who);
  const open = all.filter(([, v]) => !v.done).sort((a, b) => (a[1].due || '9999').localeCompare(b[1].due || '9999') || a[1].created - b[1].created);
  const done = all.filter(([, v]) => v.done).sort((a, b) => (b[1].doneAt || 0) - (a[1].doneAt || 0));
  const add = () => {
    if (!text.trim()) return;
    save('todo', uid(), { text: text.trim(), due: due || null, school: school || null, assignee: assignee || null, created: Date.now(), by: me, done: false }, 'nýtt verkefni: ' + text.trim());
    setText(''); setDue(''); setSchool('');
  };
  return (
    <div style={{ maxWidth: 860 }}>
      <div className="eyebrow">Verkefni</div>
      <h1 className="h1 mt8" style={{ fontSize: 38 }}>{open.length ? `${open.length} ${plural(open.length, 'opið verkefni', 'opin verkefni')}` : 'Allt klárt'}</h1>
      <div className="card mt24" style={{ padding: 16 }}>
        <div className="todo-add">
          <input className="input" placeholder="Hvað þarf að gera?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} title="Skiladagur" />
          <SchoolPicker ctx={ctx} value={school} onChange={setSchool} />
          <div className="flex">
            <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)} style={{ width: 110 }}><option value="">Hver?</option>{PEOPLE.map((p) => <option key={p}>{p}</option>)}</select>
            <button className="btn primary" onClick={add} disabled={!text.trim()}>Bæta við</button>
          </div>
        </div>
      </div>
      <div className="flex mt24 wrap">
        {['', ...PEOPLE].map((p) => <button key={p || 'all'} className={'chip' + (who === p ? ' on' : '')} onClick={() => setWho(p)}>{p || 'Allir'}</button>)}
      </div>
      <section className="card mt12"><div className="card-b">
        {open.length === 0 && <div className="empty">Engin opin verkefni.</div>}
        {open.map(([id, v]) => <TodoRow key={id} id={id} v={v} ctx={ctx} />)}
      </div></section>
      {done.length > 0 && (
        <div className="mt16">
          <button className="btn sm ghost" onClick={() => setShowDone(!showDone)}>{showDone ? 'Fela' : 'Sýna'} kláruð ({done.length})</button>
          {showDone && <section className="card mt8"><div className="card-b">{done.map(([id, v]) => <TodoRow key={id} id={id} v={v} ctx={ctx} />)}</div></section>}
        </div>
      )}
    </div>
  );
}

/* Þak á erlenda leikmenn (Protect College Sports Act, gildir 1. júlí 2029) */
const CAP = 0.2;
const CAP_LVL = {
  over: { label: 'Yfir 20%', short: 'Yfir þaki', c: '#C2410C' },
  near: { label: '15–20%', short: 'Nálægt þaki', c: '#B7791F' },
  under: { label: 'Undir 15%', short: 'Undir þaki', c: '#15803D' },
  unknown: { label: 'Óþekkt', short: 'Óþekkt', c: '#9CA3AF' },
};
function capInfo(s) {
  const m = /^~?(\d+)(?:–(\d+))? af ~?(\d+)/.exec(s.intl || '');
  if (!m) return { lvl: 'unknown' };
  const n = +(m[2] || m[1]), total = +m[3];
  const pct = total ? n / total : 0;
  return { n, total, pct, max: Math.floor(total * CAP), lvl: pct > CAP ? 'over' : pct >= 0.15 ? 'near' : 'under', approx: /^~|–|~\d/.test(s.intl) };
}
const pctTxt = (ci) => ci.lvl === 'unknown' ? '–' : Math.round(ci.pct * 100) + '%';
function CapTag({ s, full }) {
  const ci = capInfo(s);
  if (ci.lvl === 'unknown') return <span className="mono" style={{ fontSize: 12, color: 'var(--faint)' }}>–</span>;
  return <span className={'cap cap-' + ci.lvl} title={`${ci.n} af ${ci.total} erlendir (${pctTxt(ci)}). Þakið 2029 leyfir ${ci.max} í ${ci.total} manna hópi.`}>{ci.n}<span className="cap-sep">/</span>{ci.total}<b>{pctTxt(ci)}</b>{full ? <em>{CAP_LVL[ci.lvl].short}</em> : null}</span>;
}
/* ── Kort ─────────────────────────────────────────────── */
const TIER_COLOR = { A: '#111827', B: '#E8590C', C: '#5B7083', D2: '#9AA5B1', NAIA: '#B8B0A2' };
const xmlEsc = (v) => String(v ?? '').replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));

function exportKml(schools, track) {
  const folders = ['A', 'B', 'C', 'D2', 'NAIA'].map((t) => {
    const pm = schools.filter((s) => s.tier === t && s.lat != null).map((s) => {
      const tr = track(s.id);
      const lines = [TIER_INFO[s.tier] + (s.rank ? ' · ' + (s.tier === 'D2' ? 'D2-sæti ' : 'RPI ') + s.rank : ''), s.state + ' · ' + s.conf,
        tr.status ? 'Staða: ' + STATUS[tr.status].label : '', s.isl ? 'Íslendingar: ' + islText(s) : '', s.url || ''].filter(Boolean);
      return `<Placemark><name>${xmlEsc(s.name)}</name><description>${xmlEsc(lines.join('\n'))}</description><Point><coordinates>${s.lng},${s.lat},0</coordinates></Point></Placemark>`;
    }).join('');
    return pm ? `<Folder><name>${xmlEsc(t + ' · ' + TIER_INFO[t])}</name>${pm}</Folder>` : '';
  }).join('');
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Kara 2028 · skólar</name>${folders}</Document></kml>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }));
  a.download = `kara-skolar-kort-${todayISO()}.kml`;
  a.click();
}

function MapView({ ctx }) {
  const { bundle, track, route } = ctx;
  const el = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [mode, setMode] = useState('tier');
  const [tiers, setTiers] = useState([]);
  const [islOnly, setIslOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [help, setHelp] = useState(false);

  const shown = useMemo(() => bundle.schools.filter((s) => {
    if (s.lat == null) return false;
    const tr = track(s.id);
    if (tiers.length && !tiers.includes(s.tier)) return false;
    if (islOnly && !s.isl) return false;
    if (favOnly && !tr.fav) return false;
    return true;
  }), [bundle, tiers, islOnly, favOnly, ctx.state.schools]);

  useEffect(() => {
    if (!window.L || mapRef.current) return;
    const m = L.map(el.current, { zoomControl: true, scrollWheelZoom: true, worldCopyJump: false }).setView([38.6, -95.5], window.innerWidth < 760 ? 3 : 4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    mapRef.current = m;
    layerRef.current = L.layerGroup().addTo(m);
    return () => { m.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    const sorted = [...shown].sort((a, b) => tierRank(b) - tierRank(a));
    for (const s of sorted) {
      const tr = track(s.id);
      const col = mode === 'tier' ? TIER_COLOR[s.tier] : (tr.status ? STATUS[tr.status].c : '#C9C3B8');
      const mk = L.circleMarker([s.lat, s.lng], {
        radius: tr.fav ? 9 : 6.5, color: s.isl ? '#02529C' : '#fff', weight: s.isl ? 3 : 1.5,
        fillColor: col, fillOpacity: .92,
      });
      const sub = [s.tier + (s.rank ? ' · ' + s.rank : ''), s.state, tr.status ? STATUS[tr.status].label : null].filter(Boolean).join(' · ');
      mk.bindTooltip(`<b>${xmlEsc(s.name)}</b>${tr.fav ? ' ♥' : ''}<br><span>${xmlEsc(sub)}</span>${s.isl ? `<br><span class="tt-isl">IS · ${xmlEsc(islText(s))}</span>` : ''}`, { direction: 'top', offset: [0, -6], className: 'map-tt' });
      mk.on('click', () => go(openHref(route, s.id)));
      mk.addTo(layer);
    }
  }, [shown, mode, ctx.state.schools]);

  const toggle = (v) => setTiers(tiers.includes(v) ? tiers.filter((x) => x !== v) : [...tiers, v]);
  const missing = bundle.schools.filter((s) => s.lat == null).length;

  return (
    <div className="mapview">
      <div className="map-bar">
        <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
          <div className="seg">
            <button className={mode === 'tier' ? 'on' : ''} onClick={() => setMode('tier')}>Litur: flokkur</button>
            <button className={mode === 'status' ? 'on' : ''} onClick={() => setMode('status')}>Litur: staða</button>
          </div>
          {['A', 'B', 'C', 'D2', 'NAIA'].map((t) => <button key={t} className={'chip' + (tiers.includes(t) ? ' on' : '')} onClick={() => toggle(t)} title={TIER_INFO[t]}>{t}</button>)}
          <label className="toggle"><input type="checkbox" checked={islOnly} onChange={(e) => setIslOnly(e.target.checked)} />Íslendingar</label>
          <label className="toggle"><input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} />Stuttlisti</label>
        </div>
        <div className="flex">
          <span className="muted" style={{ fontSize: 13 }}>{shown.length} {plural(shown.length, 'skóli', 'skólar')}</span>
          <button className="btn sm" onClick={() => exportKml(shown, track)} title="Sækja fyrir Google My Maps"><I.dl />Google My Maps</button>
          <button className="icon-btn" onClick={() => setHelp(!help)} title="Hvernig set ég þetta í Google Maps?">?</button>
        </div>
      </div>
      {help && <div className="map-help">
        <b>Í Google Maps:</b> Smelltu á „Google My Maps“ hér til að sækja skrá. Farðu svo á <a href="https://www.google.com/maps/d/" target="_blank" rel="noopener">google.com/maps/d</a>, veldu <b>Create a new map → Import</b> og dragðu skrána inn. Þá sérðu skólana í Google Maps appinu undir <i>Saved → Maps</i>. Skráin tekur með þær síur sem eru virkar núna.
      </div>}
      <div className="map-wrap">
        <div ref={el} className="map" />
        <div className="map-legend">
          {mode === 'tier'
            ? ['A', 'B', 'C', 'D2', 'NAIA'].map((t) => <span key={t}><i style={{ background: TIER_COLOR[t] }} />{t}</span>)
            : <>{STATUSES.map((st) => <span key={st.id}><i style={{ background: st.c }} />{st.label}</span>)}<span><i style={{ background: '#C9C3B8' }} />Óflokkað</span></>}
          <span><i className="ring" />Íslendingur</span>
          <span><i className="big" />Stuttlisti</span>
        </div>
        {!window.L && <div className="map-err">Kortið náði ekki að hlaðast. Prófaðu að endurhlaða síðuna.</div>}
      </div>
      {missing > 0 && <div className="muted mt8" style={{ fontSize: 12 }}>{missing} {plural(missing, 'skóli vantar', 'skóla vantar')} hnit og {plural(missing, 'sést', 'sjást')} ekki á kortinu.</div>}
    </div>
  );
}

/* ── Leiðarvísir ──────────────────────────────────────── */
function GuideItem({ it, ctx }) {
  const { state, save, me } = ctx;
  const c = state.checks[it.id];
  return (
    <div className={'gitem' + (c ? ' done' : '')}>
      <button className={'check' + (c ? ' on' : '')} onClick={() => save('check', it.id, c ? null : { by: me, at: Date.now() }, (c ? 'tók hak af: ' : 'hakaði við: ') + it.text.slice(0, 70))}>{c && <I.check />}</button>
      <div className="t">
        {it.text}{it.link && <> <a href={it.link} target="_blank" rel="noopener" style={{ color: 'var(--orange-deep)' }}><I.ext /></a></>}
        {c && <span className="who">{c.by} · {ago(c.at)}</span>}
      </div>
    </div>
  );
}

const GUIDE_SECTIONS = [
  ['timalina', 'Tímalína'], ['postar', 'Tölvupóstar'], ['myndband', 'Myndband'], ['reglur', 'Reglur NCAA'], ['thak', '20% þakið'], ['styrkir', 'Styrkir'], ['simtal', 'Fyrir símtalið'], ['stillingar', 'Útfylling'], ['heimildir', 'Heimildir'],
];

function Guide({ ctx }) {
  const { bundle, state, route } = ctx;
  const g = bundle.guide;
  const sec = route.sub || 'timalina';
  const pIdx = currentPhase(g.phases);
  return (
    <div className="guide">
      <nav className="g-nav">{GUIDE_SECTIONS.map(([id, label]) => <button key={id} className={sec === id ? 'on' : ''} onClick={() => go('#/leidarvisir/' + id)}>{label}</button>)}</nav>
      <div>
        {sec === 'timalina' && (
          <>
            <div className="eyebrow">Leiðarvísir</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>Frá Verzló í <em>háskólafótbolta</em></h1>
            <div className="prose"><p>{g.intro}</p></div>
            <div className="card mt24" style={{ padding: '6px 22px' }}>
              {g.phases.map((p, i) => {
                const n = p.items.filter((it) => state.checks[it.id]).length;
                return (
                  <div key={p.id} className={'phase' + (i === pIdx ? ' now' : '')}>
                    <div className="phase-when">{p.title}{i === pIdx ? <><br />← núna</> : null}</div>
                    <div>
                      <div className="phase-title">{p.subtitle}</div>
                      <div className="phase-bar"><i style={{ width: (n / p.items.length) * 100 + '%' }} /></div>
                      {p.items.map((it) => <GuideItem key={it.id} it={it} ctx={ctx} />)}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="prose mt24"><div className="h2">Af hverju núna?</div><ul>{g.whyNow.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
          </>
        )}
        {sec === 'postar' && <EmailsSection ctx={ctx} />}
        {sec === 'myndband' && (
          <div className="prose">
            <div className="eyebrow">Myndband</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>Highlight sem þjálfarar <em>horfa á</em></h1>
            <p>{g.video.intro}</p>
            <div className="h2 mt24">Uppbygging</div>
            <div className="steps">{g.video.structure.map(([b, t], i) => <div key={i} className="step"><div><b>{b}</b><span>{t}</span></div></div>)}</div>
            <div className="h2 mt24">Reglur sem skipta máli</div>
            <ul>{g.video.rules.map(([b, t], i) => <li key={i}><b style={{ color: 'var(--ink)' }}>{b}</b> {t}</li>)}</ul>
            <div className="h2 mt24">Hvar og hvernig</div>
            <ul>{g.video.where.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </div>
        )}
        {sec === 'reglur' && (
          <>
            <div className="eyebrow">Reglur NCAA</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>Hvað má, og <em>hvenær</em></h1>
            <div className="card mt24" style={{ overflowX: 'auto' }}>
              <table className="rtable" style={{ marginTop: 0 }}>
                <thead><tr><th>Regla</th><th>D1 kvennafótbolti</th><th>D2</th><th>Fyrir Köru</th></tr></thead>
                <tbody>{g.rules.map((r, i) => <tr key={i}><td>{r.rule}</td><td>{r.d1}</td><td>{r.d2}</td><td>{r.kara}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="prose mt24"><div className="h2">Flokkarnir</div><ul>{Object.entries(g.tiers).map(([k, v]) => <li key={k}><b style={{ color: 'var(--ink)' }}>{k}:</b> {v}</li>)}</ul></div>
          </>
        )}
        {sec === 'thak' && (
          <div className="prose">
            <div className="eyebrow">Ný lög · des. 2026</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>20% þak á <em>erlenda leikmenn</em></h1>
            <div className="callout warn mt16"><b>Staðan 21. des. 2026:</b> Þingið hefur samþykkt lögin (Protect College Sports Act; öldungadeildin 71–27 þann 20. des.) en forsetinn á eftir að undirrita. Búist er við að hann geri það.</div>
            <div className="h2 mt24">Hvað segja lögin?</div>
            <ul>
              <li><b style={{ color: 'var(--ink)' }}>Hámark 20% erlendra leikmanna</b> í hverju háskólaliði. Í 28 manna hópi eru það 5 leikmenn.</li>
              <li><b style={{ color: 'var(--ink)' }}>Gildir frá 1. júlí 2029.</b></li>
              <li><b style={{ color: 'var(--ink)' }}>Allir sem eru hvorki bandarískir ríkisborgarar né með græna kortið teljast erlendir.</b> Kara telst með, og Kanadamenn líka.</li>
              <li>Lögin banna engum að skrá sig í skóla og breyta ekki F-1 námsmannaáritun. Þau takmarka bara hversu marga erlenda leikmenn lið má hafa.</li>
              <li>Ekkert hefur fundist um að leikmenn sem eru þegar í liðum verði undanþegnir.</li>
              <li>Ekki kemur fram hvort lögin ná bara til NCAA eða líka til NAIA.</li>
            </ul>
            <div className="h2 mt24">Hvað þýðir þetta fyrir Köru?</div>
            <ul>
              <li>Kara byrjar haustið 2028, svo þakið tekur gildi á <b style={{ color: 'var(--ink)' }}>öðru ári hennar</b>.</li>
              <li>Lið sem eru langt yfir 20% í dag (t.d. FIU, Memphis, South Alabama, Georgia St., Quinnipiac, Niagara) þurfa að fækka erlendum leikmönnum fyrir 2029. Þar er meiri hætta á að erlendur leikmaður missi sæti eða styrk.</li>
              <li>Lið undir 15% eiga meira svigrúm. Lið með 0 erlenda eru hins vegar oft þjálfarar sem sækja lítið út fyrir landið.</li>
              <li>Í skólalistanum sýnir dálkurinn <b style={{ color: 'var(--ink)' }}>Erlendir</b> hlutfallið í hverju liði 2026 í lit, og hægt er að sía eftir því.</li>
            </ul>
            <div className="h2 mt24">Hvað á að spyrja þjálfarann?</div>
            <ul>
              <li>Hvernig ætlið þið að bregðast við 20% þakinu sem tekur gildi 2029?</li>
              <li>Hversu marga erlenda leikmenn verðið þið með haustið 2029, og hvar væri ég í þeirri röð?</li>
              <li>Ef liðið þarf að fækka erlendum leikmönnum, heldur styrkurinn minn þá samt?</li>
            </ul>
            <div className="h2 mt24">Heimildir</div>
            <ul>
              <li><a href="https://immigration-analytics.com/2026/12/20/international-athlete-cap-clears-congress/" target="_blank" rel="noopener">Immigration Analytics: International athlete cap clears Congress (20. des. 2026)</a></li>
              <li><a href="https://blog.streamlineathletes.com/international-athlete-roster-cap/" target="_blank" rel="noopener">Streamline Athletes: International athlete roster cap</a></li>
            </ul>
          </div>
        )}        {sec === 'styrkir' && (
          <div className="prose">
            <div className="eyebrow">Styrkir</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>Hvernig styrkirnir <em>virka</em></h1>
            <ul className="mt16">{g.scholarships.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </div>
        )}
        {sec === 'simtal' && (
          <div className="prose">
            <div className="eyebrow">Símtal eða myndfundur</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>Spurningar til <em>þjálfarans</em></h1>
            <p>Hafðu þessar tilbúnar. Skráðu svörin sem athugasemd í spjaldi skólans strax eftir símtalið.</p>
            <ul className="mt16">{g.callQuestions.map((t, i) => <li key={i}>{t}</li>)}</ul>
            <div className="h2 mt24">Þumalputtareglur</div>
            <p>{g.rulesOfThumb}</p>
          </div>
        )}
        {sec === 'stillingar' && <ProfileSection ctx={ctx} />}
        {sec === 'heimildir' && (
          <div className="prose">
            <div className="eyebrow">Heimildir</div>
            <h1 className="h1 mt8" style={{ fontSize: 38 }}>Til að <em>staðfesta</em></h1>
            <ul className="mt16">{g.sources.map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener">{s.title}</a></li>)}</ul>
            <p>Skólalistinn byggir á RPI-lista NCAA 2026 og vefjum liðanna (des. 2026). Gögn: {bundle.version}.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function EmailsSection({ ctx }) {
  const { bundle, state, schoolsById, track, showToast, route } = ctx;
  const [sid, setSid] = useState(route.query.get('skoli') || '');
  const school = sid && schoolsById[sid];
  const coach = school ? { ...(school.coach || {}), ...(track(school.id).coach || {}) } : null;
  return (
    <>
      <div className="eyebrow">Tölvupóstar á ensku</div>
      <h1 className="h1 mt8" style={{ fontSize: 38 }}>Fjögur sniðmát, <em>eitt ferli</em></h1>
      <div className="prose"><p>{bundle.guide.emailTips}</p></div>
      <div className="card mt24" style={{ padding: 16 }}>
        <div className="field"><label>Fylla út fyrir skóla</label><SchoolPicker ctx={ctx} value={sid} onChange={setSid} placeholder="Veldu skóla til að fylla inn nafn skóla og þjálfara" /></div>
        {school && <div className="muted mt8" style={{ fontSize: 12.5 }}>{coach?.name ? `Þjálfari: ${coach.name}` : 'Þjálfari óþekktur'}{coach?.email ? ` · ${coach.email}` : ' · netfang vantar'}</div>}
      </div>
      {bundle.guide.templates.map((t) => <TemplateCard key={t.id} tpl={t} school={school} coach={coach} profile={state.meta.profile || {}} showToast={showToast} />)}
    </>
  );
}

function ProfileSection({ ctx }) {
  const { state, save } = ctx;
  const p0 = state.meta.profile || {};
  const [p, setP] = useState(p0);
  const fields = [['lastName', 'Eftirnafn Köru', 'fyllir inn [Last name]'], ['ncaaId', 'NCAA ID', 'fyllir inn NCAA ID'], ['highlights', 'Hlekkur á highlight-myndband', 'YouTube (unlisted)'], ['fullMatch', 'Hlekkur á heilan leik', ''], ['jersey', 'Treyjunúmer', '']];
  const dirty = JSON.stringify(p) !== JSON.stringify(p0);
  return (
    <div style={{ maxWidth: 560 }}>
      <div className="eyebrow">Sjálfvirk útfylling</div>
      <h1 className="h1 mt8" style={{ fontSize: 38 }}>Fylla út <em>einu sinni</em></h1>
      <div className="prose"><p>Það sem er skráð hér fyllist sjálfkrafa inn í tölvupóstsniðmátin. Hvorki netfang né símanúmer er geymt hér; það fer beint inn í póstinn.</p></div>
      <div className="card mt24" style={{ padding: 20 }}>
        <div className="grid" style={{ gap: 12 }}>
          {fields.map(([k, label, hint]) => <div key={k} className="field"><label>{label}{hint && <span className="muted" style={{ fontWeight: 400 }}> · {hint}</span>}</label><input className="input" value={p[k] || ''} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></div>)}
        </div>
        <button className="btn primary mt16" disabled={!dirty} onClick={() => save('meta', 'profile', p, 'uppfærði útfyllingu í sniðmátum')}>Vista</button>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
