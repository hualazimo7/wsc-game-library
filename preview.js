/* WSC 实机菜单预览：用真实字模在 Canvas 上逐像素还原菜单屏幕（纯前端，无后端）。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WSCPreview = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SCREEN_W = 224, SCREEN_H = 144;
  var LINE_H = 13, LIST_Y = 14, HEADER_H = 12;
  var NAME_X0 = 6, NAME_RIGHT = 220;
  var COLORS = {
    bg: "#ffffff", bar: "#ffce52", ink: "#102041",
    header: "#102041", sel: "#ffffff", footer: "#5a6478", tabbar: "#102041"
  };

  var GLYPHS = null;   // {ch: base64(24 bytes)}
  var WIDTHS = null;   // {ch: px}

  function setGlyphData(data) { GLYPHS = data && data.glyphs; WIDTHS = data && data.widths; }

  function width(ch) {
    if (WIDTHS && WIDTHS[ch] != null) return WIDTHS[ch];
    var cp = ch.codePointAt(0);
    if (cp >= 0x4e00 && cp <= 0x9fff) return 12;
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
  function drawText(ctx, x, y, text, color, cut) {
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
      }
      x += w;
    }
    return x;
  }

  function textWidth(text) {
    return Array.from(String(text || "")).reduce(function (a, c) { return a + width(c); }, 0);
  }

  // 依次绘制每个游戏名，按实机规则（序号 + 名字，200px 截断），返回实际显示的行数据。
  function layout(names) {
    var rows = [];
    for (var i = 0; i < names.length; i++) {
      var num = String(i + 1) + ".";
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

    // 顶部标签栏：GAMES / TOOLS / OPTIONS / ABOUT（GAMES 高亮）
    ctx.fillStyle = COLORS.tabbar;
    ctx.fillRect(0, 0, SCREEN_W, HEADER_H);
    var tabs = ["GAMES", "TOOLS", "OPTIONS", "ABOUT"];
    for (var t = 0; t < 4; t++) {
      var tw = textWidth(tabs[t]);
      var tx = 56 * t + Math.max(0, (56 - Math.min(56, tw)) / 2);
      ctx.fillStyle = t === 0 ? COLORS.sel : COLORS.header;
      drawText(ctx, tx, 0, tabs[t], t === 0 ? COLORS.sel : "#cbd8f2", false);
    }

    var rows = layout(names);
    var visible = Math.min(rows.length, 9);
    for (var r = 0; r < visible; r++) {
      var y = LIST_Y + r * LINE_H;
      var sel = r === 0;
      if (sel) { ctx.fillStyle = COLORS.bar; ctx.fillRect(0, y, SCREEN_W, LINE_H); }
      ctx.fillStyle = sel ? COLORS.sel : COLORS.ink;
      drawText(ctx, NAME_X0, y, rows[r].num, ctx.fillStyle, false);
      var nx = NAME_X0 + textWidth(rows[r].num);
      drawText(ctx, nx, y, rows[r].name, ctx.fillStyle, true);
    }

    // 底部信息
    ctx.fillStyle = COLORS.footer;
    drawText(ctx, 6, 132, "Y4/Y2 Page", COLORS.footer, false);
    var cnt = "B Back";
    drawText(ctx, 220 - textWidth(cnt), 132, cnt, COLORS.footer, false);

    ctx.restore();
    return rows;
  }

  return {
    setGlyphData: setGlyphData,
    drawMenu: drawMenu,
    layout: layout,
    textWidth: textWidth,
    SCREEN_W: SCREEN_W, SCREEN_H: SCREEN_H
  };
});
