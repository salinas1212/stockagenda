var DB_KEY = "stockagenda_app_db_v2";
var currentLang = localStorage.getItem("stockagenda_lang") || "es";
var selectedCatFilter = "all";
var selectedStatusFilter = "all";
var qrScanner = null;
var activeOrderSupplierId = null;

function demoData() {
  return {
    suppliers: [
      { id: "s1", name: "Distribuidora La Esquina", category: "Bebidas", phone: "5491155550001" },
      { id: "s2", name: "Lácteos Andina", category: "Lácteos y Heladera", phone: "5491155550002" }
    ],
    products: [
      {
        id: "p1", code: "7790895000997", name: "Gaseosa Coca-Cola 2.25 L",
        category: "bebidas", stock: 0, minStock: 6, cost: 2300, prevCost: 2300,
        supplierId: "s1", costChangeLabel: ""
      },
      {
        id: "p2", code: "7790070001122", name: "Leche Entera 1L",
        category: "lacteos", stock: 2, minStock: 6, cost: 1600, prevCost: 1450,
        supplierId: "s2", costChangeLabel: "$ 1.450 -> $ 1.600 (+10.3%)"
      },
      {
        id: "p3", code: "7790310004455", name: "Yerba Mate Playadito 1kg",
        category: "almacen", stock: 3, minStock: 5, cost: 3200, prevCost: 3000,
        supplierId: "s1", costChangeLabel: "$ 3.000 -> $ 3.200 (+6.7%)"
      }
    ]
  };
}

function loadDb() {
  try {
    var raw = localStorage.getItem(DB_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {}
  return demoData();
}

var db = loadDb();

function saveDb() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch (e) {}
}

function t(k) {
  if (typeof I18N !== "undefined") {
    if (I18N[currentLang] && I18N[currentLang][k]) {
      return I18N[currentLang][k];
    }
    if (I18N.es && I18N.es[k]) {
      return I18N.es[k];
    }
  }
  return k;
}

function catName(id) {
  if (typeof CATEGORIES !== "undefined") {
    var i;
    for (i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === id) {
        return CATEGORIES[i][currentLang] || CATEGORIES[i].es || id;
      }
    }
  }
  return id;
}

function supName(id) {
  var i;
  for (i = 0; i < db.suppliers.length; i++) {
    if (db.suppliers[i].id === id) {
      return db.suppliers[i].name;
    }
  }
  return t("noSupplier");
}

function findSupplierById(id) {
  var i;
  for (i = 0; i < db.suppliers.length; i++) {
    if (db.suppliers[i].id === id) {
      return db.suppliers[i];
    }
  }
  return null;
}

function buildOrderMessage(sup) {
  if (typeof buildSupplierOrderText === "function") {
    return buildSupplierOrderText(sup);
  }
  var lines = ["Hola " + sup.name + ", te paso pedido de reposición:"];
  var i;
  for (i = 0; i < db.products.length; i++) {
    var p = db.products[i];
    if (p.supplierId === sup.id && p.stock <= p.minStock) {
      var qty = Math.max(1, (p.minStock * 2) - p.stock);
      lines.push("- " + p.name + " (Stock actual: " + p.stock + ") -> Pedir: " + qty);
    }
  }
  return lines.join("\n");
}

function syncSupplierSelect() {
  if (typeof renderSupplierSelect === "function") {
    renderSupplierSelect();
    return;
  }
  var sel = document.getElementById("p-supplier");
  if (!sel) {
    return;
  }
  var html = '<option value="">' + t("noSupplier") + "</option>";
  var i;
  for (i = 0; i < db.suppliers.length; i++) {
    html += '<option value="' + db.suppliers[i].id + '">' + db.suppliers[i].name + "</option>";
  }
  sel.innerHTML = html;
}

