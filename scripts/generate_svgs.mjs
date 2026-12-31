import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const USERNAME = process.env.GH_USERNAME || "dnngw";
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const FULL_NAME = "Danang Wijayanto";
const JOB_TITLE = "Software Engineer";

const MOTION_CSS = `
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes fadeUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes popIn { from { opacity: 0; transform: translateY(12px) scale(.94); } to { opacity: 1; transform: translateY(0) scale(1); } }
    @keyframes growStripe { from { opacity: 0; transform: scaleY(0); } to { opacity: 1; transform: scaleY(1); } }
    @keyframes growBar { from { transform: scaleX(0); } to { transform: scaleX(1); } }
    @keyframes drawLine { from { opacity: 0; transform: scaleX(0); } to { opacity: 1; transform: scaleX(1); } }
    @keyframes popSquare { from { opacity: 0; transform: scale(.25); } to { opacity: 1; transform: scale(1); } }
    @keyframes glowPulse { 0%, 100% { opacity: 1; } 50% { opacity: .78; } }
    .scene { animation: fadeIn .45s ease-out both; }
    .fade-in { animation: fadeIn .65s ease-out both; }
    .fade-up { animation: fadeUp .65s cubic-bezier(.16,1,.3,1) both; }
    .pop-in { animation: popIn .7s cubic-bezier(.16,1,.3,1) both; transform-box: fill-box; transform-origin: center; }
    .stripe { animation: growStripe .55s cubic-bezier(.16,1,.3,1) both; transform-box: fill-box; transform-origin: top center; }
    .bar-seg { animation: growBar .8s cubic-bezier(.16,1,.3,1) both; transform-box: fill-box; transform-origin: left center; }
    .divider { animation: drawLine .7s cubic-bezier(.16,1,.3,1) both; transform-box: fill-box; transform-origin: left center; }
    .sq { animation: popSquare .45s cubic-bezier(.16,1,.3,1) both; transform-box: fill-box; transform-origin: center; }
    .glow { animation: glowPulse 5s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .scene, .fade-in, .fade-up, .pop-in, .stripe, .bar-seg, .divider, .sq, .glow {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
    }
  `;

