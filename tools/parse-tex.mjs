// Parser for resumes written with the popular "Jake's Resume" LaTeX template
// (\resumeSubheading, \resumeProjectHeading, \resumeItem, ...).
// Turns main.tex into a plain JSON object that the Hugo templates read.

// Sections whose title contains one of these words are NEVER published.
export const EXCLUDED_SECTIONS = ['leadership', 'activities', 'extracurricular'];

// Skill name -> devicon class (optional icon shown next to the skill).
const ICONS = {
  c: 'devicon-c-plain', 'c++': 'devicon-cplusplus-plain', dart: 'devicon-dart-plain',
  python: 'devicon-python-plain', java: 'devicon-java-plain', javascript: 'devicon-javascript-plain',
  typescript: 'devicon-typescript-plain', go: 'devicon-go-plain', rust: 'devicon-rust-original',
  matlab: 'devicon-matlab-plain', r: 'devicon-r-original', sql: 'devicon-azuresqldatabase-plain',
  git: 'devicon-git-plain', docker: 'devicon-docker-plain', linux: 'devicon-linux-plain',
  html: 'devicon-html5-plain', css: 'devicon-css3-plain', flutter: 'devicon-flutter-plain',
  latex: 'devicon-latex-original',
};

// ---------------------------------------------------------------- helpers

function stripComments(s) {
  return s.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/(^|[^\\])%.*$/, '$1')).join('\n');
}

// s[i] must be '{'. Returns [content, indexAfterClosingBrace] or null.
function readGroup(s, i) {
  while (i < s.length && /\s/.test(s[i])) i++;
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1];
  }
  return null;
}

const WRAP = { textbf: '**', textit: '*', emph: '*' };
const PLAIN_GROUP = new Set(['underline', 'textsc', 'small', 'text', 'textrm', 'textsf']);
const SKIP_GROUP = new Set(['vspace', 'hspace', 'vspace*', 'hspace*', 'label']);

// LaTeX fragment -> markdown-ish text.
export function clean(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      const m = /^\\([a-zA-Z]+\*?)/.exec(src.slice(i));
      if (!m) {
        const n = src[i + 1];
        if (n === '\\') out += ' ';
        else if (n && '&%$#_{}'.includes(n)) out += n;
        else if (n === ',' || n === ' ' || n === ';') out += ' ';
        i += 2;
        continue;
      }
      const name = m[1];
      i += m[0].length;
      if (name === 'href') {
        const url = readGroup(src, i);
        const label = url && readGroup(src, url[1]);
        if (url && label) {
          out += `[${clean(label[0]).trim()}](${url[0].trim()})`;
          i = label[1];
        }
      } else if (WRAP[name] || PLAIN_GROUP.has(name) || SKIP_GROUP.has(name)) {
        const g = readGroup(src, i);
        if (g) {
          i = g[1];
          if (SKIP_GROUP.has(name)) continue;
          const inner = clean(g[0]).trim();
          out += inner && WRAP[name] ? `${WRAP[name]}${inner}${WRAP[name]}` : inner;
        }
      }
      // any other command (\Huge, \scshape, \raggedright, ...) is dropped
      continue;
    }
    if (c === '$') {
      const end = src.indexOf('$', i + 1);
      if (end > i) {
        const inner = src.slice(i + 1, end).trim();
        out += inner === '|' ? '|' : clean(inner);
        i = end + 1;
        continue;
      }
    }
    if (c === '{' || c === '}') { i++; continue; }
    if (c === '~') { out += ' '; i++; continue; }
    if (src.startsWith('---', i)) { out += '—'; i += 3; continue; }
    if (src.startsWith('--', i)) { out += '–'; i += 2; continue; }
    out += c;
    i++;
  }
  return out.replace(/\s+/g, ' ').trim();
}

const plain = (s) => clean(s).replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*+/g, '').trim();
const isDate = (s) => /\b(19|20)\d{2}\b|present|current/i.test(s);