function toast(msg) {
  var el = document.getElementById("toast");
  if (!el) {
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
  el.classList.add("show");
  setTimeout(function () {
    el.classList.remove("show");
    el.classList.add("hidden");
  }, 2000);
}

function statusOf(p) {
  if (p.stock <= 0) {
    return { code: "out", text: t("stOut"), cls: "badge-out" };
  }
  if (p.stock <= p.minStock) {
    return { code: "low", text: t("stLow"), cls: "badge-low" };
  }
  return { code: "ok", text: t("stOk"), cls: "badge-ok" };
}

function applyLang() {
  var i18nNodes = document.querySelectorAll("[data-i18n]");
  var i;
  for (i = 0; i < i18nNodes.length; i++) {
    var key = i18nNodes[i].getAttribute("data-i18n");
    if (key) {
      i18nNodes[i].textContent = t(key);
    }
  }

  var phNodes = document.querySelectorAll("[data-i18n-placeholder]");
  for (i = 0; i < phNodes.length; i++) {
    var phKey = phNodes[i].getAttribute("data-i18n-placeholder");
    if (phKey) {
      phNodes[i].setAttribute("placeholder", t(phKey));
    }
  }

  var langBtns = document.querySelectorAll(".lang-card");
  for (i = 0; i < langBtns.length; i++) {
    var btnLang = langBtns[i].getAttribute("data-lang");
    if (btnLang === currentLang) {
      langBtns[i].classList.add("active");
    } else {
      langBtns[i].classList.remove("active");
    }
  }

  renderCategoryPills();
  syncSupplierSelect();
  renderAll();
}

function renderCategoryPills() {
  var wrap = document.getElementById("inv-category-pills");
  if (wrap && typeof CATEGORIES !== "undefined") {
    var html = '<button type="button" class="pill ' + (selectedCatFilter === "all" ? "active" : "") + '" data-cat="all">' + t("allCat") + "</button>";
    var i;
    for (i = 0; i < CATEGORIES.length; i++) {
      var c = CATEGORIES[i];
      html += '<button type="button" class="pill ' + (selectedCatFilter === c.id ? "active" : "") + '" data-cat="' + c.id + '">' + catName(c.id) + "</button>";
    }
    wrap.innerHTML = html;

    var pillButtons = wrap.querySelectorAll(".pill");
    for (i = 0; i < pillButtons.length; i++) {
      pillButtons[i].addEventListener("click", function () {
        selectedCatFilter = this.getAttribute("data-cat");
        renderCategoryPills();
        renderInventory();
      });
    }
  }

  var formPills = document.getElementById("p-category-pills");
  var catInput = document.getElementById("p-category");
  if (formPills && typeof CATEGORIES !== "undefined") {
    var activeCat = (catInput && catInput.value) ? catInput.value : "almacen";
    var formHtml = "";
    var k;
    for (k = 0; k < CATEGORIES.length; k++) {
      var fc = CATEGORIES[k];
      formHtml += '<button type="button" class="pill ' + (fc.id === activeCat ? "active" : "") + '" data-pcat="' + fc.id + '">' + catName(fc.id) + "</button>";
    }
    formPills.innerHTML = formHtml;

    var formPillButtons = formPills.querySelectorAll(".pill");
    for (k = 0; k < formPillButtons.length; k++) {
      formPillButtons[k].addEventListener("click", function () {
        var chosen = this.getAttribute("data-pcat");
        if (catInput) {
          catInput.value = chosen;
        }
        var allFormPills = formPills.querySelectorAll(".pill");
        var j;
        for (j = 0; j < allFormPills.length; j++) {
          allFormPills[j].classList.remove("active");
        }
        this.classList.add("active");
      });
    }
  }
}

function renderHome() {
  var outCount = 0;
  var lowCount = 0;
  var i;
  for (i = 0; i < db.products.length; i++) {
    if (db.products[i].stock <= 0) {
      outCount++;
    } else if (db.products[i].stock <= db.products[i].minStock) {
      lowCount++;
    }
  }

  var critEl = document.getElementById("critical-summary");
  if (critEl) {
    critEl.textContent = outCount + " " + t("stOut").toLowerCase() + " · " + lowCount + " " + t("stLow").toLowerCase();
  }

  var restockEl = document.getElementById("home-restock-list");
  if (restockEl) {
    var restockHtml = "";
    for (i = 0; i < db.suppliers.length; i++) {
      var s = db.suppliers[i];
      var items = [];
      var j;
      for (j = 0; j < db.products.length; j++) {
        var prod = db.products[j];
        if (prod.supplierId === s.id && prod.stock <= prod.minStock) {
          items.push(prod);
        }
      }
      var subHtml = "";
      for (j = 0; j < items.length; j++) {
        var p = items[j];
        var st = statusOf(p);
        subHtml += '<div class="sub-item"><span>' + p.name + '</span><span class="badge ' + st.cls + '">' + st.text + "</span></div>";
      }
      restockHtml +=
        '<div class="list-box">' +
          '<div class="list-box-header">' +
            '<div>' +
              "<strong>" + s.name + "</strong>" +
              '<div class="muted">' + items.length + " items</div>" +
            "</div>" +
            '<div class="btn-group-sm">' +
              '<button type="button" class="btn btn-success btn-sm" onclick="quickWa(\'' + s.id + "')\">" + t("btnOpenWa") + "</button>" +
              '<button type="button" class="btn btn-secondary btn-sm" onclick="openOrderModal(\'' + s.id + "')\">" + t("btnCopyPedido") + "</button>" +
            "</div>" +
          "</div>" +
          subHtml +
        "</div>";
    }
    restockEl.innerHTML = restockHtml;
  }

  var changesEl = document.getElementById("home-cost-changes");
  if (changesEl) {
    var changed = [];
    for (i = 0; i < db.products.length; i++) {
      if (db.products[i].costChangeLabel) {
        changed.push(db.products[i]);
      }
    }
    if (changed.length) {
      var chHtml = "";
      for (i = 0; i < changed.length; i++) {
        var cp = changed[i];
        var cst = statusOf(cp);
        chHtml +=
          '<div class="sub-item">' +
            "<div>" +
              "<strong>" + cp.name + "</strong>" +
              '<div class="muted">' + cp.costChangeLabel + "</div>" +
            "</div>" +
            '<span class="badge ' + cst.cls + '">' + cst.text + "</span>" +
          "</div>";
      }
      changesEl.innerHTML = chHtml;
    } else {
      changesEl.innerHTML = '<p class="muted">-</p>';
    }
  }
}

function renderInventory() {
  var searchInput = document.getElementById("inv-search");
  var q = searchInput ? searchInput.value.trim().toLowerCase() : "";

  var countLabel = document.getElementById("inv-count-label");
  if (countLabel) {
    var word = db.products.length === 1 ? "producto" : "productos";
    countLabel.textContent = db.products.length + " " + word;
  }

  var list = [];
  var i;
  for (i = 0; i < db.products.length; i++) {
    var p = db.products[i];
    var matchText = !q || p.name.toLowerCase().indexOf(q) !== -1 || p.code.toLowerCase().indexOf(q) !== -1;
    var matchCat = selectedCatFilter === "all" || p.category === selectedCatFilter;
    var st = statusOf(p).code;
    var matchSt = selectedStatusFilter === "all" || st === selectedStatusFilter;
    if (matchText && matchCat && matchSt) {
      list.push(p);
    }
  }

  var cardsEl = document.getElementById("inventory-cards");
  if (!cardsEl) {
    return;
  }
  if (list.length) {
    var html = "";
    for (i = 0; i < list.length; i++) {
      var item = list[i];
      var badge = statusOf(item);
      html +=
        '<div class="list-box">' +
          '<div class="list-box-header">' +
            "<div>" +
              "<strong>" + item.name + "</strong>" +
              '<div class="muted">' + item.code + " · " + catName(item.category) + " · " + supName(item.supplierId) + "</div>" +
            "</div>" +
            '<div style="text-align:right">' +
              '<span class="badge ' + badge.cls + '">' + badge.text + "</span>" +
              '<div class="muted" style="margin-top:4px">Stock: <strong>' + item.stock + "</strong> · $ " + item.cost + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="btn-group-sm">' +
            '<button type="button" class="btn btn-secondary btn-sm" onclick="adjustStock(\'' + item.id + "', -1)\">-1</button>" +
            '<button type="button" class="btn btn-primary btn-sm" onclick="adjustStock(\'' + item.id + "', 1)\">+1</button>" +
            '<button type="button" class="btn btn-ghost btn-sm" onclick="editProduct(\'' + item.id + "')\">Editar</button>" +
          "</div>" +
        "</div>";
    }
    cardsEl.innerHTML = html;
  } else {
    cardsEl.innerHTML = '<div class="card"><p class="muted">No encontramos productos con ese filtro.</p></div>';
  }
}

function renderSuppliers() {
  var grid = document.getElementById("suppliers-grid");
  if (!grid) {
    return;
  }
  var html = "";
  var i;
  for (i = 0; i < db.suppliers.length; i++) {
    var s = db.suppliers[i];
    var missing = 0;
    var j;
    for (j = 0; j < db.products.length; j++) {
      var p = db.products[j];
      if (p.supplierId === s.id && p.stock <= p.minStock) {
        missing++;
      }
    }
    html +=
      '<div class="card">' +
        '<div class="list-box-header">' +
          "<div>" +
            "<h4>" + s.name + "</h4>" +
            '<div class="muted">' + s.category + " · " + (s.phone || "-") + "</div>" +
          "</div>" +
          '<span class="badge badge-low">' + missing + " faltantes</span>" +
        "</div>" +
        '<button type="button" class="btn btn-primary btn-full" onclick="openOrderModal(\'' + s.id + "')\">" + t("btnBuildOrder") + "</button>" +
      "</div>";
  }
  grid.innerHTML = html;
}

function renderAll() {
  var summary = db.products.length + " productos · " + db.suppliers.length + " proveedores";
  var sideCounts = document.getElementById("sidebar-counts");
  if (sideCounts) {
    sideCounts.textContent = summary;
  }
  var setCounts = document.getElementById("settings-counts");
  if (setCounts) {
    setCounts.textContent = summary;
  }
  renderHome();
  renderInventory();
  renderSuppliers();
}

window.adjustStock = function (id, delta) {
  var p = null;
  var i;
  for (i = 0; i < db.products.length; i++) {
    if (db.products[i].id === id) {
      p = db.products[i];
      break;
    }
  }
  if (!p) {
    return;
  }
  p.stock = Math.max(0, p.stock + delta);
  saveDb();
  renderAll();
  toast(t("savedToast"));
};

window.editProduct = function (id) {
  var p = null;
  var i;
  for (i = 0; i < db.products.length; i++) {
    if (db.products[i].id === id) {
      p = db.products[i];
      break;
    }
  }
  if (!p) {
    return;
  }
  var elId = document.getElementById("p-id");
  var elCode = document.getElementById("p-code");
  var elName = document.getElementById("p-name");
  var elCat = document.getElementById("p-category");
  var elStock = document.getElementById("p-stock");
  var elMin = document.getElementById("p-min");
  var elCost = document.getElementById("p-cost");
  var elSup = document.getElementById("p-supplier");
  var modalProd = document.getElementById("modal-product");

  if (elId) { elId.value = p.id; }
  if (elCode) { elCode.value = p.code; }
  if (elName) { elName.value = p.name; }
  if (elCat) { elCat.value = p.category; }
  if (elStock) { elStock.value = p.stock; }
  if (elMin) { elMin.value = p.minStock; }
  if (elCost) { elCost.value = p.cost; }
  syncSupplierSelect();
  if (elSup) { elSup.value = p.supplierId || ""; }
  renderCategoryPills();
  if (modalProd) {
    modalProd.classList.remove("hidden");
    modalProd.classList.add("active");
  }
};

function openNewProductModal(prefillCode, prefillName) {
  var codeVal = prefillCode || "";
  var nameVal = prefillName || "";
  var elId = document.getElementById("p-id");
  var elCode = document.getElementById("p-code");
  var elName = document.getElementById("p-name");
  var elCat = document.getElementById("p-category");
  var elStock = document.getElementById("p-stock");
  var elMin = document.getElementById("p-min");
  var elCost = document.getElementById("p-cost");
  var elSup = document.getElementById("p-supplier");
  var modalProd = document.getElementById("modal-product");

  if (elId) { elId.value = ""; }
  if (elCode) { elCode.value = codeVal; }
  if (elName) { elName.value = nameVal; }
  if (elCat) { elCat.value = "almacen"; }
  if (elStock) { elStock.value = 1; }
  if (elMin) { elMin.value = 2; }
  if (elCost) { elCost.value = 0; }
  syncSupplierSelect();
  if (elSup) { elSup.value = db.suppliers[0] ? db.suppliers[0].id : ""; }
  renderCategoryPills();
  if (modalProd) {
    modalProd.classList.remove("hidden");
    modalProd.classList.add("active");
  }
}
function goToHomeView() {
  var links = document.querySelectorAll(".side-link");
  var i;
  for (i = 0; i < links.length; i++) {
    var target = links[i].getAttribute("data-view");
    if (target === "view-scan") {
      links[i].classList.add("active");
    } else {
      links[i].classList.remove("active");
    }
  }

  var views = document.querySelectorAll(".view");
  for (i = 0; i < views.length; i++) {
    if (views[i].id === "view-scan") {
      views[i].classList.add("active");
    } else {
      views[i].classList.remove("active");
    }
  }
}

var homeButtons = document.querySelectorAll("[data-go-home]");
var hIdx;
for (hIdx = 0; hIdx < homeButtons.length; hIdx++) {
  homeButtons[hIdx].addEventListener("click", function () {
    goToHomeView();
  });
}
window.openOrderModal = function (supId) {
  var sup = findSupplierById(supId);
  if (!sup) {
    return;
  }
  activeOrderSupplierId = supId;

  var titleEl = document.getElementById("order-modal-title");
  if (titleEl) {
    titleEl.textContent = "Pedido a " + sup.name;
  }

  var items = [];
  var i;
  for (i = 0; i < db.products.length; i++) {
    var prod = db.products[i];
    if (prod.supplierId === sup.id && prod.stock <= prod.minStock) {
      items.push(prod);
    }
  }

  var boxEl = document.getElementById("order-items-box");
  if (boxEl) {
    if (items.length) {
      var html = "";
      for (i = 0; i < items.length; i++) {
        var p = items[i];
        var st = statusOf(p);
        html += '<div class="sub-item"><span>' + p.name + " (Stock: " + p.stock + ')</span><span class="badge ' + st.cls + '">' + st.text + "</span></div>";
      }
      boxEl.innerHTML = html;
    } else {
      boxEl.innerHTML = '<p class="muted">Sin faltantes cargados.</p>';
    }
  }

  var msgBox = document.getElementById("order-message-text");
  if (msgBox) {
    msgBox.value = buildOrderMessage(sup);
  }

  var modalOrder = document.getElementById("modal-order");
  if (modalOrder) {
    modalOrder.classList.remove("hidden");
    modalOrder.classList.add("active");
  }
};

window.quickWa = function (supId) {
  var sup = findSupplierById(supId);
  if (!sup) {
    return;
  }
  var msg = encodeURIComponent(buildOrderMessage(sup));
  var phone = sup.phone ? sup.phone : "";
  window.open("https://wa.me/" + phone + "?text=" + msg, "_blank");
};

function exportFullPdf() {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    return;
  }
  var jsPDF = window.jspdf.jsPDF;
  var doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  var todayText = new Date().toLocaleDateString("es-AR");
  var fileDate = new Date().toISOString().slice(0, 10);

  doc.setFontSize(15);
  doc.text("StockAgenda - Inventario Completo", 14, 18);
  doc.setFontSize(10);
  doc.text("Fecha: " + todayText + " | Total: " + db.products.length, 14, 25);

  var rows = [];
  var i;
  for (i = 0; i < db.products.length; i++) {
    var p = db.products[i];
    rows.push([
      p.code,
      p.name,
      catName(p.category),
      String(p.stock),
      "$ " + p.cost,
      supName(p.supplierId)
    ]);
  }

  if (typeof doc.autoTable === "function") {
    doc.autoTable({
      startY: 30,
      head: [["Código", "Producto", "Categoría", "Stock", "Costo", "Proveedor"]],
      body: rows,
      styles: { fontSize: 8.5 }
    });
  }

  doc.save("inventario-stockagenda-" + fileDate + ".pdf");
}

