import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Locale = 'zh' | 'en';

const LOCALE_STORAGE_KEY = 'token-meter-locale';

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // Ignore storage read errors
  }
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
    return 'zh';
  }
  return 'en';
}

export interface Messages {
  docTitle: string;
  header: {
    subtitle: string;
    desktopBadge: string;
    navAriaLabel: string;
    navOverview: string;
    navBreakdown: string;
    navDevices: string;
    navEvents: string;
    connectDevice: string;
    syncLocal: string;
    syncLocalTitle: string;
    openDataFolder: string;
    refreshData: string;
  };
  theme: {
    toLight: string;
    toDark: string;
    lightShort: string;
    darkShort: string;
  };
  language: {
    switchToEn: string;
    switchToZh: string;
    buttonText: string;
  };
  modal: {
    close: string;
  };
  filters: {
    sectionAriaLabel: string;
    rangeAriaLabel: string;
    today: string;
    days7: string;
    days30: string;
    all: string;
    custom: string;
    deviceAriaLabel: string;
    allDevices: string;
    toolAriaLabel: string;
    allTools: string;
    modelChipPrefix: string;
    clearModelAriaLabel: string;
    clearFilters: string;
  };
  app: {
    loadFailed: string;
    syncFailed: string;
    syncNotice: (inserted: number, updated: number) => string;
    welcomeTitle: string;
    welcomeDesc: string;
    connectFirstDevice: string;
  };
  stats: {
    sectionAriaLabel: string;
    totalTokens: string;
    eventsAndDevicesSub: (events: string, active: number, total: number) => string;
    estimatedCost: string;
    avgPricePerMillion: (price: string) => string;
    costNoteSub: string;
    inputTokens: string;
    outputTokens: string;
    cacheRead: string;
    cacheWrite: string;
    shareOfTotal: (pct: string) => string;
    cacheHitRate: (pct: string) => string;
    modelsAndToolsSub: (models: number, tools: number) => string;
  };
  chart: {
    title: string;
    hourlySub: string;
    dailySub: string;
    modeSwitchAriaLabel: string;
    byTokenType: string;
    byDevice: string;
    empty: string;
    svgAriaLabel: string;
    requestsCount: (count: string) => string;
  };
  heatmap: {
    title: string;
    streak: (days: number) => string;
    summary: (spanLabel: string, activeDays: number, total: string, longest: number, maxDay: string) => string;
    loading: string;
    rangeAriaLabel: string;
    span3m: string;
    span6m: string;
    span1y: string;
    span3mFull: string;
    span6mFull: string;
    span1yFull: string;
    empty: string;
    svgAriaLabel: string;
    weekdaysFull: readonly [string, string, string, string, string, string, string];
    weekdaysShort: readonly [string, string, string, string, string, string, string];
    monthLabel: (year: number, monthIndexZero: number) => string;
    tooltip: (date: string, weekday: string, exactTokens: string, eventCount: number) => string;
    totalPrefix: string;
    requests: (count: string) => string;
    hoverHint: string;
    less: string;
    more: string;
  };
  devicePanel: {
    title: string;
    subtitle: string;
    manageBtn: string;
    empty: string;
    shareBarAriaLabel: string;
    requests: (count: string) => string;
  };
  breakdown: {
    modelsTitle: string;
    modelsSubtitle: string;
    toolsTitle: string;
    toolsSubtitle: string;
    empty: string;
    colModel: string;
    colTool: string;
    colInput: string;
    colOutput: string;
    colCacheRead: string;
    colCacheWrite: string;
    colTotal: string;
    colCost: string;
    colCacheHit: string;
    colShare: string;
    colRequests: string;
    collapseEffortAria: (name: string) => string;
    expandEffortAria: (name: string) => string;
    expandEffortTitle: string;
    effortCount: (count: number) => string;
    effortRowPrefix: (label: string) => string;
  };
  events: {
    title: string;
    subtitle: (total: string) => string;
    prevPageAria: string;
    nextPageAria: string;
    pageStatus: (page: number, totalPages: number) => string;
    empty: string;
    colTime: string;
    colDevice: string;
    colTool: string;
    colModel: string;
    colInput: string;
    colOutput: string;
    colCacheRead: string;
    colCacheWrite: string;
    colTotal: string;
    colCost: string;
    colProject: string;
  };
  deviceManager: {
    title: string;
    subtitle: string;
    addBtn: string;
    empty: string;
    lastSyncPrefix: string;
    keyPrefix: string;
    hostnamePrefix: string;
    rangeAccumulated: string;
    quickConnect: string;
    manualEntry: string;
    rename: string;
    rotateKey: string;
    deleteBtn: string;
    copy: string;
    copied: string;
    copyKey: string;
    copyCommandOneClick: string;
    endpointLabel: string;
    endpointAriaLabel: string;
    recommendedPrefix: string;
    snippetHelp: string;
    addModalTitle: string;
    createdModalTitle: string;
    deviceNameLabel: string;
    deviceNamePlaceholder: string;
    osLabel: string;
    cancel: string;
    creating: string;
    createAndGenKey: string;
    createFailed: string;
    keyShownOnce: string;
    done: string;
    renameModalTitle: string;
    newNameLabel: string;
    save: string;
    renameFailed: string;
    rotateModalTitleConfirm: string;
    rotateModalTitleDone: string;
    rotateWarnPrefix: string;
    rotateWarnSuffix: string;
    rotateWarnMid: string;
    processing: string;
    confirmRotate: string;
    rotateFailed: string;
    deleteModalTitle: string;
    deleteWarn: (name: string) => string;
    keepDevice: string;
    deleting: string;
    confirmDelete: string;
    deleteFailed: string;
    manualModalTitle: (name: string) => string;
    toolLabel: string;
    toolCustom: string;
    modelNameLabel: string;
    projectOptionalLabel: string;
    projectPlaceholder: string;
    submitting: string;
    saveRecord: string;
    manualFailed: string;
  };
  quickConnect: {
    titleTarget: (name: string) => string;
    titleNew: string;
    description: string;
    hostAddressLabel: string;
    pickLocalInterface: string;
    enterCustomUrl: string;
    selectInterfaceAria: string;
    recommendedPrefix: string;
    copyCommand: string;
    copiedCommand: string;
    generatingCommand: string;
    generateFailed: string;
    connectedMsg: (name: string) => string;
    waitingMsg: (code: string) => string;
    refresh: string;
    prerequisite: (port: string) => string;
    kindLan: string;
    kindVpn: string;
    kindVirtual: string;
  };
  datePicker: {
    title: string;
    preset1h: string;
    preset6h: string;
    presetYesterday: string;
    presetWeek: string;
    presetMonth: string;
    prevMonthAria: string;
    nextMonthAria: string;
    monthYear: (year: number, monthIndexZero: number) => string;
    weekdays: readonly [string, string, string, string, string, string, string];
    hintSelectEnd: string;
    hintSelectStart: string;
    startLabel: string;
    startTimeAria: string;
    endLabel: string;
    endTimeAria: string;
    invalidRangeError: string;
    startAfterEndError: string;
    cancel: string;
    apply: string;
  };
}