// Splits "a, b (c, d), e" on top-level commas.
function splitList(s) {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

// ---------------------------------------------------------------- sections

function parseEntries(body, kind) {
  const entries = [];
  const re = /\\(resumeSubheading|resumeProjectHeading|resumeSubSubheading|resumeSubItem|resumeItem)(?![a-zA-Z])/g;
  let m;
  while ((m = re.exec(body))) {
    const need = { resumeSubheading: 4, resumeProjectHeading: 2, resumeSubSubheading: 2, resumeItem: 1, resumeSubItem: 1 }[m[1]];
    let pos = m.index + m[0].length;
    const groups = [];
    for (let k = 0; k < need; k++) {
      const g = readGroup(body, pos);
      if (!g) break;
      groups.push(g[0]);
      pos = g[1];
    }
    re.lastIndex = pos;
    if (groups.length < need) continue;

    if (need === 1) {
      if (!entries.length) entries.push({ title: '', items: [] });
      entries[entries.length - 1].items.push(clean(groups[0]));
      continue;
    }
    const entry = { items: [] };
    if (m[1] === 'resumeSubheading') {
      const [a, b, c, d] = groups.map(clean);
      let period, location;
      if (kind === 'education') { location = b; period = d; } else { period = b; location = d; }
      if (isDate(location) && !isDate(period)) [period, location] = [location, period];
      Object.assign(entry, kind === 'education'
        ? { institution: a, degree: c } : { role: a, company: c });
      entry.title = a;
      entry.period = period;
      entry.location = location;
    } else {
      const [first, second = ''] = groups[0].split('$|$');
      entry.title = plain(first);
      if (second.trim()) entry.subtitle = plain(second);
      entry.period = clean(groups[1]);
    }
    entries.push(entry);
  }
  return entries;
}

function parseSkills(body) {
  const skills = [];
  const re = /\\textbf\{/g;
  let m;
  while ((m = re.exec(body))) {
    const cat = readGroup(body, m.index + 7);
    if (!cat) continue;
    const val = readGroup(body, cat[1]);
    if (!val) continue;
    re.lastIndex = val[1];
    const items = splitList(clean(val[0]).replace(/^:\s*/, '')).map((name) => {
      const icon = ICONS[name.toLowerCase()];
      return icon ? { name, icon } : { name };
    });
    if (items.length) skills.push({ category: plain(cat[0]), items });
  }
  return skills;
}

// ---------------------------------------------------------------- main

const stripItems = (e) => ({ ...e, items: [] });

export function parseResume(tex) {
  const doc = /\\begin\{document\}([\s\S]*)\\end\{document\}/.exec(tex);
  if (!doc) throw new Error('Could not find \\begin{document} ... \\end{document} in main.tex.');
  const body = stripComments(doc[1]);

  // split into heading + sections
  const marks = [];
  const secRe = /\\section\*?\s*\{/g;
  let m;
  while ((m = secRe.exec(body))) {
    const g = readGroup(body, m.index + m[0].length - 1);
    if (g) marks.push({ title: plain(g[0]), start: m.index, bodyStart: g[1] });
  }
  const heading = body.slice(0, marks.length ? marks[0].start : body.length);
  const sections = marks.map((mk, i) => ({
    title: mk.title,
    body: body.slice(mk.bodyStart, i + 1 < marks.length ? marks[i + 1].start : body.length),
  }));

  // heading -> author (phone number is intentionally NOT published)
  const nameGroup = /\\textbf\s*\{/.exec(heading);
  const author = { name: '', links: [], socials: [] };
  if (nameGroup) {
    const g = readGroup(heading, nameGroup.index + nameGroup[0].length - 1);
    if (g) author.name = plain(g[0]);
  }
  const hrefRe = /\\href\s*\{/g;
  while ((m = hrefRe.exec(heading))) {
    const url = readGroup(heading, m.index + m[0].length - 1);
    const label = url && readGroup(heading, url[1]);
    if (!url || !label) continue;
    const u = url[0].trim();
    if (u.startsWith('mailto:')) { author.email = u.slice(7); author.socials.push('email'); }
    else if (/linkedin\.com\/in\/([^/?#]+)/i.test(u)) { author.linkedin = u; author.linkedin_username = u.match(/linkedin\.com\/in\/([^/?#]+)/i)[1]; author.socials.push('linkedin'); }
    else if (/github\.com\/([^/?#]+)/i.test(u)) { author.github = u; author.github_username = u.match(/github\.com\/([^/?#]+)/i)[1]; author.socials.push('github'); }
    else author.links.push({ label: plain(label[0]), url: u });
  }

  const data = { author, summary: '', skills: [], education: [], experience: [], projects: [], sections: [] };
  for (const sec of sections) {
    const t = sec.title.toLowerCase();
    if (EXCLUDED_SECTIONS.some((w) => t.includes(w))) continue;
    // Summary text is intentionally NOT published (data.summary stays empty).
    if (/summary|objective|profile/.test(t)) continue;
    else if (/skill/.test(t)) data.skills = parseSkills(sec.body);
    // Education / experience bullet descriptions are intentionally NOT published.
    else if (/education/.test(t)) data.education = parseEntries(sec.body, 'education').map(stripItems);
    else if (/project/.test(t)) {
      data.projects = parseEntries(sec.body, 'project').map((p) => {
        const link = p.items.map((x) => /\]\((https?:[^)]+)\)/.exec(x)).find(Boolean);
        return link ? { ...p, link: link[1] } : p;
      });
    } else if (/experience|employment|work/.test(t)) data.experience = parseEntries(sec.body, 'experience').map(stripItems);
    else {
      const entries = parseEntries(sec.body, 'other');
      data.sections.push(entries.length ? { title: sec.title, entries } : { title: sec.title, text: clean(sec.body) });
    }
  }

  if (!author.name) throw new Error('Could not find your name in the heading of main.tex.');
  author.description = data.summary;
  author.location = (data.education[0] && data.education[0].location) || '';
  return data;
}