const query = `
query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            color
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) {
      nodes {
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

async function fetchGitHubData() {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables: { login: USERNAME } }),
  });
  const json = await res.json();
  if (json.errors) {
    throw new Error(JSON.stringify(json.errors));
  }
  return json.data.user;
}

function escapeXml(str) {
  return String(str).replace(/[<>&'"]/g, (c) => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;"
  }[c]));
}

function calculateStats(user) {
  const calendar = user.contributionsCollection.contributionCalendar;
  const days = calendar.weeks.flatMap((w) => w.contributionDays);
  const totalCommits = calendar.totalContributions;

  let activeDays = 0;
  let longestStreak = 0;
  let currentStreak = 0;
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dayTotals = Array(7).fill(0);
  const monthTotals = Array(12).fill(0);

  for (const d of days) {
    const count = d.contributionCount;
    const dt = new Date(d.date + "T00:00:00Z");
    if (count > 0) {
      activeDays++;
      currentStreak++;
      if (currentStreak > longestStreak) longestStreak = currentStreak;
      dayTotals[dt.getUTCDay()] += count;
      monthTotals[dt.getUTCMonth()] += count;
    } else {
      currentStreak = 0;
    }
  }

  const bestDayIdx = dayTotals.indexOf(Math.max(...dayTotals));
  const bestMonthIdx = monthTotals.indexOf(Math.max(...monthTotals));

  const langMap = new Map();
  for (const repo of user.repositories.nodes) {
    for (const edge of repo.languages.edges) {
      const name = edge.node.name;
      const color = edge.node.color || "#8b949e";
      const prev = langMap.get(name) || { size: 0, color };
      prev.size += edge.size;
      langMap.set(name, prev);
    }
  }

  const sortedLangs = [...langMap.entries()]
    .map(([name, info]) => ({ name, size: info.size, color: info.color }))
    .sort((a, b) => b.size - a.size)
    .slice(0, 5);

  const totalSize = sortedLangs.reduce((acc, l) => acc + l.size, 0) || 1;
  const languages = sortedLangs.map((l) => ({
    name: l.name,
    pct: Math.round((l.size / totalSize) * 100),
    color: l.color,
  }));

  return {
    totalCommits,
    longestStreak,
    bestMonth: monthNames[bestMonthIdx],
    bestDay: dayNames[bestDayIdx],
    activeDays,
    languages,
    weeks: calendar.weeks,
  };
}

export function buildHeaderSvg() {
  return `<svg width="820" height="220" viewBox="0 0 820 220" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>${MOTION_CSS}</style>
    <clipPath id="heroClip">
      <rect width="820" height="220" rx="22"/>
    </clipPath>
    <!-- Halftone / Dot Grid Pattern -->
    <pattern id="dotGrid" x="0" y="0" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.2" fill="#2c2c2c"/>
    </pattern>
    <!-- Ambient Neon Glows -->
    <radialGradient id="glowLime" cx="10%" cy="15%" r="55%">
      <stop offset="0%" stop-color="#b8ff2c" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#0d0d0d" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowPink" cx="92%" cy="12%" r="50%">
      <stop offset="0%" stop-color="#ff4da6" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#0d0d0d" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowBlue" cx="72%" cy="95%" r="50%">
      <stop offset="0%" stop-color="#2948ff" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#0d0d0d" stop-opacity="0"/>
    </radialGradient>
    <!-- Left Gradient Fade agar teks super kontras -->
    <linearGradient id="leftFade" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#0d0d0d" stop-opacity="0.96"/>
      <stop offset="52%" stop-color="#0d0d0d" stop-opacity="0.80"/>
      <stop offset="70%" stop-color="#0d0d0d" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <g clip-path="url(#heroClip)" class="scene">
    <!-- Base Dark -->
    <rect width="820" height="220" fill="#0d0d0d"/>

    <!-- Ambient Glows -->
    <g class="glow">
      <rect width="820" height="220" fill="url(#glowLime)"/>
      <rect width="820" height="220" fill="url(#glowPink)"/>
      <rect width="820" height="220" fill="url(#glowBlue)"/>
    </g>

    <!-- Dot Grid Background -->
    <rect width="820" height="220" fill="url(#dotGrid)" opacity="0.9"/>

    <!-- Bento Geometric Art Cluster di Sisi Kanan (lebih penuh & dinamis) -->
    <g transform="translate(528, -14) rotate(-6)">
      <!-- Row 1 -->
      <rect class="pop-in" style="animation-delay:120ms" x="10" y="16" width="110" height="68" rx="16" fill="#b8ff2c"/>
      <rect class="pop-in" style="animation-delay:175ms" x="132" y="4" width="90" height="80" rx="16" fill="#ff4da6"/>
      <rect class="pop-in" style="animation-delay:230ms" x="234" y="20" width="92" height="64" rx="16" fill="#c9b3ff"/>

      <!-- Row 2 -->
      <rect class="pop-in" style="animation-delay:285ms" x="34" y="96" width="132" height="68" rx="16" fill="#2948ff"/>
      <rect class="pop-in" style="animation-delay:340ms" x="178" y="96" width="118" height="68" rx="16" fill="#ff6b1a"/>

      <!-- Row 3 -->
      <rect class="pop-in" style="animation-delay:395ms" x="0" y="176" width="94" height="62" rx="16" fill="#c9b3ff" opacity="0.9"/>
      <rect class="pop-in" style="animation-delay:450ms" x="106" y="176" width="112" height="62" rx="16" fill="#1f1f1f" stroke="#333" stroke-width="1.5"/>
      <rect class="pop-in" style="animation-delay:505ms" x="230" y="176" width="92" height="62" rx="16" fill="#b8ff2c" opacity="0.95"/>

      <!-- Mini UI Detailing inside Bento Tiles -->
      <g class="fade-up" style="animation-delay:560ms">
        <circle cx="34" cy="40" r="5.5" fill="#0d0d0d"/>
        <circle cx="52" cy="40" r="5.5" fill="#0d0d0d"/>
        <rect x="34" y="56" width="52" height="9" rx="4.5" fill="#0d0d0d" opacity="0.85"/>

        <rect x="150" y="26" width="46" height="9" rx="4.5" fill="#0d0d0d" opacity="0.85"/>
        <rect x="150" y="42" width="28" height="9" rx="4.5" fill="#0d0d0d" opacity="0.85"/>
        <circle cx="198" cy="64" r="6" fill="#0d0d0d"/>

        <rect x="56" y="118" width="54" height="9" rx="4.5" fill="#ffffff" opacity="0.92"/>
        <rect x="56" y="134" width="32" height="9" rx="4.5" fill="#ffffff" opacity="0.65"/>

        <circle cx="204" cy="130" r="14" fill="#0d0d0d" opacity="0.85"/>
        <circle cx="204" cy="130" r="5" fill="#ff6b1a"/>
        <rect x="228" y="125" width="44" height="9" rx="4.5" fill="#0d0d0d" opacity="0.85"/>

        <rect x="128" y="200" width="68" height="8" rx="4" fill="#b8ff2c"/>
        <rect x="128" y="214" width="42" height="8" rx="4" fill="#444"/>
      </g>
    </g>

    <!-- Gradient Fade Left -->
    <rect class="fade-in" style="animation-delay:200ms" width="820" height="220" fill="url(#leftFade)"/>

    <!-- Accent Stripe -->
    <rect class="stripe" style="animation-delay:120ms" x="32" y="52" width="7" height="116" rx="3.5" fill="#b8ff2c"/>

    <!-- Top Micro Tag -->
    <text class="fade-up" style="animation-delay:220ms" x="56" y="68" fill="#b8ff2c" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="700" letter-spacing="1.5">@${escapeXml(USERNAME)}</text>

    <!-- Nama Lengkap Display Bold -->
    <text class="fade-up" style="animation-delay:300ms" x="56" y="116" fill="#ffffff" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="46" font-weight="900" letter-spacing="-0.8">${escapeXml(FULL_NAME)}</text>

    <!-- Job Title Pill Badge -->
    <g class="fade-up" style="animation-delay:380ms">
      <rect x="56" y="134" width="310" height="34" rx="17" fill="#161616" stroke="#333333" stroke-width="1.2"/>
      <circle cx="75" cy="151" r="5" fill="#ff4da6"/>
      <text x="90" y="156" fill="#f5f5f5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600">${escapeXml(JOB_TITLE)}</text>
    </g>
  </g>

  <!-- Outer Border -->
  <rect class="fade-in" x="1.5" y="1.5" width="817" height="217" rx="20.5" stroke="#2a2a2a" stroke-width="1"/>
