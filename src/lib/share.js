// 1080x1920 story card drawn on a canvas, shared via the Web Share API (download fallback).
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function drawShareCard({ streak, pct, lessonTitle }) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1920;
  const g = c.getContext('2d');
  const font = css('--font') || 'sans-serif';
  const grad = g.createLinearGradient(0, 0, 0, 1920);
  grad.addColorStop(0, css('--card-back2')); grad.addColorStop(1, css('--bg'));
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1920);
  g.textAlign = 'center';
  g.fillStyle = css('--brand-soft'); g.font = `700 54px ${font}`;
  g.fillText('PTE with Rahul', 540, 220);

  g.strokeStyle = css('--cta'); g.lineWidth = 36; g.beginPath(); g.arc(540, 820, 280, 0, Math.PI * 2); g.stroke();
  g.fillStyle = css('--text'); g.font = `900 220px ${font}`; g.fillText(`${Math.round(pct * 100)}%`, 540, 880);
  g.fillStyle = css('--muted'); g.font = `600 48px ${font}`; g.fillText(lessonTitle || 'Level cleared', 540, 1200);

  g.fillStyle = css('--flame'); g.font = `900 150px ${font}`; g.fillText(`${streak} day streak`, 540, 1450);
  g.fillStyle = css('--text'); g.font = `800 64px ${font}`; g.fillText('closer to 59, every day', 540, 1560);
  g.fillStyle = css('--muted'); g.font = `600 52px ${font}`; g.fillText('with Rahul', 540, 1760);
  return c;
}

export async function shareCard(data) {
  const canvas = drawShareCard(data);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const file = new File([blob], 'pte-with-arjun.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'PTE with Rahul' }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: 'pte-with-arjun.png' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