function finishCodeLookup(clean, name) {
  openNewProductModal(clean, name);
}

function handleCodeLookup(code) {
  var clean = (code || "").trim();
  if (!clean) {
    return;
  }

  var afterStop = function () {
    var modalScanner = document.getElementById("modal-scanner");
    if (modalScanner) {
      modalScanner.classList.add("hidden");
      modalScanner.classList.remove("active");
    }

    var found = null;
    var i;
    for (i = 0; i < db.products.length; i++) {
      if (db.products[i].code === clean) {
        found = db.products[i];
        break;
      }
    }
    if (found) {
      editProduct(found.id);
      return;
    }

    var url = "https://world.openfoodfacts.org/api/v0/product/" + encodeURIComponent(clean) + ".json";
    if (typeof fetch === "function") {
      fetch(url)
        .then(function (res) {
          return res.json();
        })
        .then(function (data) {
          var fetchedName = "";
          if (data && data.status === 1 && data.product) {
            fetchedName = data.product.product_name_es || data.product.product_name || "";
          }
          finishCodeLookup(clean, fetchedName);
        })
        .catch(function () {
          finishCodeLookup(clean, "");
        });
    } else {
      finishCodeLookup(clean, "");
    }
  };

  if (qrScanner && typeof qrScanner.stop === "function") {
    try {
      var stopResult = qrScanner.stop();
      qrScanner = null;
      if (stopResult && typeof stopResult.then === "function") {
        stopResult.then(afterStop).catch(afterStop);
        return;
      }
    } catch (e) {
      qrScanner = null;
    }
  }
  afterStop();
}