const ZH_MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'] as const;
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const MESSAGES: Record<Locale, Messages> = {
  zh: {
    docTitle: 'TokenMeter — 多设备 AI Token 用量统计',
    header: {
      subtitle: '多设备 AI Token 用量聚合面板',
      desktopBadge: '桌面端 · 自动采集',
      navAriaLabel: '主导航',
      navOverview: '总览',
      navBreakdown: '模型与工具',
      navDevices: '设备管理',
      navEvents: '用量明细',
      connectDevice: '连接其他设备',
      syncLocal: '同步本机',
      syncLocalTitle: '立即扫描本机 AI 工具日志并入库',
      openDataFolder: '打开本地数据目录',
      refreshData: '刷新数据',
    },
    theme: {
      toLight: '切换到浅色模式',
      toDark: '切换到深色模式',
      lightShort: '浅色',
      darkShort: '深色',
    },
    language: {
      switchToEn: 'Switch to English',
      switchToZh: '切换为中文',
      buttonText: 'EN',
    },
    modal: {
      close: '关闭弹窗',
    },
    filters: {
      sectionAriaLabel: '筛选条件',
      rangeAriaLabel: '时间范围',
      today: '今日',
      days7: '近 7 天',
      days30: '近 30 天',
      all: '全部',
      custom: '自定义',
      deviceAriaLabel: '按设备筛选',
      allDevices: '全部设备',
      toolAriaLabel: '按工具筛选',
      allTools: '全部工具',
      modelChipPrefix: '模型',
      clearModelAriaLabel: '清除模型筛选',
      clearFilters: '清除筛选',
    },
    app: {
      loadFailed: '加载数据失败',
      syncFailed: '本机同步失败',
      syncNotice: (inserted, updated) => `本机同步完成：新增 ${inserted} 条，更新 ${updated} 条`,
      welcomeTitle: '欢迎使用 TokenMeter',
      welcomeDesc: '当前还没有接入设备数据。点击「连接其他设备」生成一行命令，即可同步其他电脑的 AI 工具用量。',
      connectFirstDevice: '连接第一台设备',
    },
    stats: {
      sectionAriaLabel: '核心用量指标',
      totalTokens: '总 Token 消耗',
      eventsAndDevicesSub: (events, active, total) => `${events} 次请求 · ${active}/${total} 台活跃设备`,
      estimatedCost: '估算总成本 (USD)',
      avgPricePerMillion: (price) => `均价 ${price}/1M`,
      costNoteSub: '基于官方 API 公开费率估算',
      inputTokens: 'Input Tokens',
      outputTokens: 'Output Tokens',
      cacheRead: 'Cache Read',
      cacheWrite: 'Cache Write',
      shareOfTotal: (pct) => `占总用量 ${pct}`,
      cacheHitRate: (pct) => `缓存命中率 ${pct}`,
      modelsAndToolsSub: (models, tools) => `${models} 个模型 · ${tools} 个工具`,
    },
    chart: {
      title: 'Token 消耗趋势',
      hourlySub: '按小时分布（本地时区）',
      dailySub: '按天分布（本地时区）',
      modeSwitchAriaLabel: '图表视图切换',
      byTokenType: '按 Token 类型',
      byDevice: '按设备对比',
      empty: '当前时间范围内暂无 Token 消耗记录',
      svgAriaLabel: 'Token 消耗趋势柱状图',
      requestsCount: (count) => `${count} 次请求`,
    },
    heatmap: {
      title: 'Token 消耗日历热力图',
      streak: (days) => `连续活跃 ${days} 天`,
      summary: (spanLabel, activeDays, total, longest, maxDay) =>
        `近 ${spanLabel} 活跃 ${activeDays} 天 · 累计 ${total} · 最长连续 ${longest} 天 · 单日峰值 ${maxDay}`,
      loading: '正在加载日历热力数据...',
      rangeAriaLabel: '热力图时间跨度',
      span3m: '近 3 月',
      span6m: '近半年',
      span1y: '近一年',
      span3mFull: '3 个月',
      span6mFull: '半年',
      span1yFull: '一年',
      empty: '暂无日历热力图数据',
      svgAriaLabel: '每日 Token 消耗日历热力图',
      weekdaysFull: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
      weekdaysShort: ['日', '一', '二', '三', '四', '五', '六'],
      monthLabel: (_year, m) => ZH_MONTHS[m] ?? `${m + 1}月`,
      tooltip: (date, weekday, exactTokens, eventCount) =>
        `${date} (${weekday}): ${exactTokens} tokens · ${eventCount} 次请求`,
      totalPrefix: '总计',
      requests: (count) => `${count} 次请求`,
      hoverHint: '悬停或点击任意日期查看明细',
      less: '少',
      more: '多',
    },
    devicePanel: {
      title: '各设备 Token 用量分布',
      subtitle: '点击设备卡片可筛选该设备的趋势与模型明细',
      manageBtn: '管理 / 添加设备',
      empty: '还没有注册设备，点击「管理 / 添加设备」创建设备并获取同步命令。',
      shareBarAriaLabel: '设备用量占比条',
      requests: (count) => `${count} 次请求`,
    },
    breakdown: {
      modelsTitle: '按模型统计',
      modelsSubtitle: '已自动忽略大小写并合并不同思考强度，点击左侧箭头可展开查看各思考强度消耗，点击行可按模型筛选',
      toolsTitle: '按 AI 工具统计',
      toolsSubtitle: '涵盖 Codex CLI、Antigravity、Claude Code、Gemini CLI、Cursor 等工具与估算成本',
      empty: '暂无数据',
      colModel: '模型',
      colTool: '工具',
      colInput: 'Input',
      colOutput: 'Output',
      colCacheRead: 'Cache Read',
      colCacheWrite: 'Cache Write',
      colTotal: '总计',
      colCost: '估算成本',
      colCacheHit: '缓存命中',
      colShare: '占比',
      colRequests: '请求数',
      collapseEffortAria: (name) => `收起 ${name} 思考强度明细`,
      expandEffortAria: (name) => `展开 ${name} 思考强度明细`,
      expandEffortTitle: '展开查看不同思考强度消耗',
      effortCount: (count) => `${count} 种思考强度`,
      effortRowPrefix: (label) => `↳ 思考强度：${label}`,
    },
    events: {
      title: 'Token 用量明细',
      subtitle: (total) => `共 ${total} 条事件记录（按发生时间倒序）`,
      prevPageAria: '上一页',
      nextPageAria: '下一页',
      pageStatus: (page, totalPages) => `第 ${page} / ${totalPages} 页`,
      empty: '当前筛选条件下暂无事件明细',
      colTime: '时间',
      colDevice: '设备',
      colTool: '工具',
      colModel: '模型',
      colInput: 'Input',
      colOutput: 'Output',
      colCacheRead: 'Cache Read',
      colCacheWrite: 'Cache Write',
      colTotal: '总计',
      colCost: '估算成本',
      colProject: '项目',
    },
    deviceManager: {
      title: '设备管理与采集器接入',
      subtitle: '为每台电脑或服务器生成独立密钥，运行本地采集器即可自动汇总 Token 消耗',
      addBtn: '添加设备',
      empty: '暂无已注册设备。点击右上角「添加设备」即可生成设备 Key 与同步命令。',
      lastSyncPrefix: '最近同步:',
      keyPrefix: '密钥前缀:',
      hostnamePrefix: '主机名:',
      rangeAccumulated: '当前范围累计:',
      quickConnect: '一键连接',
      manualEntry: '手动录入',
      rename: '重命名',
      rotateKey: '重置密钥',
      deleteBtn: '删除',
      copy: '复制',
      copied: '已复制',
      copyKey: '复制密钥',
      copyCommandOneClick: '一键复制',
      endpointLabel: '接入地址:',
      endpointAriaLabel: '选择服务端接入地址',
      recommendedPrefix: '★ 推荐 · ',
      snippetHelp: '只需在目标设备终端执行这一行命令，即可自动下载单文件采集器、立即同步并配置后台开机自启。',
      addModalTitle: '添加新设备',
      createdModalTitle: '设备已创建 — 请保存密钥',
      deviceNameLabel: '设备名称',
      deviceNamePlaceholder: '例如：公司 MacBook Pro / 家里 Windows 台式机',
      osLabel: '操作系统',
      cancel: '取消',
      creating: '创建中...',
      createAndGenKey: '创建并生成密钥',
      createFailed: '创建失败',
      keyShownOnce: '密钥仅显示一次，请妥善保存并在目标设备上执行以下命令配置采集器：',
      done: '完成',
      renameModalTitle: '重命名设备',
      newNameLabel: '新的设备名称',
      save: '保存',
      renameFailed: '重命名失败',
      rotateModalTitleConfirm: '确认重置设备密钥？',
      rotateModalTitleDone: '新密钥已生成',
      rotateWarnPrefix: '重置 ',
      rotateWarnMid: ' 的密钥后，旧密钥会立即失效，需要在该设备上重新运行 ',
      rotateWarnSuffix: ' 更新配置。',
      processing: '处理中...',
      confirmRotate: '确认重置',
      rotateFailed: '重置密钥失败',
      deleteModalTitle: '确认删除设备？',
      deleteWarn: (name) => `确定要删除设备 ${name} 吗？该设备历史上传的所有 Token 用量事件也将一并删除且不可恢复。`,
      keepDevice: '保留设备',
      deleting: '删除中...',
      confirmDelete: '确认删除',
      deleteFailed: '删除失败',
      manualModalTitle: (name) => `手动录入用量 — ${name}`,
      toolLabel: '工具',
      toolCustom: '自定义',
      modelNameLabel: '模型名称',
      projectOptionalLabel: '项目名称（可选）',
      projectPlaceholder: '例如：my-app',
      submitting: '提交中...',
      saveRecord: '保存记录',
      manualFailed: '录入失败',
    },
    quickConnect: {
      titleTarget: (name) => `一键连接设备 — ${name}`,
      titleNew: '连接其他设备（一行命令自动同步）',
      description: '无需克隆仓库，也无需手动 npm install。在另一台电脑的终端粘贴下方一行命令，会自动下载采集器、绑定设备、立即同步历史记录并配置后台开机自启。',
      hostAddressLabel: '主设备接入地址',
      pickLocalInterface: '选择本机网卡地址',
      enterCustomUrl: '手动输入公网 / 域名',
      selectInterfaceAria: '选择主设备接入地址',
      recommendedPrefix: '★ 推荐 · ',
      copyCommand: '一键复制命令',
      copiedCommand: '已复制命令',
      generatingCommand: '正在生成配对命令...',
      generateFailed: '生成配对码失败',
      connectedMsg: (name) => `已成功连接设备 ${name}，首次同步与后台常驻服务已自动完成！`,
      waitingMsg: (code) => `等待目标设备执行命令…（配对码 ${code}，15 分钟有效）`,
      refresh: '刷新',
      prerequisite: (port) => `前提：目标设备已安装 Node.js（>= 20），且与当前主设备处于同一局域网 / VPN（若连不上请放行主设备防火墙 TCP ${port} 端口）。`,
      kindLan: '局域网',
      kindVpn: '组网 / VPN',
      kindVirtual: '虚拟网卡',
    },
    datePicker: {
      title: '自定义精确时间范围',
      preset1h: '最近 1 小时',
      preset6h: '最近 6 小时',
      presetYesterday: '昨天全天',
      presetWeek: '本周至今',
      presetMonth: '本月至今',
      prevMonthAria: '上个月',
      nextMonthAria: '下个月',
      monthYear: (year, month) => `${year} 年 ${month + 1} 月`,
      weekdays: ['日', '一', '二', '三', '四', '五', '六'],
      hintSelectEnd: '请点击结束日期（再次点击同一天可只选单日）',
      hintSelectStart: '点击日历选择开始日期，再点击一次选择结束日期',
      startLabel: '开始日期与时间（精确到分）',
      startTimeAria: '开始时间',
      endLabel: '结束日期与时间（精确到分）',
      endTimeAria: '结束时间',
      invalidRangeError: '请输入合法的日期与时间（精确到分钟）',
      startAfterEndError: '开始时间不能晚于结束时间',
      cancel: '取消',
      apply: '应用时间范围',
    },
  },
  en: {
    docTitle: 'TokenMeter — Multi-Device AI Token Analytics',
    header: {
      subtitle: 'Multi-Device AI Token & Cost Dashboard',
      desktopBadge: 'Desktop · Auto Sync',
      navAriaLabel: 'Primary navigation',
      navOverview: 'Overview',
      navBreakdown: 'Models & Tools',
      navDevices: 'Devices',
      navEvents: 'Usage Log',
      connectDevice: 'Connect Device',
      syncLocal: 'Sync Local',
      syncLocalTitle: 'Scan local AI tool logs and sync immediately',
      openDataFolder: 'Open local data folder',
      refreshData: 'Refresh data',
    },
    theme: {
      toLight: 'Switch to light mode',
      toDark: 'Switch to dark mode',
      lightShort: 'Light',
      darkShort: 'Dark',
    },
    language: {
      switchToEn: 'Switch to English',
      switchToZh: '切换为中文',
      buttonText: '中文',
    },
    modal: {
      close: 'Close dialog',
    },
    filters: {
      sectionAriaLabel: 'Filters',
      rangeAriaLabel: 'Time range',
      today: 'Today',
      days7: '7D',
      days30: '30D',
      all: 'All',
      custom: 'Custom',
      deviceAriaLabel: 'Filter by device',
      allDevices: 'All Devices',
      toolAriaLabel: 'Filter by tool',
      allTools: 'All Tools',
      modelChipPrefix: 'Model',
      clearModelAriaLabel: 'Clear model filter',
      clearFilters: 'Clear Filters',
    },
    app: {
      loadFailed: 'Failed to load data',
      syncFailed: 'Local sync failed',
      syncNotice: (inserted, updated) => `Local sync complete: ${inserted} inserted, ${updated} updated`,
      welcomeTitle: 'Welcome to TokenMeter',
      welcomeDesc: 'No device usage data yet. Click "Connect Device" to generate a one-line command and sync AI usage from your machines.',
      connectFirstDevice: 'Connect First Device',
    },
    stats: {
      sectionAriaLabel: 'Core usage metrics',
      totalTokens: 'Total Tokens',
      eventsAndDevicesSub: (events, active, total) => `${events} requests · ${active}/${total} active devices`,
      estimatedCost: 'Est. Cost (USD)',
      avgPricePerMillion: (price) => `Avg ${price}/1M`,
      costNoteSub: 'Estimated via official API pricing',
      inputTokens: 'Input Tokens',
      outputTokens: 'Output Tokens',
      cacheRead: 'Cache Read',
      cacheWrite: 'Cache Write',
      shareOfTotal: (pct) => `${pct} of total tokens`,
      cacheHitRate: (pct) => `Cache hit rate ${pct}`,
      modelsAndToolsSub: (models, tools) => `${models} models · ${tools} tools`,
    },
    chart: {
      title: 'Token Usage Trend',
      hourlySub: 'Hourly breakdown (local timezone)',
      dailySub: 'Daily breakdown (local timezone)',
      modeSwitchAriaLabel: 'Chart view mode',
      byTokenType: 'By Token Type',
      byDevice: 'By Device',
      empty: 'No token usage recorded in this time range',
      svgAriaLabel: 'Token usage trend bar chart',
      requestsCount: (count) => `${count} requests`,
    },
    heatmap: {
      title: 'Token Usage Heatmap',
      streak: (days) => `${days}d streak`,
      summary: (spanLabel, activeDays, total, longest, maxDay) =>
        `Last ${spanLabel}: ${activeDays} active days · ${total} total · Best streak ${longest}d · Peak ${maxDay}/day`,
      loading: 'Loading calendar heatmap...',
      rangeAriaLabel: 'Heatmap span',
      span3m: '3M',
      span6m: '6M',
      span1y: '1Y',
      span3mFull: '3 months',
      span6mFull: '6 months',
      span1yFull: '1 year',
      empty: 'No heatmap data available',
      svgAriaLabel: 'Daily token usage calendar heatmap',
      weekdaysFull: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      weekdaysShort: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      monthLabel: (_year, m) => EN_MONTHS[m] ?? `M${m + 1}`,
      tooltip: (date, weekday, exactTokens, eventCount) =>
        `${date} (${weekday}): ${exactTokens} tokens · ${eventCount} requests`,
      totalPrefix: 'Total',
      requests: (count) => `${count} requests`,
      hoverHint: 'Hover or click any day to inspect details',
      less: 'Less',
      more: 'More',
    },
    devicePanel: {
      title: 'Usage by Device',
      subtitle: 'Click a device card to filter trends and model breakdowns',
      manageBtn: 'Manage / Add Devices',
      empty: 'No devices registered yet. Click "Manage / Add Devices" to create a device key and sync command.',
      shareBarAriaLabel: 'Device usage share bar',
      requests: (count) => `${count} requests`,
    },
    breakdown: {
      modelsTitle: 'Usage by Model',
      modelsSubtitle: 'Case-insensitive names merged with thinking efforts grouped underneath. Click the arrow to expand effort tiers or click a row to filter.',
      toolsTitle: 'Usage by AI Tool',
      toolsSubtitle: 'Includes Codex CLI, Antigravity, Claude Code, Gemini CLI, Cursor, and estimated costs',
      empty: 'No data available',
      colModel: 'Model',
      colTool: 'Tool',
      colInput: 'Input',
      colOutput: 'Output',
      colCacheRead: 'Cache Read',
      colCacheWrite: 'Cache Write',
      colTotal: 'Total',
      colCost: 'Est. Cost',
      colCacheHit: 'Cache Hit',
      colShare: 'Share',
      colRequests: 'Requests',
      collapseEffortAria: (name) => `Collapse thinking effort breakdown for ${name}`,
      expandEffortAria: (name) => `Expand thinking effort breakdown for ${name}`,
      expandEffortTitle: 'Expand to view token usage by thinking effort',
      effortCount: (count) => `${count} effort levels`,
      effortRowPrefix: (label) => `↳ Effort: ${label}`,
    },
    events: {
      title: 'Usage Log',
      subtitle: (total) => `${total} events recorded (newest first)`,
      prevPageAria: 'Previous page',
      nextPageAria: 'Next page',
      pageStatus: (page, totalPages) => `Page ${page} / ${totalPages}`,
      empty: 'No usage events match the current filters',
      colTime: 'Time',
      colDevice: 'Device',
      colTool: 'Tool',
      colModel: 'Model',
      colInput: 'Input',
      colOutput: 'Output',
      colCacheRead: 'Cache Read',
      colCacheWrite: 'Cache Write',
      colTotal: 'Total',
      colCost: 'Est. Cost',
      colProject: 'Project',
    },
    deviceManager: {
      title: 'Devices & Collector Setup',
      subtitle: 'Issue an API key for each computer or server and run the collector to aggregate token usage automatically',
      addBtn: 'Add Device',
      empty: 'No devices registered yet. Click "Add Device" to generate an API key and sync command.',
      lastSyncPrefix: 'Last sync:',
      keyPrefix: 'Key prefix:',
      hostnamePrefix: 'Host:',
      rangeAccumulated: 'Selected range:',
      quickConnect: 'Quick Connect',
      manualEntry: 'Manual Log',
      rename: 'Rename',
      rotateKey: 'Rotate Key',
      deleteBtn: 'Delete',
      copy: 'Copy',
      copied: 'Copied',
      copyKey: 'Copy Key',
      copyCommandOneClick: 'Copy Command',
      endpointLabel: 'Server URL:',
      endpointAriaLabel: 'Select server endpoint',
      recommendedPrefix: '★ Recommended · ',
      snippetHelp: 'Run this single command on the target machine to download the standalone collector, sync immediately, and enable background startup.',
      addModalTitle: 'Add New Device',
      createdModalTitle: 'Device Created — Save API Key',
      deviceNameLabel: 'Device Name',
      deviceNamePlaceholder: 'e.g., Work MacBook Pro / Home Windows PC',
      osLabel: 'Operating System',
      cancel: 'Cancel',
      creating: 'Creating...',
      createAndGenKey: 'Create & Generate Key',
      createFailed: 'Failed to create device',
      keyShownOnce: 'This key is shown only once. Save it securely and run the command below on the target machine:',
      done: 'Done',
      renameModalTitle: 'Rename Device',
      newNameLabel: 'New Device Name',
      save: 'Save',
      renameFailed: 'Failed to rename device',
      rotateModalTitleConfirm: 'Rotate Device API Key?',
      rotateModalTitleDone: 'New API Key Generated',
      rotateWarnPrefix: 'Rotating the key for ',
      rotateWarnMid: ' immediately invalidates the old key. You will need to re-run ',
      rotateWarnSuffix: ' on that device.',
      processing: 'Processing...',
      confirmRotate: 'Confirm Rotate',
      rotateFailed: 'Failed to rotate API key',
      deleteModalTitle: 'Delete Device?',
      deleteWarn: (name) => `Delete device ${name}? All token usage events uploaded by this device will also be permanently deleted.`,
      keepDevice: 'Keep Device',
      deleting: 'Deleting...',
      confirmDelete: 'Confirm Delete',
      deleteFailed: 'Failed to delete device',
      manualModalTitle: (name) => `Manual Usage Entry — ${name}`,
      toolLabel: 'Tool',
      toolCustom: 'Custom',
      modelNameLabel: 'Model Name',
      projectOptionalLabel: 'Project (optional)',
      projectPlaceholder: 'e.g., my-app',
      submitting: 'Submitting...',
      saveRecord: 'Save Record',
      manualFailed: 'Failed to submit usage record',
    },
    quickConnect: {
      titleTarget: (name) => `Quick Connect — ${name}`,
      titleNew: 'Connect Another Device (One-Line Auto Sync)',
      description: 'No git clone or npm install required. Paste this one-line command in the target machine terminal to download the collector, pair the device, sync existing history, and register a background service.',
      hostAddressLabel: 'Host Server Endpoint',
      pickLocalInterface: 'Choose local network interface',
      enterCustomUrl: 'Enter public IP / domain',
      selectInterfaceAria: 'Select host server endpoint',
      recommendedPrefix: '★ Recommended · ',
      copyCommand: 'Copy Command',
      copiedCommand: 'Copied',
      generatingCommand: 'Generating pairing command...',
      generateFailed: 'Failed to generate pairing code',
      connectedMsg: (name) => `Connected ${name}! Initial sync and background service setup completed.`,
      waitingMsg: (code) => `Waiting for target machine… (Code ${code}, valid for 15 min)`,
      refresh: 'Refresh',
      prerequisite: (port) => `Requires Node.js (>= 20) on the target machine and LAN / VPN reachability to this host (allow TCP port ${port} in firewall if needed).`,
      kindLan: 'LAN',
      kindVpn: 'VPN',
      kindVirtual: 'Virtual',
    },
    datePicker: {
      title: 'Custom Exact Time Range',
      preset1h: 'Last 1 hour',
      preset6h: 'Last 6 hours',
      presetYesterday: 'Yesterday',
      presetWeek: 'This week',
      presetMonth: 'This month',
      prevMonthAria: 'Previous month',
      nextMonthAria: 'Next month',
      monthYear: (year, month) => `${EN_MONTHS[month] ?? month + 1} ${year}`,
      weekdays: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
      hintSelectEnd: 'Click an end date (click the same day again for a single day)',
      hintSelectStart: 'Click a start date on the calendar, then click an end date',
      startLabel: 'Start Date & Time (minute precision)',
      startTimeAria: 'Start time',
      endLabel: 'End Date & Time (minute precision)',
      endTimeAria: 'End time',
      invalidRangeError: 'Please enter a valid date and time (minute precision)',
      startAfterEndError: 'Start time cannot be after end time',
      cancel: 'Cancel',
      apply: 'Apply Time Range',
    },
  },
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  m: Messages;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectInitialLocale());

  const applyLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    document.title = MESSAGES[locale].docTitle;
    void window.tokenMeterDesktop?.setLocale?.(locale);
  }, [locale]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCALE_STORAGE_KEY && (e.newValue === 'zh' || e.newValue === 'en')) {
        setLocaleState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleLocale = useCallback(() => {
    applyLocale(locale === 'zh' ? 'en' : 'zh');
  }, [locale, applyLocale]);

  return (
    <I18nContext.Provider
      value={{
        locale,
        setLocale: applyLocale,
        toggleLocale,
        m: MESSAGES[locale],
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>');
  }
  return ctx;
}
