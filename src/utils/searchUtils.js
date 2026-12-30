/**
 * Helper utility to prioritize templates when searching.
 * Templates matching by template name are ranked higher than templates matching only by body or category.
 * Exact name match > Starts-with name match > Contains name match > Category match > Body match.
 */
export function sortTemplatesBySearchRelevance(templates, searchQuery) {
  if (!templates || !Array.isArray(templates) || templates.length === 0) return [];
  const q = (searchQuery || "").trim().toLowerCase();
  if (!q) return templates;

  const getRankScore = (t) => {
    const name = (t.name || "").toLowerCase().trim();
    const body = (t.body || "").toLowerCase();
    const cat = (t.category || "").toLowerCase();
    const subcat = (t.subcategory || "").toLowerCase();

    // 1. Exact match on template name
    if (name === q) return 1;

    // 2. Template name starts with search query
    if (name.startsWith(q)) return 2;

    // 3. Template name contains search query
    if (name.includes(q)) return 3;

    // 4. Exact category / subcategory match
    if (cat === q || subcat === q) return 4;

    // 5. Category / subcategory starts with search query
    if (cat.startsWith(q) || subcat.startsWith(q)) return 5;

    // 6. Category / subcategory contains search query
    if (cat.includes(q) || subcat.includes(q)) return 6;

    // 7. Body starts with search query
    if (body.startsWith(q)) return 7;

    // 8. Body contains search query
    if (body.includes(q)) return 8;

    // 9. Default lower priority match
    return 9;
  };

  return [...templates].sort((a, b) => getRankScore(a) - getRankScore(b));
}

/**
 * Puts the most recently used templates first. `recentIds` is ordered newest -> oldest.
 * Templates that were never used (or fell off the recent list) keep their original order after them.
 */
export function sortTemplatesByLastUsed(templates, recentIds) {
  if (!Array.isArray(templates) || templates.length === 0) return [];
  if (!Array.isArray(recentIds) || recentIds.length === 0) return templates;
  const rank = new Map();
  recentIds.forEach((id, index) => {
    const key = String(id);
    if (!rank.has(key)) rank.set(key, index);
  });
  const none = recentIds.length;
  return [...templates].sort((a, b) => (rank.get(String(a.id)) ?? none) - (rank.get(String(b.id)) ?? none));
}

const terminology = [
  ["wd", "withdrawal", "withdraw", "withdrwal"],
  ["dep", "deposit"], ["pw", "pwd", "password", "forgot"],
  ["kyc", "account verification", "verify account"],
  ["cashout", "cash out"], ["ecocash", "eco cash"],
  ["otp", "one time password", "verification code"],
  ["ref", "reference"], ["acc", "account"],
];

// Accept one missing, extra, substituted or transposed letter in longer words.
function near(a,b) {
  if (a.length < 5 || Math.abs(a.length-b.length)>1) return false;
  let i=0;
  while (i<a.length && a[i]===b[i]) i++;
  if (a.length!==b.length)
    return a.slice(i+Number(a.length>b.length))===b.slice(i+Number(b.length>a.length));
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

export function searchReplies(items, query, personal=false) {
  const clean = s => (s || "").toLowerCase().replace(/[-_\s]+/g," ").trim();
  const q = clean(query);
  if (!q) return items;
  const forms = terminology.find(group=>group.includes(q)) || [];
  function rank(value) {
    const text = clean(value);
    if (text===q) return 0;
    if (text.startsWith(q)) return 1;
    if (text.includes(q)) return 2;
    const words = text.split(/\W+/);
    if (forms.some(f=>f.length<=3 ? words.includes(f) : text.includes(f))) return 3;
    return words.some(word=>near(q,word)) ? 4 : Infinity;
  }
  return items.map(item=>({item, score:Math.min(rank(item.name),
    5+rank(item.category), personal ? Infinity : 5+rank(item.subcategory), 10+rank(item.body))}))
    .filter(entry=>Number.isFinite(entry.score)).sort((a,b)=>a.score-b.score).map(entry=>entry.item);
}
