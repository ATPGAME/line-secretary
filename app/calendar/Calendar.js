'use client';
import { useEffect, useMemo, useState } from 'react';

// ── ปฏิทินแบบดูง่าย: แถบเลือกเดือน · ตารางเดือน (จอใหญ่) / รายการ (มือถือ) · วันนี้ + เร็ว ๆ นี้ · เพิ่มนัด
const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const MSHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const DOWFULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const KINDS = ['งาน', 'ส่วนตัว', 'วันหยุด'];
const KCLS = { งาน: 'work', ส่วนตัว: 'life', วันหยุด: 'hol' };

const pad = (n) => String(n).padStart(2, '0');
const be = (y) => y + 543;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const dow = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const nice = (d) => `${DOWFULL[dow(d)]} ${Number(d.slice(8))} ${MSHORT[Number(d.slice(5, 7)) - 1]}`;
const when = (today, d) => {
  const n = diffDays(today, d);
  return n === 0 ? 'วันนี้' : n === 1 ? 'พรุ่งนี้' : n < 0 ? `${-n} วันก่อน` : `อีก ${n} วัน`;
};
// ช่องวันในตารางเดือน เริ่มอาทิตย์ — เติมวันเดือนข้างเคียงให้ครบสัปดาห์
function monthCells(y, m) {
  const first = `${y}-${pad(m)}-01`;
  const start = addDays(first, -dow(first));
  const weeks = Math.ceil((dow(first) + daysIn(y, m)) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

export default function Calendar({ initial, startMonth, today, apiKey, botName }) {
  const [events, setEvents] = useState(initial);
  const [ym, setYm] = useState(startMonth);
  const [loadedYear, setLoadedYear] = useState(Number(startMonth.slice(0, 4)));
  const [pick, setPick] = useState(startMonth === today.slice(0, 7) ? today : null);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState({ title: '', date: today, time: '', kind: 'งาน' });
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));

  const api = async (method, body, query = '') => {
    setErr('');
    const res = await fetch(`/api/events${query}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-key': apiKey },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
    return json;
  };
  const reload = async (year = y) => setEvents((await api('GET', null, `?year=${year}`)).events);

  useEffect(() => {
    if (y !== loadedYear) {
      setLoadedYear(y);
      reload(y).catch((e) => setErr(e.message));
    }
  }, [y]); // eslint-disable-line react-hooks/exhaustive-deps

  const byDate = useMemo(() => {
    const map = {};
    for (const e of events) (map[e.date] ||= []).push(e);
    return map;
  }, [events]);

  const go = (delta) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setYm(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
    setPick(null);
  };
  const openDay = (d) => {
    setPick(d);
    setDraft((x) => ({ ...x, date: d }));
  };
  const add = async (e) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    try {
      await api('POST', draft);
      setDraft({ ...draft, title: '', time: '' });
      setAdding(false);
      setYm(draft.date.slice(0, 7));
      setPick(draft.date);
      await reload(Number(draft.date.slice(0, 4)));
    } catch (e2) {
      setErr(e2.message);
    }
  };
  const remove = async (ev) => {
    if (!confirm(`ลบนัด "${ev.title}"?`)) return;
    setEvents((xs) => xs.filter((x) => x.id !== ev.id));
    try {
      await api('DELETE', null, `?id=${ev.id}`);
    } catch (e) {
      setErr(e.message);
      reload();
    }
  };
  const save = async (ev, change) => {
    setEvents((xs) => xs.map((x) => (x.id === ev.id ? { ...x, ...change } : x)));
    try {
      await api('PATCH', { id: ev.id, ...change });
    } catch (e) {
      setErr(e.message);
      reload();
    }
  };

  const todays = byDate[today] || [];
  const soon = events.filter((e) => e.date > today && diffDays(today, e.date) <= 14);
  const monthList = events.filter((e) => e.date.startsWith(ym));
  const monthDays = [...new Set(monthList.map((e) => e.date))];
  const link = (p) => `${p}${apiKey ? `?key=${apiKey}` : ''}`;

  return (
    <main className="cal">
      <style>{CSS}</style>

      {/* ── หัว */}
      <header className="top">
        <div>
          <p className="eyebrow">{botName}</p>
          <h1>ตารางของฉัน</h1>
        </div>
        <nav className="links">
          <a href={link('/board')}>บอร์ดงาน</a>
          <a href={link('/dashboard')}>กลุ่ม</a>
          <button className="primary" onClick={() => setAdding(!adding)}>{adding ? 'ปิด' : '+ เพิ่มนัด'}</button>
        </nav>
      </header>

      {adding && (
        <form className="card addform" onSubmit={add}>
          <input autoFocus className="grow" placeholder="นัดอะไร เช่น ประชุมทีม Ads" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} aria-label="ชื่อนัด" />
          <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} aria-label="วันที่" />
          <input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} aria-label="เวลา (ว่าง = ทั้งวัน)" />
          <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })} aria-label="ประเภท">
            {KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
          <button className="primary" type="submit">บันทึก</button>
        </form>
      )}
      {err && <p className="err">{err}</p>}

      <div className="layout">
        {/* ── ซ้าย: เดือน */}
        <section className="card month">
          <div className="month-head">
            <button className="icon" onClick={() => go(-1)} aria-label="เดือนก่อน">‹</button>
            <h2>{MONTHS[m - 1]} {be(y)}</h2>
            <button className="icon" onClick={() => go(1)} aria-label="เดือนถัดไป">›</button>
            <button className="ghost" onClick={() => { setYm(today.slice(0, 7)); openDay(today); }}>วันนี้</button>
          </div>

          <div className="chips" role="tablist" aria-label="เลือกเดือน">
            {MSHORT.map((name, i) => {
              const mm = `${y}-${pad(i + 1)}`;
              const n = events.filter((e) => e.date.startsWith(mm) && e.kind !== 'วันหยุด').length;
              return (
                <button key={mm} role="tab" aria-selected={mm === ym} className={mm === ym ? 'on' : ''} onClick={() => { setYm(mm); setPick(null); }}>
                  {name}{n ? <b>{n}</b> : null}
                </button>
              );
            })}
          </div>

          {/* จอใหญ่: ตาราง */}
          <div className="grid">
            {DOW.map((d, i) => <div key={d} className={`dow ${i === 0 || i === 6 ? 'we' : ''}`}>{d}</div>)}
            {monthCells(y, m).map((d) => {
              const list = byDate[d] || [];
              const out = !d.startsWith(ym);
              const hol = list.some((e) => e.kind === 'วันหยุด');
              return (
                <button
                  key={d}
                  disabled={out}
                  className={`cell ${out ? 'out' : ''} ${d === today ? 'today' : ''} ${pick === d ? 'picked' : ''} ${hol ? 'holiday' : ''}`}
                  onClick={() => openDay(d)}
                  aria-label={`${nice(d)} ${list.length ? `${list.length} รายการ` : 'ว่าง'}`}
                >
                  <span className="num">{Number(d.slice(8))}</span>
                  {!out && list.slice(0, 2).map((e) => (
                    <span key={e.id} className={`ev ${KCLS[e.kind]}`}>{e.time ? `${e.time} ` : ''}{e.title}</span>
                  ))}
                  {!out && list.length > 2 && <span className="more">+{list.length - 2} รายการ</span>}
                </button>
              );
            })}
          </div>

          {/* มือถือ: รายการทั้งเดือน */}
          <ol className="mlist">
            {monthDays.length ? monthDays.map((d) => (
              <li key={d} className={d === today ? 'today' : ''}>
                <button className="mday" onClick={() => openDay(d)}>
                  <b>{Number(d.slice(8))}</b>
                  <small>{DOW[dow(d)]}</small>
                </button>
                <div>
                  {byDate[d].map((e) => (
                    <p key={e.id} className={`row ${KCLS[e.kind]}`}><span className="t">{e.time || 'ทั้งวัน'}</span>{e.title}</p>
                  ))}
                </div>
              </li>
            )) : <p className="muted pad">เดือนนี้ยังว่าง</p>}
          </ol>

          <div className="legend">
            <span><i className="work" />งาน</span>
            <span><i className="life" />ส่วนตัว</span>
            <span><i className="hol" />วันหยุด</span>
          </div>
        </section>

        {/* ── ขวา */}
        <aside className="side">
          {pick && pick !== today && (
            <section className="card">
              <h3>{nice(pick)} <small>{when(today, pick)}</small></h3>
              <DayList list={byDate[pick] || []} save={save} remove={remove} />
              <button className="ghost full" onClick={() => setAdding(true)}>+ เพิ่มนัดวันนี้</button>
            </section>
          )}

          <section className="card hero">
            <h3>วันนี้ <small>{nice(today)}</small></h3>
            <DayList list={todays} save={save} remove={remove} empty="วันนี้ว่าง 🎉" />
          </section>

          <section className="card">
            <h3>เร็ว ๆ นี้ <small>14 วัน</small></h3>
            {soon.length ? (
              <ul className="soon">
                {soon.map((e) => (
                  <li key={e.id}>
                    <button onClick={() => { setYm(e.date.slice(0, 7)); openDay(e.date); }}>
                      <span className={`dot ${KCLS[e.kind]}`} />
                      <span className="what">{e.title}<small>{nice(e.date)} · {e.time || 'ทั้งวัน'}</small></span>
                      <span className="when">{when(today, e.date)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">ไม่มีนัดใน 2 สัปดาห์นี้</p>}
          </section>

          <IphoneSync apiKey={apiKey} />

          <p className="hint">สั่งผ่าน LINE ได้ เช่น “นัดหมอฟัน 15 ธ.ค. 6 โมงเย็น” · LINE เตือนเช้า / 2 ทุ่มคืนก่อน / ก่อนนัด ~1 ชม.</p>
        </aside>
      </div>
    </main>
  );
}

// สมัครรับปฏิทินนี้ใน iPhone/Mac — webcal:// เปิดหน้าสมัครรับของ iOS ให้ทันที (อ่านอย่างเดียว อัปเดตเองราวชั่วโมงละครั้ง)
function IphoneSync({ apiKey }) {
  const [host, setHost] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => setHost(window.location.host), []);
  if (!host) return null;
  const path = `${host}/api/ics${apiKey ? `?key=${apiKey}` : ''}`;
  const local = /^(localhost|127\.)/.test(host);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`https://${path}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <section className="card">
      <h3>เชื่อมปฏิทิน iPhone <small>📱</small></h3>
      {local ? (
        <p className="muted">ต้องเปิดจากเว็บจริง (ไม่ใช่ localhost) iPhone ถึงจะดึงปฏิทินได้</p>
      ) : (
        <>
          <a className="primary block" href={`webcal://${path}`}>เพิ่มลงปฏิทิน iPhone</a>
          <button className="ghost full" onClick={copy}>{copied ? 'คัดลอกแล้ว ✓' : 'คัดลอกลิงก์'}</button>
          <p className="muted small">
            กดปุ่มบนจาก iPhone → “สมัครรับ” · หรือ ตั้งค่า → ปฏิทิน → บัญชี → เพิ่มบัญชี → อื่นๆ → เพิ่มปฏิทินที่สมัครรับ แล้ววางลิงก์
            · แก้นัดที่หน้านี้หรือผ่าน LINE แล้ว iPhone อัปเดตตาม (อ่านอย่างเดียว)
          </p>
        </>
      )}
    </section>
  );
}

// รายการนัดของวันหนึ่ง — กดชื่อแก้ได้เลย
function DayList({ list, save, remove, empty = 'ว่าง' }) {
  if (!list.length) return <p className="muted">{empty}</p>;
  return (
    <ul className="day">
      {list.map((e) => (
        <li key={e.id} className={KCLS[e.kind]}>
          <input className="t" type="time" defaultValue={e.time || ''} onBlur={(x) => x.target.value !== (e.time || '') && save(e, { time: x.target.value })} aria-label="เวลา" />
          <input className="name" defaultValue={e.title} onBlur={(x) => x.target.value.trim() && x.target.value !== e.title && save(e, { title: x.target.value })} aria-label="ชื่อนัด" />
          <button className="x" onClick={() => remove(e)} aria-label={`ลบ ${e.title}`}>×</button>
        </li>
      ))}
    </ul>
  );
}

const CSS = `
:root{--bg:#f5f6fa;--card:#fff;--ink:#1c1d26;--mute:#6b6f80;--line:#e6e8ef;--soft:#f0f2f7;
--accent:#5b5bd6;--accent-soft:#ecebff;--work:#5b5bd6;--life:#16a37f;--hol:#e5484d;--hol-soft:#fdecec}
@media (prefers-color-scheme:dark){:root{--bg:#111218;--card:#1a1b23;--ink:#ecedf3;--mute:#9a9db0;--line:#2a2c38;--soft:#22232d;
--accent:#8b8bff;--accent-soft:#272747;--work:#8b8bff;--life:#3fcf9e;--hol:#ff6b6f;--hol-soft:#3a1f23}}
html,body{background:var(--bg)}
.cal{max-width:1180px;margin:0 auto;padding:24px 16px 56px;color:var(--ink);font-family:'Noto Sans Thai',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.cal *{box-sizing:border-box}.cal h1,.cal h2,.cal h3{margin:0}
.cal input,.cal select,.cal button{font:inherit;color:var(--ink)}
.cal input,.cal select{background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:9px 11px;min-width:0}
.cal input:focus,.cal select:focus{outline:2px solid var(--accent);outline-offset:-1px;background:var(--card)}
.cal button{cursor:pointer}.cal :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px}
.muted{color:var(--mute);font-size:14px;margin:4px 0}.pad{padding:12px 4px}
.primary{background:var(--accent);color:#fff !important;border:0;border-radius:10px;padding:9px 16px;font-weight:700}
.ghost{background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:7px 12px;font-weight:600}
.full{width:100%;margin-top:10px}
.block{display:block;text-align:center;text-decoration:none}.small{font-size:12px;line-height:1.6;margin-top:10px}
.err{color:var(--hol);font-size:14px}

.top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:16px}
.eyebrow{margin:0 0 2px;color:var(--mute);font-size:13px}
.top h1{font-size:28px;font-weight:800}
.links{display:flex;gap:14px;align-items:center}
.links a{color:var(--mute);text-decoration:none;font-weight:600;font-size:14px}.links a:hover{color:var(--accent)}
.addform{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;padding:12px}
.addform .grow{flex:1 1 240px}

.layout{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;align-items:start}
.month-head{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.month-head h2{font-size:22px;font-weight:800;min-width:190px;text-align:center}
.icon{width:36px;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--soft);font-size:20px;line-height:1}
.month-head .ghost{margin-left:auto}
.chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:12px;scrollbar-width:thin}
.chips button{flex:none;border:1px solid var(--line);background:var(--card);border-radius:99px;padding:5px 12px;font-size:13px;color:var(--mute)}
.chips button b{margin-left:5px;font-size:11px;background:var(--accent-soft);color:var(--accent);border-radius:99px;padding:1px 6px}
.chips button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.chips button.on b{background:rgba(255,255,255,.25);color:#fff}

.grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.dow{text-align:center;font-size:12px;font-weight:700;color:var(--mute);padding:4px 0}
.dow.we{color:var(--hol)}
.cell{min-height:96px;display:flex;flex-direction:column;gap:3px;align-items:stretch;text-align:left;
background:var(--soft);border:1px solid transparent;border-radius:10px;padding:6px;transition:border-color .12s}
.cell:hover:not(:disabled){border-color:var(--accent)}
.cell.out{background:transparent;cursor:default}
.cell.picked{border-color:var(--accent);background:var(--accent-soft)}
.cell.holiday .num{color:var(--hol)}
.num{font-weight:700;font-size:14px;width:26px;height:26px;display:grid;place-items:center;border-radius:99px}
.cell.today .num{background:var(--accent);color:#fff}
.ev{font-size:12px;line-height:1.35;border-radius:5px;padding:2px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}
.ev.work{background:var(--work)}.ev.life{background:var(--life)}.ev.hol{background:var(--hol-soft);color:var(--hol)}
.more{font-size:11px;color:var(--mute);padding-left:4px}
.legend{display:flex;gap:16px;margin-top:12px;font-size:13px;color:var(--mute)}
.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.legend .work,.dot.work{background:var(--work)}.legend .life,.dot.life{background:var(--life)}.legend .hol,.dot.hol{background:var(--hol)}

.mlist{display:none;list-style:none;margin:0;padding:0}
.mlist li{display:grid;grid-template-columns:52px 1fr;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}
.mlist li.today .mday{background:var(--accent);color:#fff}.mlist li.today .mday small{color:#fff}
.mday{border:0;background:var(--soft);border-radius:12px;padding:6px 0;display:grid;place-items:center;align-self:start}
.mday b{font-size:18px}.mday small{font-size:11px;color:var(--mute)}
.row{margin:2px 0;font-size:15px;display:flex;gap:8px;border-left:3px solid var(--work);padding-left:8px}
.row.life{border-color:var(--life)}.row.hol{border-color:var(--hol);color:var(--hol)}
.row .t{color:var(--mute);font-size:13px;min-width:48px;padding-top:1px}

.side{display:grid;gap:16px}
.side h3{font-size:16px;font-weight:800;margin-bottom:10px;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.side h3 small{font-size:13px;color:var(--mute);font-weight:500}
.hero{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.day{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.day li{display:grid;grid-template-columns:88px 1fr 28px;gap:6px;align-items:center;border-left:3px solid var(--work);padding-left:8px}
.day li.life{border-color:var(--life)}.day li.hol{border-color:var(--hol)}
.day input{padding:6px 8px;font-size:14px;background:transparent;border-color:transparent}
.day input:hover{border-color:var(--line)}
.day .x{background:none;border:0;color:var(--mute);font-size:18px}.day .x:hover{color:var(--hol)}
.soon{list-style:none;margin:0;padding:0}
.soon button{width:100%;display:grid;grid-template-columns:10px 1fr auto;gap:10px;align-items:center;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:9px 0}
.soon li:last-child button{border-bottom:0}
.dot{width:10px;height:10px;border-radius:99px}
.what{font-size:14px;font-weight:600;display:grid}.what small{font-weight:400;color:var(--mute);font-size:12px}
.when{font-size:12px;color:var(--accent);font-weight:700;white-space:nowrap}
.hint{font-size:12px;color:var(--mute);margin:0}

@media (max-width:900px){.layout{grid-template-columns:minmax(0,1fr)}.side{order:-1}}
@media (max-width:640px){.grid,.legend{display:none}.mlist{display:block}.month-head h2{min-width:0;flex:1;font-size:19px}.top h1{font-size:24px}}
`;
