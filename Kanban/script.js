const STORAGE_KEY = "au_kanban_board_v1";
const STATUS_ORDER = ["todo", "doing", "done"];

const DEFAULT_TASKS = [
  {
    id: "task-1",
    title: "Plan weekend coastal trip",
    desc: "Check tides, pack camping gear, and book campsite.",
    priority: "medium",
    due: "",
    status: "todo"
  },
  {
    id: "task-2",
    title: "Build static web utility suite",
    desc: "Unit converter, financial calculators, QR & barcode tools.",
    priority: "high",
    due: "",
    status: "doing"
  },
  {
    id: "task-3",
    title: "Test mobile responsiveness",
    desc: "Verify smooth layout across phone, tablet, and desktop screens.",
    priority: "low",
    due: "",
    status: "done"
  }
];

let tasks = loadTasks();
let draggedTaskId = null;

const lists = {
  todo: document.getElementById("list-todo"),
  doing: document.getElementById("list-doing"),
  done: document.getElementById("list-done")
};

const counts = {
  todo: document.getElementById("count-todo"),
  doing: document.getElementById("count-doing"),
  done: document.getElementById("count-done")
};

const searchInput = document.getElementById("search-input");
const newTaskBtn = document.getElementById("new-task-btn");
const exportBtn = document.getElementById("export-btn");
const importInput = document.getElementById("import-input");

const modal = document.getElementById("task-modal");
const taskForm = document.getElementById("task-form");
const modalTitle = document.getElementById("modal-title");
const closeModalBtn = document.getElementById("close-modal-btn");
const cancelBtn = document.getElementById("cancel-btn");

const taskIdInput = document.getElementById("task-id");
const taskTitleInput = document.getElementById("task-title");
const taskDescInput = document.getElementById("task-desc");
const taskPriorityInput = document.getElementById("task-priority");
const taskDueInput = document.getElementById("task-due");
const taskStatusInput = document.getElementById("task-status");

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback to defaults if storage unavailable
  }
  return [...DEFAULT_TASKS];
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors
  }
}

