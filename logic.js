/* WSC 游戏库 · 网页版纯逻辑（容量预估 / 排序 / 交接文件），浏览器与 Node 共用 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.WSCLogic = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var HANDOFF_FORMAT = "wsc-library-selection";
  var MAX_GAMES = 250;
  var CART_LABELS = {
    8: "8MB Flash + 256KB SRAM",
    32: "32MB Flash + 512KB SRAM",
    64: "64MB Flash + 512KB SRAM",
    128: "128MB Flash + 512KB SRAM"
  };
  var CART_SPECS = [
    { cart: 8,   sram_kb: 256, mb: "8 MB",   sub: "256K SRAM", label: "8MB Flash + 256KB SRAM" },
    { cart: 32,  sram_kb: 512, mb: "32 MB",  sub: "512K SRAM", label: "32MB Flash + 512KB SRAM" },
    { cart: 64,  sram_kb: 256, mb: "64 MB",  sub: "256K SRAM", label: "64MB Flash + 256KB SRAM" },
    { cart: 64,  sram_kb: 512, mb: "64 MB",  sub: "512K SRAM", label: "64MB Flash + 512KB SRAM" },
    { cart: 128, sram_kb: 256, mb: "128 MB", sub: "256K SRAM", label: "128MB Flash + 256KB SRAM" },
    { cart: 128, sram_kb: 512, mb: "128 MB", sub: "512K SRAM", label: "128MB Flash + 512KB SRAM" }
  ];
  var CART_OPTIONS = [8, 32, 64, 128];

  function r12SectorsForSaveKb(saveKb) {
    var kb = num(saveKb, 0);
    if (kb <= 0) return 0;
    return Math.floor(Math.max(32, kb) / 64) + 1;
  }

  function num(v, d) {
    var n = Number(v);
    return isFinite(n) ? n : (d || 0);
  }

  function isEn(lang) { return lang === "en"; }

  /* ---------------- UTF-8 helpers (31-byte menu name rule) ---------------- */
  var encoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
  var decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8") : null;

  function utf8Bytes(text) {
    var s = String(text == null ? "" : text);
    if (encoder) return encoder.encode(s);
    // fallback for very old runtimes (with UTF-16 surrogate pair support)
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var lo = s.charCodeAt(i + 1);
        if (lo >= 0xdc00 && lo <= 0xdfff) {
          var cp = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00);
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
          i++;
          continue;
        }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function utf8Len(text) {
    return utf8Bytes(text).length;
  }

  function utf8Slice(text, maxBytes) {
    var bytes = utf8Bytes(text);
    if (bytes.length <= maxBytes) return String(text == null ? "" : text);
    var end = Math.max(0, maxBytes);
    // move back to a UTF-8 character boundary
    while (end > 0 && (bytes[end] & 0xc0) === 0x80) end--;
    var slice = bytes.slice(0, end);
    if (decoder) return decoder.decode(slice);
    return String(text).slice(0, end);
  }

  function truncateUtf8(text, limit) {
    limit = limit || 31;
    return utf8Slice(text, limit);
  }

  /* ---------------- 按实机像素宽度截断菜单名 ----------------
     宽度表来自 name_width.py / menu_glyphs.json（与打包字体同源）。
     菜单固件 draw_item 对两位数编号起点 x=21、右边界 220 → 可用 199px。
     同时保留 31 字节硬上限（菜单表字段 32 字节含 NUL）。 */
  var WIDTH_TABLE = null;         // {ascii:{ch:px}, cjkDefault:12, maxPx:199, maxBytes:31}
  var GLYPH_WIDTHS = null;        // {ch:px} from menu_glyphs.json
  function setWidthTable(tbl) { WIDTH_TABLE = tbl || null; }
  function setGlyphWidths(widths) { GLYPH_WIDTHS = widths || null; }

  function isWideFallback(cp) {
    return (cp >= 0x3000 && cp <= 0x30ff) ||
      (cp >= 0x3400 && cp <= 0x4dbf) ||
      (cp >= 0x4e00 && cp <= 0x9fff) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff00 && cp <= 0xffef);
  }

  function charWidthPx(ch) {
    var cp = ch.codePointAt(0);
    if (cp < 0x20 || cp === 0x7f || cp > 0xffff) return 0;
    if (GLYPH_WIDTHS && GLYPH_WIDTHS[ch] != null) return GLYPH_WIDTHS[ch];
    var tbl = WIDTH_TABLE;
    if (tbl && tbl.ascii && cp >= 0x20 && cp <= 0x7e && tbl.ascii[ch] != null) return tbl.ascii[ch];
    if (isWideFallback(cp)) return (tbl && tbl.cjkDefault) ? tbl.cjkDefault : 12;
    if (cp === 0x20) return 4;
    return 6;
  }

  function textWidthPx(text) {
    var chars = Array.from(String(text == null ? "" : text));
    var sum = 0;
    for (var i = 0; i < chars.length; i++) sum += charWidthPx(chars[i]);
    return sum;
  }

  function truncateToPixels(text, maxPx, maxBytes) {
    var tbl = WIDTH_TABLE || {};
    maxPx = (maxPx != null) ? maxPx : (tbl.maxPx || 199);
    maxBytes = (maxBytes != null) ? maxBytes : (tbl.maxBytes || 31);
    // 过滤固件不支持的控制字符与非 BMP 字符，再按字节截断（码点边界）
    var cleaned = Array.from(String(text == null ? "" : text)).filter(function (ch) {
      var cp = ch.codePointAt(0);
      return cp >= 0x20 && cp !== 0x7f && cp <= 0xffff;
    }).join("");
    var s = truncateUtf8(cleaned, maxBytes);
    var out = "", used = 0;
    var chars = Array.from(s);
    for (var i = 0; i < chars.length; i++) {
      var w = charWidthPx(chars[i]);
      if (used + w > maxPx) break;
      out += chars[i];
      used += w;
    }
    return out.replace(/\s+$/, "");
  }

  /* ---------------- save / IPS helpers ---------------- */
  function variantEffectiveSave(v) {
    v = v || {};
    if (v.eff_save_kind) {
      var ek = String(v.eff_save_kind);
      return [ek, ek === "SRAM" ? num(v.eff_save_kb, 0) : 0];
    }
    if (v.is_eeprom && v.patch && (v.ips_status === "ok" || v.ips_status === "unverified")) {
      var m = String(v.ips_after || v.save || "").match(/SRAM\s*(\d+)\s*KB/);
      if (m) return ["SRAM", parseInt(m[1], 10)];
    }
    if (v.save_kind === "SRAM" && v.save_kb) return ["SRAM", num(v.save_kb)];
    return [v.save_kind || "NONE", 0];
  }

  function saveValueLabel(raw, lang) {
    var eff = raw == null ? "" : String(raw);
    if (!isEn(lang)) return eff;
    if (eff === "无存档") return "No save";
    if (eff.indexOf("未知") === 0) return eff.replace(/^未知\s*/, "Unknown ");
    eff = eff.replace(/（头=(\d+KB)）/g, " ($1 hdr)");
    return eff;
  }

  function saveText(master, v, lang) {
    var vv = v || {};
    var eff = saveValueLabel(vv.save, lang);
    if (String(vv.orig_save || "").indexOf("EEPROM") === 0 && String(vv.save || "").indexOf("EEPROM") !== 0) {
      return eff + (isEn(lang) ? " (IPS converted)" : "（IPS 转换）");
    }
    if (vv.is_eeprom && String(vv.save || "").indexOf("EEPROM") === 0) {
      return eff + (isEn(lang) ? " (no patch available)" : "（无可用补丁）");
    }
    return eff;
  }

  function listSaveText(master, v, lang) {
    return saveText(master, v, lang)
      .replace("（IPS 转换）", "（IPS）").replace("（无可用补丁）", " ⚠")
      .replace(" (IPS converted)", " (IPS)").replace(" (no patch available)", " ⚠");
  }

  function classifyIps(master, v, lang) {
    var st = (v && v.ips_status) || "none";
    var pf = v && v.patch;
    if (!isEn(lang)) {
      if (st === "ok" && pf) return ["已应用", pf + "（数据库匹配，已验证）", false];
      if (st === "unverified" && pf) return ["已应用*", pf + "（版本不同，校验和提示，建议实机确认）", true];
      if (st === "not_needed") {
        if (String(v.orig_save || "") === "无存档") return ["无需", "游戏无存档", false];
        if (String(v.orig_save || "").indexOf("EEPROM") === 0) return ["无需", "ROM 已是 SRAM，无需补丁", false];
        return ["无需", master.ips_file ? ("补丁库有 " + master.ips_file + "，当前 ROM 已是 SRAM，未应用") : "无需补丁", false];
      }
      if (st === "incompatible") return ["不适用", (master.ips_file || pf || "") + " 与本 ROM 版本不匹配（未应用）", true];
      if (v.is_eeprom) return ["缺补丁", "EEPROM 存档且没有匹配的 IPS，合卡内无法存档", true];
      if (String(v.orig_save || "") === "无存档") return ["无需", "游戏无存档", false];
      return ["无需", "原生 SRAM，无需补丁", false];
    }
    if (st === "ok" && pf) return ["Applied", pf + " (matched in database, verified)", false];
    if (st === "unverified" && pf) return ["Applied*", pf + " (different revision; checksum warning, please test on hardware)", true];
    if (st === "not_needed") {
      if (String(v.orig_save || "") === "无存档") return ["Not needed", "This game has no save data", false];
      if (String(v.orig_save || "").indexOf("EEPROM") === 0) return ["Not needed", "ROM is already SRAM; no patch needed", false];
      return ["Not needed", master.ips_file ? ("Patch library contains " + master.ips_file + "; ROM is already SRAM, not applied") : "No patch needed", false];
    }
    if (st === "incompatible") return ["N/A", (master.ips_file || pf || "") + " does not match this ROM revision (not applied)", true];
    if (v.is_eeprom) return ["No patch", "EEPROM save with no matching IPS; cannot save on the multicart", true];
    if (String(v.orig_save || "") === "无存档") return ["Not needed", "This game has no save data", false];
    return ["Not needed", "Native SRAM; no patch needed", false];
  }

  /* ---------------- ROM slots / capacity estimate (mirrors cart_capacity.py) ---------------- */
  function nextPow2RomSize(size) {
    var s = 512 * 1024;
    while (s < size) s *= 2;
    return s;
  }

  function romSlots(v) {
    var size = num(v && v.size, 0) || num(v && v.size_kb, 0) * 1024;
    if (!size) size = 1;
    return Math.max(1, nextPow2RomSize(size) / (512 * 1024));
  }

  function allocateAligned(used, span, startMin) {
    if (span <= 0) return -1;
    var total = used.length;
    var idx = Math.ceil((startMin || 0) / span) * span;
    while (idx + span <= total) {
      var free = true;
      for (var i = idx; i < idx + span; i++) {
        if (used[i]) { free = false; break; }
      }
      if (free) {
        for (var j = idx; j < idx + span; j++) used[j] = true;
        return idx;
      }
      idx += span;
    }
    return -1;
  }

  function estimate(items, cart, lang, opts) {
    cart = parseInt(cart, 10);
    items = items || [];
    opts = opts || {};
    var en = isEn(lang);
    var r12 = opts.save_mode === "flash_pool" && (cart === 32 || cart === 64 || cart === 128);
    var physSramKb = (opts.sram_kb === 256 || opts.sram_kb === 512) ? opts.sram_kb : (cart === 8 ? 256 : 512);
    var slots = cart * 2;
    var used = new Array(slots).fill(false);
    used[slots - 1] = true;

    var sramGames = items.filter(function (g) { return g.save_kind === "SRAM" && num(g.save_kb) > 0; });
    var poolSecs = 0;
    var poolSlots512k = 0;
    if (r12) {
      var saveSecs = 0;
      for (var rs = 0; rs < sramGames.length; rs++) saveSecs += r12SectorsForSaveKb(sramGames[rs].save_kb);
      poolSecs = saveSecs + 1;
      poolSlots512k = Math.floor((poolSecs + 3) / 4);
      if (poolSlots512k <= 63) {
        for (var pk = 1; pk <= poolSlots512k; pk++) used[slots - 1 - pk] = true;
      }
    } else {
      if (cart === 64 || cart === 128) used[slots - 2] = true;
      if (cart === 64) used[slots - 3] = true;
    }

    var over32 = false;
    var over16 = false;
    for (var k = 0; k < items.length; k++) {
      var sl = num(items[k].rom_slots);
      if (sl > 64) over32 = true;
      if (sl > 32) over16 = true;
    }
    over16 = !over32 && over16 && cart !== 128;

    var romOk = !over32 && (cart === 128 || !over16);
    if (r12 && poolSlots512k > 63) romOk = false;
    var byRom = items.slice().sort(function (a, b) { return num(b.rom_slots) - num(a.rom_slots); });
    for (var i = 0; i < byRom.length; i++) {
      var sp = num(byRom[i].rom_slots);
      if (sp <= 0 || allocateAligned(used, sp, 0) < 0) romOk = false;
    }

    var totalSlots = 0;
    for (var t = 0; t < items.length; t++) totalSlots += Math.max(0, num(items[t].rom_slots));

    if (r12) {
      var maxSingle = 0;
      for (var m = 0; m < sramGames.length; m++) {
        var sk = Math.max(32, num(sramGames[m].save_kb));
        if (sk > maxSingle) maxSingle = sk;
      }
      var r12SaveOk = maxSingle <= physSramKb;
      var r12RomUsedKb = totalSlots * 512;
      var r12RomTotalKb = Math.max(512, (slots - 1 - poolSlots512k) * 512);
      var poolMb = poolSlots512k * 0.5;
      var r12RomText;
      if (over32) {
        romOk = false;
        r12RomText = en ? "Single ROM exceeds 32MB max" : "单个 ROM 超过 32MB 上限";
      } else if (over16) {
        romOk = false;
        r12RomText = en ? "Over 16MB — choose the 128MB cart" : "超过 16MB 请选 128MB 卡";
      } else {
        r12RomText = fmtNum(r12RomUsedKb / 1024) + " / " + fmtNum(r12RomTotalKb / 1024) + " MB (+" + fmtNum(poolMb) + "M)";
        if (!romOk) r12RomText += en ? "  ⚠ Not enough space" : "  ⚠ 空间不足";
      }
      var r12SaveText = maxSingle + "/" + physSramKb + " KB · " + sramGames.length + (en ? " saves" : " 款");
      var r12Errors = [];
      if (over32) {
        r12Errors.push(en ? "A single ROM exceeds 32MB and is not supported by hardware" : "单个 ROM 超过 32MB，合卡硬件不支持");
      } else if (over16) {
        r12Errors.push(en ? "A single ROM exceeds 16MB; choose the 128MB cartridge" : "单个 ROM 超过 16MB，请选择 128MB 卡型");
      } else if (!romOk) {
        r12Errors.push(en ? ("Not enough ROM space: used " + fmtNum(r12RomUsedKb / 1024) + "MB, available " + fmtNum(r12RomTotalKb / 1024) + "MB")
                          : ("ROM 空间不足：已用 " + fmtNum(r12RomUsedKb / 1024) + "MB，可用 " + fmtNum(r12RomTotalKb / 1024) + "MB"));
      }
      if (!r12SaveOk) {
        r12Errors.push(en ? ("Single game save (" + maxSingle + "KB) exceeds physical SRAM (" + physSramKb + "KB)")
                          : ("单款游戏存档（" + maxSingle + "KB）超过物理 SRAM（" + physSramKb + "KB）"));
      }
      return {
        cart: cart,
        save_mode: "flash_pool",
        pool_secs: poolSecs,
        pool_kb: poolSlots512k * 512,
        rom_used_kb: r12RomUsedKb,
        rom_total_kb: r12RomTotalKb,
        rom_ok: romOk,
        save_used_kb: maxSingle,
        save_total_kb: physSramKb,
        save_ok: r12SaveOk,
        ok: romOk && r12SaveOk,
        rom_pct: Math.min(100, r12RomUsedKb * 100 / r12RomTotalKb),
        save_pct: Math.min(100, maxSingle * 100 / physSramKb),
        rom_text: r12RomText,
        save_text: r12SaveText,
        errors: r12Errors
      };
    }

    var unit = cart === 8 ? 64 : 32;
    var slotCount = cart === 8 ? 4 : (physSramKb === 256 ? 8 : 16);
    var sused = new Array(slotCount).fill(false);
    var saveOk = true;
    var bySave = sramGames.slice().sort(function (a, b) { return num(b.save_kb) - num(a.save_kb); });
    for (var s = 0; s < bySave.length; s++) {
      var span = Math.floor(Math.max(num(bySave[s].save_kb), unit) / unit);
      if (span <= 0 || allocateAligned(sused, span, 0) < 0) saveOk = false;
    }

    var romKb = (1 + totalSlots) * 512;
    var saveKb = 0;
    for (var u = 0; u < sramGames.length; u++) saveKb += Math.max(num(sramGames[u].save_kb), unit);

    var romUsedKb, romTotalKb;
    if (cart === 64 || cart === 128) {
      romUsedKb = romKb - 512;
      romTotalKb = cart === 64 ? 64000 : 127 * 1024;
    } else {
      romUsedKb = romKb;
      romTotalKb = cart * 1024;
    }
    var saveTotalKb = slotCount * unit;

    var romText;
    if (over32) {
      romOk = false;
      romText = en ? "Single ROM exceeds 32MB max" : "单个 ROM 超过 32MB 上限";
    } else if (over16) {
      romOk = false;
      romText = en ? "Over 16MB — choose the 128MB cart" : "超过 16MB 请选 128MB 卡";
    } else {
      var suffix = (cart === 64 || cart === 128)
        ? (en ? " (games)" : "（游戏）")
        : (en ? " (incl. 512KB menu)" : "（含菜单 512KB）");
      romText = fmtNum(romUsedKb / 1024) + "MB / " + fmtNum(romTotalKb / 1024) + "MB" + suffix;
      if (!romOk) romText += en ? "  ⚠ Not enough space" : "  ⚠ 空间不足";
    }
    var saveTextVal = saveKb + "KB / " + saveTotalKb + "KB" +
      (saveOk ? "" : (en ? "  ⚠ Not enough save space" : "  ⚠ 存档空间不足"));

    var errors = [];
    if (over32) {
      errors.push(en ? "A single ROM exceeds 32MB and is not supported by hardware" : "单个 ROM 超过 32MB，合卡硬件不支持");
    } else if (over16) {
      errors.push(en ? "A single ROM exceeds 16MB; choose the 128MB cartridge" : "单个 ROM 超过 16MB，请选择 128MB 卡型");
    } else if (!romOk) {
      errors.push(en ? ("Not enough ROM space: used " + fmtNum(romUsedKb / 1024) + "MB, available " + fmtNum(romTotalKb / 1024) + "MB")
                     : ("ROM 空间不足：已用 " + fmtNum(romUsedKb / 1024) + "MB，可用 " + fmtNum(romTotalKb / 1024) + "MB"));
    }
    if (!saveOk) {
      errors.push(en ? ("Not enough save space: used " + saveKb + "KB, available " + saveTotalKb + "KB")
                     : ("存档空间不足：已用 " + saveKb + "KB，可用 " + saveTotalKb + "KB"));
    }

    return {
      cart: cart,
      save_mode: "sram",
      rom_used_kb: romUsedKb,
      rom_total_kb: romTotalKb,
      rom_ok: romOk,
      save_used_kb: saveKb,
      save_total_kb: saveTotalKb,
      save_ok: saveOk,
      ok: romOk && saveOk,
      rom_pct: Math.min(100, romUsedKb * 100 / romTotalKb),
      save_pct: Math.min(100, saveKb * 100 / saveTotalKb),
      rom_text: romText,
      save_text: saveTextVal,
      errors: errors
    };
  }

  function fmtNum(x) {
    // mimic Python "{:g}" for our values (up to 2 decimals)
    var n = Number(x);
    if (!isFinite(n)) return String(x);
    return String(parseFloat(n.toFixed(2)));
  }

  function formatRomSize(kb) {
    kb = num(kb);
    return kb >= 1024 ? fmtNum(kb / 1024) + "MB" : kb + "KB";
  }

  /* ---------------- variants / selection ---------------- */
  var labelEnCache = typeof WeakMap !== "undefined" ? new WeakMap() : null;

  function filterLabel(filter, lang) {
    if (!isEn(lang)) return filter;
    var map = {
      "全部游戏": "All games",
      "仅 WS 黑白": "WS (B&W) only",
      "仅 WSC 彩色": "WSC (color) only",
      "汉化版": "Chinese-patched",
      "英化版": "English-patched",
      "自制游戏": "Homebrew",
      "无 IGR 游戏": "No-IGR games",
      "程序/工具": "Programs / tools"
    };
    return map[filter] || filter;
  }

  function variantLabelEnBase(variant) {
    var obj = variant || {};
    if (labelEnCache && typeof obj === "object" && labelEnCache.has(obj)) return labelEnCache.get(obj);
    var label = String(obj.label || "");
    var kind = obj.src_kind || "";
    var out = label;
    if (kind === "cn_patch") {
      out = "Chinese patch";
      var mv = label.match(/v\d+(?:\.\d+)*/i);
      if (mv) out += " " + mv[0];
      if (label.indexOf("宋体") >= 0) out += " (SimSun font)";
      else if (label.indexOf("点阵") >= 0) out += " (bitmap font)";
    } else if (kind === "en_patch") {
      out = label.replace(/^英化版\s*/, "English patch · ")
        .replace(/（含亚古兽）/g, " (with Agumon)")
        .replace(/\[新译\]/g, "[new translation]")
        .replace(/\[旧译\]/g, "[old translation]");
    } else if (kind === "homebrew") {
      out = label.replace(/^原版$/, "Original").replace(/IPS屏幕版/g, "IPS screen version");
    } else {
      var pairs = [
        [/日韩版/g, "Japan/Korea"], [/日版/g, "Japan"], [/港版/g, "Hong Kong"],
        [/韩版/g, "Korea"], [/美版/g, "USA"], [/世界版/g, "World"],
        [/体验版/g, "Demo"], [/非卖品/g, "Not for sale"], [/非官方/g, "Unofficial"],
        [/Alt版/g, "Alt ver."], [/原版/g, "Original"]
      ];
      for (var i = 0; i < pairs.length; i++) out = out.replace(pairs[i][0], pairs[i][1]);
    }
    if (labelEnCache && typeof obj === "object") labelEnCache.set(obj, out);
    return out;
  }

  function variantLabel(master, variant, lang) {
    if (!variant) return "";
    if (!isEn(lang)) return variant.label || "";
    var out = variantLabelEnBase(variant);
    var list = (master && master.variants) || [];
    var idx = list.indexOf(variant);
    if (idx > 0) {
      var dup = 1;
      for (var k = 0; k < idx; k++) {
        if (variantLabelEnBase(list[k]) === out) dup++;
      }
      if (dup > 1) out += " #" + dup;
    }
    return out;
  }

  function defaultVariant(master) {
    var vs = (master && master.variants) || [];
    for (var i = 0; i < vs.length; i++) {
      if (vs[i].src_kind === "official" && vs[i].label.indexOf("Rev") < 0 && vs[i].label.indexOf("Alt") < 0) return vs[i];
    }
    for (var j = 0; j < vs.length; j++) if (vs[j].src_kind === "official") return vs[j];
    return vs[0] || null;
  }

  /* ---------------- 自定义 ROM（客户自行上传，不在内置数据库） ----------------
     存档字节判定与 scripts/scan_roms.py 的 SAVE_TYPE 表一致：raw[-5]。
     自定义 ROM 无法用 vcode（选单码）表达，只能通过交接文件内嵌 base64 传输。 */
  var CUSTOM_SAVE_TYPES = {
    0x00: ["NONE", 0], 0x01: ["SRAM", 32], 0x02: ["SRAM", 32],
    0x03: ["SRAM", 128], 0x04: ["SRAM", 256], 0x05: ["SRAM", 512],
    0x10: ["EEPROM", 1], 0x20: ["EEPROM", 2], 0x50: ["EEPROM", 1]
  };

  function detectSaveFromBytes(u8) {
    if (!u8 || u8.length < 16) return { kind: "NONE", kb: 0, byte: 0, known: false };
    var sb = u8[u8.length - 5];
    var hit = CUSTOM_SAVE_TYPES[sb];
    return hit
      ? { kind: hit[0], kb: hit[1], byte: sb, known: true }
      : { kind: "UNKNOWN", kb: 0, byte: sb, known: false };
  }

  function isCustom(it) { return !!(it && it.custom === true); }

  function makeCustomSelectionItem(opts) {
    opts = opts || {};
    var size = Math.max(1, num(opts.size, 0));
    var slots = Math.max(1, nextPow2RomSize(size) / (512 * 1024));
    var fileName = String(opts.file || "custom.ws");
    var base = String(opts.menuName || "").trim() || fileName.replace(/\.(ws|wsc)$/i, "");
    var name = uniqueMenuName(base, opts.existingNames);
    var save = opts.save || {};
    var kind = String(save.kind || "NONE");
    var kb = num(save.kb, 0);
    return {
      custom: true,
      master_id: "",
      system: String(opts.system || "WS").toUpperCase() === "WSC" ? "WSC" : "WS",
      cn_name: base,
      en_title: base,
      variant_label: isEn(opts.lang) ? "Your ROM" : "自有 ROM",
      vcode: "",
      sha1: String(opts.sha1 || ""),
      file: fileName,
      rel: "",
      path: "",
      name: name,
      patch: null,
      rom_slots: slots,
      size_kb: Math.floor(size / 1024),
      save_kind: kind,
      save_kb: kb,
      rom_b64: String(opts.romB64 || ""),
      save_byte: num(save.byte, 0)
    };
  }

  function uniqueMenuName(baseTitle, existingNames) {
    var base = String(baseTitle || "").trim();
    var tbl = WIDTH_TABLE || {};
    var maxPx = tbl.maxPx || 199;
    var maxBytes = tbl.maxBytes || 31;
    // 按实机像素宽度截断（同时含 31 字节上限），保证末尾字形不被切。
    var name = truncateToPixels(base, maxPx, maxBytes).replace(/\s+$/, "");
    var used = {};
    (existingNames || []).forEach(function (n) { used[n] = true; });
    if (used[name]) {
      var stem = name.replace(/ #[0-9]+$/, "");
      for (var n = 2; n <= MAX_GAMES + 1; n++) {
        var suffix = " #" + n;
        var sufBytes = utf8Len(suffix);
        var sufPx = textWidthPx(suffix);
        var prefix = truncateToPixels(stem, Math.max(0, maxPx - sufPx), Math.max(0, maxBytes - sufBytes)).replace(/\s+$/, "");
        var cand = prefix + suffix;
        if (!used[cand]) { name = cand; break; }
      }
    }
    return name;
  }

  function makeSelectionItem(master, variant, menuName, existingNames, lang) {
    var size = num(variant.size, 0) || num(variant.size_kb, 0) * 1024;
    if (!size) size = 1024;
    var slots = Math.max(1, nextPow2RomSize(size) / (512 * 1024));
    var eff = variantEffectiveSave(variant);
    var fallback = isEn(lang) ? (master.en_title || master.cn_name || "") : (master.cn_name || master.en_title || "");
    var source = menuName || fallback;
    var base = String(source || "").trim() || fallback;
    var name = uniqueMenuName(base, existingNames);
    return {
      master_id: master.id,
      system: master.system,
      cn_name: master.cn_name,
      en_title: master.en_title,
      variant_label: variant.label,
      vcode: variant.vcode || "",
      sha1: variant.sha1,
      file: variant.file || "",
      rel: variant.rel || "",
      path: "",
      name: name,
      patch: variant.patch || null,
      rom_slots: slots,
      size_kb: Math.floor(num(variant.size_kb, 0) || size / 1024),
      save_kind: eff[0],
      save_kb: eff[1]
    };
  }

  function localIso(d) {
    function p(n) { return n < 10 ? "0" + n : "" + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" +
      p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  function buildHandoff(selection, cart, now, lang, opts) {
    cart = parseInt(cart, 10);
    opts = opts || {};
    var est = estimate(selection, cart, lang, opts);
    var effMode = est.save_mode || "sram";
    var items = selection.map(function (it, i) {
      var row = {
        order: i + 1,
        master_id: it.master_id,
        system: it.system,
        cn_name: it.cn_name,
        en_title: it.en_title,
        variant_label: it.variant_label,
        sha1: it.sha1,
        file: it.file,
        rel: it.rel || "",
        path: "",
        menu_name: it.name,
        patch: it.patch || null,
        rom_slots: it.rom_slots,
        size_kb: it.size_kb,
        save_kind: it.save_kind,
        save_kb: it.save_kb
      };
      if (isCustom(it)) {
        row.custom = true;
        row.rom_b64 = it.rom_b64 || "";
        row.save_byte = num(it.save_byte, 0);
      }
      return row;
    });
    return {
      format: HANDOFF_FORMAT,
      version: 1,
      lang: lang === "en" ? "en" : "zh",
      created: localIso(now || new Date()),
      cart_mb: cart,
      cart_label: cart + "MB Flash + " + est.save_total_kb + "KB SRAM",
      sram_kb: est.save_total_kb,
      save_mode: effMode,
      count: selection.length,
      estimate: {
        rom_used_kb: est.rom_used_kb,
        rom_total_kb: est.rom_total_kb,
        save_used_kb: est.save_used_kb,
        save_total_kb: est.save_total_kb
      },
      items: items
    };
  }

  /* ---------------- 文本选单码 WSC1（与 src/selection_code.py 对偶） ---------------- */
  var CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  var CODE_PREFIX = "WSC1";

  function codeIndexToStr(value, width) {
    var out = "";
    for (var i = 0; i < width; i++) {
      out = CODE_ALPHABET.charAt(value % 32) + out;
      value = Math.floor(value / 32);
    }
    return out;
  }

  function crc32Ascii(text) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < text.length; i++) {
      crc ^= text.charCodeAt(i);
      for (var k = 0; k < 8; k++) {
        crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1);
      }
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function normVcode(raw) {
    var s = String(raw || "").toUpperCase().replace(/\s+/g, "");
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === "I" || ch === "L") ch = "1";
      else if (ch === "O") ch = "0";
      if (CODE_ALPHABET.indexOf(ch) < 0) throw new Error("版本代码包含无法识别的字符：" + s.charAt(i));
      out += ch;
    }
    if (out.length !== 3) throw new Error("版本代码长度应为 3 位：" + s);
    return out;
  }

  function encodeSelectionCode(selection, cart, masterIndex, lang) {
    var list = selection || [];
    if (!list.length) throw new Error("选单为空，无法生成选单码");
    if (list.length > MAX_GAMES) throw new Error("选单超过 " + MAX_GAMES + " 个游戏，无法生成选单码");
    cart = parseInt(cart, 10);
    if (CART_OPTIONS.indexOf(cart) < 0) throw new Error("卡型无法识别，无法生成选单码");
    var payload = "";
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (isCustom(it)) throw new Error(isEn(lang)
        ? "Your own uploaded ROMs cannot be encoded as a selection code — please generate a handoff file instead."
        : "自行上传的自定义 ROM 无法生成选单码，请改用「生成交接文件」发送。");
      var vc = String(it.vcode || "").toUpperCase();
      if (!vc && masterIndex) {
        var m = masterIndex[it.master_id];
        var vs = (m && m.variants) || [];
        for (var j = 0; j < vs.length; j++) {
          if (vs[j].sha1 === it.sha1 && vs[j].vcode) { vc = String(vs[j].vcode).toUpperCase(); break; }
        }
      }
      if (!vc) throw new Error("游戏「" + (it.name || it.cn_name || "?") + "」缺少版本代码（请刷新页面更新数据）");
      payload += normVcode(vc);
    }
    var en = isEn(lang);
    var body = (en ? "1-" + cart + "-en-" + payload : "1-" + cart + "-" + payload);
    var check = codeIndexToStr(crc32Ascii(body) & 0xFFFFF, 4);
    return CODE_PREFIX + "-" + cart + (en ? "-EN" : "") + "-" + payload + "-" + check;
  }

  function normCodeChars(text) {
    var s = String(text || "").toUpperCase().replace(/\s+/g, "");
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === "I" || ch === "L") ch = "1";
      else if (ch === "O") ch = "0";
      if (CODE_ALPHABET.indexOf(ch) < 0) throw new Error("选单码包含无法识别的字符：" + s.charAt(i));
      out += ch;
    }
    return out;
  }

  function decodeSelectionCode(text) {
    var raw = String(text || "").replace(/\s+/g, "").toUpperCase();
    if (!raw) throw new Error("选单码为空");
    if (raw.indexOf(CODE_PREFIX + "-") !== 0) throw new Error("不是 WSC1 选单码（应以 WSC1- 开头）");
    var parts = raw.split("-");
    if (parts.length < 4) throw new Error("选单码不完整，可能复制时缺了一段");
    var cart = parseInt(parts[1], 10);
    if (!/^\d+$/.test(parts[1]) || CART_OPTIONS.indexOf(cart) < 0) {
      throw new Error("选单码中的卡型无法识别");
    }
    var en = parts.length >= 5 && parts[2] === "EN";
    var payloadParts = en ? parts.slice(3, -1) : parts.slice(2, -1);
    var check = normCodeChars(parts[parts.length - 1]);
    if (check.length !== 4) throw new Error("选单码末尾的校验段不完整");
    var payload = normCodeChars(payloadParts.join(""));
    if (!payload) throw new Error("选单码中没有游戏条目");
    if (payload.length % 3 !== 0) throw new Error("选单码长度不正确，可能复制不完整");
    var vcodes = [];
    for (var i = 0; i < payload.length; i += 3) vcodes.push(payload.slice(i, i + 3));
    if (vcodes.length > MAX_GAMES) throw new Error("选单码包含超过 " + MAX_GAMES + " 个游戏，超出合卡上限");
    var body = (en ? "1-" + cart + "-en-" + payload : "1-" + cart + "-" + payload);
    if (codeIndexToStr(crc32Ascii(body) & 0xFFFFF, 4) !== check) {
      throw new Error("选单码校验失败，可能复制不完整或被改动");
    }
    return { cart_mb: cart, lang: en ? "en" : "zh", vcodes: vcodes, count: vcodes.length };
  }

  /* ---------------- filtering / sorting ---------------- */
  var FILTERS = ["全部游戏", "仅 WS 黑白", "仅 WSC 彩色", "汉化版", "英化版", "自制游戏", "无 IGR 游戏", "程序/工具"];

  function matchesFilter(m, filter) {
    var hasCn = (m.variants || []).some(function (v) { return v.src_kind === "cn_patch"; });
    var hasEn = (m.variants || []).some(function (v) { return v.src_kind === "en_patch"; });
    var hasNoIgr = (m.variants || []).some(function (v) { return v.igr === false; });
    switch (filter) {
      case "仅 WS 黑白": return m.category === "game" && m.system === "WS";
      case "仅 WSC 彩色": return m.category === "game" && m.system === "WSC";
      case "汉化版": return m.category === "game" && hasCn;
      case "英化版": return m.category === "game" && hasEn;
      case "自制游戏": return m.category === "homebrew";
      case "无 IGR 游戏": return m.category !== "program" && hasNoIgr;
      case "程序/工具": return m.category === "program";
      case "全部游戏":
      default:
        return m.category === "game";
    }
  }

  function filterMasters(masters, filter, query) {
    var q = String(query || "").trim().toLowerCase();
    return masters.filter(function (m) {
      if (!matchesFilter(m, filter)) return false;
      if (!q) return true;
      var hay = [m.cn_name, m.en_title, m.base].concat(m.aliases || []).join(" ").toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function cnNameLetter(name, py) {
    var ch = String(name || " ").charAt(0) || " ";
    if (ch >= "\u4e00" && ch <= "\u9fff") {
      return (py && py.initial && py.initial[ch]) || ch;
    }
    return ch.toUpperCase();
  }

  function cnSortKey(name, py) {
    return [cnNameLetter(name, py), (py && py.pinyin && py.pinyin[name]) || name];
  }

  function enSortKey(name) {
    var t = String(name || "");
    return [t.slice(0, 1).toUpperCase(), t.toLowerCase()];
  }

  function saveSortKb(master, variant) {
    var eff = variantEffectiveSave(variant);
    if (eff[0] === "SRAM") return eff[1] || 0;
    if (eff[0] === "EEPROM") return num(variant.orig_save_kb != null ? variant.orig_save_kb : variant.save_kb, 0);
    return 0;
  }

  function compareKeys(a, b) {
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = a[i], y = b[i];
      if (x === y) continue;
      if (typeof x === "number" && typeof y === "number") return x - y;
      return String(x) < String(y) ? -1 : 1;
    }
    return 0;
  }

  function sortMasters(masters, filter, query, sortCol, sortDir, py) {
    var list = filterMasters(masters, filter || "全部游戏", query || "");
    var decorated = list.map(function (m, i) { return { m: m, i: i }; });
    var asc = (sortDir || 1) >= 0;
    if (sortCol === "rom" || sortCol === "save" || sortCol === "en" || sortCol === "cn") {
      decorated.forEach(function (d) {
        var v = defaultVariant(d.m);
        if (sortCol === "rom") d.key = [num(v.size_kb, 0)];
        else if (sortCol === "save") d.key = [saveSortKb(d.m, v)];
        else if (sortCol === "en") d.key = enSortKey(d.m.en_title);
        else d.key = cnSortKey(d.m.cn_name, py);
      });
      decorated.sort(function (a, b) {
        var c = compareKeys(a.key, b.key);
        if (c !== 0) return asc ? c : -c;
        return a.i - b.i;
      });
    } else {
      var catOrder = { game: 0, homebrew: 1, program: 2 };
      decorated.sort(function (a, b) {
        var ca = typeof catOrder[a.m.category] === "number" ? catOrder[a.m.category] : 9;
        var cb = typeof catOrder[b.m.category] === "number" ? catOrder[b.m.category] : 9;
        if (ca !== cb) return ca - cb;
        var sa = a.m.system === "WS" ? 0 : 1;
        var sb = b.m.system === "WS" ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return a.i - b.i;
      });
    }
    return decorated.map(function (d) { return d.m; });
  }

  return {
    HANDOFF_FORMAT: HANDOFF_FORMAT,
    MAX_GAMES: MAX_GAMES,
    CART_LABELS: CART_LABELS,
    CART_SPECS: CART_SPECS,
    CART_OPTIONS: CART_OPTIONS,
    r12SectorsForSaveKb: r12SectorsForSaveKb,
    FILTERS: FILTERS,
    utf8Len: utf8Len,
    utf8Slice: utf8Slice,
    truncateUtf8: truncateUtf8,
    setWidthTable: setWidthTable,
    setGlyphWidths: setGlyphWidths,
    charWidthPx: charWidthPx,
    textWidthPx: textWidthPx,
    truncateToPixels: truncateToPixels,
    variantEffectiveSave: variantEffectiveSave,
    saveText: saveText,
    listSaveText: listSaveText,
    classifyIps: classifyIps,
    nextPow2RomSize: nextPow2RomSize,
    romSlots: romSlots,
    allocateAligned: allocateAligned,
    estimate: estimate,
    formatRomSize: formatRomSize,
    defaultVariant: defaultVariant,
    makeSelectionItem: makeSelectionItem,
    CUSTOM_SAVE_TYPES: CUSTOM_SAVE_TYPES,
    detectSaveFromBytes: detectSaveFromBytes,
    isCustom: isCustom,
    makeCustomSelectionItem: makeCustomSelectionItem,
    uniqueMenuName: uniqueMenuName,
    variantLabel: variantLabel,
    filterLabel: filterLabel,
    localIso: localIso,
    buildHandoff: buildHandoff,
    encodeSelectionCode: encodeSelectionCode,
    decodeSelectionCode: decodeSelectionCode,
    matchesFilter: matchesFilter,
    filterMasters: filterMasters,
    cnNameLetter: cnNameLetter,
    cnSortKey: cnSortKey,
    enSortKey: enSortKey,
    saveSortKb: saveSortKb,
    sortMasters: sortMasters
  };
});