function bindClick(id, fn) {
  var el = document.getElementById(id);
  if (el) {
    el.addEventListener("click", fn);
  }
}

function closeProductModal() {
  var modalProd = document.getElementById("modal-product");
  if (modalProd) {
    modalProd.classList.add("hidden");
    modalProd.classList.remove("active");
  }
}

// Eventos de navegación
var sideLinks = document.querySelectorAll(".side-link");
var i;
for (i = 0; i < sideLinks.length; i++) {
  sideLinks[i].addEventListener("click", function () {
    var allLinks = document.querySelectorAll(".side-link");
    var j;
    for (j = 0; j < allLinks.length; j++) {
      allLinks[j].classList.remove("active");
    }
    this.classList.add("active");

    var views = document.querySelectorAll(".view");
    for (j = 0; j < views.length; j++) {
      views[j].classList.remove("active");
    }

    var viewId = this.getAttribute("data-view");
    var targetView = viewId ? document.getElementById(viewId) : null;
    if (targetView) {
      targetView.classList.add("active");
    }
  });
}
var currentLang = localStorage.getItem("stockagenda_lang") || "es-AR";
var langCards = document.querySelectorAll(".lang-card");
for (i = 0; i < langCards.length; i++) {
  langCards[i].addEventListener("click", function () {
    currentLang = this.getAttribute("data-lang");
    localStorage.setItem("stockagenda_lang", currentLang);
    applyLang();
  });
}