function formatAustralianDate(isoDate) {
  if (!isoDate) return "";
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

function renderBoard() {
  const query = searchInput.value.trim().toLowerCase();

  STATUS_ORDER.forEach((status) => {
    lists[status].innerHTML = "";
  });

  const filtered = tasks.filter(
    (t) =>
      t.title.toLowerCase().includes(query) ||
      (t.desc && t.desc.toLowerCase().includes(query))
  );

  STATUS_ORDER.forEach((status) => {
    const columnTasks = filtered.filter((t) => t.status === status);
    counts[status].textContent = columnTasks.length;

    columnTasks.forEach((task) => {
      const card = createCardElement(task);
      lists[status].appendChild(card);
    });
  });
}

function createCardElement(task) {
  const card = document.createElement("article");
  card.className = "task-card";
  card.draggable = true;
  card.dataset.id = task.id;

  const statusIdx = STATUS_ORDER.indexOf(task.status);
  const canMoveLeft = statusIdx > 0;
  const canMoveRight = statusIdx < STATUS_ORDER.length - 1;

  card.innerHTML = `
    <div class="task-top">
      <span class="priority-tag priority-${task.priority}">${task.priority}</span>
      <div class="card-actions">
        <button type="button" class="card-icon-btn edit-btn" title="Edit task" aria-label="Edit task">✎</button>
        <button type="button" class="card-icon-btn delete delete-btn" title="Delete task" aria-label="Delete task">✕</button>
      </div>
    </div>
    <h3 class="task-title"></h3>
    ${task.desc ? `<p class="task-desc"></p>` : ""}
    <div class="task-footer">
      <span>${task.due ? `Due: ${formatAustralianDate(task.due)}` : "No due date"}</span>
      <div class="move-controls">
        ${canMoveLeft ? `<button type="button" class="card-icon-btn move-left" title="Move left" aria-label="Move to previous column">←</button>` : ""}
        ${canMoveRight ? `<button type="button" class="card-icon-btn move-right" title="Move right" aria-label="Move to next column">→</button>` : ""}
      </div>
    </div>
  `;

  card.querySelector(".task-title").textContent = task.title;
  if (task.desc) {
    card.querySelector(".task-desc").textContent = task.desc;
  }

  // Drag events
  card.addEventListener("dragstart", () => {
    draggedTaskId = task.id;
    card.classList.add("dragging");
  });

  card.addEventListener("dragend", () => {
    draggedTaskId = null;
    card.classList.remove("dragging");
  });

  // Button actions
  card.querySelector(".edit-btn").addEventListener("click", () => openEditModal(task));
  card.querySelector(".delete-btn").addEventListener("click", () => deleteTask(task.id));

  const leftBtn = card.querySelector(".move-left");
  if (leftBtn) {
    leftBtn.addEventListener("click", () => moveTask(task.id, STATUS_ORDER[statusIdx - 1]));
  }

  const rightBtn = card.querySelector(".move-right");
  if (rightBtn) {
    rightBtn.addEventListener("click", () => moveTask(task.id, STATUS_ORDER[statusIdx + 1]));
  }

  return card;
}

function moveTask(taskId, newStatus) {
  const target = tasks.find((t) => t.id === taskId);
  if (!target) return;
  target.status = newStatus;
  saveTasks();
  renderBoard();
}

function deleteTask(taskId) {
  tasks = tasks.filter((t) => t.id !== taskId);
  saveTasks();
  renderBoard();
}

function openNewModal() {
  modalTitle.textContent = "New Task";
  taskIdInput.value = "";
  taskTitleInput.value = "";
  taskDescInput.value = "";
  taskPriorityInput.value = "medium";
  taskDueInput.value = "";
  taskStatusInput.value = "todo";
  modal.showModal();
}

function openEditModal(task) {
  modalTitle.textContent = "Edit Task";
  taskIdInput.value = task.id;
  taskTitleInput.value = task.title;
  taskDescInput.value = task.desc || "";
  taskPriorityInput.value = task.priority;
  taskDueInput.value = task.due || "";
  taskStatusInput.value = task.status;
  modal.showModal();
}

// Column Drop Zones
Object.values(lists).forEach((listEl) => {
  listEl.addEventListener("dragover", (e) => {
    e.preventDefault();
    listEl.classList.add("drag-over");
  });

  listEl.addEventListener("dragleave", () => {
    listEl.classList.remove("drag-over");
  });

  listEl.addEventListener("drop", (e) => {
    e.preventDefault();
    listEl.classList.remove("drag-over");
    if (draggedTaskId) {
      moveTask(draggedTaskId, listEl.dataset.status);
    }
  });
});

taskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const existingId = taskIdInput.value;
  const payload = {
    title: taskTitleInput.value.trim(),
    desc: taskDescInput.value.trim(),
    priority: taskPriorityInput.value,
    due: taskDueInput.value,
    status: taskStatusInput.value
  };

  if (!payload.title) return;

  if (existingId) {
    const idx = tasks.findIndex((t) => t.id === existingId);
    if (idx !== -1) {
      tasks[idx] = { ...tasks[idx], ...payload };
    }
  } else {
    tasks.unshift({
      id: `task-${Date.now()}`,
      ...payload
    });
  }

  saveTasks();
  renderBoard();
  modal.close();
});

newTaskBtn.addEventListener("click", openNewModal);
closeModalBtn.addEventListener("click", () => modal.close());
cancelBtn.addEventListener("click", () => modal.close());
searchInput.addEventListener("input", renderBoard);

exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `kanban-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
});

importInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(String(reader.result));
      if (Array.isArray(imported)) {
        tasks = imported;
        saveTasks();
        renderBoard();
      }
    } catch {
      alert("Invalid Kanban JSON file.");
    }
  };
  reader.readAsText(file);
  importInput.value = "";
});

renderBoard();
