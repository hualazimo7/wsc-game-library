(function () {
  "use strict";

  var L = window.WSCLogic;
  var $ = function (id) { return document.getElementById(id); };
  var STORAGE_KEY = "wsc_web_selection_v1";
  var LANG_KEY = "wsc_web_lang";

  function loadLang() {
    try { return localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh"; } catch (e) { return "zh"; }
  }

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
    cart: 64,
    sram_kb: 512,
    save_mode: "flash_pool",
    lang: "zh"
  };
  state.lang = loadLang();

  function isEn() { return state.lang === "en"; }
  function effectiveSaveMode() {
    return (state.save_mode === "flash_pool" && state.cart !== 8) ? "flash_pool" : "sram";
  }
  function effectiveSramKb() {
    return state.cart === 8 ? 256 : (state.sram_kb === 256 ? 256 : 512);
  }
  function estimateOpts() {
    return { save_mode: effectiveSaveMode(), sram_kb: effectiveSramKb() };
  }
  function currentCartLabel() {
    var base = state.cart + "MB Flash + " + effectiveSramKb() + "KB SRAM";
    return effectiveSaveMode() === "flash_pool" ? (base + (isEn() ? " (Flash Pool)" : "（Flash 存档池）")) : base;
  }

  /* ------------------------------------------------------------ i18n strings */
  var STR = {
    zh: {
      docTitle: "WSC 游戏库 · 在线选单与容量预估",
      metaDesc: "WonderSwan / WonderSwan Color 游戏库在线选单：查看 214 款游戏的封面、中文名、英文名、容量与存档格式，支持四种卡带规格容量预估，并生成合卡交接文件。",
      appTitle: "WSC 游戏库",
      appTag: "在线选单",
      heroSub: "WonderSwan / WonderSwan Color · 共 <b id=\"statTitles\">{titles}</b> 款游戏 / <b id=\"statVariants\">{variants}</b> 个版本 · 点击表头可排序",
      stepsAria: "使用步骤",
      step1: "选游戏加入选单",
      step2: "选择卡带规格看容量预估",
      step3: "发送交接文件或选单码给作者",
      contactBtnTitle: "点击复制作者邮箱，粘贴到你的网页邮箱发送即可",
      contactCopy: "复制",
      toastEmailCopied: "邮箱已复制：hualazimo7@gmail.com",
      toastEmailCopyFail: "复制失败，请手动选中邮箱：hualazimo7@gmail.com",
      langAria: "界面语言",
      langZhTitle: "中文界面",
      langEnTitle: "English UI",
      loading: "正在加载游戏库数据…",
      loadFailTitle: "游戏库数据加载失败",
      loadFailRetry: "请检查网络后刷新页面重试。",
      listAria: "游戏列表",
      searchPh: "搜索中文名 / 英文名 / 别名…",
      searchAria: "搜索游戏",
      clearSearch: "清空搜索",
      filterAria: "分类筛选",
      addChecked: "加入勾选（{n}）",
      colCover: "封面",
      colCn: "中文名",
      colEn: "英文原名",
      colPlatform: "平台",
      colRom: "容量",
      colSave: "存档格式",
      colIps: "IPS",
      checkAllTitle: "勾选当前列表全部",
      counter: "显示 {shown} / {total} 条 · 内置 {variants} 个版本",
      tableEmpty: "没有符合条件的游戏",
      selectGameAria: "勾选 {name}",
      detailAria: "游戏详情",
      detailEmpty: "从左侧列表选择一款游戏<br>查看封面、版本与存档信息",
      dtKind: "版本类型",
      dtSave: "存档格式",
      dtIps: "IPS 补丁",
      dtRom: "ROM 文件",
      romVersion: "ROM 版本",
      addBtn: "添加到选单",
      detailHint: "加入选单后在下方查看容量预估；容量不超限即可生成交接文件。",
      cartAria: "选单与容量预估",
      cartTitle: "选单与容量预估",
      cartSub: "选单 {n} 款 · 上限 {max} 款",
      specTitle: "卡带规格（Flash + SRAM）",
      flashPoolTitle: "Flash 存档池",
      flashPoolSub: "IGR（Y1+Y2+Y3+Y4+START）自动写 Flash",
      estTitle: "容量预估",
      saveLabel: "存档",
      saveLabelPeak: "峰值 SRAM",
      selBlockTitle: "选单",
      selCountInline: "（{n} 款）",
      selColName: "选单名称",
      selColVer: "版本",
      selColRom: "容量",
      selColSave: "存档",
      selEmpty: "选单为空：在左侧选择游戏后点击「添加到选单」",
      selRemoveAria: "勾选移出 {name}",
      selTitle: "{name}（{label}）",
      exportBtn: "生成交接文件",
      codeBtn: "复制选单码",
      removeSelBtn: "移出选中",
      clearSelBtn: "清空选单",
      exportHint: "聊天工具不方便传文件？点「复制选单码」，把 <b>WSC1-…</b> 纯文本选单码粘贴发给作者，作者在合卡工具「导入选单数据…」粘贴即可导入。也可以生成 <b>.wscsel</b> 交接文件。",
      footer: "WSC 游戏库 · 网页版：214 款游戏 / 512 个版本的数据、封面与 IPS 信息均随页面在线提供，无需安装或本机 ROM。\n    选定游戏并确认容量后生成 <b>.wscsel</b> 交接文件，或点「复制选单码」把纯文本 <b>WSC1-…</b> 发给作者即可制作合卡；选单最多 250 款。",
      cancel: "取消",
      ok: "确定",
      gotIt: "知道了",
      okay: "好的",
      kind_official: "官方原版",
      kind_cn_patch: "汉化版",
      kind_en_patch: "英化版",
      kind_homebrew: "自制游戏",
      noIgrBadge: "无IGR",
      noIgrPartialBadge: "部分无IGR",
      noIgrDetailBadge: "无 IGR ⓘ",
      noIgrFilterBtn: "无IGR ({n}) ⓘ",
      noIgrTipTitle: "不支持五键软复位（Y1+Y2+Y3+Y4+START）",
      noIgrTipPartialTitle: "部分版本不支持五键软复位（Y1+Y2+Y3+Y4+START）",
      noIgrTipBody: "存档备份特别提示：在游戏内存完档后，请直接关机再开机，主菜单启动时会自动检测并将 SRAM 存档备份到 Flash 存档池，不会丢档。",
      noIgrTipPartialSub: "例如：日版支持 IGR，汉化版不支持，请在右侧切换版本查看。",
      noIgrTipSummarySub: "点击此按钮可筛选查看全部 {n} 款不支持 IGR 的游戏。",
      sortCol_cn: "中文名",
      sortCol_en: "英文原名",
      sortCol_rom: "容量",
      sortCol_save: "存档格式",
      sortAscSuffix: " 升序，点击切换降序",
      sortDescSuffix: " 降序，点击切换升序",
      sortClick: "点击按此列排序",
      badgeColor: " · 仅彩色机可运行",
      badge16: " · 16位总线",
      builtinRom: "内置 · {kb}KB",
      saveNoteConverted: "（原始 {orig}，已由 IPS 转为 {save}）",
      saveNoteNoIps: "（无可用 IPS，无法在合卡中存档）",
      /* modals / toasts */
      modalFullTitle: "选单已满",
      modalFullBody: "菜单最多容纳 <b>{max}</b> 个游戏，请先移出部分选单条目再添加。",
      modalFullBatchBody: "菜单最多容纳 <b>{max}</b> 个游戏。</p><p>本次已加入 {ok} 款，剩余 {left} 款未加入。请先移出部分条目再继续。",
      toastAdded: "已加入选单：{name}（{label}）",
      toastAddedMany: "已加入选单 {n} 款",
      toastPickRemove: "请先勾选要移出的选单条目",
      toastRemoved: "已移出 {n} 款",
      modalClearTitle: "清空选单",
      modalClearBody: "确定清空选单中的 <b>{n}</b> 款游戏？",
      btnClear: "清空",
      toastCleared: "选单已清空",
      modalEmptyTitle: "选单为空",
      emptyExportBody: "请先把游戏加入选单，再生成交接文件。",
      emptyCodeBody: "请先把游戏加入选单，再复制选单码。",
      modalCapacityTitle: "容量不足",
      capExportBody: "当前选单超出「{cart}」的容量，无法生成交接文件：",
      capCodeBody: "当前选单超出「{cart}」的容量，无法生成选单码：",
      capHint: "请移出部分游戏、改用更大容量的卡型，或减少存档占用后再生成。",
      exportTitle: "交接文件已生成",
      exportBodyPrefix: "已开始下载：",
      exportDetail: "共 {n} 款游戏 · {cart}<br>ROM {rom}MB / {total}MB · 存档 {save}KB / {stotal}KB",
      exportSendHint: "请把下载的 <b>.wscsel</b> 文件发给作者，由作者导入合卡工具制作卡带。",
      toastExported: "已生成并下载：{fname}",
      handoffFile: "WSC选单_{cart}MB_{n}款.wscsel",
      codeFailTitle: "无法生成选单码",
      codeFailGeneric: "生成选单码失败，请刷新页面后重试。",
      codeCopiedTitle: "选单码已复制",
      codeReadyTitle: "选单码已生成",
      codeCopiedBody: "选单码已复制到剪贴板，直接粘贴到聊天发给作者即可（纯文本，无需传文件）。",
      codeReadyBody: "请全选下方选单码复制后发给作者：",
      codeModalDetail: "共 {n} 款游戏 · {cart}<br>作者在合卡工具点击「导入选单数据…」粘贴选单码即可导入。",
      /* 自有 ROM + 自定义菜单名 */
      uploadRomBtn: "上传自有 ROM",
      uploadTitle: "上传自有 ROM",
      uploadHint: "接受 SRAM 存档或无存档的 .ws / .wsc 文件（EEPROM 不支持）。存档类型自动识别，实机菜单名可自行填写（中英文均可）。",
      uploadEmail: "含自有 ROM 的交接文件请发送至：<b>hualazimo7@gmail.com</b>",
      uploadFileLabel: "ROM 文件",
      uploadNameLabel: "实机菜单显示名",
      uploadNamePh: "输入游戏名（中英文均可，最多 31 字节）",
      uploadSaveLabel: "存档格式",
      uploadDetected: "自动识别：{kind}（存档头字节 0x{byte}）",
      uploadKindSram: "SRAM {kb}KB",
      uploadKindNone: "无存档",
      uploadUnknown: "无法识别存档类型（头字节 0x{byte}）",
      uploadNotSram: "不支持：{kind}（头字节 0x{byte}），仅接受 SRAM 或无存档",
      uploadNotSramTitle: "不支持的存档格式",
      uploadNotSramBody: "该文件存档类型为 {kind}（头字节 0x{byte}）。自有 ROM 仅接受 SRAM 存档或无存档的游戏：EEPROM 无法在合卡内存档。",
      uploadAdd: "加入选单",
      uploadBadFile: "请选择 .ws 或 .wsc 文件",
      uploadNoFile: "请先选择 ROM 文件",
      uploadTooSmall: "ROM 文件过小（小于 16 字节），可能损坏",
      uploadNotRom: "文件尾部缺少 WonderSwan 启动指令（0xEA），不是有效的 WS/WSC ROM",
      uploadTooBig: "单个 ROM 不能超过 32MB 上限",
      uploadOk: "已加入选单：{name}",
      uploadReadFail: "读取文件失败：{err}",
      closeLabel: "关闭",
      codeRenameNote: "提示：选单码不包含双击修改的自定义名称，如需保留改名请改用「生成交接文件」。",
      customRomTag: "自有 ROM",
      saveOptNone: "无存档",
      saveOptSram32: "SRAM 32KB",
      saveOptSram128: "SRAM 128KB",
      saveOptSram256: "SRAM 256KB",
      saveOptSram512: "SRAM 512KB",
      saveOptEeprom: "EEPROM（无补丁，合卡内无法存档）",
      editNameTitle: "修改实机菜单显示名",
      editNameBody: "输入游戏名，中英文均可。实机菜单最多显示 <b>31 字节</b>，超出会自动截断。",
      editNamePh: "游戏名（中英文均可）",
      editNameTooLong: "名称超过实机显示上限，已自动截断",
      editNameOk: "已改名为：{name}",
      editNameHint: "提示：双击选单中的名称可自定义实机菜单显示名（中英文均可）。",
      exportMailBtn: "打开邮件发送",
      exportCustomHint: "选单含自有 ROM：ROM 数据已内嵌到交接文件，请把文件发送至 <b>hualazimo7@gmail.com</b>。",
      customNoCodeTitle: "无法生成选单码",
      customNoCodeBody: "选单含自有 ROM，无法生成选单码。请改用「生成交接文件」，把文件发给作者。",
      footerCustom: "自有 ROM（SRAM 存档或无存档）可点「上传自有 ROM」加入选单；交接文件内嵌 ROM 数据，请发送至 <b>hualazimo7@gmail.com</b>。",
      /* 实机预览与改名说明 */
      guideAria: "实机预览与改名说明",
      guideTitle: "实机菜单预览与改名说明",
      guideSub: "你填的菜单名在掌机上的实际样子",
      guideTabAria: "菜单语言切换",
      guideImgAlt: "实机菜单预览图",
      guideShotNote: "图为模拟器中的实机菜单效果：序号 + 游戏名，超宽名字会按屏幕宽度自动截断。",
      howNameTitle: "如何修改实机菜单显示的文件名",
      howName1: "在上方<b>选单列表</b>里，<b>双击</b>你想要修改的游戏名称（自有 ROM 也可在上传时直接填写）。",
      howName2: "在弹出的输入框里填写名字，<b>中文、英文都可以</b>，确认后选单和交接文件会同步更新。",
      howName3: "名字受实机限制：最多 <b>31 字节</b>（中文约 10 字）且不超过屏幕一行约 <b>200px</b> 宽度；超长会自动按字节/像素截断，不会显示不全。",
      howName4: "改好后重新点「生成交接文件」发给作者，作者导入后掌机菜单就显示你改的名字。",
      guideTip: "提示：内置游戏库的名字默认用中文名，切换界面语言会同步切换；双击改名后则固定为你填写的名字。",
      bfOpenBtn: "BootFriend",
      bfOpenBtnTitle: "打开 BootFriend 开机动画与 .bfb 工具箱",
      bfModalTitle: "BootFriend 工具箱 · 开机动画与 Multiboot",
      bfModalSub: "纯前端本地处理，不上传任何文件 · 支持 2KB .eeprom 预览/制作、.bfb 校验与 WebSerial 直推",
      bfTabSplash: "开机动画",
      bfTabBfb: ".bfb 与 WebSerial",
      bfTabGuide: "安装器与安全",
      bfPlayAnim: "▶ 播放动画",
      bfSpaceLbl: "EEPROM 占用",
      bfPickEeprom: "打开 .eeprom 文件",
      bfPickImg: "上传图片转开机画面",
      bfColorMode: "色深模式",
      bfGridSize: "目标尺寸",
      bfStartFrame: "起始帧 (0–255)",
      bfEndFrame: "结束帧 (0–255)",
      bfAnimMode: "动态效果 (V30MZ)",
      bfSoundPreset: "原生开机音效",
      bfKeepBase: "保留已打开 .eeprom 的 0x00–0x7F 原机信息",
      bfDownloadEeprom: "下载 2KB .eeprom",
      bfSafetyShort: "⚠️ 仅限 WonderSwan Color / SwanCrystal（黑白 WS 不支持自定义开机画面）。刷写前务必先用 BootFriend 备份原机 2KB 内部 EEPROM！",
      bfBfbTitle: ".bfb 文件校验与封装",
      bfPickBfb: "选择 .bfb 校验",
      bfPickRaw: ".bin → 封装 .bfb",
      bfLoadAddr: "加载地址 (Hex)",
      bfDownloadBfb: "下载 .bfb",
      bfSerialTitle: "WebSerial 串口直推实机",
      bfBaud: "波特率",
      bfSendSerial: "连接串口并推送",
      bfGuideInfo: "<b>什么是 BootFriend？</b><br>BootFriend（<code>asiekierka/ws-bootfriend</code>，作者 asie）是针对 <b>WonderSwan Color / SwanCrystal</b> 的增强启动补丁，支持：自定义开机画面、串口 Multiboot（<code>.bfb</code>）、备份内部 Boot ROM（IPL）、EEPROM 备份/恢复/救砖，以及启动 Pocket Challenge V2 卡带。",
      bfGuideSteps: "<b>推荐安全流程：</b><br>1. 将官方 BootFriend Installer（<code>.wsc</code>）通过本网页「上传自有 ROM」加入合卡选单，或单独使用。<br>2. 在实机上运行 Installer，<b>第一步先备份原机 2KB 内部 EEPROM</b>。<br>3. 在本工具「开机动画」标签页打开原机备份（保留 0x00–0x7F），制作自定义画面并下载新的 <code>.eeprom</code>。",
      bfGuideWarn: "<b>⚠️ 风险提示：</b>本网页只做纯前端本地解析/生成/串口传输，不会擅自修改硬件。错误刷写内部 EEPROM 可能导致无法正常开机，需用外部 EEPROM 编程夹恢复；请务必先备份！",
      bfFoot: "参考开源项目：asiekierka/ws-bootfriend · asie/splashbuilder",
      manualBtn: "使用说明",
      manualBtnTitle: "查看详细使用说明、IGR 组合键与存档池说明",
      manualOpenBtn: "打开完整使用说明（含 IGR 按键）",
      manualTitle: "WSC 合卡在线选单 · 详细使用说明",
      manualSubtitle: "选单、容量、IGR 组合键、Flash 存档池与导出全指南",
      manualFoot: "如遇问题或有定制需求，请联系 <b>hualazimo7@gmail.com</b>",
      previewBtn: "实机预览",
      previewBtnTitle: "不用生成交接文件，直接查看当前选单在掌机菜单上的显示效果",
      previewTitle: "实机菜单预览",
      previewDesc: "这是当前选单在掌机上的菜单效果（支持点击右侧列表或按 ↑/↓/←/→ 键翻页）。名字按实机字体逐像素绘制，超宽会按屏幕宽度自动截断。",
      previewLegendSel: "当前选中（当前高亮项）",
      previewLegendCut: "超宽名字按屏幕宽度截断",
      previewFoot: "这只是菜单显示效果预览，<b>不会生成合卡文件</b>。确认后点「生成交接文件」发给作者即可。",
      importSelBtn: "导入选单…",
      importTitle: "导入选单（选单码 / .wscsel）",
      importHint: "粘贴之前复制的 <b>WSC1-…</b> 选单码，或选择 <b>.wscsel</b> 交接文件，即可恢复选单继续增删、改名和预览。",
      importPasteLabel: "粘贴 WSC1 选单码或交接 JSON",
      importPastePh: "例如：WSC1-64-000001002-XXXX",
      importFileLabel: "或选择本地 .wscsel / .txt 文件",
      importModeLabel: "当前选单已有游戏时",
      importModeReplace: "替换当前选单",
      importModeAppend: "追加到末尾",
      importConfirm: "开始导入",
      importEmpty: "请先粘贴选单码或选择一个 .wscsel 文件",
      importBad: "无法解析选单内容：{err}",
      importOk: "已导入 {n} 款游戏",
      importSkipped: "（跳过 {skip} 项）",
      importMissingVcode: "以下版本码在当前库中未找到：{codes}"
    },
    en: {
      docTitle: "WSC Game Library · Online Picker & Capacity Planner",
      metaDesc: "WonderSwan / WonderSwan Color game library online picker: browse covers, titles, sizes and save formats for 214 games, check capacity for four cartridge specs, and generate multicart handoff files.",
      appTitle: "WSC Game Library",
      appTag: "Online Picker",
      heroSub: "WonderSwan / WonderSwan Color · <b id=\"statTitles\">{titles}</b> games / <b id=\"statVariants\">{variants}</b> versions · Click column headers to sort",
      stepsAria: "How it works",
      step1: "Pick games into the selection",
      step2: "Choose a cart spec & check capacity",
      step3: "Send the handoff file or selection code",
      contactBtnTitle: "Click to copy the author's email, then paste it into your webmail",
      contactCopy: "Copy",
      toastEmailCopied: "Email copied: hualazimo7@gmail.com",
      toastEmailCopyFail: "Copy failed. Please select the email manually: hualazimo7@gmail.com",
      langAria: "Interface language",
      langZhTitle: "中文界面",
      langEnTitle: "English UI",
      loading: "Loading game library…",
      loadFailTitle: "Failed to load game library data",
      loadFailRetry: "Check your connection and reload the page.",
      listAria: "Game list",
      searchPh: "Search title / alias…",
      searchAria: "Search games",
      clearSearch: "Clear search",
      filterAria: "Filter by category",
      addChecked: "Add checked ({n})",
      colCover: "Cover",
      colCn: "Chinese name",
      colEn: "Title",
      colPlatform: "Platform",
      colRom: "Size",
      colSave: "Save",
      colIps: "IPS",
      checkAllTitle: "Check all games in the current list",
      counter: "Showing {shown} of {total} · {variants} built-in versions",
      tableEmpty: "No matching games",
      selectGameAria: "Select {name}",
      detailAria: "Game details",
      detailEmpty: "Select a game from the list<br>to view its cover, versions and save info",
      dtKind: "Edition",
      dtSave: "Save format",
      dtIps: "IPS patch",
      dtRom: "ROM file",
      romVersion: "ROM version",
      addBtn: "Add to selection",
      detailHint: "Add games and check the capacity estimate below; once within the limits you can generate a handoff.",
      cartAria: "Selection and capacity estimate",
      cartTitle: "Selection & Capacity",
      cartSub: "Selection: {n} games · limit {max}",
      specTitle: "Cartridge spec (Flash + SRAM)",
      flashPoolTitle: "Flash Save Pool",
      flashPoolSub: "Auto Save-to-Flash · Up to 250 saves",
      estTitle: "Capacity estimate",
      saveLabel: "Save",
      saveLabelPeak: "Peak SRAM",
      selBlockTitle: "Selection",
      selCountInline: " ({n} selected)",
      selColName: "Menu name",
      selColVer: "Version",
      selColRom: "Size",
      selColSave: "Save",
      selEmpty: "Selection is empty: pick a game on the left and click \"Add to selection\"",
      selRemoveAria: "Check to remove {name}",
      selTitle: "{name} ({label})",
      exportBtn: "Generate handoff file",
      codeBtn: "Copy selection code",
      removeSelBtn: "Remove checked",
      clearSelBtn: "Clear selection",
      exportHint: "Chat tools won't send files? Click <b>Copy selection code</b> and send the plain-text <b>WSC1-…</b> code to the author, who pastes it into “Import selection data…” in the multicart tool. You can also generate a <b>.wscsel</b> handoff file.",
      footer: "WSC Game Library · Web edition: data for 214 games / 512 versions, covers and IPS info are served online — no install or local ROMs needed.\n    Once your selection fits the limits, generate a <b>.wscsel</b> handoff file or click <b>Copy selection code</b> and send the plain-text <b>WSC1-…</b> code to the author to build your cartridge. Up to 250 games per selection.",
      cancel: "Cancel",
      ok: "OK",
      gotIt: "Got it",
      okay: "OK",
      kind_official: "Official",
      kind_cn_patch: "Chinese patch",
      kind_en_patch: "English patch",
      kind_homebrew: "Homebrew",
      noIgrBadge: "No IGR",
      noIgrPartialBadge: "Partial IGR",
      noIgrDetailBadge: "No IGR ⓘ",
      noIgrFilterBtn: "No-IGR ({n}) ⓘ",
      noIgrTipTitle: "No 5-key soft reset (Y1+Y2+Y3+Y4+START)",
      noIgrTipPartialTitle: "Some versions lack 5-key soft reset (Y1+Y2+Y3+Y4+START)",
      noIgrTipBody: "Save backup tip: After saving in-game, simply power OFF and ON again — the menu will automatically back up SRAM to the Flash Save Pool without losing data.",
      noIgrTipPartialSub: "Switch ROM versions on the right to see which version supports IGR.",
      noIgrTipSummarySub: "Click to filter all {n} games without IGR support.",
      sortCol_cn: "Chinese name",
      sortCol_en: "Title",
      sortCol_rom: "Size",
      sortCol_save: "Save",
      sortAscSuffix: " sorted ascending — click to sort descending",
      sortDescSuffix: " sorted descending — click to sort ascending",
      sortClick: "Click to sort by this column",
      badgeColor: " · Color console only",
      badge16: " · 16-bit bus",
      builtinRom: "Built-in · {kb}KB",
      saveNoteConverted: " (original {orig}, converted to {save} by IPS)",
      saveNoteNoIps: " (no usable IPS; cannot save on a multicart)",
      /* modals / toasts */
      modalFullTitle: "Selection full",
      modalFullBody: "The menu holds at most <b>{max}</b> games. Remove some items first.",
      modalFullBatchBody: "The menu holds at most <b>{max}</b> games.</p><p>Added {ok} this time; {left} more could not be added. Remove some items first, then continue.",
      toastAdded: "Added to selection: {name} ({label})",
      toastAddedMany: "Added {n} game(s) to selection",
      toastPickRemove: "Check the selection items to remove first",
      toastRemoved: "Removed {n} item(s)",
      modalClearTitle: "Clear selection",
      modalClearBody: "Clear <b>{n}</b> games from the selection?",
      btnClear: "Clear",
      toastCleared: "Selection cleared",
      modalEmptyTitle: "Selection is empty",
      emptyExportBody: "Add games to the selection before generating a handoff file.",
      emptyCodeBody: "Add games to the selection before copying the selection code.",
      modalCapacityTitle: "Not enough capacity",
      capExportBody: "The selection exceeds the capacity of “{cart}” and cannot generate a handoff file:",
      capCodeBody: "The selection exceeds the capacity of “{cart}” and cannot generate a selection code:",
      capHint: "Remove some games, choose a larger cartridge, or reduce save usage and try again.",
      exportTitle: "Handoff file generated",
      exportBodyPrefix: "Download started: ",
      exportDetail: "{n} games · {cart}<br>ROM {rom}MB / {total}MB · Save {save}KB / {stotal}KB",
      exportSendHint: "Send the downloaded <b>.wscsel</b> file to the author to build your cartridge.",
      toastExported: "Generated and downloaded: {fname}",
      handoffFile: "WSC_Selection_{cart}MB_{n}games.wscsel",
      codeFailTitle: "Cannot generate selection code",
      codeFailGeneric: "Could not generate the selection code. Please reload the page to refresh the game data.",
      codeCopiedTitle: "Selection code copied",
      codeReadyTitle: "Selection code ready",
      codeCopiedBody: "Selection code copied to the clipboard — paste it into chat and send it to the author (plain text, no file needed).",
      codeReadyBody: "Select and copy the code below and send it to the author:",
      codeModalDetail: "{n} games · {cart}<br>The author pastes it into “Import selection data…” in the multicart tool.",
      /* own ROMs + custom menu names */
      uploadRomBtn: "Upload my ROM",
      uploadTitle: "Upload your own ROM",
      uploadHint: "Only .ws / .wsc files with SRAM saves or no-save are accepted (EEPROM is not supported). Save type is read-only from the ROM header, and you can set the menu name shown on the console (Chinese or English).",
      uploadEmail: "Send handoff files containing your own ROMs to: <b>hualazimo7@gmail.com</b>",
      uploadFileLabel: "ROM file",
      uploadNameLabel: "Menu name (shown on console)",
      uploadNamePh: "Enter a game name (Chinese or English, max 31 bytes)",
      uploadSaveLabel: "Save format",
      uploadDetected: "Auto-detected: {kind} (save header byte 0x{byte})",
      uploadKindSram: "SRAM {kb}KB",
      uploadKindNone: "No save",
      uploadUnknown: "Could not detect save type (header byte 0x{byte})",
      uploadNotSram: "Unsupported: {kind} (byte 0x{byte}); SRAM or no-save only",
      uploadNotSramTitle: "Unsupported save format",
      uploadNotSramBody: "This ROM's save type is {kind} (header byte 0x{byte}). Only SRAM-save or no-save ROMs are accepted for your own ROMs: EEPROM cannot save on a multicart.",
      uploadAdd: "Add to selection",
      uploadBadFile: "Please choose a .ws or .wsc file",
      uploadNoFile: "Please select a ROM file first",
      uploadTooSmall: "ROM file is too small (< 16 bytes) and may be corrupted",
      uploadNotRom: "Missing WonderSwan boot jump (0xEA) in footer; not a valid WS/WSC ROM",
      uploadTooBig: "A single ROM cannot exceed the 32MB limit",
      uploadOk: "Added to selection: {name}",
      uploadReadFail: "Failed to read file: {err}",
      closeLabel: "Close",
      codeRenameNote: "Note: selection codes do not preserve custom renamed titles; use \"Generate handoff file\" to keep them.",
      customRomTag: "Your ROM",
      saveOptNone: "No save",
      saveOptSram32: "SRAM 32KB",
      saveOptSram128: "SRAM 128KB",
      saveOptSram256: "SRAM 256KB",
      saveOptSram512: "SRAM 512KB",
      saveOptEeprom: "EEPROM (no patch; cannot save on a multicart)",
      editNameTitle: "Edit menu name",
      editNameBody: "Enter a game name in Chinese or English. The console menu shows at most <b>31 bytes</b> (UTF-8); longer names are truncated automatically.",
      editNamePh: "Game name (Chinese or English)",
      editNameTooLong: "Name exceeded console display limit and was truncated",
      editNameOk: "Renamed to: {name}",
      editNameHint: "Tip: double-click a name in the selection to set the menu name shown on the console (Chinese or English).",
      exportMailBtn: "Open email to send",
      exportCustomHint: "Selection contains your own ROMs: ROM data is embedded in the handoff file. Send it to <b>hualazimo7@gmail.com</b>.",
      customNoCodeTitle: "Cannot generate selection code",
      customNoCodeBody: "The selection contains your own ROMs, which cannot be encoded as a selection code. Please use “Generate handoff file” instead and send the file to the author.",
      footerCustom: "Upload your own ROMs (SRAM saves or no-save) with “Upload my ROM”; the handoff file embeds the ROM data — send it to <b>hualazimo7@gmail.com</b>.",
      guideAria: "Console menu preview and rename guide",
      guideTitle: "Console menu preview & rename guide",
      guideSub: "How the names you enter actually look on the handheld",
      guideTabAria: "Menu language switch",
      guideImgAlt: "Console menu preview",
      guideShotNote: "Screenshot from an emulator: index + game name; over-wide names are automatically trimmed to fit the screen.",
      howNameTitle: "How to change the name shown on the console menu",
      howName1: "In the <b>selection list</b> above, <b>double-click</b> the game name you want to change (for your own ROMs you can also type it at upload time).",
      howName2: "Type the name in the dialog — <b>Chinese or English both work</b>. Confirm and the selection and handoff file update together.",
      howName3: "Names are limited by the hardware: at most <b>31 bytes</b> (~10 Chinese chars) and about <b>200px</b> per line. Longer names are auto-trimmed by bytes/pixels, never clipped.",
      howName4: "After editing, click <b>Generate handoff file</b> again and send it to the author; the console menu will show your name.",
      guideTip: "Tip: library games default to their Chinese name and follow the UI language switch; once you double-click rename, your typed name is kept.",
      bfOpenBtn: "BootFriend",
      bfOpenBtnTitle: "Open BootFriend boot splash & .bfb toolbox",
      bfModalTitle: "BootFriend Toolbox · Boot Splash & Multiboot",
      bfModalSub: "100% local in-browser processing · 2KB .eeprom splash editor, .bfb inspector & WebSerial push",
      bfTabSplash: "Boot Splash",
      bfTabBfb: ".bfb & WebSerial",
      bfTabGuide: "Installer & Safety",
      bfPlayAnim: "▶ Play Anim",
      bfSpaceLbl: "EEPROM Usage",
      bfPickEeprom: "Open .eeprom",
      bfPickImg: "Image to Splash",
      bfColorMode: "Color Depth",
      bfGridSize: "Target Size",
      bfStartFrame: "Start Frame (0–255)",
      bfEndFrame: "End Frame (0–255)",
      bfAnimMode: "Motion (V30MZ)",
      bfSoundPreset: "Native Boot Sound",
      bfKeepBase: "Keep 0x00–0x7F console data from opened .eeprom",
      bfDownloadEeprom: "Download 2KB .eeprom",
      bfSafetyShort: "⚠️ WonderSwan Color / SwanCrystal only (mono WS is unsupported). Always back up your internal 2KB EEPROM with BootFriend before writing!",
      bfBfbTitle: ".bfb Inspector & Wrapper",
      bfPickBfb: "Inspect .bfb",
      bfPickRaw: "Wrap .bin → .bfb",
      bfLoadAddr: "Load Addr (Hex)",
      bfDownloadBfb: "Download .bfb",
      bfSerialTitle: "WebSerial Direct Push",
      bfBaud: "Baud Rate",
      bfSendSerial: "Connect & Send",
      bfGuideInfo: "<b>What is BootFriend?</b><br>BootFriend (<code>asiekierka/ws-bootfriend</code> by asie) is a custom boot patch for <b>WonderSwan Color / SwanCrystal</b> supporting custom boot splashes, serial Multiboot (<code>.bfb</code>), IPL Boot ROM backup, EEPROM backup/restore/unbrick, and Pocket Challenge V2 cartridges.",
      bfGuideSteps: "<b>Recommended Workflow:</b><br>1. Add the official BootFriend Installer (<code>.wsc</code>) via 'Upload Custom ROM' or run it standalone.<br>2. On real hardware, <b>back up your original 2KB internal EEPROM first</b>.<br>3. Open the backup in Boot Splash tab (keeping 0x00–0x7F), customize your splash, and download the new <code>.eeprom</code>.",
      bfGuideWarn: "<b>⚠️ Safety Warning:</b> Everything here runs locally in your browser. Improperly flashing internal EEPROM can prevent booting and require an external clip programmer; always back up first!",
      bfFoot: "Open-source references: asiekierka/ws-bootfriend · asie/splashbuilder",
      manualBtn: "User Guide",
      manualBtnTitle: "Open detailed guide, IGR combo keys, and save pool help",
      manualOpenBtn: "Open full user guide (incl. IGR keys)",
      manualTitle: "WSC Multicart Web Selector · User Guide",
      manualSubtitle: "Selection, cart specs, IGR combo, Flash Save Pool & export",
      manualFoot: "Questions or custom requests? Email <b>hualazimo7@gmail.com</b>",
      previewBtn: "Console preview",
      previewBtnTitle: "See how your selection looks on the handheld menu without generating a handoff file",
      previewTitle: "Console menu preview",
      previewDesc: "Pixel-accurate preview on the handheld (click rows on the right or press ↑/↓/←/→ to navigate pages). Over-wide names are trimmed to fit.",
      previewLegendSel: "Highlighted entry",
      previewLegendCut: "Over-wide names trimmed to fit",
      previewFoot: "This is only a display preview — <b>no cartridge file is generated</b>. When ready, click <b>Generate handoff file</b> and send it to the author.",
      importSelBtn: "Import selection…",
      importTitle: "Import selection (code / .wscsel)",
      importHint: "Paste a <b>WSC1-…</b> selection code or choose a <b>.wscsel</b> handoff file to reload your list for editing or preview.",
      importPasteLabel: "Paste WSC1 code or handoff JSON",
      importPastePh: "e.g. WSC1-64-EN-000001002-XXXX",
      importFileLabel: "Or choose a local .wscsel / .txt file",
      importModeLabel: "When selection is not empty",
      importModeReplace: "Replace current selection",
      importModeAppend: "Append to end",
      importConfirm: "Import",
      importEmpty: "Paste a selection code or choose a .wscsel file first",
      importBad: "Could not parse selection: {err}",
      importOk: "Imported {n} game(s)",
      importSkipped: " ({skip} skipped)",
      importMissingVcode: "Unknown version codes: {codes}"
    }
  };

  function T(key, vars) {
    var table = STR[state.lang] || STR.zh;
    var s = Object.prototype.hasOwnProperty.call(table, key) ? table[key]
      : (Object.prototype.hasOwnProperty.call(STR.zh, key) ? STR.zh[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.split("{" + k + "}").join(String(vars[k]));
      });
    }
    return s;
  }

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
    if (modalResolve) closeModal(false);
    return new Promise(function (resolve) {
      var backdrop = $("modalBackdrop");
      var card = $("modalCard");
      card.className = "modal-card" + (opts.tone ? " " + opts.tone : "");
      $("modalTitle").textContent = opts.title || "";
      $("modalBody").innerHTML = opts.html || "";
      $("modalIcon").textContent = opts.tone === "error" ? "!" : (opts.tone === "success" ? "✓" : "i");
      var okBtn = $("modalOk");
      var cancelBtn = $("modalCancel");
      okBtn.disabled = !!opts.okDisabled;
      okBtn.textContent = opts.okText || T("ok");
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
        okBtn.disabled = false;
        backdrop.hidden = true;
        document.removeEventListener("keydown", onKey);
        resolve(val);
      };
      function onKey(e) {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === "Escape") { closeModal(false); return; }
        if (e.key === "Enter") {
          var tag = document.activeElement && document.activeElement.tagName;
          if (tag === "BUTTON" || tag === "TEXTAREA") return;
          if (!okBtn.disabled) closeModal(true);
        }
      }
      okBtn.onclick = function () { if (!okBtn.disabled) closeModal(true); };
      cancelBtn.onclick = function () { closeModal(false); };
      backdrop.onclick = function (e) { if (e.target === backdrop) closeModal(false); };
      document.addEventListener("keydown", onKey);
      setTimeout(function () { (okBtn.disabled ? cancelBtn : okBtn).focus(); }, 30);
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

  /* ------------------------------------------------------------ 自有 ROM / 自定义菜单名 */
  var AUTHOR_EMAIL = "hualazimo7@gmail.com";

  function bytesToBase64(u8) {
    var chunk = 0x8000;
    var parts = [];
    for (var i = 0; i < u8.length; i += chunk) {
      var sub = u8.subarray(i, Math.min(i + chunk, u8.length));
      parts.push(String.fromCharCode.apply(null, sub));
    }
    return btoa(parts.join(""));
  }

  function sha1JsFallback(u8) {
    var ml = u8.length * 8;
    var padLen = ((u8.length + 9 + 63) >> 6) << 6;
    var buf = new Uint8Array(padLen);
    buf.set(u8);
    buf[u8.length] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, Math.floor(ml / 4294967296), false);
    dv.setUint32(padLen - 4, ml >>> 0, false);
    var h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    var w = new Uint32Array(80);
    for (var o = 0; o < padLen; o += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4, false);
      for (var j = 16; j < 80; j++) {
        var t = w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16];
        w[j] = ((t << 1) | (t >>> 31)) >>> 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4;
      for (var k = 0; k < 80; k++) {
        var f, K;
        if (k < 20) { f = (b & c) | ((~b) & d); K = 0x5A827999; }
        else if (k < 40) { f = b ^ c ^ d; K = 0x6ED9EBA1; }
        else if (k < 60) { f = (b & c) | (b & d) | (c & d); K = 0x8F1BBCDC; }
        else { f = b ^ c ^ d; K = 0xCA62C1D6; }
        var tmp = ((((a << 5) | (a >>> 27)) + f + e + K + w[k]) >>> 0);
        e = d; d = c; c = ((b << 30) | (b >>> 2)) >>> 0; b = a; a = tmp;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }
    return [h0, h1, h2, h3, h4].map(function (v) { return ("00000000" + v.toString(16)).slice(-8); }).join("");
  }

  function sha1Hex(u8) {
    if (!window.crypto || !crypto.subtle || !crypto.subtle.digest) {
      return Promise.resolve(sha1JsFallback(u8));
    }
    return crypto.subtle.digest("SHA-1", u8).then(function (buf) {
      var v = new Uint8Array(buf), s = "";
      for (var i = 0; i < v.length; i++) s += ("0" + v[i].toString(16)).slice(-2);
      return s;
    }).catch(function () { return sha1JsFallback(u8); });
  }

  function saveOptionsHtml(selected) {
    // 自有 ROM 接受 SRAM 存档与无存档；EEPROM 无法在合卡内存档，不支持。
    var opts = [
      ["NONE", T("saveOptNone")],
      ["SRAM:32", T("saveOptSram32")],
      ["SRAM:128", T("saveOptSram128")],
      ["SRAM:256", T("saveOptSram256")],
      ["SRAM:512", T("saveOptSram512")]
    ];
    return opts.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === selected ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("");
  }

  function saveSelectValue(save) {
    if (!save) return "NONE";
    if (save.kind === "SRAM") return "SRAM:" + (save.kb || 32);
    if (save.kind === "EEPROM") return "EEPROM";
    return "NONE";
  }

  function uploadOwnRom() {
    if (state.selection.length >= L.MAX_GAMES) {
      showModal({ tone: "error", title: T("modalFullTitle"), html: "<p>" + T("modalFullBody", { max: L.MAX_GAMES }) + "</p>", okText: T("gotIt") });
      return;
    }
    showModal({
      title: T("uploadTitle"),
      html:
        '<p class="up-hint">' + T("uploadHint") + "</p>" +
        '<div class="up-field"><label>' + T("uploadFileLabel") + '</label><input type="file" id="upFile" accept=".ws,.wsc"></div>' +
        '<div class="up-field"><label>' + T("uploadNameLabel") + '</label><input type="text" id="upName" maxlength="120" placeholder="' + esc(T("uploadNamePh")) + '"><span class="byte-count" id="upNameBytes"></span></div>' +
        '<div class="up-field"><label>' + T("uploadSaveLabel") + '</label><select id="upSave" disabled></select><div class="up-detect" id="upDetect"></div></div>' +
        '<div class="up-email">' + T("uploadEmail") + "</div>",
      okText: T("uploadAdd"), cancelText: T("cancel"), okDisabled: true
    }).then(function (ok) {
      if (!ok) return;
      commitUpload();
    });
    // wire up fields after modal is in DOM
    var fileEl = $("upFile"), nameEl = $("upName"), saveEl = $("upSave"), detEl = $("upDetect"), cntEl = $("upNameBytes"), okBtn = $("modalOk");
    if (!fileEl) return;
    var pending = null; // {u8, save, fileName}
    var lastAutoName = "";
    saveEl.innerHTML = saveOptionsHtml("NONE");
    function setReady(ready) { if (okBtn) okBtn.disabled = !ready; }
    function updateNameCount() {
      if (!cntEl) return;
      var n = L.utf8Len(nameEl.value);
      var px = L.textWidthPx(nameEl.value);
      var over = n > 31 || px > 199;
      cntEl.textContent = n + " / 31 bytes · " + px + " / 199px";
      cntEl.classList.toggle("over", over);
    }
    nameEl.addEventListener("input", updateNameCount);
    updateNameCount();
    fileEl.addEventListener("change", function () {
      pending = null;
      setReady(false);
      var f = fileEl.files && fileEl.files[0];
      if (!f) return;
      if (!/\.(ws|wsc)$/i.test(f.name)) {
        toast(T("uploadBadFile"));
        fileEl.value = "";
        return;
      }
      if (f.size < 16) {
        fileEl.value = "";
        if (detEl) { detEl.textContent = T("uploadTooSmall"); detEl.className = "up-detect reject"; }
        toast(T("uploadTooSmall"));
        return;
      }
      if (f.size > 32 * 1024 * 1024 || L.nextPow2RomSize(f.size) > 32 * 1024 * 1024) {
        fileEl.value = "";
        if (detEl) { detEl.textContent = T("uploadTooBig"); detEl.className = "up-detect reject"; }
        toast(T("uploadTooBig"));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var u8 = new Uint8Array(reader.result);
        if (u8.length < 16) {
          fileEl.value = "";
          if (detEl) { detEl.textContent = T("uploadTooSmall"); detEl.className = "up-detect reject"; }
          return;
        }
        if (u8[u8.length - 16] !== 0xEA) {
          fileEl.value = "";
          if (detEl) { detEl.textContent = T("uploadNotRom"); detEl.className = "up-detect reject"; }
          toast(T("uploadNotRom"));
          return;
        }
        var det = L.detectSaveFromBytes(u8);
        var hex = det.byte.toString(16).toUpperCase().padStart(2, "0");
        // 接受 SRAM 与无存档；EEPROM / 未知一律拒绝。
        var allowed = det.known && (det.kind === "SRAM" || det.kind === "NONE");
        if (!allowed) {
          pending = null;
          fileEl.value = "";
          if (detEl) detEl.textContent = T("uploadNotSram", { kind: det.kind, byte: hex });
          if (detEl) detEl.className = "up-detect reject";
          toast(T("uploadNotSramTitle"));
          return;
        }
        if (detEl) detEl.className = "up-detect";
        var save = { kind: det.kind, kb: det.kb, byte: det.byte };
        pending = { u8: u8, save: save, fileName: f.name };
        var stem = f.name.replace(/\.(ws|wsc)$/i, "");
        if (!nameEl.value || nameEl.value === lastAutoName) {
          nameEl.value = stem;
          lastAutoName = stem;
        }
        updateNameCount();
        saveEl.value = saveSelectValue(save);
        var kindLabel = det.kind === "SRAM" ? T("uploadKindSram", { kb: det.kb }) : T("uploadKindNone");
        if (detEl) detEl.textContent = T("uploadDetected", { kind: kindLabel, kb: det.kb, byte: hex });
        setReady(true);
      };
      reader.onerror = function () { toast(T("uploadReadFail", { err: "FileReader" })); };
      reader.readAsArrayBuffer(f);
    });
    function commitUpload() {
      if (!pending) { toast(T("uploadNoFile")); return; }
      var u8 = pending.u8;
      if (L.nextPow2RomSize(u8.length) > 32 * 1024 * 1024) {
        showModal({ tone: "error", title: T("modalCapacityTitle"), html: "<p>" + T("uploadTooBig") + "</p>", okText: T("gotIt") });
        return;
      }
      // 方案 A：完全以 ROM 头部自动识别结果为准（保留真实 save_byte）
      var save = pending.save;
      if (save.kind !== "SRAM" && save.kind !== "NONE") {
        showModal({ tone: "error", title: T("uploadNotSramTitle"), html: "<p>" + T("uploadNotSramBody", { kind: save.kind, byte: save.byte.toString(16).toUpperCase().padStart(2, "0") }) + "</p>", okText: T("gotIt") });
        return;
      }
      var rawName = nameEl.value.trim() || pending.fileName.replace(/\.(ws|wsc)$/i, "");
      var name = L.truncateToPixels(rawName).replace(/\s+$/, "");
      var isWsc = /wsc$/i.test(pending.fileName) || (u8.length >= 9 && (u8[u8.length - 9] & 1));
      sha1Hex(u8).then(function (sha1) {
        var item = L.makeCustomSelectionItem({
          size: u8.length,
          file: pending.fileName,
          menuName: name,
          existingNames: state.selection.map(function (x) { return x.name; }),
          lang: state.lang,
          system: isWsc ? "WSC" : "WS",
          sha1: sha1,
          save: save,
          romB64: bytesToBase64(u8)
        });
        item.nameCustom = true;
        state.selection.push(item);
        renderCart();
        persist();
        toast(T("uploadOk", { name: item.name }));
      });
    }
  }

  function editMenuName(idx) {
    var it = state.selection[idx];
    if (!it) return;
    showModal({
      title: T("editNameTitle"),
      html: '<p>' + T("editNameBody") + "</p>" +
        '<div class="up-field"><input type="text" id="edName" maxlength="160" value="' + esc(it.name) + '" placeholder="' + esc(T("editNamePh")) + '"><span class="byte-count" id="edNameBytes"></span></div>',
      okText: T("ok"), cancelText: T("cancel")
    }).then(function (ok) {
      if (!ok) return;
      var raw = ($("edName") && $("edName").value || "").trim();
      if (!raw) return;
      var truncated = L.utf8Len(raw) > 31 || L.textWidthPx(raw) > 199;
      var name = L.truncateToPixels(raw).replace(/\s+$/, "") || it.name;
      var others = state.selection.filter(function (_, i) { return i !== idx; }).map(function (x) { return x.name; });
      it.name = L.uniqueMenuName(name, others);
      it.nameCustom = true;
      renderCart();
      persist();
      toast((truncated ? T("editNameTooLong") + " " : "") + T("editNameOk", { name: it.name }));
    });
    var ed = $("edName"), cnt = $("edNameBytes");
    if (ed && cnt) {
      function upd() {
        var n = L.utf8Len(ed.value), px = L.textWidthPx(ed.value);
        cnt.textContent = n + " / 31 bytes · " + px + " / 199px";
        cnt.classList.toggle("over", n > 31 || px > 199);
      }
      ed.addEventListener("input", upd);
      setTimeout(function () { upd(); ed.focus(); ed.select(); }, 30);
    }
  }

  /* ------------------------------------------------------------ language */
  function renderFilterOptions() {
    var filter = $("filterSelect");
    if (!filter) return;
    filter.innerHTML = L.FILTERS.map(function (f) {
      return '<option value="' + esc(f) + '">' + esc(L.filterLabel(f, state.lang)) + "</option>";
    }).join("");
    filter.value = state.filter;
  }

  function applyLanguage() {
    var lang = state.lang;
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    document.body.classList.toggle("lang-en", lang === "en");
    document.title = T("docTitle");
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute("content", T("metaDesc"));
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n]"), function (el) {
      el.textContent = T(el.getAttribute("data-i18n"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-html]"), function (el) {
      el.innerHTML = T(el.getAttribute("data-i18n-html"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-ph]"), function (el) {
      el.setAttribute("placeholder", T(el.getAttribute("data-i18n-ph")));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-title]"), function (el) {
      el.setAttribute("title", T(el.getAttribute("data-i18n-title")));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-aria]"), function (el) {
      el.setAttribute("aria-label", T(el.getAttribute("data-i18n-aria")));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-alt]"), function (el) {
      el.setAttribute("alt", T(el.getAttribute("data-i18n-alt")));
    });
    var heroSub = $("heroSub");
    if (heroSub) {
      heroSub.innerHTML = T("heroSub", { titles: state.masters.length || 214, variants: state.totalVariants || 512 });
    }
    Array.prototype.forEach.call(document.querySelectorAll("#langSwitch button"), function (b) {
      var on = b.getAttribute("data-lang") === lang;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if ($("langZhBtn")) $("langZhBtn").textContent = lang === "en" ? "ZH" : "中文";
    if ($("guideTabZh")) $("guideTabZh").textContent = lang === "en" ? "Chinese menu" : "中文菜单";
    renderFilterOptions();
    if ($("manualBackdrop") && !$("manualBackdrop").hidden) renderManual();
  }

  function relocalizeSelectionNames() {
    var used = [];
    state.selection.forEach(function (it) {
      var m = state.byId[it.master_id];
      if (!m) { if (it.name) used.push(it.name); return; }
      if (it.nameCustom) { used.push(it.name); return; } // 用户已自定义的名字，切语言不覆盖
      var base = isEn() ? (m.en_title || m.cn_name) : (m.cn_name || m.en_title);
      it.name = L.uniqueMenuName(base, used);
      used.push(it.name);
    });
  }

  function setLanguage(lang) {
    lang = lang === "en" ? "en" : "zh";
    if (lang === state.lang) return;
    state.lang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    if (isEn() && state.sortCol === "cn") state.sortCol = "en";
    relocalizeSelectionNames();
    applyLanguage();
    renderList();
    renderDetail();
    renderCart();
    persist();
  }

  function bindLanguageSwitch() {
    var wrap = $("langSwitch");
    if (!wrap) return;
    Array.prototype.forEach.call(wrap.querySelectorAll("button[data-lang]"), function (b) {
      b.addEventListener("click", function () { setLanguage(b.getAttribute("data-lang")); });
    });
  }

  var contactCopyTimer = null;
  function bindContactBtn() {
    var btn = $("contactBtn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      copyPlainText(AUTHOR_EMAIL).then(function (ok) {
        toast(ok ? T("toastEmailCopied") : T("toastEmailCopyFail"));
        if (ok) {
          var lbl = btn.querySelector(".contact-copy");
          if (lbl) {
            if (contactCopyTimer) clearTimeout(contactCopyTimer);
            lbl.textContent = isEn() ? "Copied" : "已复制";
            contactCopyTimer = setTimeout(function () {
              lbl.textContent = T("contactCopy");
              contactCopyTimer = null;
            }, 1600);
          }
        }
      });
    });
  }

  /* ------------------------------------------------------------ persistence (localStorage + IndexedDB for custom ROMs) */
  var IDB_NAME = "wsc_custom_roms_v1";
  var IDB_STORE = "roms";

  function newCid() {
    return "c_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function openCustomDb() {
    return new Promise(function (resolve) {
      if (typeof indexedDB === "undefined") { resolve(null); return; }
      try {
        var req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "cid" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }

  function syncCustomRomsToIdb(customItems) {
    openCustomDb().then(function (db) {
      if (!db) return;
      try {
        var tx = db.transaction(IDB_STORE, "readwrite");
        var store = tx.objectStore(IDB_STORE);
        var keep = Object.create(null);
        customItems.forEach(function (it) {
          if (!it._cid) it._cid = newCid();
          keep[it._cid] = true;
          store.put({ cid: it._cid, item: it });
        });
        var cur = store.openCursor();
        cur.onsuccess = function (e) {
          var c = e.target.result;
          if (c) {
            if (!keep[c.key]) c.delete();
            c.continue();
          }
        };
      } catch (e) { /* ignore storage errors */ }
    });
  }

  function loadCustomRomsFromIdb() {
    return openCustomDb().then(function (db) {
      if (!db) return Object.create(null);
      return new Promise(function (resolve) {
        var map = Object.create(null);
        try {
          var tx = db.transaction(IDB_STORE, "readonly");
          var store = tx.objectStore(IDB_STORE);
          var cur = store.openCursor();
          cur.onsuccess = function (e) {
            var c = e.target.result;
            if (c) {
              if (c.value && c.value.item) map[c.key] = c.value.item;
              c.continue();
            } else {
              resolve(map);
            }
          };
          cur.onerror = function () { resolve(map); };
        } catch (e) { resolve(map); }
      });
    });
  }

  function itemKey(it) { return (it.master_id || "") + "|" + (it.sha1 || "") + "|" + (it.file || ""); }

  function persist() {
    var customItems = [];
    var serialized = state.selection.map(function (it) {
      if (L.isCustom(it)) {
        if (!it._cid) it._cid = newCid();
        customItems.push(it);
        return { custom: true, cid: it._cid, name: it.name };
      }
      return { master_id: it.master_id, sha1: it.sha1, name: it.name, nameCustom: !!it.nameCustom };
    });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cart: state.cart,
        sram_kb: effectiveSramKb(),
        save_mode: state.save_mode,
        items: serialized
      }));
    } catch (e) { /* storage unavailable: ignore */ }
    syncCustomRomsToIdb(customItems);
  }

  function restoreSelection() {
    var obj = null;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) obj = JSON.parse(raw);
    } catch (e) { obj = null; }
    if (!obj) return Promise.resolve();
    var cart = parseInt(obj.cart, 10);
    if (L.CART_OPTIONS.indexOf(cart) >= 0) state.cart = cart;
    var sk = parseInt(obj.sram_kb, 10);
    if (sk === 256 || sk === 512) state.sram_kb = state.cart === 8 ? 256 : sk;
    else state.sram_kb = state.cart === 8 ? 256 : 512;
    if (obj.save_mode === "sram" || obj.save_mode === "flash_pool") state.save_mode = obj.save_mode;
    var items = Array.isArray(obj.items) ? obj.items : [];
    var hasCustom = items.some(function (x) { return x && x.custom && x.cid; });
    var loader = hasCustom ? loadCustomRomsFromIdb() : Promise.resolve(Object.create(null));
    return loader.then(function (idbMap) {
      var names = [];
      items.forEach(function (x) {
        if (state.selection.length >= L.MAX_GAMES || !x) return;
        if (x.custom && x.cid) {
          var saved = idbMap[x.cid];
          if (!saved || !saved.rom_b64) return;
          var copy = Object.assign({}, saved);
          copy._cid = x.cid;
          copy.name = L.uniqueMenuName(x.name || copy.name || copy.file || "ROM", names);
          copy.nameCustom = true;
          state.selection.push(copy);
          names.push(copy.name);
          return;
        }
        var m = state.byId[x.master_id];
        if (!m) return;
        var v = (m.variants || []).filter(function (vv) { return vv.sha1 === x.sha1; })[0];
        if (!v) return;
        var it = L.makeSelectionItem(m, v, null, names, state.lang);
        if (typeof x.nameCustom === "boolean") {
          if (x.nameCustom && x.name) {
            it.name = L.uniqueMenuName(x.name, names);
            it.nameCustom = true;
          }
        } else {
          var savedName = x.name || (obj.names && obj.names[itemKey(it)]);
          var defZh = L.uniqueMenuName(m.cn_name || m.en_title || "", names);
          var defEn = L.uniqueMenuName(m.en_title || m.cn_name || "", names);
          if (savedName && savedName !== defZh && savedName !== defEn) {
            it.name = L.uniqueMenuName(savedName, names);
            it.nameCustom = true;
          }
        }
        state.selection.push(it);
        names.push(it.name);
      });
    });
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
        btn.setAttribute("aria-label", T("sortCol_" + key) +
          (state.sortDir > 0 ? T("sortAscSuffix") : T("sortDescSuffix")));
      } else {
        arrow.textContent = "";
        btn.setAttribute("aria-label", T("sortClick"));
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
      var ip = L.classifyIps(m, v, state.lang);
      var saveTxt = L.listSaveText(m, v, state.lang);
      var saveWarn = String(v.save || "").indexOf("EEPROM") === 0 && v.is_eeprom;
      var selected = state.selectedId === m.id ? " selected" : "";
      var checked = state.checked[m.id] ? " checked" : "";
      var ariaName = isEn() ? (m.en_title || m.cn_name) : m.cn_name;
      var igrTag = "";
      if (m.category !== "program") {
        var vs = m.variants || [];
        var allNoIgr = vs.length > 0 && vs.every(function (vv) { return vv.igr === false; });
        var someNoIgr = vs.some(function (vv) { return vv.igr === false; });
        if (allNoIgr) {
          igrTag = '<span class="noigr-tag" tabindex="0" data-igr-tip="item">' + esc(T("noIgrBadge")) + "</span>";
        } else if (someNoIgr) {
          igrTag = '<span class="noigr-tag partial" tabindex="0" data-igr-tip="partial">' + esc(T("noIgrPartialBadge")) + "</span>";
        }
      }
      return '<tr data-id="' + esc(m.id) + '" class="' + selected.trim() + '">' +
        '<td class="col-check"><input type="checkbox" class="row-check"' + checked + ' aria-label="' + esc(T("selectGameAria", { name: ariaName })) + '"></td>' +
        '<td class="col-cover"><img class="cover-thumb" loading="lazy" src="' + esc(coverUrl(m)) + '" alt="" onerror="this.onerror=null;this.src=\'covers/_placeholder.jpg\'"></td>' +
        '<td class="col-cn" title="' + esc(m.cn_name) + '">' + esc(m.cn_name) + (isEn() ? "" : igrTag) + '</td>' +
        '<td class="col-en" title="' + esc(m.en_title) + '">' + esc(m.en_title) + (isEn() ? igrTag : "") + '</td>' +
        '<td><span class="sys-badge ' + esc(String(m.system).toLowerCase()) + '">' + esc(m.system) + '</span></td>' +
        '<td>' + esc(L.formatRomSize(v.size_kb)) + '</td>' +
        '<td class="' + (saveWarn ? "warn-text" : "") + '">' + esc(saveTxt) + '</td>' +
        '<td class="' + (ip[2] ? "warn-text" : "") + '">' + esc(ip[0]) + '</td>' +
        '</tr>';
    }).join("");

    var tbody = $("gameTbody");
    tbody.innerHTML = rows || '<tr><td colspan="8" class="table-empty">' + esc(T("tableEmpty")) + '</td></tr>';
    $("listCounter").textContent = T("counter", {
      shown: list.length, total: state.masters.length, variants: state.totalVariants
    });
    updateNoIgrFilterBtn();
    updateCheckedUI();
    updateSortHeaders();
    $("searchClear").hidden = !state.query;
  }

  function countNoIgrMasters() {
    var n = 0;
    for (var i = 0; i < state.masters.length; i++) {
      var m = state.masters[i];
      if (m.category !== "program" && (m.variants || []).some(function (vv) { return vv.igr === false; })) n++;
    }
    return n;
  }

  function updateNoIgrFilterBtn() {
    var btn = $("noIgrFilterBtn");
    if (!btn) return;
    var n = countNoIgrMasters();
    btn.textContent = T("noIgrFilterBtn", { n: n });
    btn.classList.toggle("active", state.filter === "无 IGR 游戏");
    btn.setAttribute("aria-pressed", state.filter === "无 IGR 游戏" ? "true" : "false");
  }

  function updateCheckedUI() {
    var ids = state.shown.filter(function (m) { return state.checked[m.id]; }).map(function (m) { return m.id; });
    var n = ids.length;
    var btn = $("addCheckedBtn");
    btn.disabled = n === 0;
    btn.textContent = T("addChecked", { n: n });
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
    var dispTitle = isEn() ? (m.en_title || m.cn_name) : m.cn_name;
    img.alt = dispTitle;

    $("detailCn").textContent = dispTitle;
    $("detailEn").textContent = isEn() ? "" : m.en_title;
    $("detailEn").hidden = isEn();
    var sysname = m.system === "WSC" ? "WonderSwan Color" : "WonderSwan";
    var extra = v.color_bit ? T("badgeColor") : (v.is_16bit ? T("badge16") : "");
    $("detailBadge").textContent = sysname + extra;
    var noIgrChip = $("detailNoIgr");
    if (noIgrChip) {
      var showNoIgr = m.category !== "program" && v && v.igr === false;
      noIgrChip.hidden = !showNoIgr;
      noIgrChip.textContent = T("noIgrDetailBadge");
    }

    var kindKey = { official: "kind_official", cn_patch: "kind_cn_patch", en_patch: "kind_en_patch", homebrew: "kind_homebrew" }[v.src_kind];
    $("fKind").textContent = kindKey ? T(kindKey) : (v.src_kind || "—");

    var save = L.saveText(m, v, state.lang);
    var note = "";
    if (String(v.orig_save || "").indexOf("EEPROM") === 0 && String(v.save || "").indexOf("EEPROM") !== 0) {
      note = T("saveNoteConverted", { orig: v.orig_save, save: v.save });
    } else if (v.is_eeprom && String(v.save || "").indexOf("EEPROM") === 0) {
      note = T("saveNoteNoIps");
    }
    var saveWarn = v.is_eeprom && String(v.save || "").indexOf("EEPROM") === 0;
    $("fSave").className = saveWarn ? "warn" : "";
    $("fSave").innerHTML = esc(save) + (note ? '<br><span class="small">' + esc(note) + "</span>" : "");

    var ip = L.classifyIps(m, v, state.lang);
    $("fIps").className = ip[2] ? "warn" : "";
    $("fIps").textContent = ip[0] + " · " + ip[1];

    var romFileDisp = (isEn() && /[\u4e00-\u9fff]/.test(String(v.file || "")))
      ? ((m.en_title || "ROM") + ".wsc")
      : v.file;
    $("fRom").innerHTML = esc(T("builtinRom", { kb: v.size_kb })) + '<span class="file-line">' + esc(romFileDisp) + "</span>";

    var sel = $("variantSelect");
    var selKey = m.id + "|" + state.lang;
    var variants = m.variants || [];
    if (sel.getAttribute("data-mid") !== selKey) {
      sel.innerHTML = variants.map(function (vv, idx) {
        return '<option value="' + idx + '">' + esc(L.variantLabel(m, vv, state.lang)) + "</option>";
      }).join("");
      sel.setAttribute("data-mid", selKey);
    }
    var curIdx = variants.indexOf(v);
    if (curIdx < 0) {
      for (var vi = 0; vi < variants.length; vi++) {
        if (variants[vi].sha1 === v.sha1) { curIdx = vi; break; }
      }
    }
    sel.value = String(curIdx >= 0 ? curIdx : 0);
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
    var safeId = (window.CSS && CSS.escape) ? CSS.escape(id) : String(id).replace(/["\\]/g, "\\$&");
    var row = tbody.querySelector('tr[data-id="' + safeId + '"]');
    if (row) row.classList.add("selected");
    renderDetail();
  }

  /* ------------------------------------------------------------ selection / cart */
  function renderSpec() {
    var wrap = $("specList");
    var effSram = effectiveSramKb();
    Array.prototype.forEach.call(wrap.querySelectorAll(".spec-opt"), function (label) {
      var input = label.querySelector("input");
      var cMb = parseInt(label.getAttribute("data-cart"), 10);
      var cSram = parseInt(label.getAttribute("data-sram"), 10);
      var active = cMb === state.cart && cSram === effSram;
      label.classList.toggle("active", active);
      input.checked = active;
    });
    var poolChk = $("flashPoolToggle");
    var poolRow = $("flashPoolRow");
    var supported = state.cart !== 8;
    if (poolChk) {
      poolChk.checked = supported && state.save_mode === "flash_pool";
      poolChk.disabled = !supported;
    }
    if (poolRow) poolRow.classList.toggle("disabled", !supported);
  }

  function variantOfItem(it) {
    var m = state.byId[it.master_id];
    if (!m) return null;
    return (m.variants || []).filter(function (vv) { return vv.sha1 === it.sha1; })[0] || null;
  }

  function renderSelection() {
    var tbody = $("selTbody");
    if (!state.selection.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="sel-empty">' + esc(T("selEmpty")) + '</td></tr>';
    } else {
      tbody.innerHTML = state.selection.map(function (it, i) {
        var rom = L.formatRomSize(it.rom_slots * 512);
        var save = it.save_kb ? (it.save_kind + " " + it.save_kb + "KB")
          : (it.save_kind === "NONE" ? T("saveOptNone") : it.save_kind);
        var m = state.byId[it.master_id];
        var v = variantOfItem(it);
        var vlabel = L.isCustom(it) ? T("customRomTag") : (v ? L.variantLabel(m, v, state.lang) : (it.variant_label || ""));
        var tag = L.isCustom(it) ? ' <span class="custom-tag">' + esc(T("customRomTag")) + "</span>" : "";
        var noIgrSel = (!L.isCustom(it) && m && m.category !== "program" && v && v.igr === false)
          ? '<span class="noigr-tag" tabindex="0" data-igr-tip="item">' + esc(T("noIgrBadge")) + "</span>"
          : "";
        return '<tr data-idx="' + i + '">' +
          '<td><input type="checkbox" class="sel-check" data-idx="' + i + '" aria-label="' + esc(T("selRemoveAria", { name: it.name })) + '"></td>' +
          '<td>' + (i + 1) + "</td>" +
          '<td class="sel-name edit-name" data-idx="' + i + '" title="' + esc(T("selTitle", { name: it.name, label: vlabel })) + '">' + esc(it.name) + tag + noIgrSel + "</td>" +
          "<td>" + esc(vlabel) + "</td>" +
          "<td>" + esc(rom) + "</td>" +
          "<td>" + esc(save) + "</td>" +
          "</tr>";
      }).join("");
    }
    $("selCountInline").textContent = T("selCountInline", { n: state.selection.length });
    $("cartSub").textContent = T("cartSub", { n: state.selection.length, max: L.MAX_GAMES });
  }

  function renderEstimate() {
    var est = L.estimate(state.selection, state.cart, state.lang, estimateOpts());
    $("romFill").style.width = est.rom_pct + "%";
    $("romRow").classList.toggle("bad", !est.rom_ok);
    $("romText").textContent = est.rom_text;
    if ($("saveLabelEl")) {
      $("saveLabelEl").textContent = est.save_mode === "flash_pool" ? T("saveLabelPeak") : T("saveLabel");
    }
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
    if ($("previewBtn")) $("previewBtn").disabled = state.selection.length === 0;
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
        title: T("modalFullTitle"),
        html: "<p>" + T("modalFullBody", { max: L.MAX_GAMES }) + "</p>",
        okText: T("gotIt")
      });
      return false;
    }
    var item = L.makeSelectionItem(m, v, null, state.selection.map(function (x) { return x.name; }), state.lang);
    state.selection.push(item);
    renderCart();
    persist();
    if (!quiet) toast(T("toastAdded", { name: item.name, label: L.variantLabel(m, v, state.lang) }));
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
        renderList();
        persist();
        showModal({
          tone: "error",
          title: T("modalFullTitle"),
          html: "<p>" + T("modalFullBatchBody", { max: L.MAX_GAMES, ok: okN, left: list.length - i }) + "</p>",
          okText: T("gotIt")
        });
        return;
      }
      var v = L.defaultVariant(m);
      var item = L.makeSelectionItem(m, v, null, state.selection.map(function (x) { return x.name; }), state.lang);
      state.selection.push(item);
      state.checked[m.id] = false;
      delete state.checked[m.id];
      okN++;
    }
    renderCart();
    renderList();
    persist();
    toast(T("toastAddedMany", { n: okN }));
  }

  function removeSelectedFromSelection() {
    var checks = Array.prototype.slice.call(document.querySelectorAll("#selTbody .sel-check:checked"))
      .map(function (c) { return parseInt(c.getAttribute("data-idx"), 10); });
    if (!checks.length) {
      toast(T("toastPickRemove"));
      return;
    }
    state.selection = state.selection.filter(function (_, i) { return checks.indexOf(i) < 0; });
    renderCart();
    persist();
    toast(T("toastRemoved", { n: checks.length }));
  }

  function clearSelection() {
    if (!state.selection.length) return;
    showModal({
      title: T("modalClearTitle"),
      html: "<p>" + T("modalClearBody", { n: state.selection.length }) + "</p>",
      okText: T("btnClear"),
      cancelText: T("cancel")
    }).then(function (ok) {
      if (!ok) return;
      state.selection = [];
      renderCart();
      persist();
      toast(T("toastCleared"));
    });
  }

  function exportHandoff() {
    if (!state.selection.length) {
      showModal({ title: T("modalEmptyTitle"), html: "<p>" + T("emptyExportBody") + "</p>", okText: T("gotIt") });
      return;
    }
    var est = L.estimate(state.selection, state.cart, state.lang, estimateOpts());
    if (!est.ok) {
      showModal({
        tone: "error",
        title: T("modalCapacityTitle"),
        html: "<p>" + T("capExportBody", { cart: esc(currentCartLabel()) }) + "</p>" +
          '<div class="err-list">' + est.errors.map(function (e) { return "• " + esc(e); }).join("<br>") + "</div>" +
          '<p style="margin-top:8px">' + T("capHint") + "</p>",
        okText: T("gotIt")
      });
      return;
    }
    var data = L.buildHandoff(state.selection, state.cart, new Date(), state.lang, estimateOpts());
    var fname = T("handoffFile", { cart: state.cart, n: state.selection.length });
    var text = JSON.stringify(data, null, 1);
    downloadText(fname, text);
    var hasCustom = state.selection.some(function (it) { return L.isCustom(it); });
    var mailSubject = isEn() ? "WSC Multicart Selection Handoff" : "WSC 选单交接文件";
    var mailBody = isEn()
      ? ("Attached is my WSC multicart selection handoff file (" + fname + ").")
      : ("附件为 WSC 合卡选单交接文件（" + fname + "），请查收。");
    var extra = hasCustom
      ? '<p class="export-custom"><b>' + esc(T("customRomTag")) + (isEn() ? ": " : "：") + '</b>' + T("exportCustomHint") + "</p>" +
        '<a class="btn small" href="mailto:' + esc(AUTHOR_EMAIL) + '?subject=' + encodeURIComponent(mailSubject) + '&body=' + encodeURIComponent(mailBody) + '">' + esc(T("exportMailBtn")) + "</a>"
      : '<p style="margin-top:10px">' + T("exportSendHint") + "</p>";
    showModal({
      tone: "success",
      title: T("exportTitle"),
      html: "<p>" + T("exportBodyPrefix") + "<b>" + esc(fname) + "</b></p>" +
        '<div class="detail-list">' + T("exportDetail", {
          n: state.selection.length, cart: esc(currentCartLabel()),
          rom: round2(est.rom_used_kb / 1024), total: round2(est.rom_total_kb / 1024),
          save: est.save_used_kb, stotal: est.save_total_kb
        }) + "</div>" + extra,
      okText: T("okay")
    });
    toast(T("toastExported", { fname: fname }));
  }

  /* ------------------------------------------------------------ 实机菜单预览（Canvas，纯前端） */
  var previewSelectedIdx = 0;
  function renderPreviewCanvas(selIdx) {
    previewSelectedIdx = Math.max(0, Math.min(state.selection.length - 1, selIdx || 0));
    var names = state.selection.map(function (it) { return it.name; });
    var rows = window.WSCPreview.drawMenu($("previewCanvas"), names, {
      scale: 3,
      lang: state.lang,
      cart: state.cart,
      items: state.selection,
      selectedIdx: previewSelectedIdx,
      igr: true
    });
    var list = rows.map(function (r, i) {
      var cut = r.full !== r.name;
      return '<div class="pv-row' + (i === previewSelectedIdx ? " sel" : "") + '" data-pidx="' + i + '" style="cursor:pointer">' +
        '<span class="pv-num">' + (i + 1) + "</span>" +
        '<span class="pv-name">' + esc(r.name) + "</span>" +
        (cut ? '<span class="pv-cut">' + esc(T("previewLegendCut")) + "</span>" : "") + "</div>";
    }).join("");
    $("previewNames").innerHTML = list;
    var activeRow = $("previewNames").querySelector(".pv-row.sel");
    if (activeRow && activeRow.scrollIntoView) {
      try { activeRow.scrollIntoView({ block: "nearest" }); } catch (e) {}
    }
  }

  function showPreview() {
    if (!state.selection.length) {
      showModal({ title: T("modalEmptyTitle"), html: "<p>" + T("emptyExportBody") + "</p>", okText: T("gotIt") });
      return;
    }
    if (!window.WSCPreview) {
      toast(isEn() ? "Preview module not loaded" : "预览模块未加载");
      return;
    }
    if (window.WSCPreview.hasGlyphData && !window.WSCPreview.hasGlyphData()) {
      toast(isEn() ? "Menu bitmap font failed to load; using browser font fallback." : "实机字库加载失败，当前使用浏览器字体兜底预览");
    }
    renderPreviewCanvas(0);
    $("previewBackdrop").hidden = false;
  }

  function closePreview() { $("previewBackdrop").hidden = true; }

  /* ------------------------------------------------------------ 导入选单（WSC1 选单码 / .wscsel） */
  function base64ToBytes(b64) {
    var bin = atob(String(b64 || "").replace(/\s+/g, ""));
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  function importSelection() {
    var hasExisting = state.selection.length > 0;
    var modeHtml = hasExisting
      ? '<div class="up-field"><label>' + esc(T("importModeLabel")) + '</label>' +
        '<div style="display:flex;gap:14px;margin-top:4px">' +
        '<label style="display:inline-flex;align-items:center;gap:4px;font-weight:normal"><input type="radio" name="impMode" value="replace" checked> ' + esc(T("importModeReplace")) + '</label>' +
        '<label style="display:inline-flex;align-items:center;gap:4px;font-weight:normal"><input type="radio" name="impMode" value="append"> ' + esc(T("importModeAppend")) + '</label>' +
        '</div></div>'
      : "";
    var importedText = "";
    showModal({
      title: T("importTitle"),
      html:
        '<p class="up-hint">' + T("importHint") + "</p>" +
        '<div class="up-field"><label>' + esc(T("importPasteLabel")) + '</label><textarea id="impText" class="code-box" rows="4" placeholder="' + esc(T("importPastePh")) + '"></textarea></div>' +
        '<div class="up-field"><label>' + esc(T("importFileLabel")) + '</label><input type="file" id="impFile" accept=".wscsel,.json,.txt"></div>' +
        modeHtml,
      okText: T("importConfirm"), cancelText: T("cancel")
    }).then(function (ok) {
      if (!ok) return;
      var txt = (importedText || ($("impText") && $("impText").value) || "").trim();
      if (!txt) { toast(T("importEmpty")); return; }
      var modeEl = document.querySelector('input[name="impMode"]:checked');
      var replace = !hasExisting || !modeEl || modeEl.value === "replace";
      applyImportedText(txt, replace);
    });
    var fileEl = $("impFile"), txtEl = $("impText");
    if (txtEl) {
      txtEl.addEventListener("input", function () { importedText = txtEl.value; });
      setTimeout(function () { try { txtEl.focus(); } catch (e) {} }, 30);
    }
    if (fileEl) {
      fileEl.addEventListener("change", function () {
        var f = fileEl.files && fileEl.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          importedText = String(reader.result || "");
          if (txtEl) txtEl.value = importedText.length > 6000 ? (importedText.slice(0, 6000) + "\n… (" + f.name + ")") : importedText;
        };
        reader.onerror = function () { toast(T("uploadReadFail", { err: "FileReader" })); };
        reader.readAsText(f, "utf-8");
      });
    }
  }

  function applyImportedText(raw, replace) {
    var payload = null;
    if (raw.charAt(0) === "{") {
      try {
        var obj = JSON.parse(raw);
        if (!obj || obj.format !== L.HANDOFF_FORMAT || !Array.isArray(obj.items)) {
          throw new Error("Invalid .wscsel format");
        }
        payload = { kind: "handoff", data: obj };
      } catch (e) {
        showModal({ tone: "error", title: T("importTitle"), html: "<p>" + esc(T("importBad", { err: e.message || String(e) })) + "</p>", okText: T("gotIt") });
        return;
      }
    } else {
      try {
        payload = { kind: "code", info: L.decodeSelectionCode(raw) };
      } catch (e) {
        showModal({ tone: "error", title: T("importTitle"), html: "<p>" + esc(T("importBad", { err: e.message || String(e) })) + "</p>", okText: T("gotIt") });
        return;
      }
    }

    var baseList = replace ? [] : state.selection.slice();
    var usedNames = baseList.map(function (x) { return x.name; });
    var added = 0, skipped = 0, missingCodes = [];

    if (payload.kind === "code") {
      var info = payload.info;
      var codeLang = info.lang || state.lang;
      info.vcodes.forEach(function (vc) {
        if (baseList.length >= L.MAX_GAMES) { skipped++; return; }
        var hit = state.byVcode[vc];
        if (!hit) { missingCodes.push(vc); skipped++; return; }
        var it = L.makeSelectionItem(hit.m, hit.v, null, usedNames, codeLang);
        baseList.push(it);
        usedNames.push(it.name);
        added++;
      });
      if (added > 0 && L.CART_OPTIONS.indexOf(info.cart_mb) >= 0 && (replace || info.cart_mb > state.cart)) {
        state.cart = info.cart_mb;
      }
      finishImport(baseList, added, skipped, missingCodes);
      return;
    }

    var data = payload.data;
    var items = data.items || [];
    var tasks = items.map(function (it) {
      return Promise.resolve().then(function () {
        if (!it || typeof it !== "object") return { skip: true };
        if (it.custom) {
          if (!it.rom_b64) return { skip: true };
          var u8 = base64ToBytes(it.rom_b64);
          if (u8.length < 16 || u8.length > 32 * 1024 * 1024 || u8[u8.length - 16] !== 0xEA) return { skip: true };
          var det = L.detectSaveFromBytes(u8);
          if (!det.known || (det.kind !== "SRAM" && det.kind !== "NONE")) return { skip: true };
          return sha1Hex(u8).then(function (sha1) {
            var decl = String(it.sha1 || "").trim().toLowerCase();
            if (decl && sha1 && decl !== sha1) return { skip: true };
            var isWsc = /wsc$/i.test(String(it.file || "")) || (u8[u8.length - 9] & 1);
            return {
              custom: true,
              opts: {
                size: u8.length,
                file: String(it.file || "custom.wsc"),
                menuName: String(it.menu_name || it.cn_name || it.file || "ROM"),
                lang: state.lang,
                system: isWsc ? "WSC" : "WS",
                sha1: sha1,
                save: { kind: det.kind, kb: det.kb, byte: det.byte },
                romB64: it.rom_b64
              }
            };
          });
        }
        var m = state.byId[it.master_id];
        var v = null;
        if (m) {
          v = (m.variants || []).filter(function (vv) { return it.sha1 && vv.sha1 === it.sha1; })[0] ||
              (m.variants || []).filter(function (vv) { return vv.label === it.variant_label; })[0] || null;
        }
        if (!v && it.sha1 && state.bySha1[it.sha1]) {
          m = state.bySha1[it.sha1].m;
          v = state.bySha1[it.sha1].v;
        }
        if (!m || !v) return { skip: true };
        return { m: m, v: v, menuName: String(it.menu_name || ""), lang: data.lang || state.lang };
      }).catch(function () { return { skip: true }; });
    });

    Promise.all(tasks).then(function (resolved) {
      resolved.forEach(function (r) {
        if (!r || r.skip || baseList.length >= L.MAX_GAMES) { skipped++; return; }
        if (r.custom) {
          var ci = L.makeCustomSelectionItem(Object.assign({}, r.opts, { existingNames: usedNames }));
          ci.nameCustom = true;
          ci._cid = newCid();
          baseList.push(ci);
          usedNames.push(ci.name);
          added++;
          return;
        }
        var item = L.makeSelectionItem(r.m, r.v, r.menuName || null, usedNames, r.lang);
        var defZh = L.uniqueMenuName(r.m.cn_name || r.m.en_title || "", usedNames);
        var defEn = L.uniqueMenuName(r.m.en_title || r.m.cn_name || "", usedNames);
        if (r.menuName && item.name !== defZh && item.name !== defEn) item.nameCustom = true;
        baseList.push(item);
        usedNames.push(item.name);
        added++;
      });
      var cartMb = parseInt(data.cart_mb, 10);
      if (added > 0 && L.CART_OPTIONS.indexOf(cartMb) >= 0 && (replace || cartMb > state.cart)) {
        state.cart = cartMb;
        var sk = parseInt(data.sram_kb, 10);
        if (sk === 256 || sk === 512) state.sram_kb = state.cart === 8 ? 256 : sk;
      }
      if (added > 0 && (data.save_mode === "sram" || data.save_mode === "flash_pool")) {
        state.save_mode = data.save_mode;
      }
      finishImport(baseList, added, skipped, missingCodes);
    });
  }

  function finishImport(newList, added, skipped, missingCodes) {
    if (added > 0) {
      state.selection = newList;
      renderCart();
      persist();
    }
    var msg = T("importOk", { n: added }) + (skipped ? T("importSkipped", { skip: skipped }) : "");
    if (missingCodes && missingCodes.length) {
      showModal({
        tone: added > 0 ? "info" : "error",
        title: T("importTitle"),
        html: "<p>" + esc(msg) + "</p><p>" + esc(T("importMissingVcode", { codes: missingCodes.join(", ") })) + "</p>",
        okText: T("gotIt")
      });
    } else {
      toast(msg);
    }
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
      showModal({ title: T("modalEmptyTitle"), html: "<p>" + T("emptyCodeBody") + "</p>", okText: T("gotIt") });
      return;
    }
    if (state.selection.some(function (it) { return L.isCustom(it); })) {
      showModal({ tone: "error", title: T("customNoCodeTitle"), html: "<p>" + T("customNoCodeBody") + "</p>", okText: T("gotIt") });
      return;
    }
    var cart = state.cart;
    var est = L.estimate(state.selection, cart, state.lang, estimateOpts());
    if (!est.ok) {
      showModal({
        tone: "error",
        title: T("modalCapacityTitle"),
        html: "<p>" + T("capCodeBody", { cart: esc(currentCartLabel()) }) + "</p>" +
          '<div class="err-list">' + est.errors.map(function (e) { return "• " + esc(e); }).join("<br>") + "</div>" +
          '<p style="margin-top:8px">' + T("capHint") + "</p>",
        okText: T("gotIt")
      });
      return;
    }
    var code;
    try {
      code = L.encodeSelectionCode(state.selection, cart, state.byId, state.lang);
    } catch (e) {
      var failMsg = isEn() ? T("codeFailGeneric") : ((e && e.message) || String(e));
      showModal({ tone: "error", title: T("codeFailTitle"), html: "<p>" + esc(failMsg) + "</p>", okText: T("gotIt") });
      return;
    }
    var hasRenamed = state.selection.some(function (it) { return !!it.nameCustom; });
    var renameHtml = hasRenamed ? '<p style="margin-top:8px;color:#b45309">' + esc(T("codeRenameNote")) + "</p>" : "";
    copyPlainText(code).then(function (ok) {
      showModal({
        tone: "success",
        title: ok ? T("codeCopiedTitle") : T("codeReadyTitle"),
        html: "<p>" + (ok ? T("codeCopiedBody") : T("codeReadyBody")) + "</p>" +
          '<textarea class="code-box" id="codeBox" readonly rows="4" spellcheck="false">' + esc(code) + "</textarea>" +
          '<div class="detail-list">' + T("codeModalDetail", { n: state.selection.length, cart: esc(currentCartLabel()) }) + "</div>" + renameHtml,
        okText: T("okay")
      });
      setTimeout(function () {
        var box = document.getElementById("codeBox");
        if (box) { try { box.focus(); box.select(); } catch (e) { /* ignore */ } }
      }, 60);
    });
  }

  /* ------------------------------------------------------------ init & events */
  function buildStaticUI() {
    renderFilterOptions();
    var filter = $("filterSelect");

    var spec = $("specList");
    spec.innerHTML = L.CART_SPECS.map(function (sp) {
      return '<label class="spec-opt" data-cart="' + sp.cart + '" data-sram="' + sp.sram_kb + '">' +
        '<input type="radio" name="cart" value="' + sp.cart + '" data-sram="' + sp.sram_kb + '">' +
        '<span class="spec-mb">' + esc(sp.mb) + '</span>' +
        '<span class="spec-sub">' + esc(sp.sub) + '</span></label>';
    }).join("");
    spec.addEventListener("change", function (e) {
      var t = e.target;
      if (t && t.name === "cart") {
        state.cart = parseInt(t.value, 10);
        state.sram_kb = parseInt(t.getAttribute("data-sram"), 10) || (state.cart === 8 ? 256 : 512);
        renderCart();
        persist();
      }
    });
    if ($("flashPoolToggle")) {
      $("flashPoolToggle").addEventListener("change", function () {
        state.save_mode = $("flashPoolToggle").checked ? "flash_pool" : "sram";
        renderCart();
        persist();
      });
    }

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
      var idx = parseInt($("variantSelect").value, 10);
      var v = (m.variants || [])[idx];
      if (v) {
        state.currentVariant = v;
        renderDetail();
      }
    });
    $("addCurrentBtn").addEventListener("click", addCurrentToSelection);
    $("addCheckedBtn").addEventListener("click", addCheckedToSelection);
    $("uploadRomBtn").addEventListener("click", uploadOwnRom);
    $("exportBtn").addEventListener("click", exportHandoff);
    $("codeBtn").addEventListener("click", copySelectionCode);
    $("previewBtn").addEventListener("click", showPreview);
    if ($("importSelBtn")) $("importSelBtn").addEventListener("click", importSelection);
    $("previewClose").addEventListener("click", closePreview);
    $("previewDone").addEventListener("click", closePreview);
    $("previewBackdrop").addEventListener("click", function (e) { if (e.target === $("previewBackdrop")) closePreview(); });
    $("previewNames").addEventListener("click", function (e) {
      var row = e.target.closest ? e.target.closest(".pv-row[data-pidx]") : null;
      if (!row) return;
      renderPreviewCanvas(parseInt(row.getAttribute("data-pidx"), 10));
    });
    document.addEventListener("keydown", function (e) {
      if (!$("previewBackdrop") || $("previewBackdrop").hidden) return;
      if (e.key === "Escape") { closePreview(); return; }
      var total = state.selection.length;
      if (!total) return;
      var next = null;
      if (e.key === "ArrowDown") next = Math.min(total - 1, previewSelectedIdx + 1);
      else if (e.key === "ArrowUp") next = Math.max(0, previewSelectedIdx - 1);
      else if (e.key === "ArrowRight") next = Math.min(total - 1, previewSelectedIdx + 9);
      else if (e.key === "ArrowLeft") next = Math.max(0, previewSelectedIdx - 9);
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = total - 1;
      if (next !== null && next !== previewSelectedIdx) {
        e.preventDefault();
        renderPreviewCanvas(next);
      }
    });
    $("removeSelBtn").addEventListener("click", removeSelectedFromSelection);
    $("clearSelBtn").addEventListener("click", clearSelection);
    // 实机预览图：中文 / 英文菜单切换
    Array.prototype.forEach.call(document.querySelectorAll(".guide-tab"), function (tab) {
      tab.addEventListener("click", function () {
        var shot = tab.getAttribute("data-shot");
        var img = $("guideImg");
        if (img) img.src = shot === "en" ? "preview/menu_en.png" : "preview/menu_zh.png";
        Array.prototype.forEach.call(document.querySelectorAll(".guide-tab"), function (t) {
          t.classList.toggle("active", t === tab);
        });
      });
    });
    // 双击选单名称 -> 自定义实机菜单显示名（中英文均可，31 字节上限）
    $("selTbody").addEventListener("dblclick", function (e) {
      var cell = e.target.closest ? e.target.closest("td.edit-name") : null;
      if (!cell) return;
      e.preventDefault();
      editMenuName(parseInt(cell.getAttribute("data-idx"), 10));
    });

    var noIgrBtn = $("noIgrFilterBtn");
    if (noIgrBtn) {
      noIgrBtn.addEventListener("click", function () {
        state.filter = state.filter === "无 IGR 游戏" ? "全部游戏" : "无 IGR 游戏";
        $("filterSelect").value = state.filter;
        renderList();
      });
    }

    // Floating tooltip bubble for No-IGR badges (never clipped by table overflow!)
    var tipEl = $("igrTooltip");
    function showIgrTip(target) {
      if (!tipEl || !target) return;
      var mode = target.getAttribute("data-igr-tip") || "item";
      var title = mode === "partial" ? T("noIgrTipPartialTitle") : T("noIgrTipTitle");
      var sub = "";
      if (mode === "partial") sub = T("noIgrTipPartialSub");
      else if (mode === "summary") sub = T("noIgrTipSummarySub", { n: countNoIgrMasters() });
      tipEl.innerHTML =
        '<div class="igr-tip-title">' + esc(title) + "</div>" +
        '<div class="igr-tip-body">' + esc(T("noIgrTipBody")) + "</div>" +
        (sub ? '<div class="igr-tip-sub">' + esc(sub) + "</div>" : "");
      tipEl.hidden = false;
      var rect = target.getBoundingClientRect();
      var tw = tipEl.offsetWidth || 260;
      var th = tipEl.offsetHeight || 80;
      var left = Math.max(10, Math.min(window.innerWidth - tw - 10, rect.left + (rect.width - tw) / 2));
      var top = rect.top - th - 8;
      if (top < 10) top = Math.min(window.innerHeight - th - 10, rect.bottom + 8);
      tipEl.style.left = Math.round(left) + "px";
      tipEl.style.top = Math.round(top) + "px";
    }
    function hideIgrTip() {
      if (tipEl) tipEl.hidden = true;
    }
    document.addEventListener("mouseover", function (e) {
      var el = e.target && e.target.closest ? e.target.closest("[data-igr-tip]") : null;
      if (el) showIgrTip(el);
    });
    document.addEventListener("mouseout", function (e) {
      var el = e.target && e.target.closest ? e.target.closest("[data-igr-tip]") : null;
      if (el) hideIgrTip();
    });
    document.addEventListener("focusin", function (e) {
      var el = e.target && e.target.closest ? e.target.closest("[data-igr-tip]") : null;
      if (el) showIgrTip(el);
    });
    document.addEventListener("focusout", function (e) {
      var el = e.target && e.target.closest ? e.target.closest("[data-igr-tip]") : null;
      if (el) hideIgrTip();
    });
    window.addEventListener("scroll", hideIgrTip, true);
    window.addEventListener("resize", hideIgrTip);
  }

  /* ------------------------------------------------------------ built-in detailed user manual */
  var MANUAL_TAB_KEYS = ["start", "specs", "igr", "export", "faq"];
  var manualActiveTab = "start";
  var manualData = {
    zh: {
      tabs: {
        start: "快速上手",
        specs: "卡带与容量",
        igr: "IGR 与存档池",
        export: "改名与导出",
        faq: "常见问题"
      },
      panes: {
        start:
          '<h4>三步完成在线选单</h4>' +
          '<ol>' +
            '<li><b>浏览与筛选</b>：在左侧列表中支持搜索<b>中文名、英文原名、别名及拼音首字母</b>；可通过分类下拉框按 WS 黑白 / WSC 彩色 / 汉化 / 英化 / 自制 / 无 IGR / 工具筛选，也可以点击表头排序。</li>' +
            '<li><b>选择 ROM 版本并加入选单</b>：点击某款游戏，在右侧详情卡可切换不同版本（如日版、汉化版、英化版、Rev 修订版），确认容量、存档格式与 IPS 状态后点击「<b>添加到选单</b>」；也可以勾选多款后批量「加入勾选」。</li>' +
            '<li><b>核对容量并发送给作者</b>：在下方选择你的卡带规格（Flash + SRAM），确认进度条不超限后，点击「<b>复制选单码</b>」或「<b>生成交接文件</b>」发给作者即可制作合卡。</li>' +
          '</ol>' +
          '<h4>上传自有 ROM</h4>' +
          '<ul>' +
            '<li>点击工具栏「<b>上传自有 ROM</b>」可加入你自己的 <code>.ws</code> / <code>.wsc</code> 文件（单个 ≤ 32MB）。</li>' +
            '<li>仅接受 <b>SRAM 存档</b> 或 <b>无存档</b> 的 ROM；EEPROM 存档游戏无法直接运行在合卡中，需要对应 IPS 补丁。</li>' +
            '<li>包含自有 ROM 的选单请使用「<b>生成交接文件</b>」（ROM 会内嵌到 <code>.wscsel</code>），并发送至 <b>hualazimo7@gmail.com</b>。</li>' +
          '</ul>' +
          '<div class="manual-callout info">提示：当前选单和语言偏好会自动保存在你的浏览器本地，刷新或下次打开不会丢失。</div>',
        specs:
          '<h4>6 种卡带规格（Flash + SRAM）</h4>' +
          '<p>单张合卡菜单最多可容纳 <b>250 款游戏</b>，请按手中实际卡带的 Flash 与 SRAM 容量选择：</p>' +
          '<table class="manual-spec-table">' +
            '<thead><tr><th>规格</th><th>ROM 可用空间</th><th>SRAM</th><th>Flash 存档池</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>8MB + 256KB</b></td><td>约 7.5MB（含 512KB 菜单）</td><td>256KB</td><td>不支持（仅直连 SRAM）</td></tr>' +
              '<tr><td><b>32MB + 512KB</b></td><td>约 30.5MB（留存档池）</td><td>512KB</td><td>支持 R12 存档池</td></tr>' +
              '<tr><td><b>64MB + 256KB</b></td><td>约 62.5MB</td><td>256KB</td><td>支持 R12 存档池</td></tr>' +
              '<tr><td><b>64MB + 512KB</b></td><td>约 62.5MB</td><td>512KB</td><td>支持 R12 存档池</td></tr>' +
              '<tr><td><b>128MB + 256KB</b></td><td>约 122.5MB（预留 5MB 存档池）</td><td>256KB</td><td>支持 R12 存档池</td></tr>' +
              '<tr><td><b>128MB + 512KB</b></td><td>约 122.5MB（预留 5MB 存档池）</td><td>512KB</td><td>支持 R12 存档池</td></tr>' +
            '</tbody>' +
          '</table>' +
          '<h4>关于 16MB 单游戏限制</h4>' +
          '<p>容量 ≥ 16MB 的超大 ROM 受地址映射限制，请使用 <b>128MB</b> 卡带规格；否则容量预估会提示错误。</p>' +
          '<div class="manual-callout info">建议默认开启「<b>Flash 存档池</b>」（R12）：开启后存档按<b>单款峰值 SRAM</b>检查，不再受限于总 SRAM 必须装下所有游戏存档之和。</div>',
        igr:
          '<h4>实机五键软复位（IGR）组合键</h4>' +
          '<div class="igr-combo-box">' +
            '<div class="igr-combo-label">游戏中同时按住以下 5 个按键，即可返回合卡主菜单并自动保存进度：</div>' +
            '<div class="igr-combo-keys">' +
              '<kbd class="keycap">Y1</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">Y2</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">Y3</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">Y4</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">START</kbd>' +
            '</div>' +
          '</div>' +
          '<ul>' +
            '<li><b>Y1～Y4</b> 为掌机左侧四颗 Y 方向键（部分玩家称为上副十字键 / Y 键组）。</li>' +
            '<li>在支持 IGR 的游戏中按下上述五键后，会软复位回到合卡主菜单，并自动将当前游戏 SRAM 存档写入 <b>Flash 存档池</b>（期间请勿立即断电，待进度条完成）。</li>' +
          '</ul>' +
          '<h4>无 IGR 游戏如何安全备份存档？（重要）</h4>' +
          '<p>库内共有 <b>16 款</b> 游戏（含部分版本，如《口袋战士》汉化版）暂不支持五键软复位。在列表中已标出琥珀色 <b>无IGR</b> / <b>部分无IGR</b> 标签，点击工具栏「<b>无IGR (16) ⓘ</b>」可一键筛出。</p>' +
          '<div class="manual-callout warn"><b>存档备份操作步骤：</b>先在游戏内正常存档 → <b>直接关机</b> → <b>重新开机进入合卡主菜单</b>。<br>主菜单启动时会自动检测并把 SRAM 中的最新存档备份到 Flash 存档池，<b>不会丢失进度</b>。此规则同样适用于任何忘记按 IGR 而直接关机的情况！</div>' +
          '<h4>什么是 Flash 存档池（R12）？</h4>' +
          '<p>传统直连 SRAM 只有 256KB / 512KB，最多只能给十来款游戏独立存档。开启 R12 Flash 存档池后，切换游戏时会自动在 SRAM 与 Flash 之间存/读对应游戏的存档，最多支持 <b>250 款</b> 游戏各自独立存档。</p>',
        export:
          '<h4>自定义实机菜单显示名</h4>' +
          '<ul>' +
            '<li>在下方<b>选单列表</b>里<b>双击游戏名称</b>即可改名，<b>中文、英文均可</b>。</li>' +
            '<li>实机限制：最多 <b>31 字节（UTF-8）</b>（约 10 个汉字），且单行宽度不超过屏幕约 <b>200px</b>；超长会自动截断。</li>' +
            '<li>改好后可点击「<b>实机预览</b>」查看掌机屏幕上的实际像素显示效果。</li>' +
          '</ul>' +
          '<h4>两种导出方式对比</h4>' +
          '<table class="manual-spec-table">' +
            '<thead><tr><th>方式</th><th>格式</th><th>保留改名？</th><th>支持自有 ROM？</th><th>适用场景</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>复制选单码</b></td><td><code>WSC1-…</code> 纯文本</td><td>否</td><td>否</td><td>聊天工具快速发送</td></tr>' +
              '<tr><td><b>生成交接文件</b></td><td><code>.wscsel</code> JSON 文件</td><td>是</td><td>是（内嵌 ROM）</td><td>保留自定义名称或含自有 ROM</td></tr>' +
            '</tbody>' +
          '</table>' +
          '<h4>重新导入选单继续编辑</h4>' +
          '<p>点击「<b>导入选单…</b>」，粘贴之前的 <code>WSC1-…</code> 选单码或选择 <code>.wscsel</code> 文件，可选择「覆盖当前选单」或「追加到末尾」。</p>',
        faq:
          '<div class="manual-faq">' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q1：网页版需要安装软件或准备 ROM 吗？</div><div class="manual-faq-a">不需要。内置 214 款游戏 / 512 个版本的封面、容量、存档和 IPS 信息均随网页加载，直接在线选单即可。</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q2：按了 Y1+Y2+Y3+Y4+START 没反应怎么办？</div><div class="manual-faq-a">先确认该游戏是否标有「<b>无IGR</b>」标签（或当前所选版本不支持，如《口袋战士》汉化版）；也请确认四颗 Y 键与 START 是<b>同时按住</b>。无 IGR 游戏请使用「游戏内存档 → 关机 → 开机回菜单自动写 Flash」的方法。</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q3：为什么切换中文 / 英文界面后，有些选单名字没跟着变？</div><div class="manual-faq-a">未手工改名的库内游戏会随界面语言自动切换；一旦双击自定义改名，或属于上传的自有 ROM，名字就会固定为你填写的内容。</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q4：同一款游戏想同时保留日版和汉化版可以吗？</div><div class="manual-faq-a">可以。在右侧详情卡切换不同版本后分别加入选单即可，系统会自动加上 <code>#2</code> 后缀避免重名。</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q5：选单码为什么不能发自有 ROM？</div><div class="manual-faq-a"><code>WSC1</code> 选单码只包含库内版本编号（纯文本方便聊天粘贴），无法携带 ROM 文件本体。含自有 ROM 时请点「生成交接文件」并发送至 <b>hualazimo7@gmail.com</b>。</div></div>' +
          '</div>'
      }
    },
    en: {
      tabs: {
        start: "Quick Start",
        specs: "Cart & Capacity",
        igr: "IGR & Save Pool",
        export: "Rename & Export",
        faq: "FAQ"
      },
      panes: {
        start:
          '<h4>Build your multicart selection in 3 steps</h4>' +
          '<ol>' +
            '<li><b>Browse & filter</b>: Search by title, alias, or pinyin initials; filter by WS (B&amp;W), WSC (color), Chinese/English patches, Homebrew, No-IGR, or Programs; click column headers to sort.</li>' +
            '<li><b>Pick a ROM version & add</b>: Click a game to inspect its variants on the right (JP, CN/EN patches, revisions), verify size/save/IPS info, and click <b>Add to selection</b> (or check multiple rows to add in bulk).</li>' +
            '<li><b>Check capacity & send</b>: Select your cartridge spec (Flash + SRAM) below, make sure the bars are within limits, then click <b>Copy selection code</b> or <b>Generate handoff file</b> and send it to the author.</li>' +
          '</ol>' +
          '<h4>Uploading your own ROMs</h4>' +
          '<ul>' +
            '<li>Click <b>Upload my ROM</b> in the toolbar to add your own <code>.ws</code> / <code>.wsc</code> files (max 32MB each).</li>' +
            '<li>Only <b>SRAM-save</b> or <b>no-save</b> ROMs are supported; EEPROM games require an IPS patch first.</li>' +
            '<li>Selections containing your own ROMs must be exported as a <b>.wscsel</b> handoff file (embeds ROM data) and emailed to <b>hualazimo7@gmail.com</b>.</li>' +
          '</ul>' +
          '<div class="manual-callout info">Tip: Your selection and language preference are auto-saved in your browser locally so refreshing the page will not lose your work.</div>',
        specs:
          '<h4>6 Cartridge Specs (Flash + SRAM)</h4>' +
          '<p>A single multicart menu holds up to <b>250 games</b>. Choose the spec matching your physical cartridge:</p>' +
          '<table class="manual-spec-table">' +
            '<thead><tr><th>Spec</th><th>Usable ROM</th><th>SRAM</th><th>Flash Save Pool</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>8MB + 256KB</b></td><td>~7.5MB (incl. 512KB menu)</td><td>256KB</td><td>No (direct SRAM only)</td></tr>' +
              '<tr><td><b>32MB + 512KB</b></td><td>~30.5MB (pool reserved)</td><td>512KB</td><td>Yes (R12 Save Pool)</td></tr>' +
              '<tr><td><b>64MB + 256KB</b></td><td>~62.5MB</td><td>256KB</td><td>Yes (R12 Save Pool)</td></tr>' +
              '<tr><td><b>64MB + 512KB</b></td><td>~62.5MB</td><td>512KB</td><td>Yes (R12 Save Pool)</td></tr>' +
              '<tr><td><b>128MB + 256KB</b></td><td>~122.5MB (5MB pool reserved)</td><td>256KB</td><td>Yes (R12 Save Pool)</td></tr>' +
              '<tr><td><b>128MB + 512KB</b></td><td>~122.5MB (5MB pool reserved)</td><td>512KB</td><td>Yes (R12 Save Pool)</td></tr>' +
            '</tbody>' +
          '</table>' +
          '<h4>16MB single-ROM limit</h4>' +
          '<p>ROMs of 16MB or larger require the <b>128MB</b> cartridge spec due to bank-mapping limits.</p>' +
          '<div class="manual-callout info">Keep <b>Flash Save Pool</b> (R12) enabled by default: save capacity is checked by <b>peak single-game SRAM</b> rather than the sum of all games.</div>',
        igr:
          '<h4>In-Game Reset (IGR) 5-Key Combo</h4>' +
          '<div class="igr-combo-box">' +
            '<div class="igr-combo-label">Hold all 5 buttons simultaneously in-game to return to the menu and auto-save:</div>' +
            '<div class="igr-combo-keys">' +
              '<kbd class="keycap">Y1</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">Y2</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">Y3</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">Y4</kbd><span class="plus">+</span>' +
              '<kbd class="keycap">START</kbd>' +
            '</div>' +
          '</div>' +
          '<ul>' +
            '<li><b>Y1–Y4</b> are the four Y directional buttons on the left side of the WonderSwan.</li>' +
            '<li>On IGR-supported games, pressing this combo soft-resets back to the multicart menu and automatically backs up your SRAM save to the <b>Flash Save Pool</b>. Wait until the progress bar finishes before powering off.</li>' +
          '</ul>' +
          '<h4>How to back up saves on No-IGR games (Important)</h4>' +
          '<p><b>16 titles</b> (including partial cases like the Chinese patch of <i>Pocket Fighter</i>) do not support the 5-key soft reset. They are marked with amber <b>No IGR</b> / <b>Partial IGR</b> badges — click <b>No-IGR (16) ⓘ</b> in the toolbar to filter them.</p>' +
          '<div class="manual-callout warn"><b>Save backup steps:</b> Save normally inside the game → <b>power OFF</b> → <b>power ON back to the menu</b>.<br>On boot, the menu automatically detects and backs up SRAM into the Flash Save Pool without losing data. This also works for any game if you powered off without using IGR!</div>' +
          '<h4>What is the R12 Flash Save Pool?</h4>' +
          '<p>Direct SRAM only holds 256KB / 512KB total. With R12 Flash Save Pool enabled, the menu swaps each game’s save between SRAM and Flash automatically, letting up to <b>250 games</b> keep independent saves.</p>',
        export:
          '<h4>Rename entries for the handheld menu</h4>' +
          '<ul>' +
            '<li><b>Double-click</b> any title in the selection table to customize its display name (Chinese or English).</li>' +
            '<li>Hardware limits: max <b>31 UTF-8 bytes</b> and ~<b>200px</b> width; longer names are truncated automatically.</li>' +
            '<li>Click <b>Console preview</b> to see the exact pixel layout on the WonderSwan screen.</li>' +
          '</ul>' +
          '<h4>Export options compared</h4>' +
          '<table class="manual-spec-table">' +
            '<thead><tr><th>Method</th><th>Format</th><th>Keeps renames?</th><th>Supports own ROMs?</th><th>Best for</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>Copy selection code</b></td><td><code>WSC1-…</code> text</td><td>No</td><td>No</td><td>Quick chat paste</td></tr>' +
              '<tr><td><b>Generate handoff file</b></td><td><code>.wscsel</code> JSON</td><td>Yes</td><td>Yes (embedded)</td><td>Custom titles or own ROMs</td></tr>' +
            '</tbody>' +
          '</table>' +
          '<h4>Re-importing a selection</h4>' +
          '<p>Click <b>Import selection…</b> and paste a <code>WSC1-…</code> code or choose a <code>.wscsel</code> file to replace or append to your current list.</p>',
        faq:
          '<div class="manual-faq">' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q1: Do I need to install anything or provide ROMs?</div><div class="manual-faq-a">No. Metadata, covers, save info, and IPS statuses for all 214 games / 512 variants are built into this page.</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q2: Why didn’t Y1+Y2+Y3+Y4+START reset my game?</div><div class="manual-faq-a">Check whether the game/version has a <b>No IGR</b> badge (e.g. Pocket Fighter CN patch), and make sure all four Y buttons and START are pressed <b>simultaneously</b>. For No-IGR games, simply save → power OFF → power ON.</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q3: Why didn’t some selection names change when I switched language?</div><div class="manual-faq-a">Library titles follow the UI language until you double-click rename them; custom names and uploaded ROMs keep the exact name you entered.</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q4: Can I add two versions of the same game?</div><div class="manual-faq-a">Yes. Switch the version on the right and add each one; duplicates automatically receive a <code>#2</code> suffix.</div></div>' +
            '<div class="manual-faq-item"><div class="manual-faq-q">Q5: Why can’t a selection code include my own ROMs?</div><div class="manual-faq-a"><code>WSC1</code> codes are compact plain-text IDs for built-in library variants only. Use <b>Generate handoff file</b> and email the <code>.wscsel</code> file to <b>hualazimo7@gmail.com</b>.</div></div>' +
          '</div>'
      }
    }
  };

  function renderManual() {
    var tabsEl = $("manualTabs");
    var bodyEl = $("manualBody");
    if (!tabsEl || !bodyEl) return;
    var pack = isEn() ? manualData.en : manualData.zh;
    tabsEl.innerHTML = MANUAL_TAB_KEYS.map(function (k) {
      var active = k === manualActiveTab ? " active" : "";
      var sel = k === manualActiveTab ? "true" : "false";
      return '<button type="button" role="tab" class="manual-tab' + active + '" data-mtab="' + k + '" aria-selected="' + sel + '">' + esc(pack.tabs[k]) + "</button>";
    }).join("");
    bodyEl.innerHTML = pack.panes[manualActiveTab] || pack.panes.start;
    bodyEl.scrollTop = 0;
  }

  function openManual(tab) {
    var bd = $("manualBackdrop");
    if (!bd) return;
    if (tab && MANUAL_TAB_KEYS.indexOf(tab) >= 0) manualActiveTab = tab;
    renderManual();
    bd.hidden = false;
    var closeBtn = $("manualClose");
    if (closeBtn) closeBtn.focus();
  }

  function closeManual() {
    var bd = $("manualBackdrop");
    if (bd) bd.hidden = true;
  }

  function bindManual() {
    var open1 = $("manualBtn");
    var open2 = $("guideOpenManualBtn");
    var bd = $("manualBackdrop");
    var closeBtn = $("manualClose");
    var doneBtn = $("manualDone");
    var tabsEl = $("manualTabs");
    if (open1) open1.addEventListener("click", function () { openManual(); });
    if (open2) open2.addEventListener("click", function () { openManual(); });
    if (closeBtn) closeBtn.addEventListener("click", closeManual);
    if (doneBtn) doneBtn.addEventListener("click", closeManual);
    if (bd) bd.addEventListener("click", function (e) { if (e.target === bd) closeManual(); });
    if (tabsEl) {
      tabsEl.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-mtab]") : null;
        if (!btn) return;
        manualActiveTab = btn.getAttribute("data-mtab");
        renderManual();
      });
    }
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && bd && !bd.hidden) closeManual();
    });
  }

  function bindBootFriendWeb() {
    var BF = window.WSCBootFriend;
    var openBtn = $("bfOpenBtn");
    var bd = $("bfBackdrop");
    var closeBtn = $("bfCloseBtn");
    var doneBtn = $("bfDoneBtn");
    if (!BF || !bd) return;

    var state = { currentEeprom: null, baseEeprom: null, currentSplash: null, currentBfb: null, bfbName: "program.bfb", lastImage: null, animId: 0 };

    function renderLcd(progress) {
      var c = $("bfwCanvas");
      var am = ($("bfwAnimMode") && $("bfwAnimMode").value) || (state.currentSplash && state.currentSplash.hasCustomCode ? "slide_y" : "none");
      if (c && state.currentSplash) BF.renderSplashToCanvas(state.currentSplash, c, { progress: typeof progress === "number" ? progress : 1, animMode: am });
    }
    function updateInfo(info, extra) {
      var meta = $("bfwMeta"), warn = $("bfwWarn"), fill = $("bfwSpaceFill"), stxt = $("bfwSpaceText"), pals = $("bfwPals");
      if (!info || !info.ok) { if (meta) meta.textContent = (info && info.error) || "Parse failed"; return; }
      var used = info.usedBytes || 0, maxCap = 1920;
      if (stxt) stxt.textContent = used + " / " + maxCap + " B";
      if (fill) {
        fill.style.width = Math.min(100, Math.round((used / maxCap) * 100)) + "%";
        fill.classList.toggle("warn", used > 957 && used <= maxCap);
        fill.classList.toggle("over", used > maxCap);
      }
      if (meta) {
        var snd = info.sound || { enabled: false, samples: [], channels: [] };
        var chCnt = (snd.channels || []).filter(function (x) { return x && x.length > 0; }).length;
        meta.textContent = "CRC32: " + info.crc32 + " | " + info.bpp + "bpp | " + info.palCount + " pal | " + info.tilesCount + " tiles | " + info.tmW + "×" + info.tmH + "\nV30MZ: " + (info.hasCustomCode ? "ON" : "STATIC") + " | Audio: " + (snd.enabled ? (chCnt + "ch / " + snd.samples.length + " wave") : "NONE");
      }
      if (pals) {
        pals.innerHTML = (info.palettesHex || []).map(function (row) {
          return '<span class="bfw-pal-row">' + row.map(function (col) { return '<span class="bfw-swatch" style="background:' + col + '" title="' + col + '"></span>'; }).join("") + '</span>';
        }).join("");
      }
      var ws = [];
      if (info.warnings && info.warnings.indexOf("out_of_bounds") >= 0) ws.push(lang === "en" ? "Splash exceeds 2KB EEPROM bounds!" : "启动画面超出 2KB EEPROM 边界！");
      else if (info.warnings && info.warnings.indexOf("over_standard_03bd") >= 0) ws.push(lang === "en" ? "Larger than standard 0x03BD area (valid on official dumps, back up first)." : "大于原厂默认 0x03BD 区（部分官方限定版也使用大区，写入前请务必备份）。");
      if (info.warnings && info.warnings.indexOf("splash_disabled") >= 0) ws.push(lang === "en" ? "consoleFlags bit7 is clear (disabled)." : "consoleFlags bit7 未置位：开机画面已关闭。");
      if (extra) ws.push(extra);
      if (warn) { warn.hidden = ws.length === 0; warn.textContent = ws.join(" "); }
    }
    function loadEeprom(bytes, isBase) {
      var info = BF.parseEepromSplash(bytes);
      state.currentEeprom = bytes;
      if (isBase) state.baseEeprom = bytes;
      state.currentSplash = info;
      updateInfo(info);
      renderLcd(1);
      if (info.ok) {
        if ($("bfwStartFrame")) $("bfwStartFrame").value = info.startFrame;
        if ($("bfwEndFrame")) $("bfwEndFrame").value = info.endFrame;
      }
    }
    function rebuildImg() {
      if (!state.lastImage) return;
      var parts = ($("bfwSize").value || "112x40").split("x");
      var tw = Number(parts[0]) || 112, th = Number(parts[1]) || 40;
      var bpp = Number($("bfwBpp").value) === 1 ? 1 : 2;
      var sf = Number($("bfwStartFrame").value) || 24, ef = Number($("bfwEndFrame").value) || 160;
      var off = document.createElement("canvas");
      off.width = tw; off.height = th;
      var ctx = off.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, tw, th);
      var img = state.lastImage, sc = Math.min(tw / img.width, th / img.height);
      var dw = Math.max(1, Math.round(img.width * sc)), dh = Math.max(1, Math.round(img.height * sc));
      ctx.drawImage(img, Math.floor((tw - dw) / 2), Math.floor((th - dh) / 2), dw, dh);
      var res = BF.buildEepromFromRgba(ctx.getImageData(0, 0, tw, th).data, tw, th, {
        bpp: bpp, startFrame: sf, endFrame: ef,
        animMode: ($("bfwAnimMode") && $("bfwAnimMode").value) || "slide_y",
        soundPreset: ($("bfwSoundPreset") && $("bfwSoundPreset").value) || "chime",
        baseEeprom: $("bfwKeepBase").checked ? state.baseEeprom : null
      });
      state.currentEeprom = res.eeprom;
      state.currentSplash = BF.parseEepromSplash(res.eeprom);
      updateInfo(state.currentSplash, res.overflow ? (lang === "en" ? "Exceeds 2KB EEPROM! Try 1bpp or smaller size." : "超出 2KB EEPROM 上限！请改用 1bpp 或缩小尺寸。") : "");
      renderLcd(1);
    }
    function showBfb(bytes, name) {
      state.currentBfb = bytes;
      if (name) state.bfbName = name;
      var info = BF.parseBfb(bytes);
      var meta = $("bfwBfbMeta"), warn = $("bfwBfbWarn"), dl = $("bfwDownloadBfb");
      if (dl) dl.disabled = !info.isBfb;
      if (meta) meta.textContent = info.ok ? ("File: " + state.bfbName + "\nValid .bfb: " + (info.isBfb ? "YES" : "NO") + " | Magic: " + info.magicHex + "\nLoad: " + info.loadAddrHex + " → " + info.endAddrHex + " | Payload: " + info.payloadBytes + " B | CRC32: " + info.crc32) : info.error;
      var ws = [];
      if (info.warnings && info.warnings.indexOf("missing_magic") >= 0) ws.push(lang === "en" ? "Missing 'bF' magic." : "缺少 'bF' 文件头。");
      if (info.warnings && info.warnings.indexOf("outside_ram_range") >= 0) ws.push(lang === "en" ? "Outside 0x6800..0xFDFF RAM range." : "超出 0x6800..0xFDFF 安全区间。");
      if (warn) { warn.hidden = ws.length === 0; warn.textContent = ws.join(" "); }
    }

    function openBf() {
      bd.hidden = false;
      if (!state.currentEeprom) {
        var d = BF.createDemoSplash("wsc");
        if (d) loadEeprom(d.eeprom, false);
      }
      var sup = $("bfwSerialSupport");
      if (sup) sup.textContent = BF.hasWebSerial()
        ? (lang === "en" ? "WebSerial is available in this browser." : "当前浏览器已支持 WebSerial，可直连 USB-to-EXT 串口线。")
        : (lang === "en" ? "WebSerial not available (use desktop Chrome/Edge)." : "当前浏览器不支持 WebSerial，请使用桌面版 Chrome / Edge。");
    }
    function closeBf() { bd.hidden = true; if (state.animId) cancelAnimationFrame(state.animId); }

    if (openBtn) openBtn.addEventListener("click", openBf);
    if (closeBtn) closeBtn.addEventListener("click", closeBf);
    if (doneBtn) doneBtn.addEventListener("click", closeBf);
    bd.addEventListener("click", function (e) { if (e.target === bd) closeBf(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !bd.hidden) closeBf(); });

    var tabs = $("bfWebTabs");
    if (tabs) tabs.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-bfw-tab]") : null;
      if (!btn) return;
      var t = btn.getAttribute("data-bfw-tab");
      tabs.querySelectorAll(".manual-tab").forEach(function (b) { b.classList.toggle("active", b === btn); });
      ["splash", "bfb", "guide"].forEach(function (k) {
        var p = $("bfwPanel-" + k); if (p) p.hidden = k !== t;
      });
    });

    if ($("bfwDemoWsc")) $("bfwDemoWsc").addEventListener("click", function () { state.lastImage = null; var d = BF.createDemoSplash("wsc"); if (d) loadEeprom(d.eeprom, false); });
    if ($("bfwDemoHua")) $("bfwDemoHua").addEventListener("click", function () { state.lastImage = null; var d = BF.createDemoSplash("hualazimo7"); if (d) loadEeprom(d.eeprom, false); });
    if ($("bfwPlayBtn")) $("bfwPlayBtn").addEventListener("click", function () {
      if (state.animId) cancelAnimationFrame(state.animId);
      if (state.currentSplash && BF.playSplashSound) BF.playSplashSound(state.currentSplash);
      var t0 = performance.now();
      function step(now) {
        var p = Math.min(1, (now - t0) / 1800);
        renderLcd(p);
        if (p < 1) state.animId = requestAnimationFrame(step);
      }
      state.animId = requestAnimationFrame(step);
    });
    if ($("bfwEepromInput")) $("bfwEepromInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      f.arrayBuffer().then(function (ab) { state.lastImage = null; loadEeprom(new Uint8Array(ab), true); });
      e.target.value = "";
    });
    if ($("bfwImgInput")) $("bfwImgInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () { state.lastImage = img; rebuildImg(); };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
      e.target.value = "";
    });
    ["bfwBpp", "bfwSize", "bfwStartFrame", "bfwEndFrame", "bfwAnimMode", "bfwSoundPreset", "bfwKeepBase"].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.addEventListener("change", function () {
        if (state.lastImage) rebuildImg();
        else if (state.currentEeprom) {
          var copy = new Uint8Array(state.currentEeprom);
          copy[0x80 + 7] = Math.max(0, Math.min(255, Number($("bfwStartFrame").value) || 0));
          copy[0x80 + 8] = Math.max(0, Math.min(255, Number($("bfwEndFrame").value) || 0));
          loadEeprom(copy, false);
        }
      });
    });
    if ($("bfwDownloadEeprom")) $("bfwDownloadEeprom").addEventListener("click", function () {
      if (state.currentEeprom) BF.downloadBytes(state.currentEeprom, "custom_splash.eeprom");
    });
    if ($("bfwBfbInput")) $("bfwBfbInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      f.arrayBuffer().then(function (ab) { showBfb(new Uint8Array(ab), f.name); });
      e.target.value = "";
    });
    if ($("bfwRawInput")) $("bfwRawInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      f.arrayBuffer().then(function (ab) {
        var addr = parseInt(($("bfwLoadAddr").value || "0x6800").trim(), 16) || 0x6800;
        showBfb(BF.wrapRawToBfb(new Uint8Array(ab), addr), f.name.replace(/\.[^.]+$/, "") + ".bfb");
      });
      e.target.value = "";
    });
    if ($("bfwDownloadBfb")) $("bfwDownloadBfb").addEventListener("click", function () {
      if (state.currentBfb) BF.downloadBytes(state.currentBfb, state.bfbName || "program.bfb");
    });
    if ($("bfwSendSerial")) $("bfwSendSerial").addEventListener("click", function () {
      var log = $("bfwSerialLog");
      if (!state.currentBfb) { if (log) log.textContent = lang === "en" ? "Select a valid .bfb first." : "请先选择有效的 .bfb 文件。"; return; }
      var baud = Number(($("bfwBaud") && $("bfwBaud").value) || 38400);
      if (log) log.textContent = "Opening WebSerial @ " + baud + "...\n";
      BF.sendBfbWebSerial(state.currentBfb, baud, function (m) {
        if (log) log.textContent += m + "\n";
      }).then(function (r) {
        if (log) log.textContent += r.ok ? ("OK! Sent " + r.bytesSent + " bytes (CRC32: " + r.crc32 + ")") : ("Error: " + r.error);
      });
    });
  }

  function init() {
    applyLanguage();
    bindLanguageSwitch();
    bindContactBtn();
    bindManual();
    bindBootFriendWeb();
    Promise.all([
      fetch("data/game_db.json", { cache: "no-cache" }),
      fetch("data/pinyin.json", { cache: "no-cache" }),
      fetch("data/char_widths.json", { cache: "no-cache" }).catch(function () { return null; }),
      fetch("data/menu_glyphs.json", { cache: "no-cache" }).catch(function () { return null; })
    ]).then(function (res) {
      if (!res[0].ok || !res[1].ok) throw new Error("HTTP " + res[0].status + " / " + res[1].status);
      return Promise.all([
        res[0].json(), res[1].json(),
        res[2] && res[2].ok ? res[2].json() : Promise.resolve(null),
        res[3] && res[3].ok ? res[3].json() : Promise.resolve(null)
      ]);
    }).then(function (data) {
      var db = data[0], py = data[1];
      if (data[2]) L.setWidthTable(data[2]);
      if (data[3]) {
        if (data[3].widths && L.setGlyphWidths) L.setGlyphWidths(data[3].widths);
        if (window.WSCPreview) window.WSCPreview.setGlyphData(data[3]);
      }
      state.db = db;
      state.pinyin = py || { initial: {}, pinyin: {} };
      state.masters = db.masters || [];
      state.totalVariants = 0;
      state.byId = Object.create(null);
      state.bySha1 = Object.create(null);
      state.byVcode = Object.create(null);
      state.masters.forEach(function (m) {
        state.byId[m.id] = m;
        (m.variants || []).forEach(function (v) {
          if (v.sha1) state.bySha1[v.sha1] = { m: m, v: v };
          if (v.vcode) state.byVcode[String(v.vcode).toUpperCase()] = { m: m, v: v };
        });
        state.totalVariants += (m.variants || []).length;
      });
      buildStaticUI();
      return restoreSelection().then(function () {
        applyLanguage();
        if (isEn() && state.sortCol === "cn") state.sortCol = "en";
        renderList();
        renderDetail();
        renderCart();
        $("loading").hidden = true;
        $("app").hidden = false;
      });
    }).catch(function (err) {
      $("loadingText").innerHTML =
        '<div class="load-error">' + esc(T("loadFailTitle")) + "</div>" +
        "<div>" + esc(err && err.message ? err.message : String(err)) + "</div>" +
        '<div style="margin-top:8px">' + esc(T("loadFailRetry")) + "</div>";
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // expose for automated tests (harmless in production)
  window.__WSC_APP__ = { state: state, setLanguage: setLanguage, applyLanguage: applyLanguage };
})();
