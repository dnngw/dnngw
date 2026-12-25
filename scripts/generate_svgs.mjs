import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "dnngw";
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const FULL_NAME = "Danang Wijayanto"; 
const JOB_TITLE = "Software Engineer";

if (!TOKEN) {
  console.error("Missing GH_TOKEN or GITHUB_TOKEN");
  process.exit(1);
}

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

function buildHeaderSvg() {
  return `<svg width="820" height="120" viewBox="0 0 820 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="820" height="120" rx="20" fill="#0d0d0d"/>
  <rect x="1.5" y="1.5" width="817" height="117" rx="18.5" stroke="#222" stroke-width="1"/>
  <text x="36" y="56" fill="#ffffff" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="36" font-weight="800" letter-spacing="-0.5">${escapeXml(FULL_NAME)}</text>
  <text x="36" y="88" fill="#a3a3a3" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="500">${escapeXml(JOB_TITLE)}</text>
</svg>`;
}

function buildStatsSvg(stats) {
  const palette = ["#b8ff2c", "#ff4da6", "#c9b3ff", "#ff6b1a", "#2948ff"];
  let barX = 36;
  const barWidth = 748;
  const bars = stats.languages.map((l, i) => {
    const w = Math.max(8, Math.round((l.pct / 100) * barWidth));
    const color = palette[i % palette.length];
    const rect = `<rect x="${barX}" y="352" width="${w}" height="16" fill="${color}"/>`;
    barX += w;
    return rect;
  }).join("");

  const legend = stats.languages.map((l, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 36 + col * 250;
    const y = 394 + row * 28;
    const color = palette[i % palette.length];
    return `
      <rect x="${x}" y="${y - 11}" width="12" height="12" rx="3" fill="${color}"/>
      <text x="${x + 20}" y="${y}" fill="#e5e5e5" font-family="ui-monospace, SFMono-Regular, monospace" font-size="14">${escapeXml(l.name)} <tspan fill="#a3a3a3">${l.pct}%</tspan></text>
    `;
  }).join("");

  const topLang = stats.languages[0]?.name || "N/A";

  return `<svg width="820" height="450" viewBox="0 0 820 450" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="820" height="450" rx="20" fill="#0d0d0d"/>
  
  <rect x="20" y="20" width="380" height="145" rx="20" fill="#b8ff2c"/>
  <text x="42" y="54" fill="#111" font-family="ui-monospace, SFMono-Regular, monospace" font-size="15" font-weight="600">COMMITS</text>
  <text x="42" y="128" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="68" font-weight="800">${stats.totalCommits}</text>

  <rect x="420" y="20" width="380" height="145" rx="20" fill="#ff4da6"/>
  <text x="442" y="54" fill="#111" font-family="ui-monospace, SFMono-Regular, monospace" font-size="15" font-weight="600">LONGEST STREAK</text>
  <text x="442" y="128" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="68" font-weight="800">${stats.longestStreak}</text>
  <text x="530" y="124" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700">days in a row</text>

  <rect x="20" y="185" width="246" height="120" rx="20" fill="#c9b3ff"/>
  <text x="40" y="218" fill="#111" font-family="ui-monospace, SFMono-Regular, monospace" font-size="14" font-weight="600">BEST MONTH</text>
  <text x="40" y="276" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="32" font-weight="800">${escapeXml(stats.bestMonth)}</text>

  <rect x="287" y="185" width="246" height="120" rx="20" fill="#ff6b1a"/>
  <text x="307" y="218" fill="#111" font-family="ui-monospace, SFMono-Regular, monospace" font-size="14" font-weight="600">BEST DAY</text>
  <text x="307" y="276" fill="#111" font-family="ui-sans-serif, system-ui, sans-serif" font-size="40" font-weight="800">${escapeXml(stats.bestDay)}</text>

  <rect x="554" y="185" width="246" height="120" rx="20" fill="#2948ff"/>
  <text x="574" y="218" fill="#fff" font-family="ui-monospace, SFMono-Regular, monospace" font-size="14" font-weight="600">ACTIVE</text>
  <text x="574" y="276" fill="#fff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="40" font-weight="800">${stats.activeDays} <tspan font-size="20" font-weight="600">days</tspan></text>

  <text x="36" y="340" fill="#a3a3a3" font-family="ui-monospace, SFMono-Regular, monospace" font-size="14" font-weight="600">LANGUAGES</text>
  <text x="784" y="340" text-anchor="end" fill="#fff" font-family="ui-sans-serif, system-ui, sans-serif" font-size="18" font-weight="800">${escapeXml(topLang)}</text>
  <clipPath id="barClip"><rect x="36" y="352" width="748" height="16" rx="8"/></clipPath>
  <g clip-path="url(#barClip)">
    <rect x="36" y="352" width="748" height="16" fill="#222"/>
    ${bars}
  </g>
  ${legend}
</svg>`;
}

function buildCommitsSvg(stats) {
  const cell = 11;
  const gap = 3;
  const startX = 28;
  const startY = 46;
  const levelColors = {
    0: "#1a1a1a",
    1: "#0e4429",
    2: "#006d32",
    3: "#26a641",
    4: "#39d353",
  };

  let squares = "";
  stats.weeks.forEach((week, wi) => {
    week.contributionDays.forEach((day, di) => {
      const c = day.contributionCount;
      const lvl = c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 10 ? 3 : 4;
      const x = startX + wi * (cell + gap);
      const y = startY + di * (cell + gap);
      squares += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${levelColors[lvl]}"/>`;
    });
  });

  const width = Math.max(820, startX * 2 + stats.weeks.length * (cell + gap));
  return `<svg width="${width}" height="170" viewBox="0 0 ${width} 170" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="170" rx="20" fill="#0d0d0d"/>
  <text x="28" y="30" fill="#a3a3a3" font-family="ui-monospace, SFMono-Regular, monospace" font-size="13" font-weight="600">CONTRIBUTION GRAPH</text>
  <text x="${width - 28}" y="30" text-anchor="end" fill="#fff" font-family="ui-monospace, SFMono-Regular, monospace" font-size="13" font-weight="700">${stats.totalCommits} contributions</text>
  ${squares}
</svg>`;
}

async function main() {
  const user = await fetchGitHubData();
  const stats = calculateStats(user);
  fs.mkdirSync(path.join(process.cwd(), "assets"), { recursive: true });
  fs.writeFileSync("assets/header.svg", buildHeaderSvg());
  fs.writeFileSync("assets/stats.svg", buildStatsSvg(stats));
  fs.writeFileSync("assets/commits.svg", buildCommitsSvg(stats));
  console.log("Generated SVGs successfully!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
