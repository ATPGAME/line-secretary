import { listEvents } from '@/lib/events';

export const dynamic = 'force-dynamic';

// ปฏิทินแบบสมัครรับ (iCal) — iPhone: ตั้งค่า → ปฏิทิน → บัญชี → เพิ่มบัญชี → อื่นๆ → เพิ่มปฏิทินที่สมัครรับ
// ใส่ https://<โดเมน>/api/ics?key=DASHBOARD_KEY · อ่านอย่างเดียว (แก้นัดที่หน้า /calendar หรือผ่าน LINE)
const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const ymd = (d) => d.replace(/-/g, '');
const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
// เวลาไทย (UTC+7 ไม่มีเวลาออมแสง) → UTC แบบ iCal
const utc = (d, t, plusMin = 0) =>
  new Date(Date.parse(`${d}T${t}:00+07:00`) + plusMin * 60e3).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// บรรทัดยาวเกิน 75 ไบต์ต้องพับ (ตามสเปก) — ภาษาไทยตัวละ 3 ไบต์ พับตามจำนวนไบต์
function fold(line) {
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export async function GET(req) {
  const key = new URL(req.url).searchParams.get('key');
  if (process.env.DASHBOARD_PUBLIC !== '1' && key !== process.env.DASHBOARD_KEY) {
    return new Response('unauthorized', { status: 401 });
  }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const from = new Date(Date.parse(today) - 90 * 864e5).toISOString().slice(0, 10);
  const to = new Date(Date.parse(today) + 400 * 864e5).toISOString().slice(0, 10);
  const events = await listEvents(from, to);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const host = new URL(req.url).host;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//line-secretary//calendar//TH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(process.env.BOT_NAME || 'เลขาของเกม')}`,
    'X-WR-TIMEZONE:Asia/Bangkok',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
  ];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:event-${e.id}@${host}`,
      `DTSTAMP:${stamp}`,
      ...(e.time
        ? [`DTSTART:${utc(e.date, e.time)}`, `DTEND:${utc(e.date, e.time, 60)}`]
        : [`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.date))}`]),
      `SUMMARY:${esc(e.kind === 'วันหยุด' ? `🎌 ${e.title}` : e.title)}`,
      `CATEGORIES:${esc(e.kind)}`,
      ...(e.note ? [`DESCRIPTION:${esc(e.note)}`] : []),
      `TRANSP:${e.kind === 'วันหยุด' ? 'TRANSPARENT' : 'OPAQUE'}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="calendar.ics"',
      'Cache-Control': 'no-store',
    },
  });
}
