/* ===========================================================
   הצגת נוסחאות בסגנון "נוסחאות ונתונים בפיזיקה" (משרד החינוך)
   אותיות זקופות, שברים מוערמים, אינדקסים תחתונים, וקטורים עם חץ.
   כתיבה בקבצי השאלות:  `v = v₀ + a·t`  (יומר אוטומטית)
   או LaTeX ישיר:        `$\frac{\Delta x}{\Delta t}$`
   =========================================================== */
const MathFmt = (() => {
  const SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
  const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
  const UNITS = ['m/s²', 'm/s', 'N/m'];
  const OPS = new Set(['=', '+', '−', '-', '≈', '⇒', '⇐', ',', '≤', '≥', '<', '>', '×', '|']);

  /* מציאת "אטום" מימין/משמאל ל־/ : רצף בלי רווחים ובלי אופרטורים, סוגריים נחשבים יחידה אחת */
  function atomLeft(s, i) {           // i = אינדקס התו האחרון של המונה
    let j = i;
    while (j >= 0) {
      const c = s[j];
      if (c === ')') { let d = 0; for (; j >= 0; j--) { if (s[j] === ')') d++; else if (s[j] === '(') { d--; if (!d) break; } } j--; continue; }
      if (c === ' ' || OPS.has(c) || c === '(') break;
      j--;
    }
    return j + 1;
  }
  function atomRight(s, i) {          // i = אינדקס התו הראשון של המכנה
    let j = i;
    while (j < s.length) {
      const c = s[j];
      if (c === '(') { let d = 0; for (; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')') { d--; if (!d) break; } } j++; continue; }
      if (c === ' ' || OPS.has(c) || c === ')' || c === '·') break;
      j++;
    }
    return j;
  }
  const unwrap = t => (t[0] === '(' && t[t.length - 1] === ')' && balanced(t.slice(1, -1))) ? t.slice(1, -1) : t;
  function balanced(t) { let d = 0; for (const c of t) { if (c === '(') d++; if (c === ')') { d--; if (d < 0) return false; } } return d === 0; }

  function structure(s) {
    // שברים
    let guard = 0;
    while (s.includes('/') && guard++ < 20) {
      const k = s.indexOf('/');
      let a = k - 1; while (s[a] === ' ') a--;
      let b = k + 1; while (s[b] === ' ') b++;
      const L = atomLeft(s, a), R = atomRight(s, b);
      const num = s.slice(L, a + 1), den = s.slice(b, R);
      if (!num || !den) { s = s.slice(0, k) + '\u2044' + s.slice(k + 1); continue; }
      s = s.slice(0, L) + '\u27E6F' + structure(unwrap(num)) + '\u27E7\u27E6' + structure(unwrap(den)) + '\u27E7' + s.slice(R);
    }
    // שורש
    s = s.replace(/√(\((?:[^()]|\([^()]*\))*\)|[0-9.]+)/g, (m, x) => '\u27E6S' + structure(unwrap(x)) + '\u27E7');
    return s;
  }

  function toTex(src) {
    if (/^\$.*\$$/.test(src)) return '\\rm ' + src.slice(1, -1);
    let s = src.trim();
    const units = [];
    UNITS.forEach(u => { s = s.split(u).join('\u27EAU' + (units.push(u) - 1) + '\u27EB'); });
    s = structure(s);
    // רווחים: רווח בין שני "תוכן" נשמר (למשל 6 N), ליד אופרטור נמחק
    s = s.replace(/ +/g, ' ').replace(/ ?([=+−≈⇒⇐≤≥<>×]) ?/g, '$1')
      .replace(/([^\s(]) (?=[^\s)])/g, '$1\\ ');
    // כפל
    s = s.replace(/(.)·(?=(.))/g, (m, a, b) => a + (/[0-9]/.test(a) || /[0-9]/.test(b) ? '\\cdot ' : '\\,'));
    s = s.replace(/·/g, '\\cdot ');
    // אינדקסים
    s = s.replace(/([₀-₉]+)→([₀-₉]+)/g, (m, a, b) => '_{' + [...a].map(c => SUB[c]).join('') + '\\to ' + [...b].map(c => SUB[c]).join('') + '}');
    s = s.replace(/[₀-₉]+/g, m => '_{' + [...m].map(c => SUB[c]).join('') + '}');
    s = s.replace(/[⁰-⁹¹²³⁻]+/g, m => '^{' + [...m].map(c => SUP[c]).join('') + '}');
    s = s.replace(/_([A-Za-z]+)/g, '_{$1}');
    s = s.replace(/μ([ks])(?![a-z])/g, '\\mu_{$1}').replace(/(^|[^A-Za-z])f([ks])(?![a-z])/g, '$1f_{$2}')
      .replace(/(^|[^A-Za-z\\])([avFT])([xy])(?![a-z])/g, '$1$2_{$3}').replace(/(^|[^A-Za-z])m([AB])(?![a-z])/g, '$1m_{$2}');
    // פונקציות וסמלים
    s = s.replace(/([A-Za-z0-9)}])?(sin|cos|tan)/g, (m, p, f) => (p ? p + '\\,' : '') + '\\' + f + ' ')
      .replace(/v̄/g, '\\bar{v}').replace(/′/g, "'").replace(/°/g, '^{\\circ}').replace(/½/g, '\\frac{1}{2}')
      .replace(/Δ/g, '\\Delta ').replace(/Σ/g, '\\Sigma ').replace(/θ/g, '\\theta ').replace(/α/g, '\\alpha ').replace(/μ/g, '\\mu ')
      .replace(/ℓ/g, '\\ell ').replace(/ρ/g, '\\rho ').replace(/−/g, '-').replace(/≈/g, '\\approx ').replace(/≤/g, '\\le ')
      .replace(/≥/g, '\\ge ').replace(/⇒/g, '\\Rightarrow ').replace(/⇐/g, '\\Leftarrow ').replace(/×/g, '\\times ')
      .replace(/→/g, '\\to ').replace(/–/g, '\\text{–}').replace(/…/g, '\\ldots ').replace(/✓/g, '\\checkmark ').replace(/\u2044/g, '/');
    // החזרת מבנים
    while (/\u27E6[FS]/.test(s)) {
      s = s.replace(/\u27E6F([^\u27E6\u27E7]*)\u27E7\u27E6([^\u27E6\u27E7]*)\u27E7/g, '\\frac{$1}{$2}')
        .replace(/\u27E6S([^\u27E6\u27E7]*)\u27E7/g, '\\sqrt{$1}');
    }
    s = s.replace(/(^|[=(,{|<>]|\\approx |\\Rightarrow |\\Leftarrow |\\le |\\ge |\\to )-/g, '$1{-}');   // מינוס אונרי – בלי רווח
    s = s.replace(/\u27EAU(\d+)\u27EB/g, (m, i) => '\\mathrm{' + units[i].replace('²', '^2') + '}');
    return '\\rm ' + s;
  }

  function render(src, display = false) {
    try {
      if (typeof katex === 'undefined') throw 0;
      return katex.renderToString(toTex(src), { throwOnError: true, output: 'mathml', displayMode: display, strict: false })
        .replace(/<mi>/g, '<mi mathvariant="normal">');   // כל האותיות זקופות, כמו בדף הנוסחאות
    } catch (e) {
      return null;
    }
  }
  return { toTex, render };
})();
if (typeof module !== 'undefined') module.exports = MathFmt;