var statusPills = document.querySelectorAll("#inv-status-pills .pill");
for (i = 0; i < statusPills.length; i++) {
  statusPills[i].addEventListener("click", function () {
    selectedStatusFilter = this.getAttribute("data-status");
    var allPills = document.querySelectorAll("#inv-status-pills .pill");
    var j;
    for (j = 0; j < allPills.length; j++) {
      allPills[j].classList.remove("active");
    }
    this.classList.add("active");
    renderInventory();
  });
}

var invSearch = document.getElementById("inv-search");
if (invSearch) {
  invSearch.addEventListener("input", renderInventory);
}

bindClick("btn-new-product", function () {
  openNewProductModal();
});

bindClick("btn-open-new-scan", function () {
  openNewProductModal();
});

bindClick("btn-close-prod", closeProductModal);
bindClick("btn-back-prod", closeProductModal);

var productForm = document.getElementById("product-form");
if (productForm) {
  productForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var elId = document.getElementById("p-id");
    var elCode = document.getElementById("p-code");
    var elName = document.getElementById("p-name");
    var elCat = document.getElementById("p-category");
    var elStock = document.getElementById("p-stock");
    var elMin = document.getElementById("p-min");
    var elCost = document.getElementById("p-cost");
    var elSup = document.getElementById("p-supplier");

    var id = elId ? elId.value : "";
    var code = elCode ? elCode.value.trim() : "";
    var name = elName ? elName.value.trim() : "";
    var category = (elCat && elCat.value) ? elCat.value : "almacen";
    var stock = elStock ? (Number(elStock.value) || 0) : 0;
    var minStock = elMin ? (Number(elMin.value) || 0) : 0;
    var cost = elCost ? (Number(elCost.value) || 0) : 0;
    var supplierId = elSup ? elSup.value : "";

    if (id) {
      var idx = -1;
      var k;
      for (k = 0; k < db.products.length; k++) {
        if (db.products[k].id === id) {
          idx = k;
          break;
        }
      }
      if (idx >= 0) {
        var prev = db.products[idx].cost;
        var diff = (prev > 0 && prev !== cost) ? (prev + " -> " + cost) : db.products[idx].costChangeLabel;
        db.products[idx].code = code;
        db.products[idx].name = name;
        db.products[idx].category = category;
        db.products[idx].stock = stock;
        db.products[idx].minStock = minStock;
        db.products[idx].cost = cost;
        db.products[idx].prevCost = prev;
        db.products[idx].supplierId = supplierId;
        db.products[idx].costChangeLabel = diff;
      }
    } else {
      db.products.unshift({
        id: "p-" + Date.now(),
        code: code,
        name: name,
        category: category,
        stock: stock,
        minStock: minStock,
        cost: cost,
        prevCost: cost,
        supplierId: supplierId,
        costChangeLabel: ""
      });
    }

    saveDb();
    closeProductModal();
    renderAll();
    toast(t("savedToast"));
  });
}

