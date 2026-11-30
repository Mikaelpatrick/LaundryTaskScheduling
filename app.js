(() => {
  "use strict";

  const STORAGE_KEY = "laundry_scheduler_state_v6";
  const SUPABASE_URL = "https://jwmpdqvvllfebvgeyfgy.supabase.co";
  const SUPABASE_KEY = "sb_publishable_aJbPFoAaarTJncAZMbTNPQ_0wLnKemE";
  const CLIENT_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const SHARED_STATE_KEYS = [
    "nextTaskId",
    "nextOrderNum",
    "nextLogId",
    "waitThresholdSec",
    "batches",
    "employees",
    "machines",
    "orders",
    "tasks",
    "washerQueue",
    "dryerQueue",
    "employeeQueue",
    "activityLog",
  ];
  const PRICE_PER_KG = 33;
  const MAX_KG_PER_LOAD = 6;
  const MAX_LOADS_PER_BATCH = 10;
  const RUSH_FEE = 150;
  const FIXED_STAGE_DURATIONS = {
    WASH: 50 * 60, // 50 minutes
    DRY: 40 * 60,  // 40 minutes
    FOLD: 30 * 60, // 30 minutes
  };

  const STATUS_RANK = {
    Pending: 1,
    Washing: 2,
    Drying: 3,
    "Folding/Packing": 4,
    Completed: 5,
  };

  const defaultMachines = () => [
    { id: 1, name: "Washer 1", type: "Washer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 2, name: "Washer 2", type: "Washer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 3, name: "Washer 3", type: "Washer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 4, name: "Washer 4", type: "Washer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 5, name: "Dryer 1", type: "Dryer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 6, name: "Dryer 2", type: "Dryer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 7, name: "Dryer 3", type: "Dryer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
    { id: 8, name: "Dryer 4", type: "Dryer", status: "Available", currentTaskId: null, dailyUsageCount: 0, lastUsedAt: 0 },
  ];

  const defaultState = () => ({
    nextTaskId: 101,
    nextOrderNum: 1001,
    nextLogId: 1,
    waitThresholdSec: 20,
    soundEnabled: true,
    taskFilter: "Washing",
    wallboardMode: false,
    activeView: "board",
    searchQuery: "",
    sortSettings: {
      board: { by: "priority", dir: "asc" },
      queue: { by: "priority", dir: "asc" },
      orders: { by: "priority", dir: "asc", groupByCustomer: false },
    },
    batches: [{ batchNumber: 1, taskIds: [], createdAt: Date.now() }],
    employees: [
      { id: 1, name: "Employee 1", status: "Available", shiftState: "On Shift", dailyTaskCount: 0, lastFinishedAt: 0, activeTaskId: null },
      { id: 2, name: "Employee 2", status: "Available", shiftState: "On Shift", dailyTaskCount: 0, lastFinishedAt: 0, activeTaskId: null },
      { id: 3, name: "Employee 3", status: "Available", shiftState: "On Shift", dailyTaskCount: 0, lastFinishedAt: 0, activeTaskId: null },
    ],
    machines: defaultMachines(),
    orders: [],
    tasks: [],
    washerQueue: [],
    dryerQueue: [],
    employeeQueue: [],
    activityLog: [],
  });

  let state = loadState();
  let overrideTargetTaskId = null;

  // DOM Elements
  const sidebarBatches = document.getElementById("sidebar-batches");
  const floorStrip = document.getElementById("floor-strip");
  const batchesStrip = document.getElementById("batches-strip");
  const tasksGrid = document.getElementById("tasks-grid");
  const wallboardGrid = document.getElementById("wallboard-grid");
  const btnWallboardToggle = document.getElementById("btn-wallboard-toggle");
  const employeesGrid = document.getElementById("employees-grid");
  const washersGrid = document.getElementById("washers-grid");
  const dryersGrid = document.getElementById("dryers-grid");
  const washerQueueList = document.getElementById("washer-queue-list");
  const dryerQueueList = document.getElementById("dryer-queue-list");
  const employeeQueueList = document.getElementById("employee-queue-list");
  const queueCountBadge = document.getElementById("queue-count");
  const washerQueueCount = document.getElementById("washer-queue-count");
  const dryerQueueCount = document.getElementById("dryer-queue-count");
  const employeeQueueCount = document.getElementById("employee-queue-count");
  const ordersGrid = document.getElementById("orders-grid");
  const reportsKpis = document.getElementById("reports-kpis");
  const reportsBreakdown = document.getElementById("reports-breakdown");
  const activityLogBody = document.getElementById("activity-log-body");
  const logCountBadge = document.getElementById("log-count");
  const searchInput = document.getElementById("search-input");
  const waitThresholdInput = document.getElementById("wait-threshold");
  const soundToggleBtn = document.getElementById("btn-sound-toggle");
  const bellDot = document.getElementById("bell-dot");
  const alertBanner = document.getElementById("supervisor-alert-banner");
  const alertText = document.getElementById("supervisor-alert-text");
  const toastContainer = document.getElementById("toast-container");

  // Sort Controls
  const boardSortBy = document.getElementById("board-sort-by");
  const boardSortDir = document.getElementById("board-sort-dir");
  const queueSortBy = document.getElementById("queue-sort-by");
  const queueSortDir = document.getElementById("queue-sort-dir");
  const ordersSortBy = document.getElementById("orders-sort-by");
  const ordersSortDir = document.getElementById("orders-sort-dir");
  const btnGroupCustomer = document.getElementById("btn-group-customer");

  // Pipeline Stepper & Board Header
  const boardHeading = document.getElementById("board-heading");
  const boardSubtitle = document.getElementById("board-subtitle");
  const btnOpenCreate = document.getElementById("btn-open-create");
  const countPending = document.getElementById("count-pending");
  const countWashing = document.getElementById("count-washing");
  const countDrying = document.getElementById("count-drying");
  const countFolding = document.getElementById("count-folding");
  const countCompleted = document.getElementById("count-completed");

  // POS Create Modal
  const createModal = document.getElementById("create-modal");
  const taskForm = document.getElementById("task-form");
  const orderNumberInput = document.getElementById("order-number");
  const customerNameInput = document.getElementById("customer-name");
  const taskTitleInput = document.getElementById("task-title");
  const taskDetailsInput = document.getElementById("task-details");
  const taskKgInput = document.getElementById("task-kg");
  const createdBySelect = document.getElementById("created-by");
  const addonFeeInput = document.getElementById("addon-fee");
  const isRushCheckbox = document.getElementById("is-rush");
  const targetWashInput = document.getElementById("target-wash-sec");
  const targetDryInput = document.getElementById("target-dry-sec");
  const targetFoldInput = document.getElementById("target-fold-sec");

  // POS Live Preview Elements
  const previewOrderNo = document.getElementById("preview-order-no");
  const previewCustomer = document.getElementById("preview-customer");
  const summaryLoads = document.getElementById("summary-loads");
  const previewBatch = document.getElementById("preview-batch");
  const previewBase = document.getElementById("preview-base");
  const previewAddon = document.getElementById("preview-addon");
  const summaryPrice = document.getElementById("summary-price");

  // Override Modal
  const overrideModal = document.getElementById("override-modal");
  const overrideTaskInfo = document.getElementById("override-task-info");
  const overrideEmployeeGroup = document.getElementById("override-employee-group");
  const overrideEmployeeSelect = document.getElementById("override-employee");
  const overrideMachineGroup = document.getElementById("override-machine-group");
  const overrideMachineSelect = document.getElementById("override-machine");
  const overrideReasonInput = document.getElementById("override-reason");

  // Receipt Modal
  const receiptModal = document.getElementById("receipt-modal");
  const receiptBody = document.getElementById("receipt-body");
  const cloudStatusPill = document.getElementById("cloud-status-pill");
  const cloudStatusText = document.getElementById("cloud-status-text");

  let supabaseClient = null;
  let cloudReady = false;
  let cloudPushTimer = null;
  let cloudPushing = false;
  let cloudPushQueued = false;

  function setCloudStatus(mode, text) {
    if (!cloudStatusPill || !cloudStatusText) return;
    cloudStatusPill.classList.remove("is-synced", "is-connecting", "is-offline");
    cloudStatusPill.classList.add(`is-${mode}`);
    cloudStatusText.textContent = text;
  }

  function extractSharedState() {
    const payload = { _updatedBy: CLIENT_ID, _updatedAt: Date.now() };
    SHARED_STATE_KEYS.forEach((k) => {
      payload[k] = state[k];
    });
    return payload;
  }

  function applySharedState(remoteData) {
    if (!remoteData || typeof remoteData !== "object") return;
    SHARED_STATE_KEYS.forEach((k) => {
      if (remoteData[k] !== undefined) {
        state[k] = remoteData[k];
      }
    });
    if (!state.batches || state.batches.length === 0) {
      state.batches = [{ batchNumber: 1, taskIds: [], createdAt: Date.now() }];
    }
    saveState(false);
    render();
  }

  async function pushCloudState() {
    if (!supabaseClient || !cloudReady) return;
    if (cloudPushing) {
      cloudPushQueued = true;
      return;
    }
    cloudPushing = true;
    setCloudStatus("connecting", "Syncing...");
    try {
      const { error } = await supabaseClient.from("shop_state").upsert({
        id: 1,
        data: extractSharedState(),
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setCloudStatus("synced", "Cloud Synced");
    } catch (err) {
      console.warn("Supabase sync error:", err);
      setCloudStatus("offline", "Offline (Local)");
    } finally {
      cloudPushing = false;
      if (cloudPushQueued) {
        cloudPushQueued = false;
        pushCloudState();
      }
    }
  }

  function scheduleCloudPush() {
    if (!supabaseClient || !cloudReady) return;
    clearTimeout(cloudPushTimer);
    cloudPushTimer = setTimeout(pushCloudState, 120);
  }

  async function initCloudSync() {
    if (!window.supabase || !window.supabase.createClient) {
      setCloudStatus("offline", "Local Mode");
      return;
    }
    try {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      const { data, error } = await supabaseClient
        .from("shop_state")
        .select("data")
        .eq("id", 1)
        .maybeSingle();

      if (error) throw error;

      if (data && data.data) {
        applySharedState(data.data);
      } else {
        // First connect: seed cloud row with current state
        const { error: seedErr } = await supabaseClient.from("shop_state").upsert({
          id: 1,
          data: extractSharedState(),
          updated_at: new Date().toISOString(),
        });
        if (seedErr) throw seedErr;
      }

      cloudReady = true;
      setCloudStatus("synced", "Cloud Synced");

      supabaseClient
        .channel("wash-n-dry-live")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "shop_state", filter: "id=eq.1" },
          (payload) => {
            const incoming = payload.new && payload.new.data;
            if (!incoming || incoming._updatedBy === CLIENT_ID) return;
            applySharedState(incoming);
          }
        )
        .subscribe();
    } catch (err) {
      console.warn("Supabase init failed:", err);
      setCloudStatus("offline", "Offline (Local)");
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!parsed.batches || parsed.batches.length === 0) {
          parsed.batches = [{ batchNumber: 1, taskIds: [], createdAt: Date.now() }];
        }
        if (!parsed.sortSettings) {
          parsed.sortSettings = defaultState().sortSettings;
        }
        if (typeof parsed.wallboardMode !== "boolean") {
          parsed.wallboardMode = false;
        }
        return parsed;
      }
    } catch (_) {
      // Ignore storage errors
    }
    return defaultState();
  }

  function saveState(syncCloud = true) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore quota errors
    }
    if (syncCloud) {
      scheduleCloudPush();
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeCustomerKey(name) {
    return String(name ?? "").trim().toLowerCase();
  }

  function formatTime(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function formatDateTime(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleString();
  }

  function formatDuration(ms) {
    if (ms == null || ms < 0) return "—";
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function formatLiveStageTimer(timer) {
    if (!timer || !timer.startedAt) return { text: "", shortText: "", isOverdue: false };
    const elapsedSec = Math.floor((Date.now() - timer.startedAt) / 1000);
    const diffSec = timer.targetSec - elapsedSec;
    if (diffSec >= 0) {
      const m = String(Math.floor(diffSec / 60)).padStart(2, "0");
      const s = String(diffSec % 60).padStart(2, "0");
      return { text: `⏱ ${m}:${s}`, shortText: `${m}:${s}`, isOverdue: false };
    }
    const overSec = Math.abs(diffSec);
    const m = String(Math.floor(overSec / 60)).padStart(2, "0");
    const s = String(overSec % 60).padStart(2, "0");
    return { text: `⚠ +${m}:${s} Time Up`, shortText: `+${m}:${s}!`, isOverdue: true };
  }

  function formatPeso(amount) {
    return `₱${Number(amount).toFixed(2)}`;
  }

  function playChime(type = "info") {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = type === "warning" ? 440 : 660;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } catch (_) {
      // Ignore audio errors
    }
  }

  function splitIntoLoads(totalKg) {
    const kg = Math.max(0.5, Number(totalKg) || 6);
    const loads = [];
    let remaining = kg;
    while (remaining > 0) {
      const chunk = Math.min(MAX_KG_PER_LOAD, Number(remaining.toFixed(2)));
      loads.push(chunk);
      remaining = Number((remaining - chunk).toFixed(2));
    }
    return loads;
  }

  function previewBatchPlacement(loadCount) {
    const lastBatch = state.batches[state.batches.length - 1];
    const currentUsed = lastBatch ? lastBatch.taskIds.length : 0;
    const startBatchNum = lastBatch ? lastBatch.batchNumber : 1;

    if (currentUsed + loadCount <= MAX_LOADS_PER_BATCH) {
      const targetBatch = currentUsed === MAX_LOADS_PER_BATCH ? startBatchNum + 1 : startBatchNum;
      return `Batch #${targetBatch}`;
    }
    return `Batch #${startBatchNum} → #${startBatchNum + Math.ceil((currentUsed + loadCount) / MAX_LOADS_PER_BATCH) - 1}`;
  }

  function assignLoadToBatch(taskId) {
    let currentBatch = state.batches[state.batches.length - 1];
    if (!currentBatch || currentBatch.taskIds.length >= MAX_LOADS_PER_BATCH) {
      const nextNum = currentBatch ? currentBatch.batchNumber + 1 : 1;
      currentBatch = {
        batchNumber: nextNum,
        taskIds: [],
        createdAt: Date.now(),
      };
      state.batches.push(currentBatch);
    }
    currentBatch.taskIds.push(taskId);
    return {
      batchNumber: currentBatch.batchNumber,
      slotInBatch: currentBatch.taskIds.length,
    };
  }

  function updateOrderSummary() {
    const kg = Math.max(0.5, Number(taskKgInput.value) || 0);
    const addon = Math.max(0, Number(addonFeeInput.value) || 0);
    const loads = splitIntoLoads(kg);
    const breakdown = loads.map((l) => `${l} kg`).join(" + ");
    const baseAmt = kg * PRICE_PER_KG;

    if (previewOrderNo) previewOrderNo.textContent = orderNumberInput.value || `ORD-${state.nextOrderNum}`;
    if (previewCustomer) previewCustomer.textContent = customerNameInput.value.trim() || "—";
    summaryLoads.textContent = `${loads.length} load${loads.length > 1 ? "s" : ""} (${breakdown})`;
    if (previewBatch) previewBatch.textContent = previewBatchPlacement(loads.length);
    if (previewBase) previewBase.textContent = formatPeso(baseAmt);
    if (previewAddon) previewAddon.textContent = formatPeso(addon);
    summaryPrice.textContent = formatPeso(baseAmt + addon);
  }

  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    bellDot.classList.remove("hidden");
    playChime(type);
    setTimeout(() => toast.remove(), 4500);
  }

  function getEmployee(id) {
    return state.employees.find((e) => e.id === Number(id));
  }

  function getMachine(id) {
    return state.machines.find((m) => m.id === Number(id));
  }

  function getTask(id) {
    return state.tasks.find((t) => t.id === Number(id));
  }

  function getOrder(orderNumber) {
    return state.orders.find((o) => o.orderNumber === orderNumber);
  }

  // Fair Selection Helpers
  function getEligibleEmployees() {
    return state.employees.filter(
      (e) => e.status === "Available" && e.shiftState === "On Shift"
    );
  }

  function selectFairEmployee() {
    const eligible = getEligibleEmployees();
    if (eligible.length === 0) return null;
    return [...eligible].sort((a, b) => {
      if (a.dailyTaskCount !== b.dailyTaskCount) return a.dailyTaskCount - b.dailyTaskCount;
      if (a.lastFinishedAt !== b.lastFinishedAt) return a.lastFinishedAt - b.lastFinishedAt;
      return a.id - b.id;
    })[0];
  }

  function selectFairMachine(type) {
    const available = state.machines.filter(
      (m) => m.type === type && m.status === "Available"
    );
    if (available.length === 0) return null;
    return [...available].sort((a, b) => {
      if (a.dailyUsageCount !== b.dailyUsageCount) return a.dailyUsageCount - b.dailyUsageCount;
      if (a.lastUsedAt !== b.lastUsedAt) return a.lastUsedAt - b.lastUsedAt;
      return a.id - b.id;
    })[0];
  }

  function startTaskStageTimer(task, stage) {
    const targetSec = FIXED_STAGE_DURATIONS[stage] || 30 * 60;
    task.activeStageTimer = {
      stage,
      startedAt: Date.now(),
      targetSec,
      alertedTimeUp: false,
    };
  }

  function stopTaskStageTimer(task, stage) {
    if (!task) return 0;
    let elapsedMs = 0;
    if (task.activeStageTimer && task.activeStageTimer.stage === stage) {
      elapsedMs = Math.max(0, Date.now() - task.activeStageTimer.startedAt);
      if (!task.stageHistory) task.stageHistory = { WASH: 0, DRY: 0, FOLD: 0 };
      task.stageHistory[stage] = (task.stageHistory[stage] || 0) + elapsedMs;
      task.activeStageTimer = null;
    }
    return elapsedMs;
  }

  function addLog(task, stage, empId, machineId, notes) {
    state.activityLog.unshift({
      logId: state.nextLogId++,
      taskId: task.id,
      taskTitle: `${task.orderNumber} — ${task.title}`,
      stage,
      employeeId: empId,
      machineId,
      startTime: Date.now(),
      finishTime: null,
      durationMs: null,
      notes,
    });
  }

  function closeOpenLog(taskId, stage, noteSuffix) {
    const log = state.activityLog.find(
      (l) => l.taskId === taskId && l.stage === stage && l.finishTime === null
    );
    const task = getTask(taskId);
    const timerElapsed = stopTaskStageTimer(task, stage);

    if (log) {
      const now = Date.now();
      log.finishTime = now;
      log.durationMs = Math.max(timerElapsed, now - log.startTime);
      if (noteSuffix) {
        log.notes = log.notes ? `${log.notes} | ${noteSuffix}` : noteSuffix;
      }
    }
  }

  function enqueue(queueArr, taskId, stage, isPriority = false) {
    if (queueArr.some((q) => q.taskId === taskId)) return;
    const entry = {
      taskId,
      stage,
      enqueuedAt: Date.now(),
      priorityPosition: isPriority ? 0 : 1,
      supervisorAlerted: false,
    };
    if (isPriority) {
      let insertIdx = 0;
      while (insertIdx < queueArr.length && queueArr[insertIdx].priorityPosition === 0) {
        insertIdx++;
      }
      queueArr.splice(insertIdx, 0, entry);
    } else {
      queueArr.push(entry);
    }
  }

  function resortExecutionQueues() {
    [state.washerQueue, state.dryerQueue, state.employeeQueue].forEach((qArr) => {
      qArr.sort((a, b) => {
        if (a.priorityPosition !== b.priorityPosition) {
          return a.priorityPosition - b.priorityPosition;
        }
        const tA = getTask(a.taskId);
        const tB = getTask(b.taskId);
        if (tA && tB && tA.createdAt !== tB.createdAt) {
          return tA.createdAt - tB.createdAt;
        }
        return (a.taskId || 0) - (b.taskId || 0);
      });
    });
  }

  // Stage 1: Washing
  function tryStartWashing(task, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    const washer = selectFairMachine("Washer");
    if (!washer) {
      enqueue(state.washerQueue, task.id, "WASH", priority);
      showToast(`All 4 washers busy. Task #${task.id} queued (Batch #${task.batchNumber}).`, "warning");
      return;
    }

    const emp = selectFairEmployee();
    if (!emp) {
      enqueue(state.employeeQueue, task.id, "WASH", priority);
      showToast(`All 3 employees busy. Task #${task.id} added to Employee Queue.`, "warning");
      return;
    }

    task.status = "Washing";
    task.assignedMachineId = washer.id;
    task.assignedEmployeeId = emp.id;
    startTaskStageTimer(task, "WASH");

    washer.status = "In Use";
    washer.currentTaskId = task.id;
    washer.dailyUsageCount += 1;

    emp.dailyTaskCount += 1;
    emp.lastFinishedAt = Date.now();

    addLog(task, "WASH", emp.id, washer.id, `Loaded ${task.loadKg} kg into ${washer.name} (Batch #${task.batchNumber})`);
    showToast(`Notification to ${emp.name}: Load ${task.orderNumber} (#${task.id}) into ${washer.name}.`, "success");
  }

  // Stage 2: Drying
  function tryStartDrying(task, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    const dryer = selectFairMachine("Dryer");
    if (!dryer) {
      enqueue(state.dryerQueue, task.id, "DRY", priority);
      showToast(`All 4 dryers busy. Task #${task.id} added to Dryer Queue.`, "warning");
      return;
    }

    const emp = selectFairEmployee();
    if (!emp) {
      enqueue(state.employeeQueue, task.id, "DRY", priority);
      showToast(`All 3 employees busy. Task #${task.id} waiting for transfer to Dryer.`, "warning");
      return;
    }

    task.status = "Drying";
    task.assignedMachineId = dryer.id;
    task.assignedEmployeeId = emp.id;
    startTaskStageTimer(task, "DRY");

    dryer.status = "In Use";
    dryer.currentTaskId = task.id;
    dryer.dailyUsageCount += 1;

    emp.dailyTaskCount += 1;
    emp.lastFinishedAt = Date.now();

    addLog(task, "DRY", emp.id, dryer.id, `Transferred ${task.loadKg} kg to ${dryer.name}`);
    showToast(`Notification to ${emp.name}: Move ${task.orderNumber} (#${task.id}) to ${dryer.name}.`, "success");
  }

  // Stage 3: Folding / Packing
  function tryStartFolding(task, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    const emp = selectFairEmployee();
    if (!emp) {
      enqueue(state.employeeQueue, task.id, "FOLD", priority);
      showToast(`All 3 employees busy. Task #${task.id} waiting in Employee Queue for folding.`, "warning");
      return;
    }

    task.status = "Folding/Packing";
    task.assignedMachineId = null;
    task.assignedEmployeeId = emp.id;
    startTaskStageTimer(task, "FOLD");

    emp.status = "Unavailable";
    emp.activeTaskId = task.id;
    emp.dailyTaskCount += 1;

    addLog(task, "FOLD", emp.id, null, `${emp.name} folding & packing (${task.loadKg} kg)`);
    showToast(`Notification to ${emp.name}: Fold & pack ${task.orderNumber} (#${task.id}).`, "success");
  }

  function finishMachineStage(machineId) {
    const machine = getMachine(machineId);
    if (!machine || machine.status !== "In Use" || !machine.currentTaskId) return;

    const task = getTask(machine.currentTaskId);
    const completedStage = machine.type === "Washer" ? "WASH" : "DRY";

    closeOpenLog(task.id, completedStage, `${machine.name} finished`);

    machine.status = "Available";
    machine.currentTaskId = null;
    machine.lastUsedAt = Date.now();

    showToast(`${machine.name} finished Task #${task.id} and is now Available.`, "info");

    if (machine.type === "Washer" && state.washerQueue.length > 0) {
      const nextEntry = state.washerQueue.shift();
      const nextTask = getTask(nextEntry.taskId);
      if (nextTask) tryStartWashing(nextTask);
    } else if (machine.type === "Dryer" && state.dryerQueue.length > 0) {
      const nextEntry = state.dryerQueue.shift();
      const nextTask = getTask(nextEntry.taskId);
      if (nextTask) tryStartDrying(nextTask);
    }

    if (task) {
      task.assignedMachineId = null;
      if (completedStage === "WASH") {
        tryStartDrying(task);
        if (state.activeView === "board" && !state.wallboardMode) state.taskFilter = "Drying";
      } else {
        tryStartFolding(task);
        if (state.activeView === "board" && !state.wallboardMode) state.taskFilter = "Folding/Packing";
      }
    }

    saveState();
    render();
  }

  function dispatchFromEmployeeQueue() {
    if (state.employeeQueue.length === 0) return;
    if (getEligibleEmployees().length === 0) return;

    const nextEntry = state.employeeQueue.shift();
    const task = getTask(nextEntry.taskId);
    if (!task) return;

    if (nextEntry.stage === "WASH") tryStartWashing(task);
    else if (nextEntry.stage === "DRY") tryStartDrying(task);
    else tryStartFolding(task);
  }

  function createOrderAndScheduleTasks(
    customerName,
    title,
    details,
    totalKg,
    addonFee,
    isRush,
    createdById,
    washTargetSec,
    dryTargetSec,
    foldTargetSec
  ) {
    const orderNumber = `ORD-${state.nextOrderNum++}`;
    const cleanCustomer = customerName.trim();
    const custKey = normalizeCustomerKey(cleanCustomer);
    const existingCustomerOrders = state.orders.filter(
      (o) => normalizeCustomerKey(o.customerName) === custKey
    ).length;
    const customerOrderSeq = existingCustomerOrders + 1;

    const loads = splitIntoLoads(totalKg);
    const addon = Math.max(0, Number(addonFee) || 0);
    const orderTotalPrice = Number(totalKg) * PRICE_PER_KG + addon;
    const baseCreatedAt = Date.now();

    const targetDurations = { ...FIXED_STAGE_DURATIONS };

    const order = {
      orderNumber,
      customerName: cleanCustomer,
      customerOrderSeq,
      title: title.trim(),
      details: details.trim(),
      totalKg: Number(totalKg),
      totalLoads: loads.length,
      addonFee: addon,
      totalPrice: orderTotalPrice,
      isPaid: false,
      isRush: Boolean(isRush),
      createdAt: baseCreatedAt,
      taskIds: [],
    };

    loads.forEach((loadKg, idx) => {
      const taskId = state.nextTaskId++;
      const batchInfo = assignLoadToBatch(taskId);
      const task = {
        id: taskId,
        orderNumber,
        customerName: order.customerName,
        customerOrderSeq,
        title: order.title,
        details: order.details,
        loadNumber: idx + 1,
        totalLoads: loads.length,
        loadKg,
        loadPrice: loadKg * PRICE_PER_KG,
        orderTotalKg: order.totalKg,
        orderTotalPrice,
        batchNumber: batchInfo.batchNumber,
        slotInBatch: batchInfo.slotInBatch,
        isRush: order.isRush,
        status: "Pending",
        targetDurations: { ...targetDurations },
        activeStageTimer: null,
        stageHistory: { WASH: 0, DRY: 0, FOLD: 0 },
        assignedEmployeeId: null,
        assignedMachineId: null,
        createdByEmployeeId: Number(createdById),
        createdAt: baseCreatedAt + idx,
        completedAt: null,
      };
      order.taskIds.push(task.id);
      state.tasks.push(task);
      tryStartWashing(task);
    });

    state.orders.push(order);

    if (loads.length > 1) {
      showToast(
        `${orderNumber} (${totalKg} kg) split into ${loads.length} loads (1→${loads.length}). Total: ${formatPeso(orderTotalPrice)}.`,
        "info"
      );
    }

    saveState();
    render();
  }

  function promoteOrderToRush(orderNumber) {
    const order = getOrder(orderNumber);
    if (!order || order.isRush) return;

    order.isRush = true;
    order.addonFee = (order.addonFee || 0) + RUSH_FEE;
    order.totalPrice = order.totalKg * PRICE_PER_KG + order.addonFee;

    order.taskIds.forEach((tid) => {
      const t = getTask(tid);
      if (t) {
        t.isRush = true;
        t.orderTotalPrice = order.totalPrice;
      }
      [state.washerQueue, state.dryerQueue, state.employeeQueue].forEach((qArr) => {
        const qEntry = qArr.find((q) => q.taskId === tid);
        if (qEntry) qEntry.priorityPosition = 0;
      });
    });

    resortExecutionQueues();
    showToast(
      `${order.orderNumber} upgraded to RUSH (+${formatPeso(RUSH_FEE)}) and moved to priority front of queue!`,
      "warning"
    );

    saveState();
    render();
  }

  function completeFoldingTask(employeeId) {
    const emp = getEmployee(employeeId);
    if (!emp || !emp.activeTaskId) return;

    const task = getTask(emp.activeTaskId);
    if (!task) return;

    const now = Date.now();
    task.status = "Completed";
    task.completedAt = now;
    closeOpenLog(task.id, "FOLD", "Completed");

    emp.activeTaskId = null;
    emp.lastFinishedAt = now;
    emp.status = "Available";

    showToast(`${emp.name} completed ${task.orderNumber} (#${task.id})!`, "success");
    if (state.activeView === "board" && !state.wallboardMode) state.taskFilter = "Completed";
    dispatchFromEmployeeQueue();

    if (state.employeeQueue.length === 0) {
      alertBanner.classList.add("hidden");
    }

    saveState();
    render();
  }

  function handleShiftChange(employeeId, newShiftState) {
    const emp = getEmployee(employeeId);
    if (!emp) return;
    emp.shiftState = newShiftState;
    if (newShiftState === "On Shift" && emp.status === "Available") {
      dispatchFromEmployeeQueue();
    }
    saveState();
    render();
  }

  function handleEmployeeOfflineMidTask(employeeId) {
    const emp = getEmployee(employeeId);
    if (!emp || !emp.activeTaskId) return;
    const task = getTask(emp.activeTaskId);
    if (!task) return;

    closeOpenLog(task.id, "FOLD", `Interrupted: ${emp.name} went offline`);
    emp.activeTaskId = null;
    emp.status = "Available";
    emp.shiftState = "Off Shift";

    task.assignedEmployeeId = null;
    task.status = "Pending";
    tryStartFolding(task, true);

    saveState();
    render();
  }

  function toggleMachineOutOfService(machineId) {
    const machine = getMachine(machineId);
    if (!machine) return;

    if (machine.status === "Out of Service") {
      machine.status = "Available";
      showToast(`${machine.name} restored to Available.`, "success");
      if (machine.type === "Washer" && state.washerQueue.length > 0) {
        const next = state.washerQueue.shift();
        const t = getTask(next.taskId);
        if (t) tryStartWashing(t);
      } else if (machine.type === "Dryer" && state.dryerQueue.length > 0) {
        const next = state.dryerQueue.shift();
        const t = getTask(next.taskId);
        if (t) tryStartDrying(t);
      }
    } else if (machine.status === "Available") {
      machine.status = "Out of Service";
      showToast(`${machine.name} marked Out of Service.`, "warning");
    } else if (machine.status === "In Use") {
      const task = getTask(machine.currentTaskId);
      const stage = machine.type === "Washer" ? "WASH" : "DRY";
      machine.status = "Out of Service";
      machine.currentTaskId = null;

      if (task) {
        closeOpenLog(task.id, stage, `Breakdown: ${machine.name} Out of Service`);
        task.assignedMachineId = null;
        task.status = "Pending";
        showToast(`${machine.name} broke down! Reassigning Task #${task.id}.`, "warning");
        if (stage === "WASH") tryStartWashing(task, true);
        else tryStartDrying(task, true);
      }
    }

    saveState();
    render();
  }

  function toggleOrderPaid(orderNumber) {
    const order = getOrder(orderNumber);
    if (!order) return;
    order.isPaid = !order.isPaid;
    showToast(`${order.orderNumber} marked as ${order.isPaid ? "Paid" : "Unpaid"}.`, "info");
    saveState();
    render();
  }

  function getOrderStageTotals(order) {
    const totals = { WASH: 0, DRY: 0, FOLD: 0 };
    order.taskIds.forEach((tid) => {
      const t = getTask(tid);
      if (!t || !t.stageHistory) return;
      totals.WASH += t.stageHistory.WASH || 0;
      totals.DRY += t.stageHistory.DRY || 0;
      totals.FOLD += t.stageHistory.FOLD || 0;
    });
    return totals;
  }

  function openReceiptModal(orderNumber) {
    const order = getOrder(orderNumber);
    if (!order) return;
    const baseAmount = order.totalKg * PRICE_PER_KG;
    const totals = getOrderStageTotals(order);
    const totalStepMs = totals.WASH + totals.DRY + totals.FOLD;

    receiptBody.innerHTML = `
      <div class="receipt-center">
        <strong>WASH 'N' DRY LAUNDRY SERVICES</strong><br/>
        <span>Official Claim Stub &amp; Receipt</span>
      </div>
      <div class="receipt-line"></div>
      <div class="receipt-row"><span>Order No:</span><strong>${escapeHtml(order.orderNumber)} ${order.isRush ? "(RUSH)" : ""}</strong></div>
      <div class="receipt-row"><span>Customer:</span><strong>${escapeHtml(order.customerName)} (Order #${order.customerOrderSeq || 1})</strong></div>
      <div class="receipt-row"><span>Date:</span><span>${formatDateTime(order.createdAt)}</span></div>
      <div class="receipt-line"></div>
      <div class="receipt-row"><span>Service:</span><span>${escapeHtml(order.title)}</span></div>
      <div class="receipt-row"><span>Weight (${order.totalLoads} load${order.totalLoads > 1 ? "s" : ""}):</span><span>${order.totalKg} kg x ${formatPeso(PRICE_PER_KG)}</span></div>
      <div class="receipt-row"><span>Laundry Subtotal:</span><span>${formatPeso(baseAmount)}</span></div>
      ${order.addonFee > 0 ? `<div class="receipt-row"><span>Add-on / Rush Fee:</span><span>${formatPeso(order.addonFee)}</span></div>` : ""}
      <div class="receipt-line"></div>
      <div class="receipt-row"><span>Washing Duration:</span><span>${totals.WASH > 0 ? formatDuration(totals.WASH) : "Pending"}</span></div>
      <div class="receipt-row"><span>Drying Duration:</span><span>${totals.DRY > 0 ? formatDuration(totals.DRY) : "Pending"}</span></div>
      <div class="receipt-row"><span>Folding Duration:</span><span>${totals.FOLD > 0 ? formatDuration(totals.FOLD) : "Pending"}</span></div>
      <div class="receipt-row"><span>Total Activity Time:</span><strong>${totalStepMs > 0 ? formatDuration(totalStepMs) : "In Progress"}</strong></div>
      <div class="receipt-line"></div>
      <div class="receipt-row"><strong>TOTAL:</strong><strong>${formatPeso(order.totalPrice)}</strong></div>
      <div class="receipt-row"><span>Payment Status:</span><strong>${order.isPaid ? "PAID" : "UNPAID"}</strong></div>
      <div class="receipt-line"></div>
      <div class="receipt-center" style="font-size:0.75rem;">
        Thank you for trusting Wash 'N' Dry!<br/>
        Please present this stub upon pickup.
      </div>
    `;
    receiptModal.classList.remove("hidden");
  }

  function exportCsv(filename, headers, rows) {
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const csv = [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function endOfDayReset() {
    if (!window.confirm("Reset today's employee and machine usage counters to 0? (Orders and history will be kept.)")) {
      return;
    }
    state.employees.forEach((e) => { e.dailyTaskCount = 0; });
    state.machines.forEach((m) => { m.dailyUsageCount = 0; });
    showToast("Daily employee and machine counters reset for a new shift.", "info");
    saveState();
    render();
  }

  // Supervisor Manual Override
  function openOverrideModal(taskId) {
    const task = getTask(taskId);
    if (!task || task.status === "Completed" || task.status === "Pending") return;

    overrideTargetTaskId = task.id;
    overrideTaskInfo.textContent = `${task.orderNumber} (#${task.id}): "${task.title}" (Stage: ${task.status})`;

    const isMachineStage = task.status === "Washing" || task.status === "Drying";
    overrideEmployeeGroup.classList.toggle("hidden", isMachineStage);
    overrideMachineGroup.classList.toggle("hidden", !isMachineStage);

    if (isMachineStage) {
      const mType = task.status === "Washing" ? "Washer" : "Dryer";
      const candidates = state.machines.filter((m) => m.type === mType && m.status !== "Out of Service");
      overrideMachineSelect.innerHTML = candidates
        .map((m) => `<option value="${m.id}">${m.name} (${m.status})</option>`)
        .join("");
      if (task.assignedMachineId) overrideMachineSelect.value = String(task.assignedMachineId);
    } else {
      overrideEmployeeSelect.value = String(
        state.employees.find((e) => e.id !== task.assignedEmployeeId)?.id || 1
      );
    }

    overrideModal.classList.remove("hidden");
  }

  function confirmOverride() {
    const task = getTask(overrideTargetTaskId);
    const reason = overrideReasonInput.value.trim() || "Supervisor manual override";
    if (!task) {
      overrideModal.classList.add("hidden");
      return;
    }

    if (task.status === "Washing" || task.status === "Drying") {
      const newMachine = getMachine(overrideMachineSelect.value);
      const oldMachine = getMachine(task.assignedMachineId);
      if (!newMachine || newMachine.id === oldMachine?.id) {
        overrideModal.classList.add("hidden");
        return;
      }
      if (newMachine.status === "In Use") {
        showToast(`${newMachine.name} is currently In Use. Pick an Available machine.`, "warning");
        return;
      }

      const stage = task.status === "Washing" ? "WASH" : "DRY";
      if (oldMachine) {
        oldMachine.status = "Available";
        oldMachine.currentTaskId = null;
      }
      closeOpenLog(task.id, stage, `Overridden to ${newMachine.name}: ${reason}`);

      task.assignedMachineId = newMachine.id;
      startTaskStageTimer(task, stage);
      newMachine.status = "In Use";
      newMachine.currentTaskId = task.id;
      newMachine.dailyUsageCount += 1;

      addLog(task, stage, task.assignedEmployeeId, newMachine.id, `Manual Override: ${reason}`);
      showToast(`Task #${task.id} moved to ${newMachine.name}.`, "success");
    } else if (task.status === "Folding/Packing") {
      const newEmp = getEmployee(overrideEmployeeSelect.value);
      const oldEmp = getEmployee(task.assignedEmployeeId);
      if (!newEmp || newEmp.id === oldEmp?.id) {
        overrideModal.classList.add("hidden");
        return;
      }

      if (oldEmp) {
        closeOpenLog(task.id, "FOLD", `Overridden to ${newEmp.name}: ${reason}`);
        oldEmp.activeTaskId = null;
        oldEmp.status = "Available";
      }

      if (newEmp.activeTaskId) {
        const displaced = getTask(newEmp.activeTaskId);
        if (displaced) {
          closeOpenLog(displaced.id, "FOLD", "Displaced by supervisor override");
          displaced.assignedEmployeeId = null;
          displaced.status = "Pending";
          enqueue(state.employeeQueue, displaced.id, "FOLD", true);
        }
        newEmp.activeTaskId = null;
        newEmp.status = "Available";
      }

      if (newEmp.shiftState !== "On Shift") newEmp.shiftState = "On Shift";

      task.assignedEmployeeId = newEmp.id;
      startTaskStageTimer(task, "FOLD");
      newEmp.status = "Unavailable";
      newEmp.activeTaskId = task.id;
      newEmp.dailyTaskCount += 1;

      addLog(task, "FOLD", newEmp.id, null, `Manual Override: ${reason}`);
      showToast(`Notification to ${newEmp.name}: Task #${task.id} reassigned to you.`, "success");
    }

    overrideModal.classList.add("hidden");
    overrideTargetTaskId = null;
    saveState();
    render();
  }

  // View-Only Sorting Helpers
  function compareItems(a, b, sortBy, sortDir, getStatusFn) {
    const dir = sortDir === "desc" ? -1 : 1;
    let cmp = 0;

    if (sortBy === "priority") {
      const rushA = a.isRush ? 0 : 1;
      const rushB = b.isRush ? 0 : 1;
      if (rushA !== rushB) cmp = rushA - rushB;
      else if (a.createdAt !== b.createdAt) cmp = a.createdAt - b.createdAt;
      else cmp = (a.id || 0) - (b.id || 0);
    } else if (sortBy === "date") {
      if (a.createdAt !== b.createdAt) cmp = a.createdAt - b.createdAt;
      else cmp = (a.id || 0) - (b.id || 0);
    } else if (sortBy === "customer") {
      cmp = normalizeCustomerKey(a.customerName).localeCompare(normalizeCustomerKey(b.customerName));
      if (cmp === 0) cmp = a.createdAt - b.createdAt;
    } else if (sortBy === "status") {
      const rankA = getStatusFn(a);
      const rankB = getStatusFn(b);
      if (rankA !== rankB) cmp = rankA - rankB;
      else cmp = a.createdAt - b.createdAt;
    }

    return cmp * dir;
  }

  function getOrderStatusRank(order) {
    const orderTasks = order.taskIds.map((id) => getTask(id)).filter(Boolean);
    if (orderTasks.length === 0) return 1;
    if (orderTasks.every((t) => t.status === "Completed")) return 5;
    return Math.min(...orderTasks.map((t) => STATUS_RANK[t.status] || 1));
  }

  // Live 1-Second Tick
  function tick() {
    const now = Date.now();
    let stateChanged = false;

    state.tasks.forEach((task) => {
      if (!task.activeStageTimer) return;
      const elapsedSec = Math.floor((now - task.activeStageTimer.startedAt) / 1000);
      if (elapsedSec >= task.activeStageTimer.targetSec && !task.activeStageTimer.alertedTimeUp) {
        task.activeStageTimer.alertedTimeUp = true;
        stateChanged = true;
        showToast(
          `⏰ Time Up! ${task.orderNumber} (#${task.id}) finished target ${task.status} time. Click Done when ready.`,
          "warning"
        );
      }
    });

    // Update live timer badges on cards
    document.querySelectorAll("[data-live-timer-task]").forEach((badge) => {
      const task = getTask(badge.dataset.liveTimerTask);
      if (!task || !task.activeStageTimer) return;
      const info = formatLiveStageTimer(task.activeStageTimer);
      badge.textContent = info.text;
      badge.classList.toggle("is-overdue", info.isOverdue);
      const card = badge.closest(".task-card");
      if (card) card.classList.toggle("is-overdue", info.isOverdue);
    });

    // Update live timer pills in the floor strip
    document.querySelectorAll("[data-floor-timer-task]").forEach((span) => {
      const task = getTask(span.dataset.floorTimerTask);
      if (!task || !task.activeStageTimer) return;
      const info = formatLiveStageTimer(task.activeStageTimer);
      span.textContent = info.shortText;
    });

    if (state.employeeQueue.length > 0 && getEligibleEmployees().length === 0) {
      const thresholdMs = (Number(state.waitThresholdSec) || 20) * 1000;
      const oldest = state.employeeQueue[0];
      if (now - oldest.enqueuedAt >= thresholdMs && !oldest.supervisorAlerted) {
        oldest.supervisorAlerted = true;
        stateChanged = true;
        alertText.textContent = `All 3 employees have been unavailable for over ${state.waitThresholdSec}s. ${state.employeeQueue.length} task(s) waiting.`;
        alertBanner.classList.remove("hidden");
        showToast("Supervisor Alert: All employees busy too long!", "warning");
      }
    }

    if (stateChanged) saveState();
  }

  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
    ["board", "employees", "machines", "queue", "orders", "reports", "log"].forEach((v) => {
      const el = document.getElementById(`view-${v}`);
      if (el) el.classList.toggle("hidden", v !== viewName);
    });
    if (viewName === "log") bellDot.classList.add("hidden");
    saveState(false);
  }

  function syncSortToolbarUI() {
    const b = state.sortSettings.board;
    const q = state.sortSettings.queue;
    const o = state.sortSettings.orders;

    boardSortBy.value = b.by;
    boardSortDir.textContent = b.dir === "asc" ? "↑ Asc (1→5)" : "↓ Desc (5→1)";

    queueSortBy.value = q.by;
    queueSortDir.textContent = q.dir === "asc" ? "↑ Asc (1→5)" : "↓ Desc (5→1)";

    ordersSortBy.value = o.by;
    ordersSortDir.textContent = o.dir === "asc" ? "↑ Asc (1→5)" : "↓ Desc (5→1)";
    btnGroupCustomer.classList.toggle("btn-active-toggle", Boolean(o.groupByCustomer));
    btnWallboardToggle.classList.toggle("btn-active-toggle", Boolean(state.wallboardMode));
    btnWallboardToggle.textContent = state.wallboardMode ? "✓ 3-Column Wallboard" : "3-Column Wallboard";
  }

  // Rendering: Sidebar & Live Shop Floor Strip
  function renderSidebarAndFloor() {
    if (state.taskFilter === "all") state.taskFilter = "Washing";
    countPending.textContent = state.tasks.filter((t) => t.status === "Pending").length;
    countWashing.textContent = state.tasks.filter((t) => t.status === "Washing").length;
    countDrying.textContent = state.tasks.filter((t) => t.status === "Drying").length;
    countFolding.textContent = state.tasks.filter((t) => t.status === "Folding/Packing").length;
    countCompleted.textContent = state.tasks.filter((t) => t.status === "Completed").length;

    document.querySelectorAll("#sidebar-filters .step-pill").forEach((pill) => {
      pill.classList.toggle(
        "active",
        !state.wallboardMode && pill.dataset.filter === state.taskFilter
      );
    });

    // Sidebar Active Batch Meter
    const activeBatch = state.batches[state.batches.length - 1];
    const used = activeBatch ? activeBatch.taskIds.length : 0;
    const pct = Math.min(100, (used / MAX_LOADS_PER_BATCH) * 100);
    sidebarBatches.innerHTML = `
      <div class="batch-card ${used >= MAX_LOADS_PER_BATCH ? "is-full" : ""}">
        <div class="batch-top">
          <span>Batch #${activeBatch ? activeBatch.batchNumber : 1}</span>
          <span>${used} / ${MAX_LOADS_PER_BATCH}</span>
        </div>
        <div class="batch-bar">
          <div class="batch-bar-fill" style="width:${pct}%"></div>
        </div>
      </div>
    `;

    // Live Shop Floor Strip
    const staffPills = state.employees
      .map((emp) => {
        let cls = emp.status === "Available" ? "fp-free" : "fp-busy";
        let stateLabel = emp.status === "Available" ? "Free" : "Folding";
        if (emp.shiftState !== "On Shift") {
          cls = "fp-out";
          stateLabel = emp.shiftState;
        }
        return `<span class="floor-pill ${cls}" data-goto-view="employees" title="${escapeHtml(emp.name)}">E${emp.id}: ${stateLabel}</span>`;
      })
      .join("");

    const machinePills = state.machines
      .map((m) => {
        const shortName = m.type === "Washer" ? `W${m.id}` : `D${m.id - 4}`;
        if (m.status === "Out of Service") {
          return `<span class="floor-pill fp-out" data-goto-view="machines" title="${escapeHtml(m.name)} Out of Service">${shortName}: Out</span>`;
        }
        if (m.status === "In Use" && m.currentTaskId) {
          const t = getTask(m.currentTaskId);
          const info = t && t.activeStageTimer ? formatLiveStageTimer(t.activeStageTimer) : { shortText: "Busy", isOverdue: false };
          const cls = info.isOverdue ? "fp-out" : m.type === "Washer" ? "fp-washing" : "fp-drying";
          return `<span class="floor-pill ${cls}" data-goto-view="machines" title="${escapeHtml(m.name)} — ${t ? escapeHtml(t.orderNumber) : ""}">${shortName}: <span data-floor-timer-task="${m.currentTaskId}">${info.shortText}</span></span>`;
        }
        return `<span class="floor-pill fp-free" data-goto-view="machines" title="${escapeHtml(m.name)} Available">${shortName}: Free</span>`;
      })
      .join("");

    floorStrip.innerHTML = `
      <div class="floor-group">
        <span class="floor-group-title">Staff:</span>
        ${staffPills}
      </div>
      <div class="floor-group">
        <span class="floor-group-title">Machines:</span>
        ${machinePills}
      </div>
    `;
  }

  // 3-Zone Laundry Claim Tag Card
  function renderTaskCard(task) {
    const emp = task.assignedEmployeeId ? getEmployee(task.assignedEmployeeId) : null;
    const machine = task.assignedMachineId ? getMachine(task.assignedMachineId) : null;

    let accentClass = "accent-pending";
    let pillClass = "pill-bg-pending";
    if (task.status === "Washing") { accentClass = "accent-washing"; pillClass = "pill-bg-washing"; }
    else if (task.status === "Drying") { accentClass = "accent-drying"; pillClass = "pill-bg-drying"; }
    else if (task.status === "Folding/Packing") { accentClass = "accent-folding"; pillClass = "pill-bg-folding"; }
    else if (task.status === "Completed") { accentClass = "accent-completed"; pillClass = "pill-bg-completed"; }

    const timerInfo = task.activeStageTimer ? formatLiveStageTimer(task.activeStageTimer) : null;
    const timerHtml = timerInfo
      ? `<span class="timer-badge ${timerInfo.isOverdue ? "is-overdue" : ""}" data-live-timer-task="${task.id}">${timerInfo.text}</span>`
      : `<span class="category-pill ${pillClass}">${task.status}</span>`;

    let resourceText = "Waiting in Queue";
    if (machine) resourceText = machine.name;
    else if (task.status === "Folding/Packing" && emp) resourceText = `${emp.name} (Folding)`;
    else if (task.status === "Completed") resourceText = `Completed at ${formatTime(task.completedAt)}`;

    let actionsHtml = "";
    if (task.status === "Washing" && machine) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-success btn-full" data-action="finish-machine" data-machine="${machine.id}">✓ Done Washing &rarr; Send to Dry</button>
          <div class="ticket-secondary-row">
            <button class="btn btn-soft btn-small" data-action="override" data-task="${task.id}">Reassign Machine</button>
            <button class="btn btn-outline-danger btn-small" data-action="breakdown" data-machine="${machine.id}">Breakdown</button>
          </div>
        </div>
      `;
    } else if (task.status === "Drying" && machine) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-success btn-full" data-action="finish-machine" data-machine="${machine.id}">✓ Done Drying &rarr; Send to Folding</button>
          <div class="ticket-secondary-row">
            <button class="btn btn-soft btn-small" data-action="override" data-task="${task.id}">Reassign Machine</button>
            <button class="btn btn-outline-danger btn-small" data-action="breakdown" data-machine="${machine.id}">Breakdown</button>
          </div>
        </div>
      `;
    } else if (task.status === "Folding/Packing" && emp) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-success btn-full" data-action="complete" data-emp="${emp.id}">✓ Complete Folding &amp; Pack</button>
          <div class="ticket-secondary-row">
            <button class="btn btn-soft btn-small" data-action="override" data-task="${task.id}">Reassign Staff</button>
            <button class="btn btn-outline-danger btn-small" data-action="offline" data-emp="${emp.id}">Staff Offline</button>
          </div>
        </div>
      `;
    } else if (task.status === "Pending" && !task.isRush) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-soft btn-full btn-small" data-action="make-rush" data-order="${escapeHtml(task.orderNumber)}">Promote to Rush (+₱150)</button>
        </div>
      `;
    }

    const hist = task.stageHistory || { WASH: 0, DRY: 0, FOLD: 0 };
    const histChips = [];
    if (hist.WASH > 0) histChips.push(`<span class="duration-chip">Wash: ${formatDuration(hist.WASH)}</span>`);
    if (hist.DRY > 0) histChips.push(`<span class="duration-chip">Dry: ${formatDuration(hist.DRY)}</span>`);
    if (hist.FOLD > 0) histChips.push(`<span class="duration-chip">Fold: ${formatDuration(hist.FOLD)}</span>`);

    return `
      <article class="task-card ${accentClass} ${timerInfo && timerInfo.isOverdue ? "is-overdue" : ""}">
        <div>
          <!-- Zone 1: Claim-Tag Header -->
          <div class="ticket-header">
            <div>
              <div class="ticket-order-meta">
                <span class="ticket-order-no">${escapeHtml(task.orderNumber)}</span>
                <span class="customer-seq-badge">Order #${task.customerOrderSeq || 1}</span>
                ${task.isRush ? `<span class="rush-badge">RUSH</span>` : ""}
              </div>
              <div class="ticket-customer">${escapeHtml(task.customerName)}</div>
            </div>
            <span class="price-badge">${formatPeso(task.loadPrice)}</span>
          </div>

          <div style="margin-top:8px;">
            <div class="ticket-service">#${task.id} — ${escapeHtml(task.title)}</div>
            <div class="ticket-notes">${escapeHtml(task.details)}</div>
          </div>

          <!-- Zone 2: Assignment & Live Timer Highlight Box -->
          <div class="ticket-assign-box" style="margin-top:10px;">
            <div class="ticket-assign-top">
              <div class="ticket-resource">
                ${machine ? `<img class="ticket-machine-thumb" src="${machine.type === "Washer" ? "washer.jpg" : "dryer.jpg"}" alt="${escapeHtml(machine.name)}" />` : ""}
                ${emp ? `<span class="avatar avatar-emp-${emp.id}" style="width:22px;height:22px;font-size:0.68rem;" title="${escapeHtml(emp.name)}">E${emp.id}</span>` : ""}
                <span>${escapeHtml(resourceText)}</span>
              </div>
              ${timerHtml}
            </div>
            <div class="ticket-load-row">
              <span>Load <strong>${task.loadNumber}/${task.totalLoads}</strong> • <strong>${task.loadKg} kg</strong></span>
              <span class="batch-badge">Batch #${task.batchNumber || 1} (${task.slotInBatch || 1}/10)</span>
            </div>
            ${histChips.length > 0 ? `<div class="duration-chips">${histChips.join("")}</div>` : ""}
          </div>
        </div>

        <!-- Zone 3: Safe Primary & Secondary Actions -->
        ${actionsHtml}
      </article>
    `;
  }

  function matchesSearchQuery(task, query) {
    if (!query) return true;
    const emp = task.assignedEmployeeId ? getEmployee(task.assignedEmployeeId) : null;
    const m = task.assignedMachineId ? getMachine(task.assignedMachineId) : null;
    return (
      task.title.toLowerCase().includes(query) ||
      task.details.toLowerCase().includes(query) ||
      task.orderNumber.toLowerCase().includes(query) ||
      task.customerName.toLowerCase().includes(query) ||
      String(task.id).includes(query) ||
      `batch #${task.batchNumber}`.includes(query) ||
      (emp && emp.name.toLowerCase().includes(query)) ||
      (m && m.name.toLowerCase().includes(query))
    );
  }

  function renderBoard() {
    const query = state.searchQuery.trim().toLowerCase();
    const sortCfg = state.sortSettings.board;

    if (state.wallboardMode) {
      boardHeading.textContent = "Shop Wallboard";
      boardSubtitle.textContent = "Live side-by-side view of Washing, Drying, and Folding stages";
      btnOpenCreate.classList.remove("hidden");
      tasksGrid.classList.add("hidden");
      wallboardGrid.classList.remove("hidden");

      const stages = [
        { status: "Washing", title: "1. Wash (Washers 1–4)", pill: "pill-cyan" },
        { status: "Drying", title: "2. Dry (Dryers 1–4)", pill: "pill-orange" },
        { status: "Folding/Packing", title: "3. Folding (Staff 1–3)", pill: "pill-teal" },
      ];

      wallboardGrid.innerHTML = stages
        .map((st) => {
          const items = state.tasks
            .filter((t) => t.status === st.status && matchesSearchQuery(t, query))
            .sort((a, b) => compareItems(a, b, sortCfg.by, sortCfg.dir, (t) => STATUS_RANK[t.status] || 1));

          return `
            <section class="wallboard-col">
              <div class="wallboard-col-header">
                <h3>${st.title}</h3>
                <span class="count-pill ${st.pill}">${items.length}</span>
              </div>
              <div class="queue-list-col">
                ${
                  items.length > 0
                    ? items.map(renderTaskCard).join("")
                    : `<div class="empty-state" style="padding:22px;">No loads in ${escapeHtml(st.status)}</div>`
                }
              </div>
            </section>
          `;
        })
        .join("");
      return;
    }

    tasksGrid.classList.remove("hidden");
    wallboardGrid.classList.add("hidden");

    const headerMap = {
      Washing: { title: "Wash", sub: "Assigned to Washer 1–4" },
      Drying: { title: "Dry", sub: "Assigned to Dryer 1–4" },
      "Folding/Packing": { title: "Folding", sub: "Assigned to Employee 1–3" },
      Pending: { title: "Pending", sub: "Waiting in FCFS Queue" },
      Completed: { title: "Completed", sub: "Finished laundry loads" },
    };
    const meta = headerMap[state.taskFilter] || headerMap.Washing;
    boardHeading.textContent = meta.title;
    boardSubtitle.textContent = meta.sub;

    btnOpenCreate.classList.toggle("hidden", state.taskFilter !== "Washing");

    const filtered = state.tasks.filter(
      (task) => task.status === state.taskFilter && matchesSearchQuery(task, query)
    );

    const sorted = [...filtered].sort((a, b) =>
      compareItems(a, b, sortCfg.by, sortCfg.dir, (t) => STATUS_RANK[t.status] || 1)
    );

    if (sorted.length === 0) {
      tasksGrid.innerHTML = `<div class="empty-state">No tasks in <strong>${escapeHtml(meta.title)}</strong> right now.</div>`;
      return;
    }
    tasksGrid.innerHTML = sorted.map(renderTaskCard).join("");
  }

  function renderEmployeesView() {
    employeesGrid.innerHTML = state.employees
      .map((emp) => {
        const activeTask = emp.activeTaskId ? getTask(emp.activeTaskId) : null;
        const isSkipped = emp.shiftState !== "On Shift";
        const pillClass = emp.status === "Available" ? "pill-bg-completed" : "pill-bg-priority";
        const timerInfo = activeTask && activeTask.activeStageTimer ? formatLiveStageTimer(activeTask.activeStageTimer) : null;

        return `
          <div class="employee-card ${isSkipped ? "is-skipped" : ""}">
            <div class="employee-top">
              <div class="employee-name-wrap">
                <span class="avatar avatar-emp-${emp.id}">E${emp.id}</span>
                <span>${escapeHtml(emp.name)}</span>
              </div>
              <span class="category-pill ${pillClass}">${emp.status}</span>
            </div>
            <div class="employee-meta">
              <span>Daily Tasks: <strong>${emp.dailyTaskCount}</strong></span>
              <span>Last Finished: <strong>${formatTime(emp.lastFinishedAt)}</strong></span>
            </div>
            ${
              activeTask
                ? `
              <div class="active-task-box">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <span><strong>Folding:</strong> ${escapeHtml(activeTask.orderNumber)} (#${activeTask.id}) — ${escapeHtml(activeTask.customerName)}</span>
                  ${timerInfo ? `<span class="timer-badge ${timerInfo.isOverdue ? "is-overdue" : ""}" data-live-timer-task="${activeTask.id}">${timerInfo.text}</span>` : ""}
                </div>
                <div class="card-actions-bar">
                  <button class="btn btn-success btn-small" data-action="complete" data-emp="${emp.id}">✓ Complete Task</button>
                  <button class="btn btn-outline-danger btn-small" data-action="offline" data-emp="${emp.id}">Go Offline Mid-Task</button>
                </div>
              </div>
            `
                : `<div class="empty-state" style="padding:14px;">Available for loading or folding</div>`
            }
            <div class="employee-controls">
              <label for="shift-${emp.id}">Shift / Break State:</label>
              <select id="shift-${emp.id}" data-action="shift" data-emp="${emp.id}">
                <option value="On Shift" ${emp.shiftState === "On Shift" ? "selected" : ""}>On Shift</option>
                <option value="On Break" ${emp.shiftState === "On Break" ? "selected" : ""}>On Break (Skipped)</option>
                <option value="Off Shift" ${emp.shiftState === "Off Shift" ? "selected" : ""}>Off Shift (Skipped)</option>
              </select>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderMachineCard(m) {
    const task = m.currentTaskId ? getTask(m.currentTaskId) : null;
    let tileClass = "tile-available";
    let pillClass = "pill-tile-available";
    let label = "Available";
    let iconColor = "#475569";

    if (m.status === "In Use") {
      if (m.type === "Washer") {
        tileClass = "tile-washing";
        pillClass = "pill-tile-washing";
        label = "Washing";
        iconColor = "#1d4ed8";
      } else {
        tileClass = "tile-drying";
        pillClass = "pill-tile-drying";
        label = "Drying";
        iconColor = "#c2410c";
      }
    } else if (m.status === "Out of Service") {
      tileClass = "tile-out";
      pillClass = "pill-tile-out";
      label = "Out of Service";
      iconColor = "#be123c";
    }

    const timerInfo = task && task.activeStageTimer ? formatLiveStageTimer(task.activeStageTimer) : null;
    const imgSrc = m.type === "Washer" ? "washer.jpg" : "dryer.jpg";

    return `
      <div class="machine-tile ${tileClass}">
        <div class="machine-img-wrap">
          <img class="machine-img" src="${imgSrc}" alt="${escapeHtml(m.name)}" />
        </div>
        <span class="tile-machine-name">${escapeHtml(m.name)}</span>
        <span class="tile-status-pill ${pillClass}">${label}</span>
        <div class="task-id-label">Uses Today: <strong>${m.dailyUsageCount}</strong></div>
        ${
          m.status === "In Use" && task
            ? `
          <div class="task-id-label"><strong>${escapeHtml(task.orderNumber)}</strong> • ${escapeHtml(task.customerName)} (${task.loadKg} kg)</div>
          ${timerInfo ? `<span class="timer-badge ${timerInfo.isOverdue ? "is-overdue" : ""}" data-live-timer-task="${task.id}">${timerInfo.text}</span>` : ""}
          <div class="card-actions-bar" style="justify-content:center; width:100%;">
            <button class="btn btn-success btn-small" data-action="finish-machine" data-machine="${m.id}">✓ Done</button>
            <button class="btn btn-outline-danger btn-small" data-action="breakdown" data-machine="${m.id}">Breakdown</button>
          </div>
        `
            : `
          <div class="card-actions-bar" style="justify-content:center;">
            <button class="btn ${m.status === "Out of Service" ? "btn-success" : "btn-soft"} btn-small" data-action="breakdown" data-machine="${m.id}">
              ${m.status === "Out of Service" ? "Restore" : "Out of Service"}
            </button>
          </div>
        `
        }
      </div>
    `;
  }

  function renderMachinesView() {
    washersGrid.innerHTML = state.machines
      .filter((m) => m.type === "Washer")
      .map(renderMachineCard)
      .join("");
    dryersGrid.innerHTML = state.machines
      .filter((m) => m.type === "Dryer")
      .map(renderMachineCard)
      .join("");
  }

  function renderQueueList(arr, emptyText) {
    if (arr.length === 0) {
      return `<div class="empty-state" style="padding:18px;">${emptyText}</div>`;
    }

    const sortCfg = state.sortSettings.queue;
    const mapped = arr
      .map((entry, execIdx) => ({
        entry,
        execRank: execIdx + 1,
        task: getTask(entry.taskId),
      }))
      .filter((x) => Boolean(x.task));

    const sorted = [...mapped].sort((x, y) =>
      compareItems(x.task, y.task, sortCfg.by, sortCfg.dir, () =>
        x.entry.stage === "WASH" ? 1 : x.entry.stage === "DRY" ? 2 : 3
      )
    );

    return sorted
      .map(({ entry, execRank, task }) => {
        const isPriority = entry.priorityPosition === 0;
        return `
          <div class="task-card ${isPriority ? "accent-priority" : "accent-pending"}">
            <div class="ticket-header">
              <span class="category-pill ${isPriority ? "pill-bg-priority" : "pill-bg-pending"}">
                ${isPriority ? `Rush / Priority #${execRank}` : `Dispatch #${execRank}`}
              </span>
              <span class="batch-badge">Batch #${task.batchNumber || 1} (${task.slotInBatch || 1}/10)</span>
            </div>
            <div>
              <div class="task-id-label">${escapeHtml(task.orderNumber)} • Received ${formatTime(task.createdAt)}</div>
              <div class="ticket-customer">#${task.id} — ${escapeHtml(task.customerName)} (${task.loadKg} kg)</div>
              <div class="ticket-notes">${escapeHtml(task.title)}</div>
            </div>
            ${
              !task.isRush
                ? `<button class="btn btn-soft btn-small btn-full" data-action="make-rush" data-order="${escapeHtml(task.orderNumber)}">Promote to Rush (+₱150)</button>`
                : ""
            }
          </div>
        `;
      })
      .join("");
  }

  function renderQueuesView() {
    const total = state.washerQueue.length + state.dryerQueue.length + state.employeeQueue.length;
    queueCountBadge.textContent = `${total} Waiting`;
    washerQueueCount.textContent = state.washerQueue.length;
    dryerQueueCount.textContent = state.dryerQueue.length;
    employeeQueueCount.textContent = state.employeeQueue.length;

    batchesStrip.innerHTML = state.batches
      .map((b) => {
        const used = b.taskIds.length;
        const pct = Math.min(100, (used / MAX_LOADS_PER_BATCH) * 100);
        const completedInBatch = b.taskIds.filter((tid) => getTask(tid)?.status === "Completed").length;
        return `
          <div class="batch-card ${used >= MAX_LOADS_PER_BATCH ? "is-full" : ""}">
            <div class="batch-top">
              <span>Batch #${b.batchNumber}</span>
              <span>Loads: ${used} / ${MAX_LOADS_PER_BATCH}</span>
            </div>
            <div class="batch-bar">
              <div class="batch-bar-fill" style="width:${pct}%"></div>
            </div>
            <div class="task-id-label">${completedInBatch}/${used} loads completed</div>
          </div>
        `;
      })
      .join("");

    washerQueueList.innerHTML = renderQueueList(state.washerQueue, "No tasks waiting for a washer.");
    dryerQueueList.innerHTML = renderQueueList(state.dryerQueue, "No tasks waiting for a dryer.");
    employeeQueueList.innerHTML = renderQueueList(state.employeeQueue, "No tasks waiting for an employee.");
  }

  function renderSingleOrderCard(order) {
    const orderTasks = order.taskIds.map((id) => getTask(id)).filter(Boolean);
    const completedCount = orderTasks.filter((t) => t.status === "Completed").length;
    const isReady = completedCount === orderTasks.length && orderTasks.length > 0;
    const totals = getOrderStageTotals(order);
    const batchesUsed = [...new Set(orderTasks.map((t) => t.batchNumber || 1))].map((n) => `Batch #${n}`).join(", ");

    const durationSummary = [];
    if (totals.WASH > 0) durationSummary.push(`<span class="duration-chip">Wash: ${formatDuration(totals.WASH)}</span>`);
    if (totals.DRY > 0) durationSummary.push(`<span class="duration-chip">Dry: ${formatDuration(totals.DRY)}</span>`);
    if (totals.FOLD > 0) durationSummary.push(`<span class="duration-chip">Fold: ${formatDuration(totals.FOLD)}</span>`);

    return `
      <article class="task-card ${isReady ? "accent-completed" : "accent-washing"}">
        <div>
          <div class="ticket-header">
            <div class="ticket-order-meta">
              <span class="ticket-order-no">${escapeHtml(order.orderNumber)}</span>
              <span class="customer-seq-badge">Customer Order #${order.customerOrderSeq || 1}</span>
              ${order.isRush ? `<span class="rush-badge">RUSH</span>` : ""}
            </div>
            <span class="price-badge">${formatPeso(order.totalPrice)}</span>
          </div>

          <div class="ticket-customer">${escapeHtml(order.customerName)}</div>
          <div class="ticket-service">${escapeHtml(order.title)}</div>

          <div class="ticket-assign-box" style="margin-top:10px;">
            <div class="ticket-assign-top">
              <span class="category-pill ${isReady ? "pill-bg-completed" : "pill-bg-washing"}">
                ${isReady ? "✓ Ready for Pickup" : `${completedCount}/${orderTasks.length} Loads Done`}
              </span>
              ${batchesUsed ? `<span class="batch-badge">${batchesUsed}</span>` : ""}
            </div>
            <div class="ticket-load-row">
              <span><strong>${order.totalKg} kg</strong> (${order.totalLoads} load${order.totalLoads > 1 ? "s" : ""})</span>
              <span>${formatTime(order.createdAt)}</span>
            </div>
            ${order.addonFee > 0 ? `<div class="task-id-label">Add-on / Rush Fee: ${formatPeso(order.addonFee)}</div>` : ""}
            ${durationSummary.length > 0 ? `<div class="duration-chips">${durationSummary.join("")}</div>` : ""}
          </div>
        </div>

        <div class="ticket-actions">
          <div class="ticket-secondary-row">
            <button class="btn ${order.isPaid ? "btn-success" : "btn-soft"} btn-small" data-action="toggle-paid" data-order="${escapeHtml(order.orderNumber)}">
              ${order.isPaid ? "Paid ✓" : "Mark Paid"}
            </button>
            <button class="btn btn-soft btn-small" data-action="print-receipt" data-order="${escapeHtml(order.orderNumber)}">
              Receipt / Print
            </button>
          </div>
          ${
            !order.isRush && !isReady
              ? `<button class="btn btn-soft btn-small btn-full" data-action="make-rush" data-order="${escapeHtml(order.orderNumber)}">Promote to Rush (+₱150)</button>`
              : ""
          }
        </div>
      </article>
    `;
  }

  function renderOrdersView() {
    if (!state.orders || state.orders.length === 0) {
      ordersGrid.innerHTML = `<div class="empty-state">No customer orders yet. Click <strong>New Laundry Order</strong> to create one.</div>`;
      return;
    }

    const sortCfg = state.sortSettings.orders;

    if (sortCfg.groupByCustomer) {
      const groupsMap = new Map();
      state.orders.forEach((o) => {
        const key = normalizeCustomerKey(o.customerName);
        if (!groupsMap.has(key)) {
          groupsMap.set(key, { displayName: o.customerName, orders: [] });
        }
        groupsMap.get(key).orders.push(o);
      });

      const groups = [...groupsMap.values()];
      groups.sort((gA, gB) => {
        if (sortCfg.by === "customer") {
          const cmp = normalizeCustomerKey(gA.displayName).localeCompare(normalizeCustomerKey(gB.displayName));
          return sortCfg.dir === "desc" ? -cmp : cmp;
        }
        const firstA = gA.orders[0]?.createdAt || 0;
        const firstB = gB.orders[0]?.createdAt || 0;
        return sortCfg.dir === "desc" ? firstB - firstA : firstA - firstB;
      });

      ordersGrid.innerHTML = groups
        .map((g) => {
          const ascOrders = [...g.orders].sort((a, b) => a.createdAt - b.createdAt);
          return `
            <div class="customer-group-box">
              <div class="customer-group-header">
                <strong>${escapeHtml(g.displayName)}</strong>
                <span class="batch-badge">${ascOrders.length} Order${ascOrders.length > 1 ? "s" : ""} (Listed 1 → ${ascOrders.length})</span>
              </div>
              <div class="tasks-grid">
                ${ascOrders.map(renderSingleOrderCard).join("")}
              </div>
            </div>
          `;
        })
        .join("");
      return;
    }

    const sortedOrders = [...state.orders].sort((a, b) =>
      compareItems(a, b, sortCfg.by, sortCfg.dir, getOrderStatusRank)
    );
    ordersGrid.innerHTML = sortedOrders.map(renderSingleOrderCard).join("");
  }

  function renderReportsView() {
    const totalOrders = state.orders.length;
    const totalKg = state.orders.reduce((sum, o) => sum + o.totalKg, 0);
    const paidRev = state.orders.filter((o) => o.isPaid).reduce((sum, o) => sum + o.totalPrice, 0);
    const unpaidRev = state.orders.filter((o) => !o.isPaid).reduce((sum, o) => sum + o.totalPrice, 0);

    reportsKpis.innerHTML = `
      <div class="kpi-card">
        <span class="kpi-label">Total Orders &amp; Batches</span>
        <span class="kpi-value">${totalOrders} Orders</span>
        <span class="kpi-sub">${state.tasks.length} loads across ${state.batches.length} batch(es)</span>
      </div>
      <div class="kpi-card" style="border-top-color:var(--cyan);">
        <span class="kpi-label">Total Weight Processed</span>
        <span class="kpi-value">${totalKg} kg</span>
        <span class="kpi-sub">Rate: ${formatPeso(PRICE_PER_KG)} / kg</span>
      </div>
      <div class="kpi-card" style="border-top-color:var(--emerald);">
        <span class="kpi-label">Paid Revenue</span>
        <span class="kpi-value">${formatPeso(paidRev)}</span>
        <span class="kpi-sub">Collected today</span>
      </div>
      <div class="kpi-card" style="border-top-color:var(--amber);">
        <span class="kpi-label">Unpaid Balance</span>
        <span class="kpi-value">${formatPeso(unpaidRev)}</span>
        <span class="kpi-sub">Pending customer pickup</span>
      </div>
    `;

    const empRows = state.employees
      .map((e) => `<div class="side-emp-row"><span>${escapeHtml(e.name)}</span><strong>${e.dailyTaskCount} tasks</strong></div>`)
      .join("");
    const washerRows = state.machines
      .filter((m) => m.type === "Washer")
      .map((m) => `<div class="side-emp-row"><span>${escapeHtml(m.name)}</span><strong>${m.dailyUsageCount} uses</strong></div>`)
      .join("");
    const dryerRows = state.machines
      .filter((m) => m.type === "Dryer")
      .map((m) => `<div class="side-emp-row"><span>${escapeHtml(m.name)}</span><strong>${m.dailyUsageCount} uses</strong></div>`)
      .join("");

    reportsBreakdown.innerHTML = `
      <section class="queue-column">
        <div class="queue-col-header"><h3>Staff Workload</h3></div>
        <div class="queue-list-col">${empRows}</div>
      </section>
      <section class="queue-column">
        <div class="queue-col-header"><h3>Washer Utilization</h3></div>
        <div class="queue-list-col">${washerRows}</div>
      </section>
      <section class="queue-column">
        <div class="queue-col-header"><h3>Dryer Utilization</h3></div>
        <div class="queue-list-col">${dryerRows}</div>
      </section>
    `;
  }

  function renderActivityLog() {
    logCountBadge.textContent = `${state.activityLog.length} Entries`;
    if (state.activityLog.length === 0) {
      activityLogBody.innerHTML = `<tr><td colspan="9" style="text-align:center; color:var(--text-muted); padding:24px;">No activity logged yet.</td></tr>`;
      return;
    }

    activityLogBody.innerHTML = state.activityLog
      .map((log) => {
        const emp = log.employeeId ? getEmployee(log.employeeId) : null;
        const machine = log.machineId ? getMachine(log.machineId) : null;
        const durationLabel = log.finishTime
          ? formatDuration(log.durationMs ?? log.finishTime - log.startTime)
          : "Running...";
        return `
          <tr>
            <td>#${log.logId}</td>
            <td>#${log.taskId} (${escapeHtml(log.taskTitle)})</td>
            <td><span class="category-pill pill-bg-washing">${log.stage}</span></td>
            <td>${emp ? emp.name : "—"}</td>
            <td>${machine ? machine.name : "—"}</td>
            <td>${formatTime(log.startTime)}</td>
            <td>${formatTime(log.finishTime)}</td>
            <td><strong>${durationLabel}</strong></td>
            <td>${escapeHtml(log.notes)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function render() {
    waitThresholdInput.value = state.waitThresholdSec;
    soundToggleBtn.classList.toggle("is-muted", !state.soundEnabled);
    syncSortToolbarUI();
    switchView(state.activeView || "board");
    renderSidebarAndFloor();
    renderBoard();
    renderEmployeesView();
    renderMachinesView();
    renderQueuesView();
    renderOrdersView();
    renderReportsView();
    renderActivityLog();
  }

  // Mobile Drawer Controls
  const shopSidebar = document.getElementById("shop-sidebar");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const btnMobileMenu = document.getElementById("btn-mobile-menu");
  const btnCloseSidebar = document.getElementById("btn-close-sidebar");

  function openMobileDrawer() {
    if (shopSidebar) shopSidebar.classList.add("is-open");
    if (sidebarBackdrop) sidebarBackdrop.classList.remove("hidden");
  }

  function closeMobileDrawer() {
    if (shopSidebar) shopSidebar.classList.remove("is-open");
    if (sidebarBackdrop) sidebarBackdrop.classList.add("hidden");
  }

  if (btnMobileMenu) btnMobileMenu.addEventListener("click", openMobileDrawer);
  if (btnCloseSidebar) btnCloseSidebar.addEventListener("click", closeMobileDrawer);
  if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", closeMobileDrawer);

  // Event Listeners
  document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchView(btn.dataset.view);
      closeMobileDrawer();
    });
  });

  floorStrip.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-goto-view]");
    if (pill) switchView(pill.dataset.gotoView);
  });

  document.querySelectorAll("#sidebar-filters .step-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.wallboardMode = false;
      state.taskFilter = pill.dataset.filter;
      switchView("board");
      saveState(false);
      syncSortToolbarUI();
      renderSidebarAndFloor();
      renderBoard();
    });
  });

  btnWallboardToggle.addEventListener("click", () => {
    state.wallboardMode = !state.wallboardMode;
    saveState(false);
    syncSortToolbarUI();
    renderSidebarAndFloor();
    renderBoard();
  });

  // Sort Controls
  boardSortBy.addEventListener("change", () => {
    state.sortSettings.board.by = boardSortBy.value;
    saveState(false);
    renderBoard();
  });
  boardSortDir.addEventListener("click", () => {
    state.sortSettings.board.dir = state.sortSettings.board.dir === "asc" ? "desc" : "asc";
    saveState(false);
    syncSortToolbarUI();
    renderBoard();
  });

  queueSortBy.addEventListener("change", () => {
    state.sortSettings.queue.by = queueSortBy.value;
    saveState(false);
    renderQueuesView();
  });
  queueSortDir.addEventListener("click", () => {
    state.sortSettings.queue.dir = state.sortSettings.queue.dir === "asc" ? "desc" : "asc";
    saveState(false);
    syncSortToolbarUI();
    renderQueuesView();
  });

  ordersSortBy.addEventListener("change", () => {
    state.sortSettings.orders.by = ordersSortBy.value;
    saveState(false);
    renderOrdersView();
  });
  ordersSortDir.addEventListener("click", () => {
    state.sortSettings.orders.dir = state.sortSettings.orders.dir === "asc" ? "desc" : "asc";
    saveState(false);
    syncSortToolbarUI();
    renderOrdersView();
  });
  btnGroupCustomer.addEventListener("click", () => {
    state.sortSettings.orders.groupByCustomer = !state.sortSettings.orders.groupByCustomer;
    saveState(false);
    syncSortToolbarUI();
    renderOrdersView();
  });

  searchInput.addEventListener("input", () => {
    state.searchQuery = searchInput.value;
    renderBoard();
  });

  waitThresholdInput.addEventListener("change", () => {
    state.waitThresholdSec = Math.max(5, Number(waitThresholdInput.value) || 20);
    saveState();
  });

  soundToggleBtn.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    soundToggleBtn.classList.toggle("is-muted", !state.soundEnabled);
    saveState(false);
    showToast(`Sound alerts ${state.soundEnabled ? "enabled" : "muted"}.`, "info");
  });

  customerNameInput.addEventListener("input", updateOrderSummary);
  taskKgInput.addEventListener("input", updateOrderSummary);
  addonFeeInput.addEventListener("input", updateOrderSummary);
  isRushCheckbox.addEventListener("change", () => {
    if (isRushCheckbox.checked) {
      addonFeeInput.value = String(RUSH_FEE);
      addonFeeInput.readOnly = true;
    } else {
      addonFeeInput.readOnly = false;
      addonFeeInput.value = "0";
    }
    updateOrderSummary();
  });

  function openCreateModal() {
    closeMobileDrawer();
    orderNumberInput.value = `ORD-${state.nextOrderNum}`;
    updateOrderSummary();
    createModal.classList.remove("hidden");
    customerNameInput.focus();
  }
  function closeCreateModal() {
    createModal.classList.add("hidden");
  }

  document.getElementById("btn-rail-add").addEventListener("click", openCreateModal);
  document.getElementById("btn-open-create").addEventListener("click", openCreateModal);
  document.getElementById("btn-close-create").addEventListener("click", closeCreateModal);
  document.getElementById("btn-cancel-create").addEventListener("click", closeCreateModal);

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!customerNameInput.value.trim() || !taskTitleInput.value.trim() || !taskDetailsInput.value.trim()) return;
    createOrderAndScheduleTasks(
      customerNameInput.value,
      taskTitleInput.value,
      taskDetailsInput.value,
      taskKgInput.value,
      addonFeeInput.value,
      isRushCheckbox.checked,
      createdBySelect.value,
      targetWashInput.value,
      targetDryInput.value,
      targetFoldInput.value
    );
    customerNameInput.value = "";
    taskTitleInput.value = "";
    taskDetailsInput.value = "";
    taskKgInput.value = "6";
    addonFeeInput.value = "0";
    addonFeeInput.readOnly = false;
    isRushCheckbox.checked = false;
    closeCreateModal();
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "complete") completeFoldingTask(Number(btn.dataset.emp));
    else if (action === "offline") handleEmployeeOfflineMidTask(Number(btn.dataset.emp));
    else if (action === "override") openOverrideModal(Number(btn.dataset.task));
    else if (action === "finish-machine") finishMachineStage(Number(btn.dataset.machine));
    else if (action === "breakdown") toggleMachineOutOfService(Number(btn.dataset.machine));
    else if (action === "toggle-paid") toggleOrderPaid(btn.dataset.order);
    else if (action === "print-receipt") openReceiptModal(btn.dataset.order);
    else if (action === "make-rush") promoteOrderToRush(btn.dataset.order);
  });

  employeesGrid.addEventListener("change", (e) => {
    const select = e.target.closest("select[data-action='shift']");
    if (!select) return;
    handleShiftChange(Number(select.dataset.emp), select.value);
  });

  function closeOverrideModal() {
    overrideModal.classList.add("hidden");
    overrideTargetTaskId = null;
  }
  document.getElementById("btn-close-override").addEventListener("click", closeOverrideModal);
  document.getElementById("btn-cancel-override").addEventListener("click", closeOverrideModal);
  document.getElementById("btn-confirm-override").addEventListener("click", confirmOverride);

  function closeReceiptModal() {
    receiptModal.classList.add("hidden");
  }
  document.getElementById("btn-close-receipt").addEventListener("click", closeReceiptModal);
  document.getElementById("btn-cancel-receipt").addEventListener("click", closeReceiptModal);
  document.getElementById("btn-print-receipt").addEventListener("click", () => window.print());

  document.getElementById("btn-export-orders").addEventListener("click", () => {
    exportCsv(
      "wash_n_dry_orders.csv",
      ["Order No", "Customer", "Customer Order #", "Service", "Weight (kg)", "Loads", "Add-on (PHP)", "Total (PHP)", "Paid", "Rush", "Wash Time", "Dry Time", "Fold Time", "Created"],
      state.orders.map((o) => {
        const totals = getOrderStageTotals(o);
        return [
          o.orderNumber,
          o.customerName,
          o.customerOrderSeq || 1,
          o.title,
          o.totalKg,
          o.totalLoads,
          o.addonFee,
          o.totalPrice,
          o.isPaid ? "Paid" : "Unpaid",
          o.isRush ? "Yes" : "No",
          formatDuration(totals.WASH),
          formatDuration(totals.DRY),
          formatDuration(totals.FOLD),
          formatDateTime(o.createdAt),
        ];
      })
    );
  });

  document.getElementById("btn-export-log").addEventListener("click", () => {
    exportCsv(
      "wash_n_dry_activity_log.csv",
      ["Log #", "Task", "Stage", "Employee", "Machine", "Start Time", "Finish Time", "Duration", "Notes"],
      state.activityLog.map((l) => [
        l.logId,
        `#${l.taskId} ${l.taskTitle}`,
        l.stage,
        l.employeeId ? getEmployee(l.employeeId)?.name : "",
        l.machineId ? getMachine(l.machineId)?.name : "",
        formatDateTime(l.startTime),
        formatDateTime(l.finishTime),
        l.finishTime ? formatDuration(l.durationMs ?? l.finishTime - l.startTime) : "Running",
        l.notes,
      ])
    );
  });

  document.getElementById("btn-end-of-day").addEventListener("click", endOfDayReset);
  document.getElementById("btn-notif-bell").addEventListener("click", () => switchView("log"));
  document.getElementById("btn-dismiss-alert").addEventListener("click", () => {
    alertBanner.classList.add("hidden");
  });
  document.getElementById("btn-reset").addEventListener("click", () => {
    if (!window.confirm("Are you sure you want to reset the entire system? All orders, tasks, and activity logs will be cleared.")) {
      return;
    }
    state = defaultState();
    alertBanner.classList.add("hidden");
    bellDot.classList.add("hidden");
    saveState();
    render();
    showToast("System reset to initial state.", "info");
  });

  render();
  initCloudSync();
  setInterval(tick, 1000);

  const loadingScreen = document.getElementById("loading-screen");
  if (loadingScreen) {
    setTimeout(() => {
      loadingScreen.classList.add("is-done");
    }, 2500);
  }
})();
