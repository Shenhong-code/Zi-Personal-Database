(function () {
  "use strict";

  const items = Array.isArray(window.LINGUISTIC_ITEMS) ? window.LINGUISTIC_ITEMS : [];
  const characters = Array.isArray(window.CHARACTER_DATABASE) ? window.CHARACTER_DATABASE : [];
  const list = document.getElementById("item-list");
  const detail = document.getElementById("item-detail");
  const statusFilters = document.getElementById("status-filters");
  const categorySelect = document.getElementById("category-select");
  const editionSelect = document.getElementById("edition-select");
  const noteSearch = document.getElementById("notebook-search");
  const latestEdition = items.map(item => item.edition).filter(Boolean).sort().at(-1);
  const visibleCount = document.getElementById("visible-count");
  const noResults = document.getElementById("no-results");
  const menuButton = document.getElementById("menu-button");
  const sidebar = document.getElementById("sidebar");
  const databaseSearch = document.getElementById("database-search");
  const databaseKind = document.getElementById("database-kind");
  const databaseRandom = document.getElementById("database-random");
  const databasePager = document.getElementById("database-pager");
  const previousPage = document.getElementById("database-previous");
  const nextPage = document.getElementById("database-next");
  const pageInput = document.getElementById("database-page");
  const characterList = document.getElementById("character-list");
  const characterDetail = document.getElementById("character-detail");
  const databaseNoResults = document.getElementById("database-no-results");
  const databaseVisibleCount = document.getElementById("database-visible-count");

  const STATUS_LABELS = { "持续追踪": "Ongoing", "已整理": "Reviewed" };
  const CATEGORY_LABELS = {
    "字源与字形": "Etymology & graph forms",
    "字书与校勘": "Dictionaries & textual criticism",
    "编码与标准": "Encoding & standards",
    "IDS 与字库": "IDS & fonts",
    "数据库方法": "Database methods",
    "音韵与读音": "Phonology & readings",
    "词义与词源": "Lexical meaning & etymology",
    "地名与专名": "Place names & proper names",
    "其他问题": "Other questions",
  };
  const THREAD_LABELS = {
    "我注意到": "Observation",
    "我目前认为": "Current reading",
    "我继续推测": "Working hypotheses",
    "我接下来需要": "Next checks",
  };

  let activeStatus = "all";
  let activeCategory = "all";
  let selectedId = items[0] ? items[0].id : null;
  let selectedCharacterId = characters[0] ? characters[0].id : null;
  const pageSize = 40;
  let pageNumber = 1;
  let matchingCharacters = characters;
  const headwords = new Map();
  const searchableText = new Map();
  for (const entry of characters) {
    for (const form of [entry.character, ...(entry.aliases || [])]) {
      headwords.set(form, entry);
      headwords.set("u+" + form.codePointAt(0).toString(16), entry);
    }
    searchableText.set(entry, searchableCharacterText(entry));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function trustedHttpUrl(value) {
    try {
      const url = new URL(String(value));
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch (_error) {
      return "";
    }
  }

  function categoryLabel(value) {
    return CATEGORY_LABELS[value] || value || "Uncategorised";
  }

  function statusLabel(value) {
    return STATUS_LABELS[value] || value || "Ongoing";
  }

  function formatDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return String(value || "Unspecified");
    const date = new Date(`${value}T00:00:00Z`);
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
  }

  function filteredItems() {
    const term = noteSearch.value.trim().toLowerCase();
    return items.filter((item) => {
      const statusMatch = activeStatus === "all" || item.status === activeStatus;
      const categoryMatch = activeCategory === "all" || item.category === activeCategory;
      const editionMatch = editionSelect.value === "all" || (item.edition === latestEdition && item.change === editionSelect.value);
      if (!statusMatch || !categoryMatch || !editionMatch) return false;
      return !term || [item.title, item.id, item.glyph, item.related, item.question, item.provisional,
        ...item.thread.map(step => step.text), ...item.missing, ...item.sources,
        ...Object.values(item.character), categoryLabel(item.category)].join(" ").toLowerCase().includes(term);
    });
  }

  function renderCounts() {
    document.getElementById("count-all").textContent = items.length;
    document.getElementById("count-open").textContent = items.filter((item) => item.status === "持续追踪").length;
    document.getElementById("count-review").textContent = items.filter((item) => item.status === "已整理").length;
    for (const option of editionSelect.options) {
      if (option.value === "all") continue;
      const count = items.filter(item => item.edition === latestEdition && item.change === option.value).length;
      option.textContent += " (" + count + ")";
    }
  }

  function populateCategories() {
    [...new Set(items.map((item) => item.category))]
      .sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), "en"))
      .forEach((category) => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = categoryLabel(category);
        categorySelect.append(option);
      });
  }

  function statusClass(status) {
    return status === "持续追踪" ? "status status--open" : "status status--review";
  }

  function renderList() {
    const visible = filteredItems();
    visibleCount.textContent = `${visible.length} ${visible.length === 1 ? "entry" : "entries"}`;
    noResults.hidden = visible.length !== 0;
    if (!visible.some((item) => item.id === selectedId)) selectedId = visible[0]?.id || null;

    list.innerHTML = visible.map((item) => {
      const added = item.created_at || item.date;
      const updated = item.updated_at || item.date;
      return `
        <a class="item-row ${item.id === selectedId ? "is-selected" : ""}" href="#tracking/${escapeHtml(item.id)}" data-item-id="${escapeHtml(item.id)}" ${item.id === selectedId ? 'aria-current="true"' : ""}>
          <span class="glyph-box ${[...item.glyph].length > 1 ? "glyph-box--text" : ""}" aria-hidden="true">${escapeHtml(item.glyph)}</span>
          <span class="item-row__body">
            <span class="item-row__meta"><span>${escapeHtml(item.id)}</span><span>${escapeHtml(categoryLabel(item.category))}</span><span class="${statusClass(item.status)}">${escapeHtml(statusLabel(item.status))}</span></span>
            <span class="item-row__title" lang="zh-Hans">${escapeHtml(item.title)}</span>
            <span class="item-row__summary" lang="zh-Hans">${escapeHtml(item.summary)}</span>
            <span class="item-row__date">Added ${escapeHtml(formatDate(added))} · Updated ${escapeHtml(formatDate(updated))}</span>
          </span>
        </a>`;
    }).join("");

    const row = list.querySelector(".is-selected");
    if (row && (row.offsetTop < list.scrollTop || row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)) {
      list.scrollTop = row.offsetTop;
    }
  }

  function notebookForms(item) {
    const forms = item.forms || [];
    if (!forms.length) return "";
    const links = forms.map(c => {
      const target = headwords.get(c);
      return target
        ? `<a href="#database/${target.unicode}" title="${escapeHtml(target.title_english)}" class="character-link">${escapeHtml(c)}</a>`
        : escapeHtml(c);
    });
    return `<p class="related-glyphs" lang="zh-Hans">${links.join("　")}</p>`;
  }

  // Show the plates actually cited in the note, using the existing article
  // catalogue and image paths. Aliases can lead to the same article.
  function notebookExamples(item) {
    const cited = new Set(item.sources.join(" ").match(/\b\d+_\d+_\d+\b/g) || []);
    if (!cited.size) return "";
    const plates = [];
    for (const entry of new Set((item.forms || []).map(c => headwords.get(c)))) {
      for (const form of entry?.forms?.evolution || []) {
        if (!cited.has(form.catalogue_id)) continue;
        const caption = [form.dynasty, form.source].filter(Boolean).join(" · ");
        plates.push(`<a href="#database/${entry.unicode}" title="${escapeHtml(entry.title_english)}">
          <img src="${escapeHtml(form.image)}" alt="${escapeHtml(entry.character + ' · ' + form.script)}" />
          <span lang="zh-Hant">${escapeHtml(caption)}</span><small>${escapeHtml(form.catalogue_id)}</small></a>`);
      }
    }
    return plates.length ? `<div class="note-plates">${plates.join("")}</div>` : "";
  }

  function renderDetail() {
    const item = items.find((entry) => entry.id === selectedId);
    if (!item) {
      detail.innerHTML = '<p class="detail-empty">No research entry is available.</p>';
      return;
    }
    const sourceUrl = trustedHttpUrl(item.sourceUrl);
    const sourceLink = sourceUrl ? `<a class="source-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer">Open source document</a>` : "";
    const description = item.character;
    const points = description.codepoint !== "未单列" ? description.codepoint : "";
    const ids = description.ids !== "未单列" ? description.ids : "";
    const hasRecord = points || ids || description.note;
    const added = item.created_at || item.date;
    const updated = item.updated_at || item.date;
    detail.innerHTML = `
      <div class="detail-topline"><span>${escapeHtml(item.id)}</span><span>Added ${escapeHtml(formatDate(added))} · Updated ${escapeHtml(formatDate(updated))}</span></div>
      <div class="detail-title-row">
        <div class="detail-glyph ${[...item.glyph].length > 1 ? "detail-glyph--text" : ""}" aria-label="Related character ${escapeHtml(item.glyph)}">${escapeHtml(item.glyph)}</div>
        <div><div class="detail-tags"><span>${escapeHtml(categoryLabel(item.category))}</span><span class="${statusClass(item.status)}">${escapeHtml(statusLabel(item.status))}</span></div><h2 lang="zh-Hans">${escapeHtml(item.title)}</h2>${notebookForms(item)}</div>
      </div>
      <section class="detail-section"><h3>Question</h3><p class="question-text" lang="zh-Hans">${escapeHtml(item.question)}</p></section>
      ${notebookExamples(item)}
      <section class="detail-section"><h3>Research path</h3><ol class="thread-list">${item.thread.map((step) => `<li><span>${escapeHtml(THREAD_LABELS[step.label] || step.label)}</span><p lang="zh-Hans">${escapeHtml(step.text)}</p></li>`).join("")}</ol></section>
      <section class="finding-box"><div class="finding-box__label">Current position</div><p lang="zh-Hans">${escapeHtml(item.provisional)}</p></section>
      <section class="detail-section ${hasRecord ? "detail-grid" : ""}">
        <div><h3>Next checks</h3><ul class="plain-list" lang="zh-Hans">${item.missing.map((entry) => `<li>${escapeHtml(entry)}</li>`).join("")}</ul></div>
        ${hasRecord ? `<div><h3>Character record</h3><dl class="character-record">
          ${points ? `<div><dt>Unicode</dt><dd>${escapeHtml(points)}</dd></div>` : ""}
          ${ids ? `<div><dt>IDS</dt><dd lang="zh-Hans">${escapeHtml(ids)}</dd></div>` : ""}
          </dl><p class="record-note" lang="zh-Hans">${escapeHtml(description.note)}</p></div>` : ""}
      </section>
      <section class="detail-section sources-section"><h3>Source trail</h3><ul class="source-list" lang="zh-Hans">${item.sources.map((source) => `<li>${escapeHtml(source)}</li>`).join("")}</ul>${sourceLink}</section>`;
  }

  function searchableCharacterText(entry) {
    return [entry.character, ...(entry.aliases || []), entry.unicode, entry.title_english, entry.summary_english]
      .join(" ")
      .toLowerCase();
  }

  function unicodeNeighbours(entries, query, limit = 6) {
    const han = Array.from(query).find((value) => /\p{Script=Han}/u.test(value));
    if (!han) return [];
    const target = han.codePointAt(0);
    return entries
      .map((entry, index) => ({ entry, index, distance: Math.abs((Array.from(entry.character)[0]?.codePointAt(0) || 0) - target) }))
      .sort((left, right) => left.distance - right.distance || left.index - right.index)
      .slice(0, limit)
      .map(({ entry }) => entry);
  }

  function characterSearchState() {
    const rawQuery = databaseSearch.value.trim();
    const query = rawQuery.toLowerCase();
    const kind = databaseKind.value;
    const pool = kind === "all" ? characters : characters.filter((entry) => entry.kind === kind);
    if (!query) return { entries: pool, mode: "all" };

    const headword = headwords.get(query);
    if (headword && (kind === "all" || headword.kind === kind)) {
      return { entries: [headword], mode: "exact", rawQuery };
    }

    const findText = (term) => pool.filter((entry) => searchableText.get(entry).includes(term));
    const matches = findText(query);
    if (matches.length) return { entries: matches, mode: "exact", rawQuery };

    if (/\p{Script=Han}/u.test(rawQuery)) {
      return { entries: unicodeNeighbours(pool, rawQuery), mode: "unicode", rawQuery };
    }

    if (/^[a-z]+(?:[\s'-][a-z]+)*$/i.test(rawQuery)) {
      // Prefix matches are monotonic, so even a long pasted query takes few scans.
      let low = 3;
      let high = query.length - 1;
      let best;
      while (low <= high) {
        const length = Math.floor((low + high) / 2);
        const fallbackQuery = query.slice(0, length).trimEnd();
        const entries = findText(fallbackQuery);
        if (entries.length) {
          if (fallbackQuery.length >= 3) best = { entries, mode: "truncated", rawQuery, fallbackQuery };
          low = length + 1;
        } else high = length - 1;
      }
      if (best) return best;
    }

    return { entries: [], mode: "none", rawQuery };
  }

  function renderDatabaseCounts() {
    const variants = characters.filter((entry) => entry.kind === "variant").length;
    document.getElementById("database-count").textContent = characters.length.toLocaleString("en");
    document.getElementById("database-etymology-count").textContent = (characters.length - variants).toLocaleString("en");
    document.getElementById("database-variant-count").textContent = variants.toLocaleString("en");
  }

  function renderCharacterList(selected) {
    const state = characterSearchState();
    matchingCharacters = state.entries;
    const count = matchingCharacters.length;
    const isSuggestion = state.mode === "unicode" || state.mode === "truncated";
    databaseVisibleCount.textContent = `${count.toLocaleString("en")} ${isSuggestion ? "suggested" : count === 1 ? "record" : "records"}`;
    databaseNoResults.hidden = !["unicode", "truncated", "none"].includes(state.mode);
    if (state.mode === "unicode") {
      databaseNoResults.textContent = `No exact matches for “${state.rawQuery}”. Showing nearby Unicode records.`;
    } else if (state.mode === "truncated") {
      databaseNoResults.textContent = `No exact matches for “${state.rawQuery}”. Showing results for “${state.fallbackQuery}”.`;
    } else if (state.mode === "none") {
      databaseNoResults.textContent = `No exact matches for “${state.rawQuery}”.`;
    }
    const index = Math.max(0, matchingCharacters.indexOf(selected));
    const entry = matchingCharacters[index];
    selectedCharacterId = entry?.id || null;
    pageNumber = Math.floor(index / pageSize) + 1;
    const pages = Math.ceil(count / pageSize);
    databasePager.hidden = pages <= 1;
    previousPage.disabled = pageNumber === 1;
    nextPage.disabled = pageNumber >= pages;
    pageInput.value = pageNumber;
    document.getElementById("database-page-count").textContent = `/ ${pages}`;
    const start = (pageNumber - 1) * pageSize;
    const visible = matchingCharacters.slice(start, start + pageSize);
    characterList.innerHTML = visible.map((entry) => `
      <a class="character-row ${entry.id === selectedCharacterId ? "is-selected" : ""}" href="#database/${escapeHtml(entry.unicode)}" data-character-id="${escapeHtml(entry.id)}" ${entry.id === selectedCharacterId ? 'aria-current="true"' : ""}>
        <span class="character-row__glyph" lang="zh-Hans">${escapeHtml(entry.character)}</span>
        <span><strong>${entry.aliases?.includes(state.rawQuery) ? `${escapeHtml(state.rawQuery)} → See ${escapeHtml(entry.character)}` : escapeHtml(entry.title_english)}</strong>
          <small>${escapeHtml(entry.unicode)} · ${entry.kind === "variant" ? "Variant" : "Etymology"}</small></span>
      </a>`).join("");

    const row = characterList.querySelector(".is-selected");
    if (row && (row.offsetTop < characterList.scrollTop || row.offsetTop + row.offsetHeight > characterList.scrollTop + characterList.clientHeight)) {
      characterList.scrollTop = row.offsetTop;
    }
    return entry;
  }

  function characterAnchor(c, className = "character-link") {
    const target = window.CHARACTER_INDEX.get(c);
    if (!target) return escapeHtml(c);
    return `<a href="#database/${target.unicode}" class="${className}" title="${escapeHtml(target.title_english)}" lang="zh-Hans">${escapeHtml(c)}</a>`;
  }

  function linkedText(value, targets, mode = "first") {
    if (!targets.length) return escapeHtml(value);
    const links = new Set();
    for (const c of targets) {
      let first = -1;
      for (let i = value.indexOf(c); i >= 0; i = value.indexOf(c, i + c.length)) {
        if (first < 0) first = i;
        const left = value.slice(Math.max(0, i - 55), i);
        if (mode === "chinese") {
          // Link the actual “see” clause. The same glyph can recur in quotes,
          // in the radical name or throughout the rest of the article.
          const cue = /(?:参|參|详下?“|分见|见上条|见前“|(?<!足)见“)[^。！？；）]{0,23}$/u;
          if ((cue.test(left) && value[i + c.length] !== "部") ||
              /^.{0,4}互参/u.test(value.slice(i))) links.add(i);
        } else if (mode === "english" && /\b(?:see|compare|consult|refer to|entry for|entries for)\b[^.!?。]{0,42}$/iu.test(left)) {
          links.add(i);
          first = -1;
          break;
        }
      }
      if (first >= 0 && mode !== "chinese") links.add(first);
    }
    let html = "", offset = 0;
    for (const i of [...links].sort((a, b) => a - b)) {
      const c = String.fromCodePoint(value.codePointAt(i));
      html += escapeHtml(value.slice(offset, i)) + characterAnchor(c);
      offset = i + c.length;
    }
    return html + escapeHtml(value.slice(offset));
  }

  function referenceLine(label, targets) {
    if (!targets.length) return "";
    return `<div class="reference-line"><span>${label}</span>${targets.map(c => characterAnchor(c)).join("")}</div>`;
  }

  function entryHeader(entry) {
    const variant = entry.kind === "variant";
    const aliases = entry.aliases || [];
    const query = databaseSearch.value.trim();
    const redirected = aliases.includes(query);
    const matched = redirected ? [query] : aliases;
    const neighbours = [...new Set(entry.relations.map(link => link.base === entry.character ? link.form : link.base))];
    const links = [
      matched.length ? `<div class="reference-line"><span lang="zh-Hans">${escapeHtml(matched.join(" · "))}</span><span>See</span>${characterAnchor(entry.character)}</div>` : "",
      referenceLine("See also", entry.seeAlso),
      referenceLine("Referenced by", entry.citedBy)
    ].join("");
    return `<header class="character-record-header">
      <div class="character-record-glyph" lang="zh-Hans">${escapeHtml(entry.character)}</div>
      <div><p class="record-kicker">${escapeHtml(entry.unicode)} · ${variant ? "Variant relation" : "Full etymology"}</p>
      <h2>${escapeHtml(entry.title_english)}</h2>
      <p>${linkedText(entry.summary_english, variant ? neighbours : [])}</p>
      ${links ? `<div class="record-crosslinks">${links}</div>` : ""}</div>
    </header>`;
  }

  function renderRelationGraph(entry) {
    const links = entry.relations;
    const node = c => {
      const {unicode, kind} = window.CHARACTER_INDEX.get(c);
      const active = c === entry.character;
      const label = active ? "Current entry" : kind === "etymology" ? "Full etymology" : "Variant relation";
      const body = `<span lang="zh-Hans">${escapeHtml(c)}</span><small>${unicode}</small>`;
      return active ? `<div class="relation-node current" aria-label="${label}">${body}</div>`
        : `<a class="relation-node" href="#database/${unicode}" title="${label}">${body}</a>`;
    };
    const rows = links.map(link => {
      const {base, form, type, sources, note} = link;
      const citations = sources.map(([left, right]) =>
        `<div class="catalogue-pair"><span>${escapeHtml(base)}　${escapeHtml(left)}</span><span>${escapeHtml(form)}　${escapeHtml(right)}</span></div>`
      ).join("");
      return `<li>
        <div class="relation-line">${node(base)}
          <span class="relation-connector">${escapeHtml(window.RELATION_LABELS[type])}</span>
          ${node(form)}
        </div>
        ${links.length > 1 && note ? `<p class="relation-scope">${escapeHtml(note)}</p>` : ""}
        ${citations}
      </li>`;
    }).join("");
    const hasTVAR = links.some(link => link.sources.some(([, right]) => right.startsWith("TVAR-")));
    return `<section class="database-section" id="kinship">
      <div class="section-heading"><div><p class="eyebrow">VARIANT RELATIONS</p><h3>Linked forms</h3></div>
      <p>${links.length} ${links.length === 1 ? "connection" : "connections"}</p></div>
      <ul class="relation-diagram">${rows}</ul>
      <p class="source-note">Catalogue references · GHZR <span lang="zh-Hans">《汉语大字典》</span> (2nd ed.)${hasTVAR ? " · TVAR <span lang=\"zh-Hant\">《異體字字典》</span>" : ""}</p>
    </section>`;
  }

  // Preserve the original layout and outlines. Only single, indexed characters
  // can be link targets, including SVG images identified by their <title>.
  function linkDiagram(entry) {
    const svg = characterDetail.querySelector(".kinship-graph svg");
    if (!svg) return;
    svg.setAttribute("role", "group");
    for (const glyph of svg.querySelectorAll("text, image")) {
      const c = glyph.textContent.trim();
      const target = headwords.get(c);
      if (!target || target === entry) continue;
      const link = document.createElementNS(svg.namespaceURI, "a");
      link.setAttribute("href", "#database/" + target.unicode);
      link.setAttribute("aria-label", "See " + target.character + " " + target.unicode);
      glyph.replaceWith(link);
      link.append(glyph);
    }
  }

  function renderCharacterDetail() {
    const entry = characters.find((value) => value.id === selectedCharacterId);
    if (!entry) {
      characterDetail.innerHTML = '<p class="detail-empty">No character record is available.</p>';
      return;
    }
    if (entry.kind === "variant") {
      characterDetail.innerHTML = entryHeader(entry) + renderRelationGraph(entry);
      return;
    }
    const graphs = entry.forms?.kinship_graphs || [];
    const graph = graphs[0];
    const evolution = entry.forms?.evolution || [];
    const etymology = entry.etymology || {};
    const english = (etymology.explanation_english || []).join("\n");
    const paragraphs = linkedText(english, entry.seeAlso, "english").split("\n");
    const related = [...new Set(entry.relations.map(link => link.base === entry.character ? link.form : link.base))];
    characterDetail.innerHTML = `${entryHeader(entry)}

      <section class="database-section" id="kinship">
        <div class="section-heading"><div><p class="eyebrow">VARIANT RELATIONS</p><h3>Kinship diagram of variants <span lang="zh-Hant">異體字圖譜</span></h3></div><p>${escapeHtml(graph?.forms?.length || 0)} rendered forms</p></div>
        ${graph ? `<div class="graph-caption"><strong lang="zh-Hans">${escapeHtml(graph.label)}</strong>${graph.gloss ? `<span lang="zh-Hans">${escapeHtml(graph.gloss)}</span>` : ""}</div><div class="kinship-graph">${graph.svg}</div>` : '<p class="database-empty">No graph was returned for this entry.</p>'}
        ${referenceLine("Related forms", related)}
      </section>

      <section class="database-section" id="etymology">
        <div class="section-heading"><div><p class="eyebrow">ETYMOLOGY</p><h3>Etymological account</h3></div><p lang="zh-Hans">${escapeHtml(etymology.pronunciation || "")}</p></div>
        <div class="etymology-reading">${paragraphs.map(paragraph => `<p>${paragraph}</p>`).join("")}</div>
        ${(etymology.bibliography || []).length ? `<div class="source-bibliography"><h4>References in the entry</h4><ul lang="zh-Hans">${etymology.bibliography.map((value) => `<li>${escapeHtml(value)}</li>`).join("")}</ul></div>` : ""}
        ${etymology.explanation_original ? `<details class="source-transcription"><summary>Chinese transcription (images omitted)</summary><p lang="zh-Hans">${linkedText(etymology.explanation_original, entry.seeAlso, "chinese")}</p></details>` : ""}
      </section>

      <section class="database-section" id="evolution">
        <div class="section-heading"><div><p class="eyebrow">HISTORICAL FORMS</p><h3>Evolution <span lang="zh-Hant">字形演化</span></h3></div><p>${evolution.length} images</p></div>
        <div class="evolution-grid">${evolution.map((form) => `
          <figure class="evolution-card">
            <div class="evolution-image"><img src="${escapeHtml(form.image)}" alt="${escapeHtml(entry.character)} — ${escapeHtml(form.dynasty)} ${escapeHtml(form.script)} form from ${escapeHtml(form.source)}" loading="lazy" /></div>
            <figcaption><strong lang="zh-Hant">${escapeHtml(form.dynasty || "Undated")} · ${escapeHtml(form.script || "Unclassified")}</strong><span lang="zh-Hant">${escapeHtml(form.source || "Source not named")}</span><small>${escapeHtml(form.catalogue_id)}</small></figcaption>
          </figure>`).join("")}</div>
      </section>`;
    linkDiagram(entry);
  }

  let renderedHash = "";

  function showCharacter(selected, action) {
    const entry = renderCharacterList(selected);
    renderCharacterDetail();
    if (!action) return;
    const state = { query: databaseSearch.value, kind: databaseKind.value };
    const hash = entry ? `#database/${entry.unicode}` : "#database";
    if (action === "push") history.pushState(state, "", hash);
    else history.replaceState(state, "", hash);
    renderedHash = hash;
  }

  function focusCharacter() {
    characterDetail.focus({ preventScroll: true });
    const top = characterDetail.getBoundingClientRect().top;
    if (window.matchMedia("(max-width: 820px)").matches || top < 0 || top > window.innerHeight - 180) {
      characterDetail.scrollIntoView({ block: "start" });
    }
  }

  function openCharacter(entry, clearSearch) {
    if (!entry) return;
    const resetsFilter = clearSearch && (databaseSearch.value || databaseKind.value !== "all");
    if (location.hash === `#database/${entry.unicode}` && !resetsFilter) {
      focusCharacter();
      return;
    }
    const transcription = characterDetail.querySelector(".source-transcription")?.open;
    if (transcription || history.state?.transcription) history.replaceState({ ...history.state, transcription }, "");
    if (clearSearch) {
      databaseSearch.value = "";
      databaseKind.value = "all";
    }
    showCharacter(entry, "push");
    focusCharacter();
  }

  function changePage(page) {
    const entry = matchingCharacters[(page - 1) * pageSize];
    if (!entry || page === pageNumber) {
      pageInput.value = pageNumber;
      return;
    }
    showCharacter(entry, "push");
  }

  function refreshNotebook(action) {
    statusFilters.querySelectorAll("[data-filter]").forEach(button => {
      const active = button.dataset.filter === activeStatus;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderList();
    renderDetail();
    if (!action) return;
    const hash = selectedId ? "#tracking/" + selectedId : "#tracking";
    const state = { status: activeStatus, category: activeCategory, edition: editionSelect.value, term: noteSearch.value };
    if (action === "push" && location.hash !== hash) history.pushState(state, "", hash);
    else history.replaceState(state, "", hash);
    renderedHash = hash;
  }

  function focusNote() {
    detail.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 820px)").matches || detail.getBoundingClientRect().top < 0) {
      detail.scrollIntoView({ block: "start" });
    }
  }

  function renderRoute() {
    renderedHash = window.location.hash;
    const [requested, code] = renderedHash.slice(1).split("/");
    const route = ["home", "database", "tracking"].includes(requested) ? requested : "database";
    document.querySelectorAll("[data-view]").forEach((view) => { view.hidden = view.dataset.view !== route; });
    document.querySelectorAll("[data-route]").forEach((link) => {
      const active = link.dataset.route === route;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    sidebar.classList.remove("is-open");
    menuButton.setAttribute("aria-expanded", "false");
    if (route === "tracking") {
      const state = history.state || {};
      activeStatus = state.status || "all";
      activeCategory = categorySelect.value = state.category || "all";
      editionSelect.value = state.edition || "all";
      noteSearch.value = state.term || "";
      selectedId = code;
      refreshNotebook();
      if (code && !history.state) focusNote();
    }
    if (route === "database") {
      const entry = headwords.get(code?.toLowerCase());
      const unmatched = !entry && /^U\+[0-9a-f]{4,6}$/i.test(code) ? code : "";
      databaseSearch.value = history.state?.query ?? unmatched;
      databaseKind.value = history.state?.kind ?? "all";
      showCharacter(entry);
      const transcription = characterDetail.querySelector(".source-transcription");
      if (transcription && history.state?.transcription) transcription.open = true;
      if (entry && !history.state) focusCharacter();
    }
  }

  statusFilters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    activeStatus = button.dataset.filter;
    refreshNotebook("replace");
  });
  categorySelect.addEventListener("change", () => { activeCategory = categorySelect.value; refreshNotebook("replace"); });
  editionSelect.addEventListener("change", () => refreshNotebook("replace"));
  noteSearch.addEventListener("input", event => { if (!event.isComposing) refreshNotebook("replace"); });
  noteSearch.addEventListener("compositionend", () => refreshNotebook("replace"));
  noteSearch.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing && selectedId) focusNote();
  });
  list.addEventListener("click", event => {
    const link = event.target.closest("[data-item-id]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    selectedId = link.dataset.itemId;
    refreshNotebook("push");
    focusNote();
  });
  databaseSearch.addEventListener("input", (event) => {
    if (!event.isComposing) showCharacter(null, "replace");
  });
  databaseSearch.addEventListener("compositionend", () => showCharacter(null, "replace"));
  databaseSearch.addEventListener("keydown", (event) => {
    if (!event.isComposing && event.key === "Enter" && selectedCharacterId) focusCharacter();
  });
  databaseKind.addEventListener("change", () => showCharacter(null, "replace"));
  databaseRandom.addEventListener("click", () => {
    openCharacter(characters[Math.floor(Math.random() * characters.length)], true);
  });
  previousPage.addEventListener("click", () => changePage(pageNumber - 1));
  nextPage.addEventListener("click", () => changePage(pageNumber + 1));
  pageInput.addEventListener("focus", () => pageInput.select());
  pageInput.addEventListener("change", () => changePage(Number(pageInput.value)));
  pageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") changePage(Number(pageInput.value));
    if (event.key === "Escape") pageInput.value = pageNumber;
  });
  document.querySelector(".database-layout").addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#database/"]');
    if (!link) return;
    const entry = headwords.get(link.getAttribute("href").split("/")[1].toLowerCase());
    if (!entry) return;
    event.preventDefault();
    openCharacter(entry, !characterList.contains(link) || entry.aliases?.includes(databaseSearch.value.trim()));
  });
  menuButton.addEventListener("click", () => {
    const open = sidebar.classList.toggle("is-open");
    menuButton.setAttribute("aria-expanded", String(open));
  });
  window.addEventListener("popstate", renderRoute);
  window.addEventListener("hashchange", () => {
    if (window.location.hash !== renderedHash) renderRoute();
  });

  populateCategories();
  renderCounts();
  renderDatabaseCounts();
  renderRoute();
})();
