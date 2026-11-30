(() => {
  "use strict";

  const STORAGE_KEY = "laundry_scheduler_state_v7";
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
  const CATEGORIES = ["Whites", "Colors", "Darks", "Delicates", "Heavy Items"];

  const FIXED_STAGE_DURATIONS = {
    SORT: 3 * 60,  // 3 minutes fixed
    WASH: 50 * 60, // 50 minutes fixed
    DRY: 40 * 60,  // 40 minutes fixed
    FOLD: 25 * 60, // 25 minutes fixed
    PACK: 5 * 60,  // 5 minutes fixed
  };

  const STATUS_RANK = {
    Received: 1,
    Sorting: 2,
    Washing: 3,
    Drying: 4,
    Folding: 5,
    Packing: 6,
    Ready: 7,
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
    taskFilter: "Sorting",
    wallboardMode: false,
    activeView: "board",
    searchQuery: "",
    sortSettings: {
      board: { by: "priority", dir: "asc" },
      queue: { by: "priority", dir: "asc" },
      orders: { by: "priority", dir: "asc", groupByCustomer: false },
    },
    batches: [],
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

  function normalizeLegacyState(st) {
    if (!st || typeof st !== "object") return defaultState();
    if (!Array.isArray(st.batches)) st.batches = [];
    st.batches.forEach((b) => {
      if (!b.category) b.category = "Whites";
      if (!Array.isArray(b.taskIds)) b.taskIds = [];
    });
    if (Array.isArray(st.tasks)) {
      st.tasks.forEach((t) => {
        if (t.status === "Pending") t.status = t.isSortedLoad ? "Washing" : "Received";
        if (t.status === "Folding/Packing") t.status = "Folding";
        if (t.status === "Completed") t.status = "Ready";
        if (!t.stageHistory) t.stageHistory = { SORT: 0, WASH: 0, DRY: 0, FOLD: 0, PACK: 0 };
      });
    }
    if (!st.sortSettings) st.sortSettings = defaultState().sortSettings;
    if (typeof st.wallboardMode !== "boolean") st.wallboardMode = false;
    if (!STATUS_RANK[st.taskFilter]) st.taskFilter = "Sorting";
    return st;
  }

  let state = loadState();
  let overrideTargetTaskId = null;
  let activeSortingTaskId = null;
  let sortingModalRows = [];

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
  const countReceived = document.getElementById("count-received");
  const countSorting = document.getElementById("count-sorting");
  const countWashing = document.getElementById("count-washing");
  const countDrying = document.getElementById("count-drying");
  const countFolding = document.getElementById("count-folding");
  const countPacking = document.getElementById("count-packing");
  const countReady = document.getElementById("count-ready");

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

  // POS Live Preview Elements
  const previewOrderNo = document.getElementById("preview-order-no");
  const previewCustomer = document.getElementById("preview-customer");
  const summaryLoads = document.getElementById("summary-loads");
  const previewBatch = document.getElementById("preview-batch");
  const previewBase = document.getElementById("preview-base");
  const previewAddon = document.getElementById("preview-addon");
  const summaryPrice = document.getElementById("summary-price");

  // Sorting Station Modal Elements
  const sortingModal = document.getElementById("sorting-modal");
  const sortingModalSubtitle = document.getElementById("sorting-modal-subtitle");
  const sortTotalKgEl = document.getElementById("sort-total-kg");
  const sortAllocatedKgEl = document.getElementById("sort-allocated-kg");
  const sortWeightStatusEl = document.getElementById("sort-weight-status");
  const sortingLoadsContainer = document.getElementById("sorting-loads-container");

  // Photo Modal
  const photoModal = document.getElementById("photo-modal");
  const photoModalImg = document.getElementById("photo-modal-img");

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

  // Cloud Sync State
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
    normalizeLegacyState(state);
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
        return normalizeLegacyState(JSON.parse(raw));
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

  function categoryCssClass(cat) {
    if (cat === "Heavy Items") return "cat-Heavy";
    return `cat-${cat || "Whites"}`;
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

  // Category-Based 10-Load Batch Assignment (e.g., "Whites Batch #1 — Loads: X / 10")
  function assignLoadToCategoryBatch(taskId, category) {
    const cat = category || "Whites";
    const matching = state.batches.filter((b) => b.category === cat);
    let target = matching[matching.length - 1];

    if (!target || target.taskIds.length >= MAX_LOADS_PER_BATCH) {
      const nextNum = target ? target.batchNumber + 1 : 1;
      target = {
        category: cat,
        batchNumber: nextNum,
        taskIds: [],
        createdAt: Date.now(),
      };
      state.batches.push(target);
    }

    target.taskIds.push(taskId);
    return {
      category: cat,
      batchNumber: target.batchNumber,
      slotInBatch: target.taskIds.length,
      batchLabel: `${cat} Batch #${target.batchNumber} (${target.taskIds.length}/10)`,
    };
  }

  function updateOrderSummary() {
    const kg = Math.max(0.5, Number(taskKgInput.value) || 0);
    const addon = Math.max(0, Number(addonFeeInput.value) || 0);
    const estLoads = splitIntoLoads(kg);
    const baseAmt = kg * PRICE_PER_KG;

    if (previewOrderNo) previewOrderNo.textContent = orderNumberInput.value || `ORD-${state.nextOrderNum}`;
    if (previewCustomer) previewCustomer.textContent = customerNameInput.value.trim() || "—";
    summaryLoads.textContent = `${kg} kg (Est. ${estLoads.length} load${estLoads.length > 1 ? "s" : ""})`;
    if (previewBatch) previewBatch.textContent = "Sorting (3 min)";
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
    const targetSec = FIXED_STAGE_DURATIONS[stage] || 180;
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
      if (!task.stageHistory) task.stageHistory = { SORT: 0, WASH: 0, DRY: 0, FOLD: 0, PACK: 0 };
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
      return log.durationMs;
    }
    return timerElapsed;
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

  // Stage 0 -> 1: Received -> Sorting (3 min fixed, Staff Occupied, Washers Locked)
  function tryStartSorting(task, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    const emp = selectFairEmployee();
    if (!emp) {
      task.status = "Received";
      enqueue(state.employeeQueue, task.id, "SORT", priority);
      showToast(
        `All 3 staff busy. ${task.orderNumber} saved as Received (waiting for Sorting).`,
        "warning"
      );
      return;
    }

    task.status = "Sorting";
    task.assignedEmployeeId = emp.id;
    task.assignedMachineId = null;
    startTaskStageTimer(task, "SORT");

    emp.status = "Unavailable";
    emp.activeTaskId = task.id;
    emp.dailyTaskCount += 1;

    addLog(task, "SORT", emp.id, null, `${emp.name} sorting & inspecting clothes (${task.loadKg} kg)`);
    showToast(`Notification to ${emp.name}: Sort & inspect ${task.orderNumber} (${task.loadKg} kg, 3 min).`, "success");
  }

  // Stage 2: Washing (50 min fixed — strictly unlocked only after Sorting completes!)
  function tryStartWashing(task, frontOnWait = false) {
    if (!task.isSortedLoad) {
      showToast("Washing is locked until Sorting is marked complete.", "warning");
      return;
    }

    const priority = frontOnWait || task.isRush;
    const washer = selectFairMachine("Washer");
    if (!washer) {
      task.status = "Received";
      enqueue(state.washerQueue, task.id, "WASH", priority);
      showToast(`All 4 washers busy. Load #${task.id} (${task.category}) queued in Washer Queue.`, "warning");
      return;
    }

    const emp = selectFairEmployee();
    if (!emp) {
      task.status = "Received";
      enqueue(state.employeeQueue, task.id, "WASH", priority);
      showToast(`All 3 staff busy. Load #${task.id} queued to be loaded into washer.`, "warning");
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

    addLog(
      task,
      "WASH",
      emp.id,
      washer.id,
      `Loaded ${task.loadKg} kg ${task.category} into ${washer.name} (${task.batchLabel})`
    );
    showToast(`Notification to ${emp.name}: Load #${task.id} (${task.category}) into ${washer.name}.`, "success");
  }

  // Stage 3: Drying (40 min fixed)
  function tryStartDrying(task, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    const dryer = selectFairMachine("Dryer");
    if (!dryer) {
      enqueue(state.dryerQueue, task.id, "DRY", priority);
      showToast(`All 4 dryers busy. Load #${task.id} added to Dryer Queue.`, "warning");
      return;
    }

    const emp = selectFairEmployee();
    if (!emp) {
      enqueue(state.employeeQueue, task.id, "DRY", priority);
      showToast(`All 3 staff busy. Load #${task.id} waiting for transfer to Dryer.`, "warning");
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

    addLog(task, "DRY", emp.id, dryer.id, `Transferred ${task.loadKg} kg ${task.category || ""} to ${dryer.name}`);
    showToast(`Notification to ${emp.name}: Move Load #${task.id} to ${dryer.name}.`, "success");
  }

  // Stage 4: Folding (25 min fixed, Staff Occupied)
  function tryStartFolding(task, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    const emp = selectFairEmployee();
    if (!emp) {
      enqueue(state.employeeQueue, task.id, "FOLD", priority);
      showToast(`All 3 staff busy. Load #${task.id} waiting in Employee Queue for Folding.`, "warning");
      return;
    }

    task.status = "Folding";
    task.assignedMachineId = null;
    task.assignedEmployeeId = emp.id;
    startTaskStageTimer(task, "FOLD");

    emp.status = "Unavailable";
    emp.activeTaskId = task.id;
    emp.dailyTaskCount += 1;

    addLog(task, "FOLD", emp.id, null, `${emp.name} folding (${task.loadKg} kg ${task.category || ""})`);
    showToast(`Notification to ${emp.name}: Fold ${task.orderNumber} (#${task.id}).`, "success");
  }

  // Stage 5: Packing (5 min fixed, Staff Occupied)
  function tryStartPacking(task, preferredEmp = null, frontOnWait = false) {
    const priority = frontOnWait || task.isRush;
    let emp = preferredEmp && preferredEmp.shiftState === "On Shift" && preferredEmp.status === "Available"
      ? preferredEmp
      : selectFairEmployee();

    if (!emp) {
      enqueue(state.employeeQueue, task.id, "PACK", priority);
      showToast(`All 3 staff busy. Load #${task.id} waiting in Employee Queue for Packing.`, "warning");
      return;
    }

    task.status = "Packing";
    task.assignedMachineId = null;
    task.assignedEmployeeId = emp.id;
    startTaskStageTimer(task, "PACK");

    emp.status = "Unavailable";
    emp.activeTaskId = task.id;
    emp.dailyTaskCount += 1;

    addLog(task, "PACK", emp.id, null, `${emp.name} packing (${task.loadKg} kg ${task.category || ""})`);
    showToast(`Notification to ${emp.name}: Pack ${task.orderNumber} (#${task.id}, 5 min).`, "success");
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

    showToast(`${machine.name} finished Load #${task.id} and is now Available.`, "info");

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
        if (state.activeView === "board" && !state.wallboardMode) state.taskFilter = "Folding";
      }
    }

    saveState();
    render();
  }

  function dispatchFromEmployeeQueue() {
    while (state.employeeQueue.length > 0 && getEligibleEmployees().length > 0) {
      const nextEntry = state.employeeQueue.shift();
      const task = getTask(nextEntry.taskId);
      if (!task) continue;

      if (nextEntry.stage === "SORT") tryStartSorting(task);
      else if (nextEntry.stage === "WASH") tryStartWashing(task);
      else if (nextEntry.stage === "DRY") tryStartDrying(task);
      else if (nextEntry.stage === "FOLD") tryStartFolding(task);
      else if (nextEntry.stage === "PACK") tryStartPacking(task);
      break;
    }
  }

  // Create New Order -> Enters Received -> Auto-Assigns to Sorting (3 min)
  function createOrderAndScheduleSorting(
    customerName,
    title,
    details,
    totalKg,
    addonFee,
    isRush,
    createdById
  ) {
    const orderNumber = `ORD-${state.nextOrderNum++}`;
    const cleanCustomer = customerName.trim();
    const custKey = normalizeCustomerKey(cleanCustomer);
    const existingCustomerOrders = state.orders.filter(
      (o) => normalizeCustomerKey(o.customerName) === custKey
    ).length;
    const customerOrderSeq = existingCustomerOrders + 1;

    const kgNum = Number(totalKg);
    const addon = Math.max(0, Number(addonFee) || 0);
    const orderTotalPrice = kgNum * PRICE_PER_KG + addon;
    const baseCreatedAt = Date.now();

    const bundleTaskId = state.nextTaskId++;
    const initialChunks = splitIntoLoads(kgNum).map((w, i) => ({
      category: i === 0 ? "Whites" : "Colors",
      kg: w,
      itemCount: Math.max(1, Math.round(w * 3)),
      stainsDamage: "",
      itemsFound: "",
      photoDataUrl: "",
    }));

    const order = {
      orderNumber,
      customerName: cleanCustomer,
      customerOrderSeq,
      title: title.trim(),
      details: details.trim(),
      totalKg: kgNum,
      totalLoads: initialChunks.length,
      addonFee: addon,
      totalPrice: orderTotalPrice,
      isPaid: false,
      isRush: Boolean(isRush),
      isSorted: false,
      sortDurationMs: 0,
      sortedByEmployeeId: null,
      createdAt: baseCreatedAt,
      taskIds: [bundleTaskId],
    };

    const sortingTask = {
      id: bundleTaskId,
      orderNumber,
      customerName: order.customerName,
      customerOrderSeq,
      title: order.title,
      details: order.details,
      isPreSortBundle: true,
      isSortedLoad: false,
      category: "Unsorted",
      loadNumber: 1,
      totalLoads: 1,
      loadKg: kgNum,
      loadPrice: kgNum * PRICE_PER_KG,
      orderTotalKg: kgNum,
      orderTotalPrice,
      draftSortLoads: initialChunks,
      isRush: order.isRush,
      status: "Received",
      activeStageTimer: null,
      stageHistory: { SORT: 0, WASH: 0, DRY: 0, FOLD: 0, PACK: 0 },
      assignedEmployeeId: null,
      assignedMachineId: null,
      createdByEmployeeId: Number(createdById),
      createdAt: baseCreatedAt,
      completedAt: null,
    };

    state.orders.push(order);
    state.tasks.push(sortingTask);

    tryStartSorting(sortingTask);
    if (state.activeView === "board" && !state.wallboardMode) {
      state.taskFilter = sortingTask.status; // "Sorting" or "Received"
    }

    saveState();
    render();
  }

  // Interactive Sorting Station Modal Logic
  function openSortingModal(taskId) {
    const task = getTask(taskId);
    if (!task || task.status !== "Sorting") return;

    activeSortingTaskId = task.id;
    const emp = task.assignedEmployeeId ? getEmployee(task.assignedEmployeeId) : null;
    sortingModalSubtitle.textContent = `${task.orderNumber} • ${task.customerName} • Handled by ${
      emp ? emp.name : "Staff"
    } (Max 6 kg per load)`;

    sortingModalRows =
      Array.isArray(task.draftSortLoads) && task.draftSortLoads.length > 0
        ? JSON.parse(JSON.stringify(task.draftSortLoads))
        : splitIntoLoads(task.orderTotalKg).map((w) => ({
            category: "Whites",
            kg: w,
            itemCount: Math.max(1, Math.round(w * 3)),
            stainsDamage: "",
            itemsFound: "",
            photoDataUrl: "",
          }));

    renderSortingModalRows();
    sortingModal.classList.remove("hidden");
  }

  function updateSortingWeightValidation() {
    const task = getTask(activeSortingTaskId);
    if (!task) return { valid: false, allocated: 0, target: 0 };
    const target = Number(task.orderTotalKg);
    const allocated = Number(
      sortingModalRows.reduce((sum, r) => sum + (Number(r.kg) || 0), 0).toFixed(2)
    );
    const overMaxLoad = sortingModalRows.some((r) => Number(r.kg) > MAX_KG_PER_LOAD || Number(r.kg) <= 0);
    const matchesTotal = Math.abs(allocated - target) <= 0.05;

    sortTotalKgEl.textContent = `${target} kg`;
    sortAllocatedKgEl.textContent = `${allocated} kg`;

    if (overMaxLoad) {
      sortWeightStatusEl.className = "category-pill pill-bg-priority";
      sortWeightStatusEl.textContent = "⚠ Each load must be 0.5 – 6 kg";
      return { valid: false, allocated, target };
    }
    if (!matchesTotal) {
      sortWeightStatusEl.className = "category-pill pill-bg-pending";
      const diff = Number((target - allocated).toFixed(2));
      sortWeightStatusEl.textContent =
        diff > 0 ? `⚠ ${diff} kg remaining to allocate` : `⚠ Exceeds total by ${Math.abs(diff)} kg`;
      return { valid: false, allocated, target };
    }

    sortWeightStatusEl.className = "category-pill pill-bg-completed";
    sortWeightStatusEl.textContent = "✓ Exact Weight Match";
    return { valid: true, allocated, target };
  }

  function renderSortingModalRows() {
    sortingLoadsContainer.innerHTML = sortingModalRows
      .map((row, idx) => {
        const catOptions = CATEGORIES.map(
          (c) => `<option value="${c}" ${row.category === c ? "selected" : ""}>${c}</option>`
        ).join("");
        return `
          <div class="sort-load-card" data-sort-idx="${idx}">
            <div class="sort-load-top">
              <strong>Sorted Load #${idx + 1}</strong>
              ${
                sortingModalRows.length > 1
                  ? `<button class="btn btn-outline-danger btn-small" type="button" data-remove-sort-row="${idx}">Remove Load</button>`
                  : `<span class="task-id-label">Max 6 kg / load</span>`
              }
            </div>
            <div class="sort-load-grid">
              <div class="form-group">
                <label>Category</label>
                <select data-sort-field="category" data-idx="${idx}">${catOptions}</select>
              </div>
              <div class="form-group">
                <label>Weight (kg, max 6)</label>
                <input type="number" min="0.5" max="6" step="0.5" value="${row.kg}" data-sort-field="kg" data-idx="${idx}" />
              </div>
              <div class="form-group">
                <label>Item Count (pcs)</label>
                <input type="number" min="1" max="500" step="1" value="${row.itemCount || 1}" data-sort-field="itemCount" data-idx="${idx}" />
              </div>
            </div>
            <div class="sort-notes-grid">
              <div class="form-group">
                <label>Stains / Damage Notes</label>
                <input type="text" placeholder="e.g., Collar stain, loose button" value="${escapeHtml(row.stainsDamage || "")}" data-sort-field="stainsDamage" data-idx="${idx}" />
              </div>
              <div class="form-group">
                <label>Pocket Items Found</label>
                <input type="text" placeholder="e.g., ₱50 coin, house key" value="${escapeHtml(row.itemsFound || "")}" data-sort-field="itemsFound" data-idx="${idx}" />
              </div>
              <div class="form-group">
                <label>Optional Photo</label>
                <div class="sort-photo-row">
                  <input type="file" accept="image/*" data-sort-photo="${idx}" />
                  ${
                    row.photoDataUrl
                      ? `<img src="${row.photoDataUrl}" alt="Load photo" class="sort-photo-thumb" data-view-photo="${row.photoDataUrl}" title="Click to enlarge" />`
                      : ""
                  }
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    updateSortingWeightValidation();
  }

  // Client-side Canvas Thumbnail Compression (<= 260px JPEG for fast Supabase Realtime sync)
  function compressPhotoFile(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 260;
          let w = img.width;
          let h = img.height;
          if (w > h && w > maxDim) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else if (h >= w && h > maxDim) {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.58));
        };
        img.onerror = () => resolve("");
        img.src = ev.target.result;
      };
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  }

  function saveSortingDraftAndClose() {
    const task = getTask(activeSortingTaskId);
    if (task) {
      task.draftSortLoads = JSON.parse(JSON.stringify(sortingModalRows));
      saveState();
    }
    sortingModal.classList.add("hidden");
    activeSortingTaskId = null;
  }

  function confirmSortingComplete() {
    const bundleTask = getTask(activeSortingTaskId);
    if (!bundleTask || bundleTask.status !== "Sorting") return;

    const check = updateSortingWeightValidation();
    if (!check.valid) {
      showToast(
        "Please make sure every load is 0.5–6 kg and the total matches the order weight.",
        "warning"
      );
      return;
    }

    const order = getOrder(bundleTask.orderNumber);
    const sortingEmp = bundleTask.assignedEmployeeId
      ? getEmployee(bundleTask.assignedEmployeeId)
      : null;

    const sortElapsedMs = closeOpenLog(
      bundleTask.id,
      "SORT",
      `Sorted into ${sortingModalRows.length} category load(s)`
    );

    if (sortingEmp) {
      sortingEmp.activeTaskId = null;
      sortingEmp.lastFinishedAt = Date.now();
      sortingEmp.status = "Available";
    }

    // Remove the pre-sort bundle task and replace with 1..N sorted category loads
    state.tasks = state.tasks.filter((t) => t.id !== bundleTask.id);
    const createdLoadIds = [];
    const newLoadTasks = [];

    sortingModalRows.forEach((row, idx) => {
      const loadId = state.nextTaskId++;
      const cat = row.category || "Whites";
      const kg = Number(row.kg);
      const batchInfo = assignLoadToCategoryBatch(loadId, cat);

      const loadTask = {
        id: loadId,
        orderNumber: bundleTask.orderNumber,
        customerName: bundleTask.customerName,
        customerOrderSeq: bundleTask.customerOrderSeq,
        title: `${cat} — ${bundleTask.title}`,
        details: bundleTask.details,
        isPreSortBundle: false,
        isSortedLoad: true,
        category: cat,
        itemCount: Math.max(1, Number(row.itemCount) || 1),
        stainsDamage: String(row.stainsDamage || "").trim(),
        itemsFound: String(row.itemsFound || "").trim(),
        photoDataUrl: row.photoDataUrl || "",
        loadNumber: idx + 1,
        totalLoads: sortingModalRows.length,
        loadKg: kg,
        loadPrice: kg * PRICE_PER_KG,
        orderTotalKg: bundleTask.orderTotalKg,
        orderTotalPrice: bundleTask.orderTotalPrice,
        batchNumber: batchInfo.batchNumber,
        slotInBatch: batchInfo.slotInBatch,
        batchLabel: batchInfo.batchLabel,
        isRush: bundleTask.isRush,
        status: "Received",
        activeStageTimer: null,
        stageHistory: {
          SORT: idx === 0 ? sortElapsedMs : 0,
          WASH: 0,
          DRY: 0,
          FOLD: 0,
          PACK: 0,
        },
        assignedEmployeeId: null,
        assignedMachineId: null,
        createdByEmployeeId: bundleTask.createdByEmployeeId,
        createdAt: bundleTask.createdAt + idx,
        completedAt: null,
      };

      createdLoadIds.push(loadId);
      newLoadTasks.push(loadTask);
      state.tasks.push(loadTask);
    });

    if (order) {
      order.isSorted = true;
      order.sortDurationMs = sortElapsedMs;
      order.sortedByEmployeeId = sortingEmp ? sortingEmp.id : null;
      order.totalLoads = newLoadTasks.length;
      order.taskIds = createdLoadIds;
    }

    sortingModal.classList.add("hidden");
    activeSortingTaskId = null;

    // Dispatch each sorted load to Washers (or Washer Queue) in ascending 1..N order
    newLoadTasks.forEach((lt) => tryStartWashing(lt));

    // Also let freed sorting staff pick up any waiting Employee Queue item
    dispatchFromEmployeeQueue();

    if (state.activeView === "board" && !state.wallboardMode) {
      state.taskFilter = newLoadTasks.some((t) => t.status === "Washing")
        ? "Washing"
        : "Received";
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

  // Complete Folding -> Transition to Packing (5 min) -> Ready
  function completeEmployeeActiveStage(employeeId) {
    const emp = getEmployee(employeeId);
    if (!emp || !emp.activeTaskId) return;

    const task = getTask(emp.activeTaskId);
    if (!task) return;

    if (task.status === "Sorting") {
      openSortingModal(task.id);
      return;
    }

    const now = Date.now();

    if (task.status === "Folding") {
      closeOpenLog(task.id, "FOLD", "Folding finished");
      emp.activeTaskId = null;
      emp.lastFinishedAt = now;
      emp.status = "Available";

      tryStartPacking(task, emp);
      if (state.activeView === "board" && !state.wallboardMode) {
        state.taskFilter = "Packing";
      }
    } else if (task.status === "Packing") {
      task.status = "Ready";
      task.completedAt = now;
      closeOpenLog(task.id, "PACK", "Packed & Ready for Pickup");

      emp.activeTaskId = null;
      emp.lastFinishedAt = now;
      emp.status = "Available";

      showToast(`${emp.name} packed ${task.orderNumber} (#${task.id}) — Ready for Pickup!`, "success");
      if (state.activeView === "board" && !state.wallboardMode) {
        state.taskFilter = "Ready";
      }
      dispatchFromEmployeeQueue();
    }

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

    const stageMap = { Sorting: "SORT", Folding: "FOLD", Packing: "PACK" };
    const stageCode = stageMap[task.status] || "FOLD";

    closeOpenLog(task.id, stageCode, `Interrupted: ${emp.name} went offline`);
    emp.activeTaskId = null;
    emp.status = "Available";
    emp.shiftState = "Off Shift";

    task.assignedEmployeeId = null;
    if (stageCode === "SORT") tryStartSorting(task, true);
    else if (stageCode === "FOLD") tryStartFolding(task, true);
    else tryStartPacking(task, null, true);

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
        showToast(`${machine.name} broke down! Reassigning Load #${task.id}.`, "warning");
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
    const totals = { SORT: order.sortDurationMs || 0, WASH: 0, DRY: 0, FOLD: 0, PACK: 0 };
    order.taskIds.forEach((tid) => {
      const t = getTask(tid);
      if (!t || !t.stageHistory) return;
      totals.WASH += t.stageHistory.WASH || 0;
      totals.DRY += t.stageHistory.DRY || 0;
      totals.FOLD += t.stageHistory.FOLD || 0;
      totals.PACK += t.stageHistory.PACK || 0;
    });
    return totals;
  }

  function getOrderStatusSummary(order) {
    const orderTasks = order.taskIds.map((id) => getTask(id)).filter(Boolean);
    if (orderTasks.length === 0) return { label: "Received", rank: 1, isReady: false };
    if (orderTasks.every((t) => t.status === "Ready")) {
      return { label: "Ready", rank: 7, isReady: true };
    }
    const minRank = Math.min(...orderTasks.map((t) => STATUS_RANK[t.status] || 1));
    const stageName =
      Object.keys(STATUS_RANK).find((k) => STATUS_RANK[k] === minRank) || "Received";
    return { label: stageName, rank: minRank, isReady: false };
  }

  function openReceiptModal(orderNumber) {
    const order = getOrder(orderNumber);
    if (!order) return;
    const baseAmount = order.totalKg * PRICE_PER_KG;
    const totals = getOrderStageTotals(order);
    const totalStepMs = totals.SORT + totals.WASH + totals.DRY + totals.FOLD + totals.PACK;
    const sortedByEmp = order.sortedByEmployeeId ? getEmployee(order.sortedByEmployeeId) : null;
    const orderTasks = order.taskIds.map((id) => getTask(id)).filter(Boolean);
    const foundItemsList = orderTasks.map((t) => t.itemsFound).filter(Boolean);
    const stainNotesList = orderTasks.map((t) => t.stainsDamage).filter(Boolean);

    receiptBody.innerHTML = `
      <div class="receipt-center">
        <img src="logo.webp?v=9" alt="wash 'n dry" class="receipt-logo" />
        <strong>wash 'n dry LAUNDRY SERVICES</strong><br/>
        <span>Official Claim Stub &amp; Receipt</span>
      </div>
      <div class="receipt-line"></div>
      <div class="receipt-row"><span>Order No:</span><strong>${escapeHtml(order.orderNumber)} ${order.isRush ? "(RUSH)" : ""}</strong></div>
      <div class="receipt-row"><span>Customer:</span><strong>${escapeHtml(order.customerName)} (Order #${order.customerOrderSeq || 1})</strong></div>
      <div class="receipt-row"><span>Date:</span><span>${formatDateTime(order.createdAt)}</span></div>
      ${sortedByEmp ? `<div class="receipt-row"><span>Sorted By:</span><span>${escapeHtml(sortedByEmp.name)}</span></div>` : ""}
      <div class="receipt-line"></div>
      <div class="receipt-row"><span>Service:</span><span>${escapeHtml(order.title)}</span></div>
      <div class="receipt-row"><span>Weight (${order.totalLoads} load${order.totalLoads > 1 ? "s" : ""}):</span><span>${order.totalKg} kg x ${formatPeso(PRICE_PER_KG)}</span></div>
      <div class="receipt-row"><span>Laundry Subtotal:</span><span>${formatPeso(baseAmount)}</span></div>
      ${order.addonFee > 0 ? `<div class="receipt-row"><span>Add-on / Rush Fee:</span><span>${formatPeso(order.addonFee)}</span></div>` : ""}
      ${foundItemsList.length > 0 ? `<div class="found-item-alert">⚠ RETURN AT PICKUP: ${escapeHtml(foundItemsList.join("; "))}</div>` : ""}
      ${stainNotesList.length > 0 ? `<div class="stain-note-box">Inspection Note: ${escapeHtml(stainNotesList.join("; "))}</div>` : ""}
      <div class="receipt-line"></div>
      <div class="receipt-row"><span>Sorting (3m):</span><span>${totals.SORT > 0 ? formatDuration(totals.SORT) : "Pending"}</span></div>
      <div class="receipt-row"><span>Washing (50m):</span><span>${totals.WASH > 0 ? formatDuration(totals.WASH) : "Pending"}</span></div>
      <div class="receipt-row"><span>Drying (40m):</span><span>${totals.DRY > 0 ? formatDuration(totals.DRY) : "Pending"}</span></div>
      <div class="receipt-row"><span>Folding (25m):</span><span>${totals.FOLD > 0 ? formatDuration(totals.FOLD) : "Pending"}</span></div>
      <div class="receipt-row"><span>Packing (5m):</span><span>${totals.PACK > 0 ? formatDuration(totals.PACK) : "Pending"}</span></div>
      <div class="receipt-row"><span>Total Activity Time:</span><strong>${totalStepMs > 0 ? formatDuration(totalStepMs) : "In Progress"}</strong></div>
      <div class="receipt-line"></div>
      <div class="receipt-row"><strong>TOTAL:</strong><strong>${formatPeso(order.totalPrice)}</strong></div>
      <div class="receipt-row"><span>Payment Status:</span><strong>${order.isPaid ? "PAID" : "UNPAID"}</strong></div>
      <div class="receipt-line"></div>
      <div class="receipt-center" style="font-size:0.75rem;">
        Thank you for trusting wash 'n dry!<br/>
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
    if (!task || task.status === "Ready" || task.status === "Received") return;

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
      showToast(`Load #${task.id} moved to ${newMachine.name}.`, "success");
    } else {
      const stageMap = { Sorting: "SORT", Folding: "FOLD", Packing: "PACK" };
      const stageCode = stageMap[task.status] || "FOLD";
      const newEmp = getEmployee(overrideEmployeeSelect.value);
      const oldEmp = getEmployee(task.assignedEmployeeId);
      if (!newEmp || newEmp.id === oldEmp?.id) {
        overrideModal.classList.add("hidden");
        return;
      }

      if (oldEmp) {
        closeOpenLog(task.id, stageCode, `Overridden to ${newEmp.name}: ${reason}`);
        oldEmp.activeTaskId = null;
        oldEmp.status = "Available";
      }

      if (newEmp.activeTaskId) {
        const displaced = getTask(newEmp.activeTaskId);
        if (displaced) {
          const dispCode = stageMap[displaced.status] || "FOLD";
          closeOpenLog(displaced.id, dispCode, "Displaced by supervisor override");
          displaced.assignedEmployeeId = null;
          displaced.status = "Received";
          enqueue(state.employeeQueue, displaced.id, dispCode, true);
        }
        newEmp.activeTaskId = null;
        newEmp.status = "Available";
      }

      if (newEmp.shiftState !== "On Shift") newEmp.shiftState = "On Shift";

      task.assignedEmployeeId = newEmp.id;
      startTaskStageTimer(task, stageCode);
      newEmp.status = "Unavailable";
      newEmp.activeTaskId = task.id;
      newEmp.dailyTaskCount += 1;

      addLog(task, stageCode, newEmp.id, null, `Manual Override: ${reason}`);
      showToast(`Notification to ${newEmp.name}: Task #${task.id} (${task.status}) reassigned to you.`, "success");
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
          `⏰ Time Up! ${task.orderNumber} (#${task.id}) reached its ${task.status} target time.`,
          "warning"
        );
      }
    });

    document.querySelectorAll("[data-live-timer-task]").forEach((badge) => {
      const task = getTask(badge.dataset.liveTimerTask);
      if (!task || !task.activeStageTimer) return;
      const info = formatLiveStageTimer(task.activeStageTimer);
      badge.textContent = info.text;
      badge.classList.toggle("is-overdue", info.isOverdue);
      const card = badge.closest(".task-card");
      if (card) card.classList.toggle("is-overdue", info.isOverdue);
    });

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
    btnWallboardToggle.textContent = state.wallboardMode ? "✓ Live Wallboard" : "Live Wallboard";
  }

  // Rendering: Sidebar & Live Shop Floor Strip
  function renderSidebarAndFloor() {
    if (!STATUS_RANK[state.taskFilter]) state.taskFilter = "Sorting";

    countReceived.textContent = state.tasks.filter((t) => t.status === "Received").length;
    countSorting.textContent = state.tasks.filter((t) => t.status === "Sorting").length;
    countWashing.textContent = state.tasks.filter((t) => t.status === "Washing").length;
    countDrying.textContent = state.tasks.filter((t) => t.status === "Drying").length;
    countFolding.textContent = state.tasks.filter((t) => t.status === "Folding").length;
    countPacking.textContent = state.tasks.filter((t) => t.status === "Packing").length;
    countReady.textContent = state.tasks.filter((t) => t.status === "Ready").length;

    document.querySelectorAll("#sidebar-filters .step-pill").forEach((pill) => {
      pill.classList.toggle(
        "active",
        !state.wallboardMode && pill.dataset.filter === state.taskFilter
      );
    });

    // Sidebar Category Batches Summary
    if (state.batches.length === 0) {
      sidebarBatches.innerHTML = `<div class="batch-card"><div class="batch-top"><span>No Sorted Batches</span><span>0 / 10</span></div></div>`;
    } else {
      const latestByCat = new Map();
      state.batches.forEach((b) => latestByCat.set(b.category, b));
      sidebarBatches.innerHTML = [...latestByCat.values()]
        .slice(-3)
        .map((b) => {
          const used = b.taskIds.length;
          const pct = Math.min(100, (used / MAX_LOADS_PER_BATCH) * 100);
          return `
            <div class="batch-card ${used >= MAX_LOADS_PER_BATCH ? "is-full" : ""}" style="margin-bottom:6px;">
              <div class="batch-top">
                <span>${escapeHtml(b.category)} #${b.batchNumber}</span>
                <span>${used} / ${MAX_LOADS_PER_BATCH}</span>
              </div>
              <div class="batch-bar">
                <div class="batch-bar-fill" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // Live Shop Floor Strip
    const staffPills = state.employees
      .map((emp) => {
        const activeTask = emp.activeTaskId ? getTask(emp.activeTaskId) : null;
        let cls = emp.status === "Available" ? "fp-free" : "fp-busy";
        let stateLabel = emp.status === "Available" ? "Free" : activeTask ? activeTask.status : "Busy";
        if (emp.shiftState !== "On Shift") {
          cls = "fp-out";
          stateLabel = emp.shiftState;
        }
        return `<span class="floor-pill ${cls}" data-goto-view="employees" title="${escapeHtml(emp.name)}">E${emp.id}: ${escapeHtml(stateLabel)}</span>`;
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

    let accentClass = "accent-received";
    let pillClass = "pill-bg-pending";
    if (task.status === "Sorting") { accentClass = "accent-sorting"; pillClass = "pill-bg-sorting"; }
    else if (task.status === "Washing") { accentClass = "accent-washing"; pillClass = "pill-bg-washing"; }
    else if (task.status === "Drying") { accentClass = "accent-drying"; pillClass = "pill-bg-drying"; }
    else if (task.status === "Folding") { accentClass = "accent-folding"; pillClass = "pill-bg-folding"; }
    else if (task.status === "Packing") { accentClass = "accent-packing"; pillClass = "pill-bg-packing"; }
    else if (task.status === "Ready") { accentClass = "accent-ready"; pillClass = "pill-bg-completed"; }

    const timerInfo = task.activeStageTimer ? formatLiveStageTimer(task.activeStageTimer) : null;
    const timerHtml = timerInfo
      ? `<span class="timer-badge ${timerInfo.isOverdue ? "is-overdue" : ""}" data-live-timer-task="${task.id}">${timerInfo.text}</span>`
      : `<span class="category-pill ${pillClass}">${task.status}</span>`;

    let resourceText = "Waiting in Queue";
    if (machine) resourceText = machine.name;
    else if (emp && ["Sorting", "Folding", "Packing"].includes(task.status)) resourceText = `${emp.name} (${task.status})`;
    else if (task.status === "Ready") resourceText = `Ready at ${formatTime(task.completedAt)}`;

    let actionsHtml = "";
    if (task.status === "Sorting" && emp) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-gradient btn-full" data-action="open-sorting" data-task="${task.id}">✂ Open Sorting Station &amp; Split Loads</button>
          <div class="ticket-secondary-row">
            <button class="btn btn-soft btn-small" data-action="override" data-task="${task.id}">Reassign Staff</button>
            <button class="btn btn-outline-danger btn-small" data-action="offline" data-emp="${emp.id}">Staff Offline</button>
          </div>
        </div>
      `;
    } else if (task.status === "Washing" && machine) {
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
    } else if (task.status === "Folding" && emp) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-success btn-full" data-action="complete" data-emp="${emp.id}">✓ Done Folding &rarr; Start Packing</button>
          <div class="ticket-secondary-row">
            <button class="btn btn-soft btn-small" data-action="override" data-task="${task.id}">Reassign Staff</button>
            <button class="btn btn-outline-danger btn-small" data-action="offline" data-emp="${emp.id}">Staff Offline</button>
          </div>
        </div>
      `;
    } else if (task.status === "Packing" && emp) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-success btn-full" data-action="complete" data-emp="${emp.id}">✓ Complete Packing &rarr; Mark Ready</button>
          <div class="ticket-secondary-row">
            <button class="btn btn-soft btn-small" data-action="override" data-task="${task.id}">Reassign Staff</button>
            <button class="btn btn-outline-danger btn-small" data-action="offline" data-emp="${emp.id}">Staff Offline</button>
          </div>
        </div>
      `;
    } else if (task.status === "Received" && !task.isRush) {
      actionsHtml = `
        <div class="ticket-actions">
          <button class="btn btn-soft btn-full btn-small" data-action="make-rush" data-order="${escapeHtml(task.orderNumber)}">Promote to Rush (+₱150)</button>
        </div>
      `;
    }

    const hist = task.stageHistory || {};
    const histChips = [];
    if (hist.SORT > 0) histChips.push(`<span class="duration-chip">Sort: ${formatDuration(hist.SORT)}</span>`);
    if (hist.WASH > 0) histChips.push(`<span class="duration-chip">Wash: ${formatDuration(hist.WASH)}</span>`);
    if (hist.DRY > 0) histChips.push(`<span class="duration-chip">Dry: ${formatDuration(hist.DRY)}</span>`);
    if (hist.FOLD > 0) histChips.push(`<span class="duration-chip">Fold: ${formatDuration(hist.FOLD)}</span>`);
    if (hist.PACK > 0) histChips.push(`<span class="duration-chip">Pack: ${formatDuration(hist.PACK)}</span>`);

    return `
      <article class="task-card ${accentClass} ${timerInfo && timerInfo.isOverdue ? "is-overdue" : ""}">
        <div>
          <div class="ticket-header">
            <div>
              <div class="ticket-order-meta">
                <span class="ticket-order-no">${escapeHtml(task.orderNumber)}</span>
                <span class="customer-seq-badge">Order #${task.customerOrderSeq || 1}</span>
                ${task.isSortedLoad && task.category ? `<span class="cat-tag ${categoryCssClass(task.category)}">${escapeHtml(task.category)}</span>` : ""}
                ${task.isRush ? `<span class="rush-badge">RUSH</span>` : ""}
              </div>
              <div class="ticket-customer">${escapeHtml(task.customerName)}</div>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              ${task.photoDataUrl ? `<img src="${task.photoDataUrl}" alt="Load photo" class="sort-photo-thumb" data-view-photo="${task.photoDataUrl}" title="View inspection photo" />` : ""}
              <span class="price-badge">${formatPeso(task.loadPrice)}</span>
            </div>
          </div>

          <div style="margin-top:8px;">
            <div class="ticket-service">#${task.id} — ${escapeHtml(task.title)}</div>
            <div class="ticket-notes">${escapeHtml(task.details)}</div>
            ${task.itemsFound ? `<div class="found-item-alert">⚠ Pocket Item Found: ${escapeHtml(task.itemsFound)}</div>` : ""}
            ${task.stainsDamage ? `<div class="stain-note-box">Note: ${escapeHtml(task.stainsDamage)}</div>` : ""}
          </div>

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
              <span>
                ${
                  task.isPreSortBundle
                    ? `Unsorted Bundle • <strong>${task.loadKg} kg</strong>`
                    : `Load <strong>${task.loadNumber}/${task.totalLoads}</strong> • <strong>${task.loadKg} kg</strong> (${task.itemCount || "—"} pcs)`
                }
              </span>
              ${
                task.batchLabel
                  ? `<span class="batch-badge">${escapeHtml(task.batchLabel)}</span>`
                  : task.isPreSortBundle
                  ? `<span class="batch-badge">Washers Locked Until Sorted</span>`
                  : ""
              }
            </div>
            ${histChips.length > 0 ? `<div class="duration-chips">${histChips.join("")}</div>` : ""}
          </div>
        </div>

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
      (task.category && task.category.toLowerCase().includes(query)) ||
      (task.batchLabel && task.batchLabel.toLowerCase().includes(query)) ||
      String(task.id).includes(query) ||
      (emp && emp.name.toLowerCase().includes(query)) ||
      (m && m.name.toLowerCase().includes(query))
    );
  }

  function renderBoard() {
    const query = state.searchQuery.trim().toLowerCase();
    const sortCfg = state.sortSettings.board;

    if (state.wallboardMode) {
      boardHeading.textContent = "Live Shop Wallboard";
      boardSubtitle.textContent = "Side-by-side live view: Sorting → Washing → Drying → Folding → Packing";
      btnOpenCreate.classList.remove("hidden");
      tasksGrid.classList.add("hidden");
      wallboardGrid.classList.remove("hidden");
      wallboardGrid.classList.add("wallboard-5");

      const stages = [
        { status: "Sorting", title: "1. Sorting (3m)", pill: "pill-violet", colClass: "col-sorting" },
        { status: "Washing", title: "2. Washing (50m)", pill: "pill-cyan", colClass: "col-washing" },
        { status: "Drying", title: "3. Drying (40m)", pill: "pill-orange", colClass: "col-drying" },
        { status: "Folding", title: "4. Folding (25m)", pill: "pill-indigo", colClass: "col-folding" },
        { status: "Packing", title: "5. Packing (5m)", pill: "pill-emerald", colClass: "col-packing" },
      ];

      wallboardGrid.innerHTML = stages
        .map((st) => {
          const items = state.tasks
            .filter((t) => t.status === st.status && matchesSearchQuery(t, query))
            .sort((a, b) => compareItems(a, b, sortCfg.by, sortCfg.dir, (t) => STATUS_RANK[t.status] || 1));

          return `
            <section class="wallboard-col ${st.colClass}">
              <div class="wallboard-col-header">
                <h3>${st.title}</h3>
                <span class="count-pill ${st.pill}">${items.length}</span>
              </div>
              <div class="queue-list-col">
                ${
                  items.length > 0
                    ? items.map(renderTaskCard).join("")
                    : `<div class="empty-state" style="padding:20px;">No items in ${escapeHtml(st.status)}</div>`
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
      Received: { title: "Received", sub: "Orders waiting in FCFS queue for Sorting or Washers" },
      Sorting: { title: "Sorting", sub: "Staff split clothes by category, log stains/pocket items & unlock Washers (3 min)" },
      Washing: { title: "Washing", sub: "Sorted category loads running in Washers 1–4 (50 min)" },
      Drying: { title: "Drying", sub: "Washed loads running in Dryers 1–4 (40 min)" },
      Folding: { title: "Folding", sub: "Dried loads assigned to Staff 1–3 (25 min)" },
      Packing: { title: "Packing", sub: "Final bagging & tagging by Staff 1–3 (5 min)" },
      Ready: { title: "Ready", sub: "Packed loads ready for customer pickup" },
    };
    const meta = headerMap[state.taskFilter] || headerMap.Sorting;
    boardHeading.textContent = meta.title;
    boardSubtitle.textContent = meta.sub;

    btnOpenCreate.classList.toggle(
      "hidden",
      state.taskFilter !== "Sorting" && state.taskFilter !== "Received"
    );

    const filtered = state.tasks.filter(
      (task) => task.status === state.taskFilter && matchesSearchQuery(task, query)
    );

    const sorted = [...filtered].sort((a, b) =>
      compareItems(a, b, sortCfg.by, sortCfg.dir, (t) => STATUS_RANK[t.status] || 1)
    );

    if (sorted.length === 0) {
      tasksGrid.innerHTML = `<div class="empty-state">No loads in <strong>${escapeHtml(meta.title)}</strong> right now.</div>`;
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
                  <span><strong>${escapeHtml(activeTask.status)}:</strong> ${escapeHtml(activeTask.orderNumber)} (#${activeTask.id}) — ${escapeHtml(activeTask.customerName)}</span>
                  ${timerInfo ? `<span class="timer-badge ${timerInfo.isOverdue ? "is-overdue" : ""}" data-live-timer-task="${activeTask.id}">${timerInfo.text}</span>` : ""}
                </div>
                <div class="card-actions-bar">
                  ${
                    activeTask.status === "Sorting"
                      ? `<button class="btn btn-gradient btn-small" data-action="open-sorting" data-task="${activeTask.id}">✂ Open Sorting Station</button>`
                      : `<button class="btn btn-success btn-small" data-action="complete" data-emp="${emp.id}">✓ Complete ${escapeHtml(activeTask.status)}</button>`
                  }
                  <button class="btn btn-outline-danger btn-small" data-action="offline" data-emp="${emp.id}">Go Offline Mid-Task</button>
                </div>
              </div>
            `
                : `<div class="empty-state" style="padding:14px;">Available for Sorting, Loading, Folding, or Packing</div>`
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

    if (m.status === "In Use") {
      if (m.type === "Washer") {
        tileClass = "tile-washing";
        pillClass = "pill-tile-washing";
        label = "Washing";
      } else {
        tileClass = "tile-drying";
        pillClass = "pill-tile-drying";
        label = "Drying";
      }
    } else if (m.status === "Out of Service") {
      tileClass = "tile-out";
      pillClass = "pill-tile-out";
      label = "Out of Service";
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
          <div class="task-id-label"><strong>${escapeHtml(task.orderNumber)}</strong> • ${escapeHtml(task.customerName)} (${task.loadKg} kg ${escapeHtml(task.category || "")})</div>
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

    const stageRank = { SORT: 1, WASH: 2, DRY: 3, FOLD: 4, PACK: 5 };
    const sortCfg = state.sortSettings.queue;
    const mapped = arr
      .map((entry, execIdx) => ({
        entry,
        execRank: execIdx + 1,
        task: getTask(entry.taskId),
      }))
      .filter((x) => Boolean(x.task));

    const sorted = [...mapped].sort((x, y) =>
      compareItems(x.task, y.task, sortCfg.by, sortCfg.dir, () => stageRank[x.entry.stage] || 1)
    );

    return sorted
      .map(({ entry, execRank, task }) => {
        const isPriority = entry.priorityPosition === 0;
        return `
          <div class="task-card ${isPriority ? "accent-priority" : "accent-received"}">
            <div class="ticket-header">
              <span class="category-pill ${isPriority ? "pill-bg-priority" : "pill-bg-pending"}">
                ${isPriority ? `Rush / Priority #${execRank}` : `Dispatch #${execRank} (${entry.stage})`}
              </span>
              ${task.batchLabel ? `<span class="batch-badge">${escapeHtml(task.batchLabel)}</span>` : ""}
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

    if (state.batches.length === 0) {
      batchesStrip.innerHTML = `<div class="empty-state" style="padding:18px;">Category 10-load batches appear automatically once Sorting is marked complete.</div>`;
    } else {
      batchesStrip.innerHTML = state.batches
        .map((b) => {
          const used = b.taskIds.length;
          const pct = Math.min(100, (used / MAX_LOADS_PER_BATCH) * 100);
          const readyInBatch = b.taskIds.filter((tid) => getTask(tid)?.status === "Ready").length;
          return `
            <div class="batch-card ${used >= MAX_LOADS_PER_BATCH ? "is-full" : ""}">
              <div class="batch-top">
                <span><span class="cat-tag ${categoryCssClass(b.category)}">${escapeHtml(b.category)}</span> Batch #${b.batchNumber}</span>
                <span>Loads: ${used} / ${MAX_LOADS_PER_BATCH}</span>
              </div>
              <div class="batch-bar">
                <div class="batch-bar-fill" style="width:${pct}%"></div>
              </div>
              <div class="task-id-label">${readyInBatch}/${used} loads Ready</div>
            </div>
          `;
        })
        .join("");
    }

    washerQueueList.innerHTML = renderQueueList(state.washerQueue, "No sorted loads waiting for a washer.");
    dryerQueueList.innerHTML = renderQueueList(state.dryerQueue, "No washed loads waiting for a dryer.");
    employeeQueueList.innerHTML = renderQueueList(state.employeeQueue, "No orders waiting for staff (Sort / Fold / Pack).");
  }

  function renderSingleOrderCard(order) {
    const orderTasks = order.taskIds.map((id) => getTask(id)).filter(Boolean);
    const readyCount = orderTasks.filter((t) => t.status === "Ready").length;
    const statusInfo = getOrderStatusSummary(order);
    const totals = getOrderStageTotals(order);
    const batchesUsed = [...new Set(orderTasks.map((t) => t.batchLabel).filter(Boolean))].join(", ");
    const foundItems = orderTasks.map((t) => t.itemsFound).filter(Boolean);
    const stainNotes = orderTasks.map((t) => t.stainsDamage).filter(Boolean);
    const sortedByEmp = order.sortedByEmployeeId ? getEmployee(order.sortedByEmployeeId) : null;

    const durationSummary = [];
    if (totals.SORT > 0) durationSummary.push(`<span class="duration-chip">Sort: ${formatDuration(totals.SORT)}</span>`);
    if (totals.WASH > 0) durationSummary.push(`<span class="duration-chip">Wash: ${formatDuration(totals.WASH)}</span>`);
    if (totals.DRY > 0) durationSummary.push(`<span class="duration-chip">Dry: ${formatDuration(totals.DRY)}</span>`);
    if (totals.FOLD > 0) durationSummary.push(`<span class="duration-chip">Fold: ${formatDuration(totals.FOLD)}</span>`);
    if (totals.PACK > 0) durationSummary.push(`<span class="duration-chip">Pack: ${formatDuration(totals.PACK)}</span>`);

    let pillClass = "pill-bg-washing";
    if (statusInfo.label === "Received") pillClass = "pill-bg-pending";
    else if (statusInfo.label === "Sorting") pillClass = "pill-bg-sorting";
    else if (statusInfo.label === "Drying") pillClass = "pill-bg-drying";
    else if (statusInfo.label === "Folding") pillClass = "pill-bg-folding";
    else if (statusInfo.label === "Packing") pillClass = "pill-bg-packing";
    else if (statusInfo.isReady) pillClass = "pill-bg-completed";

    return `
      <article class="task-card ${statusInfo.isReady ? "accent-ready" : statusInfo.label === "Sorting" ? "accent-sorting" : "accent-washing"}">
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
          ${foundItems.length > 0 ? `<div class="found-item-alert">⚠ Return Item at Pickup: ${escapeHtml(foundItems.join("; "))}</div>` : ""}
          ${stainNotes.length > 0 ? `<div class="stain-note-box">Stains / Damage: ${escapeHtml(stainNotes.join("; "))}</div>` : ""}

          <div class="ticket-assign-box" style="margin-top:10px;">
            <div class="ticket-assign-top">
              <span class="category-pill ${pillClass}">
                ${statusInfo.isReady ? "✓ Ready for Pickup" : `${statusInfo.label} (${readyCount}/${orderTasks.length} Ready)`}
              </span>
              ${sortedByEmp ? `<span class="task-id-label">Sorted by ${escapeHtml(sortedByEmp.name)}</span>` : ""}
            </div>
            <div class="ticket-load-row">
              <span><strong>${order.totalKg} kg</strong> (${order.isSorted ? `${order.totalLoads} sorted load${order.totalLoads > 1 ? "s" : ""}` : "Unsorted"})</span>
              <span>${formatTime(order.createdAt)}</span>
            </div>
            ${batchesUsed ? `<div class="task-id-label">${escapeHtml(batchesUsed)}</div>` : ""}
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
            !order.isRush && !statusInfo.isReady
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
      compareItems(a, b, sortCfg.by, sortCfg.dir, (o) => getOrderStatusSummary(o).rank)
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
        <span class="kpi-sub">${state.batches.length} category batch(es)</span>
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
    createOrderAndScheduleSorting(
      customerNameInput.value,
      taskTitleInput.value,
      taskDetailsInput.value,
      taskKgInput.value,
      addonFeeInput.value,
      isRushCheckbox.checked,
      createdBySelect.value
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

  // Sorting Modal Event Listeners
  sortingLoadsContainer.addEventListener("input", (e) => {
    const field = e.target.dataset.sortField;
    if (!field) return;
    const idx = Number(e.target.dataset.idx);
    if (!sortingModalRows[idx]) return;
    sortingModalRows[idx][field] =
      field === "kg" || field === "itemCount" ? Number(e.target.value) : e.target.value;
    updateSortingWeightValidation();
  });

  sortingLoadsContainer.addEventListener("change", async (e) => {
    if (e.target.dataset.sortField === "category") {
      const idx = Number(e.target.dataset.idx);
      if (sortingModalRows[idx]) sortingModalRows[idx].category = e.target.value;
      return;
    }
    if (e.target.dataset.sortPhoto !== undefined) {
      const idx = Number(e.target.dataset.sortPhoto);
      const file = e.target.files && e.target.files[0];
      if (file && sortingModalRows[idx]) {
        sortingModalRows[idx].photoDataUrl = await compressPhotoFile(file);
        renderSortingModalRows();
      }
    }
  });

  sortingLoadsContainer.addEventListener("click", (e) => {
    const rmBtn = e.target.closest("[data-remove-sort-row]");
    if (rmBtn) {
      const idx = Number(rmBtn.dataset.removeSortRow);
      if (sortingModalRows.length > 1) {
        sortingModalRows.splice(idx, 1);
        renderSortingModalRows();
      }
    }
  });

  document.getElementById("btn-add-sort-load").addEventListener("click", () => {
    const task = getTask(activeSortingTaskId);
    const target = task ? Number(task.orderTotalKg) : 6;
    const allocated = sortingModalRows.reduce((s, r) => s + (Number(r.kg) || 0), 0);
    const rem = Math.max(0.5, Math.min(MAX_KG_PER_LOAD, Number((target - allocated).toFixed(2)) || 1));
    sortingModalRows.push({
      category: "Colors",
      kg: rem,
      itemCount: Math.max(1, Math.round(rem * 3)),
      stainsDamage: "",
      itemsFound: "",
      photoDataUrl: "",
    });
    renderSortingModalRows();
  });

  document.getElementById("btn-close-sorting").addEventListener("click", saveSortingDraftAndClose);
  document.getElementById("btn-cancel-sorting").addEventListener("click", saveSortingDraftAndClose);
  document.getElementById("btn-confirm-sorting").addEventListener("click", confirmSortingComplete);

  // Photo Lightbox Modal
  document.getElementById("btn-close-photo").addEventListener("click", () => {
    photoModal.classList.add("hidden");
  });

  document.addEventListener("click", (e) => {
    const photoEl = e.target.closest("[data-view-photo]");
    if (photoEl) {
      photoModalImg.src = photoEl.dataset.viewPhoto;
      photoModal.classList.remove("hidden");
      return;
    }

    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "open-sorting") openSortingModal(Number(btn.dataset.task));
    else if (action === "complete") completeEmployeeActiveStage(Number(btn.dataset.emp));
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
      ["Order No", "Customer", "Customer Order #", "Status", "Service", "Weight (kg)", "Loads", "Add-on (PHP)", "Total (PHP)", "Paid", "Rush", "Sort Time", "Wash Time", "Dry Time", "Fold Time", "Pack Time", "Created"],
      state.orders.map((o) => {
        const totals = getOrderStageTotals(o);
        const st = getOrderStatusSummary(o);
        return [
          o.orderNumber,
          o.customerName,
          o.customerOrderSeq || 1,
          st.label,
          o.title,
          o.totalKg,
          o.totalLoads,
          o.addonFee,
          o.totalPrice,
          o.isPaid ? "Paid" : "Unpaid",
          o.isRush ? "Yes" : "No",
          formatDuration(totals.SORT),
          formatDuration(totals.WASH),
          formatDuration(totals.DRY),
          formatDuration(totals.FOLD),
          formatDuration(totals.PACK),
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
