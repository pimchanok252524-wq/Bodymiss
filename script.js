/* ==========================================================
   Body Scent — script.js (shared by every page)
   Each section runs only if its elements exist on the page:
     product.html : #filter-bar, #product-list
     order.html   : #orderForm, #customerName, #contact, #items, #total, #note
     admin.html   : #ordersTable tbody
   ========================================================== */

var APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbx1pP2fiHwhUMpJVjszcBBll-7fTyryVxTJHNc_p4sImrvYMIBt4H0sVg_rllfHkcek/exec';

var SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vR4e9oeJGhql9420FQjneK2UUZ1HFvwekyS4wKYyP_p7hmAygb-T37CSvplyHuBKs8HkfW19TGO_1DU/pub?gid=0&single=true&output=csv';

var MOODS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'fresh', label: 'Fresh' },
  { key: 'sweet', label: 'Sweet' },
  { key: 'confident', label: 'Confident' },
  { key: 'romance', label: 'Romance' }
];

var TYPE_LABELS = { spray: 'น้ำหอมฉีดตัว', rollon: 'โรลออน' };

document.addEventListener('DOMContentLoaded', function () {
  if (document.getElementById('product-list')) initProductPage();
  if (document.getElementById('orderForm')) initOrderPage();
  if (document.getElementById('ordersTable')) initAdminPage();
});

/* ---------- Helpers ---------- */

function formatPrice(n) {
  return Number(n).toLocaleString('th-TH') + ' บาท';
}

function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/* ==========================================================
   1) product.html
   ========================================================== */

function initProductPage() {
  var list = document.getElementById('product-list');
  var bar = document.getElementById('filter-bar');
  var products = [];

  var validMoods = MOODS.map(function (m) { return m.key; });
  var requested = new URLSearchParams(window.location.search).get('mood');
  var currentMood = requested && validMoods.indexOf(requested.toLowerCase()) !== -1
    ? requested.toLowerCase()
    : 'all';

  function renderFilters() {
    bar.textContent = '';
    MOODS.forEach(function (m) {
      var btn = el('button', 'filter-btn', m.label);
      btn.type = 'button';
      btn.setAttribute('data-mood', m.key === 'all' ? '' : m.key);
      if (m.key === currentMood) btn.classList.add('is-active');
      if (m.key !== 'all') {
        var dot = el('span', 'mood-dot');
        btn.insertBefore(dot, btn.firstChild);
      }
      btn.addEventListener('click', function () {
        currentMood = m.key;
        renderFilters();
        renderProducts();
      });
      bar.appendChild(btn);
    });
  }

  function buildCard(p) {
    var card = el('article', 'product-card');
    card.setAttribute('data-mood', p.mood);

    var imgWrap = el('div', 'product-card__image');
    var img = document.createElement('img');
    img.src = p.image;
    img.alt = p.name;
    img.loading = 'lazy';
    imgWrap.appendChild(img);

    var body = el('div', 'product-card__body');

    var mood = el('div', 'product-card__mood');
    mood.appendChild(el('span', 'mood-dot'));
    mood.appendChild(document.createTextNode(p.mood.charAt(0).toUpperCase() + p.mood.slice(1)));

    var name = el('h3', 'product-card__name', p.name);
    var meta = el('div', 'product-card__meta', p.size ? p.size : (TYPE_LABELS[p.type] || ''));
    var desc = el('p', 'product-card__desc', p.description || '');

    var footer = el('div', 'product-card__footer');
    footer.appendChild(el('span', 'price', formatPrice(p.price)));

    // item name sent to the order page: name + size (e.g. "น้ำหอมฉีดตัว Fresh เล็ก 30ml")
    var itemLabel = p.size ? p.name + ' ' + p.size : p.name;
    var params = new URLSearchParams({ item: itemLabel, price: p.price });
    var buy = el('a', 'btn btn--small', 'สั่งซื้อ');
    buy.href = 'order.html?' + params.toString();
    footer.appendChild(buy);

    body.appendChild(mood);
    body.appendChild(name);
    body.appendChild(meta);
    body.appendChild(desc);
    body.appendChild(footer);

    card.appendChild(imgWrap);
    card.appendChild(body);
    return card;
  }

  function renderProducts() {
    list.textContent = '';
    var shown = products.filter(function (p) {
      return currentMood === 'all' || p.mood === currentMood;
    });
    if (shown.length === 0) {
      list.appendChild(el('p', 'text-center', 'ยังไม่มีสินค้าในหมวดนี้'));
      return;
    }
    shown.forEach(function (p) { list.appendChild(buildCard(p)); });
  }

  renderFilters();

  fetch('products.json')
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (data) {
      products = data;
      renderProducts();
    })
    .catch(function (error) {
      console.error(error);
      list.textContent = '';
      list.appendChild(el('p', 'text-center form-message--error', 'โหลดข้อมูลสินค้าไม่สำเร็จ กรุณารีเฟรชหน้านี้อีกครั้ง'));
    });
}

