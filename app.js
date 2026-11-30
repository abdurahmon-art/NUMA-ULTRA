"use strict";

const $ = (selector) => document.querySelector(selector);

const dayInput = $("#day");
const searchInput = $("#search");
const form = $("#entry");
const statusLine = $("#status");

// Avvalgi NUMA versiyasidagi yozuvlar bilan mos.
const storagePrefix = "numa.personal.expense.";

const colors = new Map([
  ["Ovqat", "#76509e"],
  ["Transport", "#bc9bd6"],
  ["Xarid", "#936ab7"],
  ["O‘qish", "#d8c4e8"],
  ["Aloqa", "#624182"],
  ["Boshqa", "#ab89c5"]
]);

const weekdayNames = ["Ya", "Du", "Se", "Cho", "Pa", "Ju", "Sha"];

let selectedEntries = [];

function localDay(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function money(amount) {
  const digits = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${digits} so‘m`;
}

function element(tag, text = "", className = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = className;
  return item;
}

function categoryColor(category) {
  return colors.get(category) || colors.get("Boshqa");
}

// Tanlangan kun bilan tugaydigan 7 kunlik yozuvlarni oladi.
function readWeek(lastDay) {
  const date = new Date(lastDay + "T12:00:00");
  date.setDate(date.getDate() - 6);

  const days = new Map();

  for (let index = 0; index < 7; index++) {
    days.set(localDay(date), {
      label: weekdayNames[date.getDay()],
      total: 0n,
      entries: []
    });

    date.setDate(date.getDate() + 1);
  }

  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key || !key.startsWith(storagePrefix)) continue;

    const entryDate = key.slice(storagePrefix.length).split(".")[0];
    const selected = days.get(entryDate);
    if (!selected) continue;

    const entry = JSON.parse(localStorage.getItem(key));

    if (
      !entry ||
      !Number.isSafeInteger(entry.amount) ||
      entry.amount <= 0 ||
      typeof entry.title !== "string" ||
      typeof entry.category !== "string"
    ) {
      throw new Error("Xarajat yozuvini o‘qib bo‘lmadi.");
    }

    selected.total += BigInt(entry.amount);
    selected.entries.push(entry);
  }

  return days;
}

function searchable(text) {
  return text.toLocaleLowerCase().replace(/[ʻ‘’ʼ\`]/g, "'");
}

function drawList() {
  const query = searchable(searchInput.value.trim());

  const visible = selectedEntries.filter((entry) => {
    return searchable(entry.title + " " + entry.category).includes(query);
  });

  const list = $("#transactions");
  list.replaceChildren();

  for (const entry of visible) {
    const row = element("tr");
    const nameCell = element("td", entry.title);
    const categoryCell = element("td");
    const amountCell = element("td", money(entry.amount));

    const tag = element("span", entry.category, "category-tag");
    tag.style.setProperty("--ink", categoryColor(entry.category));

    categoryCell.append(tag);
    row.append(nameCell, categoryCell, amountCell);
    list.append(row);
  }

  const empty = $("#empty");
  empty.hidden = visible.length > 0;
  empty.textContent = selectedEntries.length
    ? "Bu qidiruvga mos xarajat topilmadi."
    : "Bu kun uchun hali xarajat yozilmagan.";
}

function drawCategories(entries, total) {
  const amounts = new Map();

  for (const entry of entries) {
    const previous = amounts.get(entry.category) || 0n;
    amounts.set(entry.category, previous + BigInt(entry.amount));
  }

  $("#category-count").textContent = amounts.size;

  const list = $("#breakdown");
  list.replaceChildren();

  const sorted = [...amounts].sort((a, b) => Number(b[1] - a[1]));
  const sectors = [];
  let cumulative = 0n;

  for (const [category, amount] of sorted) {
    const color = categoryColor(category);
    const start = Number(cumulative * 36000n / total) / 100;

    cumulative += amount;

    const end = Number(cumulative * 36000n / total) / 100;
    sectors.push(`${color} ${start}deg ${end}deg`);

    const row = element("li");
    const dot = element("span", "", "dot");
    dot.style.background = color;

    row.append(
      dot,
      element("span", category),
      element("strong", money(amount))
    );

    list.append(row);
  }

  $("#ring").style.background = sectors.length
    ? `conic-gradient(${sectors.join(", ")})`
    : "";
}

function drawWeek(days) {
  let maximum = 0n;
  let total = 0n;

  for (const day of days.values()) {
    if (day.total > maximum) maximum = day.total;
    total += day.total;
  }

  const chart = $("#week");
  chart.replaceChildren();

  for (const [date, day] of days) {
    const column = element("div", "", "chart-day");

    column.title = `${date} · ${money(day.total)}`;
    column.setAttribute("role", "img");
    column.setAttribute("aria-label", column.title);

    const area = element("div", "", "bar-area");
    const bar = element("div", "", "bar");
    const height = maximum ? Number(day.total * 100n / maximum) : 0;

    bar.style.height = `${height}%`;
    area.append(bar);
    column.append(area, element("small", day.label));
    chart.append(column);
  }

  $("#week-total").textContent = money(total);
}

function render() {
  if (!dayInput.value) dayInput.value = localDay();

  const date = dayInput.value;
  const selectedDate = new Date(date + "T12:00:00");

  $("#date-caption").textContent = new Intl.DateTimeFormat("uz-Latn-UZ", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(selectedDate);

  $("#daily-heading").textContent = date === localDay()
    ? "Bugungi xarajat"
    : "Tanlangan kundagi xarajat";

  try {
    const days = readWeek(date);
    const current = days.get(date);

    selectedEntries = current.entries.sort((a, b) => b.created - a.created);

    $("#balance").textContent = money(current.total);
    $("#count").textContent = `${selectedEntries.length} ta xarajat`;

    drawList();
    drawCategories(selectedEntries, current.total);
    drawWeek(days);
    return true;
  } catch {
    selectedEntries = [];
    $("#transactions").replaceChildren();
    $("#empty").hidden = true;
    $("#balance").textContent = "—";
    $("#count").textContent = "Yozuvlarni o‘qib bo‘lmadi";
    $("#ring").style.background = "";
    $("#breakdown").replaceChildren();
    $("#category-count").textContent = "—";
    $("#week").replaceChildren();
    $("#week-total").textContent = "—";
    statusLine.textContent = "Brauzerda saqlangan daftarni o‘qib bo‘lmadi.";
    return false;
  }
}

function selectDay(date) {
  dayInput.value = date;
  searchInput.value = "";
  statusLine.textContent = "";
  render();
}

function shiftDay(offset) {
  const date = new Date(dayInput.value + "T12:00:00");
  date.setDate(date.getDate() + offset);
  selectDay(localDay(date));
}

$("#previous").addEventListener("click", () => shiftDay(-1));
$("#next").addEventListener("click", () => shiftDay(1));
$("#today").addEventListener("click", () => selectDay(localDay()));

dayInput.addEventListener("change", () => {
  selectDay(dayInput.value || localDay());
});

searchInput.addEventListener("input", drawList);

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const fields = form.elements;
  fields.title.value = fields.title.value.trim();

  if (!form.reportValidity()) return;

  const entry = {
    title: fields.title.value,
    amount: fields.amount.valueAsNumber,
    category: fields.category.value,
    created: Date.now()
  };

  try {
    const id = crypto.getRandomValues(new Uint32Array(2)).join("-");
    const key = `${storagePrefix}${dayInput.value}.${id}`;
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    statusLine.textContent =
      "Saqlab bo‘lmadi. Brauzerda mahalliy saqlashga ruxsat borligini tekshir.";
    return;
  }

  fields.amount.value = "";
  fields.title.value = "";
  searchInput.value = "";

  if (render()) {
    statusLine.textContent = `${entry.title} — ${money(entry.amount)} saqlandi.`;
  }

  fields.amount.focus();
});

// Shu daftar boshqa oynada ochiq bo‘lsa, yozuvlar yangilanadi.
window.addEventListener("storage", (event) => {
  if (event.key === null || event.key.startsWith(storagePrefix)) {
    render();
  }
});

// Faqat 3D bezak harakatlanadi. Summa va yozuvlar joyida turadi.
const hero = $("#hero");
const sculpture = $(".sculpture");

hero.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const box = hero.getBoundingClientRect();
  const position = (event.clientX - box.left) / box.width;
  sculpture.style.setProperty("--angle", `${position * 16 - 8}deg`);
});

hero.addEventListener("pointerleave", () => {
  sculpture.style.removeProperty("--angle");
});

selectDay(localDay());