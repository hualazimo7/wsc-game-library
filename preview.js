/* WSC 实机菜单预览：用真实字模在 Canvas 上逐像素还原菜单屏幕（纯前端，无后端）。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WSCPreview = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SCREEN_W = 224, SCREEN_H = 144;
  var LINE_H = 13, LIST_Y = 14, HEADER_H = 12, FOOTER_Y = 132;
  var NAME_X0 = 6, NAME_RIGHT = 220;
  // 与菜单固件调色板一致：白底、深蓝字、黄高亮条、镂空深色字（punch-out）。
  var COLORS = {
    bg: "#ffffff", bar: "#ffce52", ink: "#102041",
    header: "#102041", headerText: "#ffffff", tabActiveText: "#102041",
    sel: "#102041", footer: "#5a6478"
  };

  var GLYPHS = null;   // {ch: base64(24 bytes)}
  var WIDTHS = null;   // {ch: px}

  function setGlyphData(data) { GLYPHS = data && data.glyphs; WIDTHS = data && data.widths; }

  function width(ch) {
    if (WIDTHS && WIDTHS[ch] != null) return WIDTHS[ch];
    var cp = ch.codePointAt(0);
    if ((cp >= 0x3000 && cp <= 0x30ff) || (cp >= 0x3400 && cp <= 0x4dbf) ||
        (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff) ||
        (cp >= 0xff00 && cp <= 0xffef)) return 12;
    if (cp === 0x20) return 4;
    return 6;
  }

  function decodeGlyph(ch) {
    if (!GLYPHS || !GLYPHS[ch]) return null;
    var b64 = GLYPHS[ch];
    var bin = atob(b64);
    var rows = [];
    for (var y = 0; y < 12; y++) {
      rows.push(((bin.charCodeAt(y * 2) & 0xff) << 8) | (bin.charCodeAt(y * 2 + 1) & 0xff));
    }
    return rows; // 12 rows, 12-bit masks (bit11 = leftmost)
  }

  // 逐字形绘制文字到原始像素坐标；返回结束 x。cut=true 时在 NAME_RIGHT 截断。
  // 子集外字符回退 Canvas fillText，不再静默留白。
  function drawText(ctx, x, y, text, color, cut) {
    if (color) ctx.fillStyle = color;
    var chars = Array.from(String(text || ""));
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i], w = width(ch);
      if (cut && x + w > NAME_RIGHT) break;
      var rows = decodeGlyph(ch);
      if (rows) {
        for (var ry = 0; ry < 12; ry++) {
          var m = rows[ry];
          for (var rx = 0; rx < 12; rx++) {
            if ((m >> (11 - rx)) & 1) ctx.fillRect(x + rx, y + ry, 1, 1);
          }
        }
      } else if (ch !== " ") {
        ctx.save();
        ctx.font = '11px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.textBaseline = "top";
        ctx.fillText(ch, x, y);
        ctx.restore();
      }
      x += w;
    }
    return x;
  }

  function textWidth(text) {
    return Array.from(String(text || "")).reduce(function (a, c) { return a + width(c); }, 0);
  }

  // 两位/三位补零序号（与固件 sb_num2 / sb_num3 一致）：01. / 001.
  function indexLabel(i, total) {
    var n = i + 1;
    if (total >= 100) {
      return (n < 10 ? "00" : n < 100 ? "0" : "") + n + ".";
    }
    return (n < 10 ? "0" : "") + n + ".";
  }

  // 依次绘制每个游戏名，按实机规则（序号 + 名字，220px 截断），返回实际显示的行数据。
  function layout(names) {
    var rows = [];
    var tot = names.length;
    for (var i = 0; i < tot; i++) {
      var num = indexLabel(i, tot);
      var shown = "", x = NAME_X0 + textWidth(num);
      var chars = Array.from(String(names[i] || ""));
      for (var j = 0; j < chars.length; j++) {
        var w = width(chars[j]);
        if (x + w > NAME_RIGHT) break;
        shown += chars[j];
        x += w;
      }
      rows.push({ num: num, name: shown, full: names[i] || "" });
    }
    return rows;
  }

  function drawMenu(canvas, names, opts) {
    opts = opts || {};
    var ctx = canvas.getContext("2d");
    var scale = opts.scale || 3;
    canvas.width = SCREEN_W * scale;
    canvas.height = SCREEN_H * scale;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(scale, scale);

    // 顶部标签栏：每个标签 56px，当前页黄底+镂空深色字，其余深蓝底+白字。
    var en = opts.lang !== "zh";
    var tabs = en ? ["GAMES", "TOOLS", "OPTIONS", "ABOUT"]
                  : ["游戏", "工具", "设置", "关于"];
    for (var t = 0; t < 4; t++) {
      var active = t === 0;
      ctx.fillStyle = active ? COLORS.bar : COLORS.header;
      ctx.fillRect(56 * t, 0, 56, HEADER_H);
      var tw = textWidth(tabs[t]);
      var tx = 56 * t + Math.floor(Math.max(0, (56 - Math.min(56, tw)) / 2));
      drawText(ctx, tx, 0, tabs[t],
               active ? COLORS.tabActiveText : COLORS.headerText, false);
    }

    var rows = layout(names);
    var total = Math.min(rows.length, 250);
    var selIdx = Math.max(0, Math.min(total - 1, opts.selectedIdx || 0));
    var pageStart = total > 0 ? Math.floor(selIdx / 9) * 9 : 0;
    var visible = Math.min(total - pageStart, 9); // 固件 VISIBLE_GAMES = 9（LINE_H=13）
    for (var r = 0; r < visible; r++) {
      var idx = pageStart + r;
      var y = LIST_Y + r * LINE_H;
      var sel = idx === selIdx;
      if (sel) { ctx.fillStyle = COLORS.bar; ctx.fillRect(0, y, SCREEN_W, LINE_H); }
      // 高亮行用镂空深色字（固件 LVL_SEL = punch-out），普通行深蓝字。
      var ink = sel ? COLORS.sel : COLORS.ink;
      drawText(ctx, NAME_X0, y, rows[idx].num, ink, false);
      var nx = NAME_X0 + textWidth(rows[idx].num);
      drawText(ctx, nx, y, rows[idx].name, ink, true);
    }

    // 底部：与固件 draw_footer 一致 —— 当前选中游戏的 ROM:<大小> SAV:<存档> <标志>，右侧 NN/TT。
    var curItem = (opts.items && opts.items[selIdx]) || null;
    var romLbl = itemRomLabel(curItem);
    var savLbl = itemSaveLabel(curItem);
    var flag = opts.igr === false ? " 16B" : " IGR";
    var foot = "ROM:" + romLbl + " SAV:" + savLbl + flag;
    drawText(ctx, 4, FOOTER_Y, foot, COLORS.footer, false);
    var curNo = total > 0 ? (selIdx + 1) : 0;
    var cnt = (curNo < 10 ? "0" : "") + curNo + "/" + (total < 10 ? "0" : "") + total;
    drawText(ctx, 220 - textWidth(cnt), FOOTER_Y, cnt, COLORS.footer, false);

    ctx.restore();
    return rows;
  }

  function itemRomLabel(it) {
    if (!it) return "512K";
    var kb = Math.max(512, (Number(it.rom_slots) || 1) * 512);
    if (kb < 1024) return kb + "K";
    return (kb / 1024) + "MB";
  }

  function itemSaveLabel(it) {
    if (!it || it.save_kind !== "SRAM" || !Number(it.save_kb)) return "NONE";
    var kb = Number(it.save_kb);
    var labels = [[32, "32K"], [64, "64K"], [128, "128K"], [256, "256K"], [512, "512K"]];
    for (var i = 0; i < labels.length; i++) {
      if (kb <= labels[i][0]) return labels[i][1];
    }
    return "512K";
  }

  function hasGlyphData() { return !!(GLYPHS && WIDTHS); }

  return {
    setGlyphData: setGlyphData,
    hasGlyphData: hasGlyphData,
    drawMenu: drawMenu,
    layout: layout,
    textWidth: textWidth,
    SCREEN_W: SCREEN_W, SCREEN_H: SCREEN_H
  };
});