bindClick("btn-open-scanner", function () {
  var modalScanner = document.getElementById("modal-scanner");
  if (modalScanner) {
    modalScanner.classList.remove("hidden");
    modalScanner.classList.add("active");
  }
  if (typeof Html5Qrcode !== "undefined") {
    qrScanner = new Html5Qrcode("qr-reader");
    qrScanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 240, height: 140 } },
      function (txt) {
        handleCodeLookup(txt);
      }
    ).catch(function () {});
  }
});

bindClick("btn-close-scanner", function () {
  if (qrScanner && typeof qrScanner.stop === "function") {
    try {
      var stopPromise = qrScanner.stop();
      if (stopPromise && typeof stopPromise.catch === "function") {
        stopPromise.catch(function () {});
      }
    } catch (e) {}
    qrScanner = null;
  }
  var modalScanner = document.getElementById("modal-scanner");
  if (modalScanner) {
    modalScanner.classList.add("hidden");
    modalScanner.classList.remove("active");
  }
});

bindClick("btn-find-code", function () {
  var manualEl = document.getElementById("manual-code");
  handleCodeLookup(manualEl ? manualEl.value : "");
});

bindClick("btn-close-order", function () {
  var modalOrder = document.getElementById("modal-order");
  if (modalOrder) {
    modalOrder.classList.add("hidden");
    modalOrder.classList.remove("active");
  }
});