/* ==========================================================
   2) order.html
   ========================================================== */

function initOrderPage() {
  var form = document.getElementById('orderForm');
  var params = new URLSearchParams(window.location.search);

  // Fill BOTH fields from the URL as soon as the page loads
  var itemParam = params.get('item');
  var priceParam = params.get('price');
  if (itemParam !== null) document.getElementById('items').value = itemParam;
  if (priceParam !== null) document.getElementById('total').value = priceParam;

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var payload = {
      customerName: document.getElementById('customerName').value.trim(),
      contact: document.getElementById('contact').value.trim(),
      items: document.getElementById('items').value.trim(),
      total: document.getElementById('total').value.trim(),
      note: document.getElementById('note').value.trim()
    };

    var submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    .then(() => { window.location.href = 'thankyou.html'; })
    .catch(error => {
      console.error(error);
      alert('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
      if (submitBtn) submitBtn.disabled = false;
    });
  });
}

/* ==========================================================
   3) admin.html
   ========================================================== */

// Minimal CSV parser: handles quoted fields, commas and newlines inside
// quotes, and "" as an escaped quote. Returns an array of rows (arrays).
function parseCSV(text) {
  var rows = [];
  var row = [];
  var field = '';
  var inQuotes = false;

  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM

  for (var i = 0; i < text.length; i++) {
    var c = text[i];

    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }

  // last field / row (file without trailing newline)
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // drop fully empty rows
  return rows.filter(function (r) {
    return r.some(function (cell) { return cell.trim() !== ''; });
  });
}

function initAdminPage() {
  var tbody = document.querySelector('#ordersTable tbody');
  var COLS = 6;

  function showMessage(msg, isError) {
    tbody.textContent = '';
    var tr = document.createElement('tr');
    var td = el('td', isError ? 'form-message--error' : '', msg);
    td.colSpan = COLS;
    td.style.textAlign = 'center';
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  showMessage('กำลังโหลดข้อมูล...', false);

  fetch(SHEET_CSV_URL)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then(function (text) {
      var rows = parseCSV(text);

      // If the sheet has a header row (first cell has no digits, i.e. not a date), skip it
      if (rows.length && !/\d/.test(rows[0][0] || '')) rows.shift();

      if (rows.length === 0) {
        showMessage('ยังไม่มีคำสั่งซื้อ', false);
        return;
      }

      // Rows are appended at the bottom of the sheet, so reverse = newest first
      rows.reverse();

      tbody.textContent = '';
      rows.forEach(function (r) {
        var tr = document.createElement('tr');
        for (var i = 0; i < COLS; i++) {
          tr.appendChild(el('td', '', r[i] !== undefined ? r[i] : ''));
        }
        tbody.appendChild(tr);
      });
    })
    .catch(function (error) {
      console.error(error);
      showMessage('โหลดข้อมูลไม่สำเร็จ กรุณารีเฟรชหน้านี้อีกครั้ง', true);
    });
}
