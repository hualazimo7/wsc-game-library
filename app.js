(function () {
  "use strict";

  var L = window.WSCLogic;
  var $ = function (id) { return document.getElementById(id); };
  var STORAGE_KEY = "wsc_web_selection_v1";

  var state = {
    db: null,
    pinyin: { initial: {}, pinyin: {} },
    masters: [],
    byId: Object.create(null),
    totalVariants: 0,
    filter: L.FILTERS[0],
    query: "",
    sortCol: null,
    sortDir: 1,
    shown: [],
    selectedId: null,
    current: null,
    currentVariant: null,
    checked: Object.create(null),
    selection: [],
    cart: 64
  };

  /* ------------------------------------------------------------ utils */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function coverUrl(m) {
    var name = m && m.cover ? m.cover : "_placeholder.jpg";
    return "covers/" + encodeURIComponent(name);
  }

  function round2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2400);
  }

  var modalResolve = null;
  function showModal(opts) {
    return new Promise(function (resolve) {
      var backdrop = $("modalBackdrop");
      var card = $("modalCard");
      card.className = "modal-card" + (opts.tone ? " " + opts.tone : "");
      $("modalTitle").textContent = opts.title || "";
      $("modalBody").innerHTML = opts.html || "";
      $("modalIcon").textContent = opts.tone === "error" ? "!" : (opts.tone === "success" ? "✓" : "i");
      var okBtn = $("modalOk");
      var cancelBtn = $("modalCancel");
      okBtn.textContent = opts.okText || "确定";
      if (opts.cancelText) {
        cancelBtn.hidden = false;
        cancelBtn.textContent = opts.cancelText;
      } else {
        cancelBtn.hidden = true;
      }
      backdrop.hidden = false;
      modalResolve = function (val) {
        if (!modalResolve) return;
        modalResolve = null;
        backdrop.hidden = true;
        document.removeEventListener("keydown", onKey);
        resolve(val);
      };
      function onKey(e) {
        if (e.key === "Escape") closeModal(false);
        else if (e.key === "Enter") closeModal(true);
      }
      okBtn.onclick = function () { closeModal(true); };
      cancelBtn.onclick = function () { closeModal(false); };
      backdrop.onclick = function (e) { if (e.target === backdrop) closeModal(false); };
      document.addEventListener("keydown", onKey);
      setTimeout(function () { okBtn.focus(); }, 30);
    });
  }
  function closeModal(v) {
    if (modalResolve) modalResolve(v);
  }

  function downloadText(filename, text) {
    var blob = new Blob([text], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.remove(); } catch (e) {}
      URL.revokeObjectURL(url);
    }, 1500);
  }

  /* ------------------------------------------------------------ persistence */
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cart: state.cart,
        items: state.selection.map(function (it) {
          return { master_id: it.master_id, sha1: it.sha1, name: it.name };
        })
      }));
    } catch (e) { /* storage unavailable: ignore */ }
  }

  function restoreSelection() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var obj = JSON.parse(raw);
      if (!obj) return;
      var cart = parseInt(obj.cart, 10);
      if (L.CART_OPTIONS.indexOf(cart) >= 0) state.cart = cart;
      var items = Array.isArray(obj.items) ? obj.items : [];
      var names = [];
      items.forEach(function (x) {
        if (state.selection.length >= L.MAX_GAMES || !x) return;
        var m = state.byId[x.master_id];
        if (!m) return;
        var v = (m.variants || []).filter(function (vv) { return vv.sha1 === x.sha1; })[0];
        if (!v) return;
        var it = L.makeSelectionItem(m, v, x.name, names);
        state.selection.push(it);
        names.push(it.name);
      });
    } catch (e) { /* ignore invalid stored data */ }
  }

  /* ------------------------------------------------------------ rendering: list */
  function updateSortHeaders() {
    var btns = document.querySelectorAll(".sort-btn");
    Array.prototype.forEach.call(btns, function (btn) {
      var key = btn.getAttribute("data-sort");
      var arrow = btn.querySelector(".arrow");
      if (!arrow) return;
      if (state.sortCol === key) {
        arrow.textContent = state.sortDir > 0 ? "▲" : "▼";
        btn.setAttribute("aria-label", (key === "cn" ? "中文名" : key === "en" ? "英文原名" : key === "rom" ? "容量" : "存档格式") + (state.sortDir > 0 ? " 升序，点击切换降序" : " 降序，点击切换升序"));
      } else {
        arrow.textContent = "";
        btn.setAttribute("aria-label", "点击按此列排序");
      }
    });
  }

  function renderList() {
    var list = L.sortMasters(state.masters, state.filter, state.query, state.sortCol, state.sortDir, state.pinyin);
    state.shown = list;

    // prune hidden checked rows
    var shownMap = Object.create(null);
    list.forEach(function (m) { shownMap[m.id] = true; });
    Object.keys(state.checked).forEach(function (id) { if (!shownMap[id]) delete state.checked[id]; });

    var rows = list.map(function (m) {
      var v = L.defaultVariant(m);
      var ip = L.classifyIps(m, v);
      var saveTxt = L.listSaveText(m, v);
      var saveWarn = String(v.save || "").indexOf("EEPROM") === 0 && v.is_eeprom;
      var selected = state.selectedId === m.id ? " selected" : "";
      var checked = state.checked[m.id] ? " checked" : "";
      return '<tr data-id="' + esc(m.id) + '" class="' + selected.trim() + '">' +
        '<td class="col-check"><input type="checkbox" class="row-check"' + checked + ' aria-label="勾选 ' + esc(m.cn_name) + '"></td>' +
        '<td class="col-cover"><img class="cover-thumb" loading="lazy" src="' + esc(coverUrl(m)) + '" alt="" onerror="this.onerror=null;this.src=\'covers/_placeholder.jpg\'"></td>' +
        '<td class="col-cn" title="' + esc(m.cn_name) + '">' + esc(m.cn_name) + '</td>' +
        '<td class="col-en" title="' + esc(m.en_title) + '">' + esc(m.en_title) + '</td>' +
        '<td><span class="sys-badge ' + esc(String(m.system).toLowerCase()) + '">' + esc(m.system) + '</span></td>' +
        '<td>' + esc(L.formatRomSize(v.size_kb)) + '</td>' +
        '<td class="' + (saveWarn ? "warn-text" : "") + '">' + esc(saveTxt) + '</td>' +
        '<td class="' + (ip[2] ? "warn-text" : "") + '">' + esc(ip[0]) + '</td>' +
        '</tr>';
    }).join("");

    var tbody = $("gameTbody");
    tbody.innerHTML = rows || '<tr><td colspan="8" class="table-empty">没有符合条件的游戏</td></tr>';
    $("listCounter").textContent = "显示 " + list.length + " / " + state.masters.length + " 条 · 内置 " + state.totalVariants + " 个版本";
    updateCheckedUI();
    updateSortHeaders();
    $("searchClear").hidden = !state.query;
  }

  function updateCheckedUI() {
    var ids = state.shown.filter(function (m) { return state.checked[m.id]; }).map(function (m) { return m.id; });
    var n = ids.length;
    var btn = $("addCheckedBtn");
    btn.disabled = n === 0;
    btn.textContent = "加入勾选（" + n + "）";
    var all = $("checkAll");
    all.checked = state.shown.length > 0 && n === state.shown.length;
    all.indeterminate = n > 0 && n < state.shown.length;
  }

  /* ------------------------------------------------------------ rendering: detail */
  function renderDetail() {
    var m = state.current;
    if (!m) {
      $("detailEmpty").hidden = false;
      $("detailBody").hidden = true;
      return;
    }
    var v = state.currentVariant || L.defaultVariant(m);
    state.currentVariant = v;

    $("detailEmpty").hidden = true;
    $("detailBody").hidden = false;
    var img = $("detailCover");
    img.onerror = function () { img.onerror = null; img.src = "covers/_placeholder.jpg"; };
    img.src = coverUrl(m);
    img.alt = m.cn_name;

    $("detailCn").textContent = m.cn_name;
    $("detailEn").textContent = m.en_title;
    var sysname = m.system === "WSC" ? "WonderSwan Color" : "WonderSwan";
    var extra = v.color_bit ? " · 仅彩色机可运行" : (v.is_16bit ? " · 16位总线" : "");
    $("detailBadge").textContent = sysname + extra;

    $("fKind").textContent = ({ official: "官方原版", cn_patch: "汉化版", en_patch: "英化版", homebrew: "自制游戏" })[v.src_kind] || v.src_kind || "—";

    var save = L.saveText(m, v);
    var note = "";
    if (String(v.orig_save || "").indexOf("EEPROM") === 0 && String(v.save || "").indexOf("EEPROM") !== 0) {
      note = "（原始 " + v.orig_save + "，已由 IPS 转为 " + v.save + "）";
    } else if (v.is_eeprom && String(v.save || "").indexOf("EEPROM") === 0) {
      note = "（无可用 IPS，无法在合卡中存档）";
    }
    var saveWarn = v.is_eeprom && String(v.save || "").indexOf("EEPROM") === 0;
    $("fSave").className = saveWarn ? "warn" : "";
    $("fSave").innerHTML = esc(save) + (note ? '<br><span class="small">' + esc(note) + "</span>" : "");

    var ip = L.classifyIps(m, v);
    $("fIps").className = ip[2] ? "warn" : "";
    $("fIps").textContent = ip[0] + " · " + ip[1];

    $("fRom").innerHTML = "内置 · " + esc(v.size_kb) + "KB" + '<span class="file-line">' + esc(v.file) + "</span>";

    var sel = $("variantSelect");
    if (sel.getAttribute("data-mid") !== m.id) {
      sel.innerHTML = (m.variants || []).map(function (vv) {
        return '<option value="' + esc(vv.label) + '">' + esc(vv.label) + "</option>";
      }).join("");
      sel.setAttribute("data-mid", m.id);
    }
    sel.value = v.label;
  }

  function selectMaster(id) {
    var m = state.byId[id];
    if (!m) return;
    state.selectedId = id;
    state.current = m;
    state.currentVariant = L.defaultVariant(m);

    var tbody = $("gameTbody");
    var prev = tbody.querySelector("tr.selected");
    if (prev) prev.classList.remove("selected");
    var row = tbody.querySelector('tr[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
    if (row) row.classList.add("selected");
    renderDetail();
  }

  /* ------------------------------------------------------------ selection / cart */
  function renderSpec() {
    var wrap = $("specList");
    Array.prototype.forEach.call(wrap.querySelectorAll(".spec-opt"), function (label) {
      var input = label.querySelector("input");
      label.classList.toggle("active", parseInt(input.value, 10) === state.cart);
      input.checked = parseInt(input.value, 10) === state.cart;
    });
  }

  function renderSelection() {
    var tbody = $("selTbody");
    if (!state.selection.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="sel-empty">选单为空：在左侧选择游戏后点击「添加到选单」</td></tr>';
    } else {
      tbody.innerHTML = state.selection.map(function (it, i) {
        var rom = L.formatRomSize(it.rom_slots * 512);
        var save = it.save_kb ? (it.save_kind + " " + it.save_kb + "KB") : it.save_kind;
        return '<tr data-idx="' + i + '">' +
          '<td><input type="checkbox" class="sel-check" data-idx="' + i + '" aria-label="勾选移出 ' + esc(it.name) + '"></td>' +
          '<td>' + (i + 1) + "</td>" +
          '<td class="sel-name" title="' + esc(it.name + "（" + it.variant_label + "）") + '">' + esc(it.name) + "</td>" +
          "<td>" + esc(it.variant_label) + "</td>" +
          "<td>" + esc(rom) + "</td>" +
          "<td>" + esc(save) + "</td>" +
          "</tr>";
      }).join("");
    }
    $("selCountInline").textContent = "（" + state.selection.length + " 款）";
    $("cartSub").textContent = "选单 " + state.selection.length + " 款 · 上限 " + L.MAX_GAMES + " 款";
  }

  function renderEstimate() {
    var est = L.estimate(state.selection, state.cart);
    $("romFill").style.width = est.rom_pct + "%";
    $("romRow").classList.toggle("bad", !est.rom_ok);
    $("romText").textContent = est.rom_text;
    $("saveFill").style.width = est.save_pct + "%";
    $("saveRow").classList.toggle("bad", !est.save_ok);
    $("saveText").textContent = est.save_text;

    var box = $("estErrors");
    if (est.errors.length) {
      box.hidden = false;
      box.innerHTML = est.errors.map(function (e) { return "<div>• " + esc(e) + "</div>"; }).join("");
    } else {
      box.hidden = true;
      box.innerHTML = "";
    }
    $("exportBtn").disabled = state.selection.length === 0;
    $("codeBtn").disabled = state.selection.length === 0;
    $("removeSelBtn").disabled = state.selection.length === 0;
    $("clearSelBtn").disabled = state.selection.length === 0;
  }

  function renderCart() {
    renderSpec();
    renderSelection();
    renderEstimate();
  }

  function addMasterToSelection(m, v, quiet) {
    if (!m || !v) return false;
    if (state.selection.length >= L.MAX_GAMES) {
      showModal({
        tone: "error",
        title: "选单已满",
        html: "<p>菜单最多容纳 <b>" + L.MAX_GAMES + "</b> 个游戏，请先移出部分选单条目再添加。</p>",
        okText: "知道了"
      });
      return false;
    }
    var item = L.makeSelectionItem(m, v, null, state.selection.map(function (x) { return x.name; }));
    state.selection.push(item);
    renderCart();
    persist();
    if (!quiet) toast("已加入选单：" + item.name + "（" + v.label + "）");
    return true;
  }

  function addCurrentToSelection() {
    if (!state.current || !state.currentVariant) return;
    addMasterToSelection(state.current, state.currentVariant, false);
  }

  function addCheckedToSelection() {
    var list = state.shown.filter(function (m) { return state.checked[m.id]; });
    if (!list.length) return;
    var okN = 0;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      var room = L.MAX_GAMES - state.selection.length;
      if (room <= 0) {
        renderCart();
        persist();
        showModal({
          tone: "error",
          title: "选单已满",
          html: "<p>菜单最多容纳 <b>" + L.MAX_GAMES + "</b> 个游戏。</p><p>本次已加入 " + okN + " 款，剩余 " + (list.length - i) + " 款未加入。请先移出部分条目再继续。</p>",
          okText: "知道了"
        });
        return;
      }
      var v = L.defaultVariant(m);
      var item = L.makeSelectionItem(m, v, null, state.selection.map(function (x) { return x.name; }));
      state.selection.push(item);
      state.checked[m.id] = false;
      delete state.checked[m.id];
      okN++;
    }
    renderCart();
    renderList();
    persist();
    toast("已加入选单 " + okN + " 款");
  }

  function removeSelectedFromSelection() {
    var checks = Array.prototype.slice.call(document.querySelectorAll("#selTbody .sel-check:checked"))
      .map(function (c) { return parseInt(c.getAttribute("data-idx"), 10); });
    if (!checks.length) {
      toast("请先勾选要移出的选单条目");
      return;
    }
    state.selection = state.selection.filter(function (_, i) { return checks.indexOf(i) < 0; });
    renderCart();
    persist();
    toast("已移出 " + checks.length + " 款");
  }

  function clearSelection() {
    if (!state.selection.length) return;
    showModal({
      title: "清空选单",
      html: "<p>确定清空选单中的 <b>" + state.selection.length + "</b> 款游戏？</p>",
      okText: "清空",
      cancelText: "取消"
    }).then(function (ok) {
      if (!ok) return;
      state.selection = [];
      renderCart();
      persist();
      toast("选单已清空");
    });
  }

  function exportHandoff() {
    if (!state.selection.length) {
      showModal({ title: "选单为空", html: "<p>请先把游戏加入选单，再生成交接文件。</p>", okText: "知道了" });
      return;
    }
    var est = L.estimate(state.selection, state.cart);
    if (!est.ok) {
      showModal({
        tone: "error",
        title: "容量不足",
        html: "<p>当前选单超出「" + esc(L.CART_LABELS[state.cart]) + "」的容量，无法生成交接文件：</p>" +
          '<div class="err-list">' + est.errors.map(function (e) { return "• " + esc(e); }).join("<br>") + "</div>" +
          '<p style="margin-top:8px">请移出部分游戏、改用更大容量的卡型，或减少存档占用后再生成。</p>',
        okText: "知道了"
      });
      return;
    }
    var data = L.buildHandoff(state.selection, state.cart, new Date());
    var fname = "WSC选单_" + state.cart + "MB_" + state.selection.length + "款.wscsel";
    var text = JSON.stringify(data, null, 1);
    downloadText(fname, text);
    showModal({
      tone: "success",
      title: "交接文件已生成",
      html: "<p>已开始下载：<b>" + esc(fname) + "</b></p>" +
        '<div class="detail-list">共 ' + state.selection.length + " 款游戏 · " + esc(L.CART_LABELS[state.cart]) + "<br>" +
        "ROM " + round2(est.rom_used_kb / 1024) + "MB / " + round2(est.rom_total_kb / 1024) + "MB · 存档 " +
        est.save_used_kb + "KB / " + est.save_total_kb + "KB</div>" +
        '<p style="margin-top:10px">请把下载的 <b>.wscsel</b> 文件发给作者，由作者导入合卡工具制作卡带。</p>',
      okText: "好的"
    });
    toast("已生成并下载：" + fname);
  }

  /* ------------------------------------------------------------ 文本选单码（无需传文件） */
  function copyPlainText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }, function () { resolve(legacyCopy(text)); });
        return;
      }
      resolve(legacyCopy(text));
    });
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function copySelectionCode() {
    if (!state.selection.length) {
      showModal({ title: "选单为空", html: "<p>请先把游戏加入选单，再复制选单码。</p>", okText: "知道了" });
      return;
    }
    var cart = state.cart;
    var est = L.estimate(state.selection, cart);
    if (!est.ok) {
      showModal({
        tone: "error",
        title: "容量不足",
        html: "<p>当前选单超出「" + esc(L.CART_LABELS[cart]) + "」的容量，无法生成选单码：</p>" +
          '<div class="err-list">' + est.errors.map(function (e) { return "• " + esc(e); }).join("<br>") + "</div>" +
          '<p style="margin-top:8px">请移出部分游戏、改用更大容量的卡型，或减少存档占用后再生成。</p>',
        okText: "知道了"
      });
      return;
    }
    var code;
    try {
      code = L.encodeSelectionCode(state.selection, cart, state.byId);
    } catch (e) {
      showModal({ tone: "error", title: "无法生成选单码", html: "<p>" + esc((e && e.message) || String(e)) + "</p>", okText: "知道了" });
      return;
    }
    copyPlainText(code).then(function (ok) {
      showModal({
        tone: "success",
        title: ok ? "选单码已复制" : "选单码已生成",
        html: "<p>" + (ok ? "选单码已复制到剪贴板，直接粘贴到聊天发给作者即可（纯文本，无需传文件）。"
                          : "请全选下方选单码复制后发给作者：") + "</p>" +
          '<textarea class="code-box" id="codeBox" readonly rows="4" spellcheck="false">' + esc(code) + "</textarea>" +
          '<div class="detail-list">共 ' + state.selection.length + " 款游戏 · " + esc(L.CART_LABELS[cart]) +
          "<br>作者在合卡工具点击「导入选单数据…」粘贴选单码即可导入。</div>",
        okText: "好的"
      });
      setTimeout(function () {
        var box = document.getElementById("codeBox");
        if (box) { try { box.focus(); box.select(); } catch (e) { /* ignore */ } }
      }, 60);
    });
  }

  /* ------------------------------------------------------------ init & events */
  function buildStaticUI() {
    var filter = $("filterSelect");
    filter.innerHTML = L.FILTERS.map(function (f) {
      return '<option value="' + esc(f) + '">' + esc(f) + "</option>";
    }).join("");
    filter.value = state.filter;

    var spec = $("specList");
    spec.innerHTML = L.CART_OPTIONS.map(function (c) {
      return '<label class="spec-opt"><input type="radio" name="cart" value="' + c + '"><span>' + esc(L.CART_LABELS[c]) + "</span></label>";
    }).join("");
    spec.addEventListener("change", function (e) {
      var t = e.target;
      if (t && t.name === "cart") {
        state.cart = parseInt(t.value, 10);
        renderCart();
        persist();
      }
    });

    var searchInput = $("searchInput");
    searchInput.addEventListener("input", function () {
      state.query = searchInput.value;
      renderList();
    });
    $("searchClear").addEventListener("click", function () {
      searchInput.value = "";
      state.query = "";
      renderList();
      searchInput.focus();
    });
    filter.addEventListener("change", function () {
      state.filter = filter.value;
      renderList();
    });

    Array.prototype.forEach.call(document.querySelectorAll(".sort-btn"), function (btn) {
      btn.addEventListener("click", function () {
        var col = btn.getAttribute("data-sort");
        if (state.sortCol === col) state.sortDir = -state.sortDir;
        else { state.sortCol = col; state.sortDir = 1; }
        renderList();
      });
    });

    $("checkAll").addEventListener("change", function () {
      var on = $("checkAll").checked;
      state.shown.forEach(function (m) { if (on) state.checked[m.id] = true; else delete state.checked[m.id]; });
      renderList();
    });

    var tbody = $("gameTbody");
    tbody.addEventListener("click", function (e) {
      var tr = e.target.closest ? e.target.closest("tr[data-id]") : null;
      if (!tr) return;
      var check = e.target.closest ? e.target.closest("input.row-check") : null;
      if (check) {
        if (check.checked) state.checked[tr.getAttribute("data-id")] = true;
        else delete state.checked[tr.getAttribute("data-id")];
        updateCheckedUI();
        return;
      }
      selectMaster(tr.getAttribute("data-id"));
    });
    tbody.addEventListener("dblclick", function (e) {
      if (e.target.closest && e.target.closest("input")) return;
      var tr = e.target.closest ? e.target.closest("tr[data-id]") : null;
      if (!tr) return;
      var id = tr.getAttribute("data-id");
      var m = state.byId[id];
      if (!m) return;
      selectMaster(id);
      addMasterToSelection(m, L.defaultVariant(m), false);
    });

    $("variantSelect").addEventListener("change", function () {
      var m = state.current;
      if (!m) return;
      var label = $("variantSelect").value;
      var v = (m.variants || []).filter(function (vv) { return vv.label === label; })[0];
      if (v) {
        state.currentVariant = v;
        renderDetail();
      }
    });
    $("addCurrentBtn").addEventListener("click", addCurrentToSelection);
    $("addCheckedBtn").addEventListener("click", addCheckedToSelection);
    $("exportBtn").addEventListener("click", exportHandoff);
    $("codeBtn").addEventListener("click", copySelectionCode);
    $("removeSelBtn").addEventListener("click", removeSelectedFromSelection);
    $("clearSelBtn").addEventListener("click", clearSelection);
  }

  function init() {
    Promise.all([
      fetch("data/game_db.json", { cache: "no-cache" }),
      fetch("data/pinyin.json", { cache: "no-cache" })
    ]).then(function (res) {
      if (!res[0].ok || !res[1].ok) throw new Error("HTTP " + res[0].status + " / " + res[1].status);
      return Promise.all([res[0].json(), res[1].json()]);
    }).then(function (data) {
      var db = data[0], py = data[1];
      state.db = db;
      state.pinyin = py || { initial: {}, pinyin: {} };
      state.masters = db.masters || [];
      state.totalVariants = 0;
      state.byId = Object.create(null);
      state.masters.forEach(function (m) {
        state.byId[m.id] = m;
        state.totalVariants += (m.variants || []).length;
      });
      if ($("statTitles")) $("statTitles").textContent = state.masters.length;
      if ($("statVariants")) $("statVariants").textContent = state.totalVariants;
      buildStaticUI();
      restoreSelection();
      renderList();
      renderDetail();
      renderCart();
      $("loading").hidden = true;
      $("app").hidden = false;
    }).catch(function (err) {
      $("loadingText").innerHTML =
        '<div class="load-error">游戏库数据加载失败</div>' +
        "<div>" + esc(err && err.message ? err.message : String(err)) + "</div>" +
        '<div style="margin-top:8px">请检查网络后刷新页面重试。</div>';
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // expose for automated tests (harmless in production)
  window.__WSC_APP__ = { state: state };
})();