</svg>`;
}

export function buildDashboardSvg(stats) {
  const palette = ["#b8ff2c", "#ff4da6", "#c9b3ff", "#ff6b1a", "#2948ff"];
  let barX = 28;
  const barWidth = 764;
  const bars = stats.languages.map((l, i) => {
    const w = Math.max(8, Math.round((l.pct / 100) * barWidth));
    const color = palette[i % palette.length];
    const delay = 520 + i * 70;
    const rect = `<rect class="bar-seg" style="animation-delay:${delay}ms" x="${barX}" y="352" width="${w}" height="16" fill="${color}"/>`;
    barX += w;
    return rect;
  }).join("");

  const legend = stats.languages.map((l, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 28 + col * 255;
    const y = 392 + row * 26;
    const color = palette[i % palette.length];
    const delay = 600 + i * 45;
    return `
      <g class="fade-up" style="animation-delay:${delay}ms">
        <rect x="${x}" y="${y - 11}" width="12" height="12" rx="3" fill="${color}"/>
        <text x="${x + 20}" y="${y}" fill="#e5e5e5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14">${escapeXml(l.name)} <tspan fill="#a3a3a3">${l.pct}%</tspan></text>
      </g>
    `;
  }).join("");

  const topLang = stats.languages[0]?.name || "N/A";

  const cell = 11.4;
  const gap = 3.2;
  const startX = 28;
  const startY = 486;
  const levelColors = {
    0: "#1a1a1a",
    1: "#0e4429",
    2: "#006d32",
    3: "#26a641",
    4: "#39d353",
  };

  let squares = "";
  const weeks = stats.weeks.slice(-52);
  weeks.forEach((week, wi) => {
    week.contributionDays.forEach((day, di) => {
      const c = day.contributionCount;
      const lvl = c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 10 ? 3 : 4;
      const x = startX + wi * (cell + gap);
      const y = startY + di * (cell + gap);
      const delay = 700 + wi * 9 + di * 3;
      squares += `<rect class="sq" style="animation-delay:${delay}ms" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="2.5" fill="${levelColors[lvl]}"/>`;
    });
  });

  return `<svg width="820" height="615" viewBox="0 0 820 615" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>${MOTION_CSS}</style>
  </defs>
  <g class="scene">
    <rect width="820" height="615" rx="22" fill="#0d0d0d"/>
    <rect class="fade-in" x="1.5" y="1.5" width="817" height="612" rx="20.5" stroke="#222" stroke-width="1"/>

    <!-- Commits Card -->
    <g class="pop-in" style="animation-delay:60ms">
      <rect x="20" y="20" width="382" height="145" rx="20" fill="#b8ff2c"/>
      <text x="42" y="54" fill="#111" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" font-weight="600">COMMITS</text>
      <text x="42" y="128" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="68" font-weight="900">${stats.totalCommits}</text>
    </g>

    <!-- Streak Card -->
    <g class="pop-in" style="animation-delay:150ms">
      <rect x="418" y="20" width="382" height="145" rx="20" fill="#ff4da6"/>
      <text x="440" y="54" fill="#111" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="15" font-weight="600">LONGEST STREAK</text>
      <text x="440" y="128" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="68" font-weight="900">${stats.longestStreak}</text>
      <text x="530" y="124" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700">days in a row</text>
    </g>

    <!-- Best Month -->
    <g class="pop-in" style="animation-delay:240ms">
      <rect x="20" y="182" width="248" height="120" rx="20" fill="#c9b3ff"/>
      <text x="40" y="216" fill="#111" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600">BEST MONTH</text>
      <text x="40" y="274" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="32" font-weight="900">${escapeXml(stats.bestMonth)}</text>
    </g>

    <!-- Best Day -->
    <g class="pop-in" style="animation-delay:330ms">
      <rect x="286" y="182" width="248" height="120" rx="20" fill="#ff6b1a"/>
      <text x="306" y="216" fill="#111" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600">BEST DAY</text>
      <text x="306" y="274" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="40" font-weight="900">${escapeXml(stats.bestDay)}</text>
    </g>

    <!-- Active Days -->
    <g class="pop-in" style="animation-delay:420ms">
      <rect x="552" y="182" width="248" height="120" rx="20" fill="#2948ff"/>
      <text x="572" y="216" fill="#fff" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600">ACTIVE</text>
      <text x="572" y="274" fill="#fff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="40" font-weight="900">${stats.activeDays} <tspan font-size="20" font-weight="600">days</tspan></text>
    </g>

    <!-- Languages Section -->
    <g class="fade-up" style="animation-delay:440ms">
      <text x="28" y="340" fill="#a3a3a3" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600">LANGUAGES</text>
      <text x="792" y="340" text-anchor="end" fill="#fff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="800">${escapeXml(topLang)}</text>
    </g>
    <clipPath id="barClip"><rect x="28" y="352" width="764" height="16" rx="8"/></clipPath>
    <g clip-path="url(#barClip)">
      <rect x="28" y="352" width="764" height="16" fill="#222"/>
      ${bars}
    </g>
    ${legend}

    <!-- Garis Pemisah Halus -->
    <line class="divider" style="animation-delay:560ms" x1="28" y1="444" x2="792" y2="444" stroke="#222" stroke-width="1"/>

    <!-- Contribution Graph (menyatu di dalam card) -->
    <g class="fade-up" style="animation-delay:620ms">
      <text x="28" y="472" fill="#a3a3a3" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600">CONTRIBUTION GRAPH</text>
      <text x="792" y="472" text-anchor="end" fill="#fff" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">${stats.totalCommits} contributions</text>
    </g>
    ${squares}
  </g>
</svg>`;
}

async function main() {
  if (!TOKEN) {
    console.error("Missing GH_TOKEN or GITHUB_TOKEN");
    process.exit(1);
  }
  const user = await fetchGitHubData();
  const stats = calculateStats(user);
  fs.mkdirSync(path.join(process.cwd(), "assets"), { recursive: true });
  fs.writeFileSync("assets/header.svg", buildHeaderSvg());
  fs.writeFileSync("assets/dashboard.svg", buildDashboardSvg(stats));
  console.log("Generated SVGs successfully!");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
