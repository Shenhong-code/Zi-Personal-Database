(function () {
  "use strict";
  const articles = window.CHARACTER_DATABASE;
  const { heads, relations, references } = window.VARIANT_INDEX;
  const index = new Map();
  function register(record, kind) {
    record.kind = kind;
    record.relations = [];
    record.seeAlso = references[record.character] || [];
    record.citedBy = [];
    index.set(record.character, record);
  }
  for (const record of articles) register(record, "etymology");
  for (const character of heads) {
    const unicode = "U+" + character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
    register({ character, unicode, id: "character-" + unicode.toLowerCase(), aliases: [] }, "variant");
  }
  for (const link of relations) {
    index.get(link.base).relations.push(link);
    index.get(link.form).relations.push(link);
  }
  for (const [source, targets] of Object.entries(references)) {
    for (const target of targets) index.get(target).citedBy.push(source);
  }
  const labels = {
    variant: "Variant form", simplified: "Simplified form", analogical: "Analogical simplification",
    popular: "Popular form", earlier: "Earlier spelling", sense: "Shared usage",
    reading: "Shared reading", error: "Scribal error", related: "Related form"
  };
  function describe({base, form, type, note}) {
    if (note) return note;
    if (type === "simplified") return form + " is a simplified form of " + base + ".";
    if (type === "analogical") return form + " was formed by applying a simplification pattern to " + base + ".";
    if (type === "popular") return form + " is a popular spelling of " + base + ".";
    return form + " is recorded as a variant of " + base + ".";
  }
  for (const c of heads) {
    const entry = index.get(c);
    const other = link => link.base === c ? link.form : link.base;
    const links = entry.relations;
    const targets = [...new Set(links.map(other))];
    if (targets.length > 1) {
      entry.title_english = c + " — related forms";
      entry.summary_english = "Recorded connections with " + targets.join(", ") + ".";
    } else {
      const link = links[0];
      entry.title_english = link.base + " · " + link.form + " — " + labels[link.type].toLowerCase();
      entry.summary_english = describe(link);
    }
  }
  window.CHARACTER_DATABASE = [...index.values()];
  window.CHARACTER_INDEX = index;
  window.RELATION_LABELS = labels;
})();