bindClick("btn-copy-msg-modal", function () {
  var msgEl = document.getElementById("order-message-text");
  var text = msgEl ? msgEl.value : "";
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(text);
  }
  toast(t("savedToast"));
});

bindClick("btn-open-wa-modal", function () {
  var sup = findSupplierById(activeOrderSupplierId);
  var msgEl = document.getElementById("order-message-text");
  var txt = encodeURIComponent(msgEl ? msgEl.value : "");
  var phone = (sup && sup.phone) ? sup.phone : "";
  window.open("https://wa.me/" + phone + "?text=" + txt, "_blank");
});

bindClick("btn-print-modal", function () { window.print(); });
bindClick("btn-pdf-modal", exportFullPdf);
bindClick("btn-print-order", function () { window.print(); });
bindClick("btn-pdf-order", exportFullPdf);
bindClick("btn-print-inv", function () { window.print(); });
bindClick("btn-pdf-inv", exportFullPdf);
bindClick("btn-download-pdf-home", exportFullPdf);
bindClick("btn-download-pdf-settings", exportFullPdf);

bindClick("btn-load-demo", function () {
  db = demoData();
  saveDb();
  renderAll();
  toast(t("savedToast"));
});

bindClick("btn-wipe-all", function () {
  if (!confirm("¿Borrar todos los datos guardados?")) {
    return;
  }
  db = { suppliers: [], products: [] };
  saveDb();
  renderAll();
});

applyLang();