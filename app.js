(function () {
  'use strict';

  // --- Constants ---
  const HOUR_HEIGHT = 60;
  const START_HOUR = 6;
  const END_HOUR = 23;
  const SNAP_MINUTES = 15;
  const STORAGE_KEY = 'schedule-app-events';
  const DAY_NAMES = ['日', '月', '火', '水', '木', '金', '土'];

  // --- State ---
  let events = [];
  let currentWeekStart = getWeekStart(new Date());
  let editingEventId = null;
  let editingOriginalStart = null;
  let selectedColor = '#4A90D9';

  // --- Drag State ---
  let dragState = null; // { eventId, originCol, offsetY, ghost, indicator }
  let resizeState = null; // { eventId, startY, originalEnd }

  // --- Utility ---
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function getWeekStart(date) {
    const d = new Date(date);
    const day = d.getDay();
    d.setDate(d.getDate() - day);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDate(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function timeToMinutes(time) {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  }

  function minutesToTime(mins) {
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    return `${h}:${m}`;
  }

  function snapToGrid(minutes) {
    return Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES;
  }

  function minutesToPx(minutes) {
    return ((minutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;
  }

  function pxToMinutes(px) {
    return (px / HOUR_HEIGHT) * 60 + START_HOUR * 60;
  }

  function isSameDay(d1, d2) {
    return d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate();
  }

  // --- Storage ---
  function saveEvents() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  }

  function loadEvents() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        events = JSON.parse(data);
      } else {
        events = createSampleEvents();
        saveEvents();
      }
    } catch {
      events = createSampleEvents();
      saveEvents();
    }
  }

  function createSampleEvents() {
    const today = new Date();
    const dateStr = formatDate(today);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = formatDate(tomorrow);

    return [
      { id: generateId(), title: 'チームミーティング', date: dateStr, start: '09:00', end: '10:00', color: '#4A90D9' },
      { id: generateId(), title: 'ランチ', date: dateStr, start: '12:00', end: '13:00', color: '#2ECC71' },
      { id: generateId(), title: '企画書作成', date: dateStr, start: '14:00', end: '16:00', color: '#F39C12' },
      { id: generateId(), title: 'コードレビュー', date: tomorrowStr, start: '10:00', end: '11:30', color: '#9B59B6' },
      { id: generateId(), title: '1on1', date: tomorrowStr, start: '15:00', end: '15:30', color: '#E74C3C' },
    ];
  }

  // --- DOM References ---
  const daysContainer = document.getElementById('days-container');
  const currentWeekLabel = document.getElementById('current-week');
  const prevWeekBtn = document.getElementById('prev-week');
  const nextWeekBtn = document.getElementById('next-week');
  const todayBtn = document.getElementById('today-btn');
  const modalOverlay = document.getElementById('modal-overlay');
  const modalTitle = document.getElementById('modal-title');
  const eventForm = document.getElementById('event-form');
  const eventNameInput = document.getElementById('event-name');
  const eventDateInput = document.getElementById('event-date');
  const eventStartSelect = document.getElementById('event-start');
  const eventEndSelect = document.getElementById('event-end');
  const colorPicker = document.getElementById('color-picker');
  const deleteBtn = document.getElementById('delete-event');
  const cancelBtn = document.getElementById('cancel-modal');
  const shiftAllCheckbox = document.getElementById('shift-all-events');
  const shiftAllGroup = document.getElementById('shift-all-group');
  const timeColumn = document.querySelector('.time-column');

  // --- Render ---
  function renderTimeColumn() {
    // Keep header
    for (let h = START_HOUR; h <= END_HOUR; h++) {
      const slot = document.createElement('div');
      slot.className = 'time-slot-label';
      slot.textContent = `${h}:00`;
      timeColumn.appendChild(slot);
    }
  }

  function renderWeekHeader() {
    const endDate = new Date(currentWeekStart);
    endDate.setDate(endDate.getDate() + 6);
    const startMonth = currentWeekStart.getMonth() + 1;
    const endMonth = endDate.getMonth() + 1;
    const year = currentWeekStart.getFullYear();

    if (startMonth === endMonth) {
      currentWeekLabel.textContent = `${year}年 ${startMonth}月 ${currentWeekStart.getDate()}日 - ${endDate.getDate()}日`;
    } else {
      currentWeekLabel.textContent = `${year}年 ${startMonth}月${currentWeekStart.getDate()}日 - ${endMonth}月${endDate.getDate()}日`;
    }
  }

  function renderGrid() {
    daysContainer.innerHTML = '';
    const today = new Date();

    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(currentWeekStart);
      dayDate.setDate(dayDate.getDate() + i);
      const dateStr = formatDate(dayDate);

      const col = document.createElement('div');
      col.className = 'day-column';
      col.dataset.date = dateStr;

      // Header
      const header = document.createElement('div');
      header.className = 'day-header';
      if (isSameDay(dayDate, today)) header.classList.add('today');
      if (i === 0) header.classList.add('sunday');
      if (i === 6) header.classList.add('saturday');

      const dayName = document.createElement('span');
      dayName.className = 'day-name';
      dayName.textContent = DAY_NAMES[i];

      const dayNumber = document.createElement('span');
      dayNumber.className = 'day-number';
      dayNumber.textContent = dayDate.getDate();

      header.appendChild(dayName);
      header.appendChild(dayNumber);
      col.appendChild(header);

      // Time grid
      const grid = document.createElement('div');
      grid.className = 'time-grid';

      for (let h = START_HOUR; h <= END_HOUR; h++) {
        const line = document.createElement('div');
        line.className = 'time-grid-line';
        line.dataset.hour = h;
        line.addEventListener('click', function (e) {
          if (dragState || resizeState) return;
          const rect = grid.getBoundingClientRect();
          const y = e.clientY - rect.top;
          const mins = snapToGrid(pxToMinutes(y));
          openAddModal(dateStr, minutesToTime(mins), minutesToTime(mins + 60));
        });
        grid.appendChild(line);
      }

      // Current time line
      if (isSameDay(dayDate, today)) {
        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        if (nowMinutes >= START_HOUR * 60 && nowMinutes <= END_HOUR * 60) {
          const timeLine = document.createElement('div');
          timeLine.className = 'current-time-line';
          timeLine.style.top = minutesToPx(nowMinutes) + 'px';
          grid.appendChild(timeLine);
        }
      }

      col.appendChild(grid);
      daysContainer.appendChild(col);
    }

    renderEvents();
  }

  function renderEvents() {
    // Remove old events
    document.querySelectorAll('.event').forEach(el => el.remove());

    const weekEnd = new Date(currentWeekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    events.forEach(ev => {
      const evDate = parseDate(ev.date);
      if (evDate < currentWeekStart || evDate >= weekEnd) return;

      const col = daysContainer.querySelector(`[data-date="${ev.date}"]`);
      if (!col) return;
      const grid = col.querySelector('.time-grid');

      const startMins = timeToMinutes(ev.start);
      const endMins = timeToMinutes(ev.end);
      const top = minutesToPx(startMins);
      const height = Math.max(((endMins - startMins) / 60) * HOUR_HEIGHT, 20);

      const el = document.createElement('div');
      el.className = 'event';
      el.dataset.eventId = ev.id;
      el.style.top = top + 'px';
      el.style.height = height + 'px';
      el.style.background = ev.color;

      const title = document.createElement('div');
      title.className = 'event-title';
      title.textContent = ev.title;

      const time = document.createElement('div');
      time.className = 'event-time';
      time.textContent = `${ev.start} - ${ev.end}`;

      el.appendChild(title);
      el.appendChild(time);

      // Resize handle
      const handle = document.createElement('div');
      handle.className = 'resize-handle';
      el.appendChild(handle);

      // Event listeners
      el.addEventListener('mousedown', onEventMouseDown);
      el.addEventListener('dblclick', function (e) {
        e.stopPropagation();
        openEditModal(ev.id);
      });
      handle.addEventListener('mousedown', onResizeMouseDown);

      // Touch support
      el.addEventListener('touchstart', onEventTouchStart, { passive: false });
      handle.addEventListener('touchstart', onResizeTouchStart, { passive: false });

      grid.appendChild(el);
    });
  }

  // --- Drag & Drop (swap schedules) ---
  function onEventMouseDown(e) {
    if (e.target.classList.contains('resize-handle')) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const eventEl = e.currentTarget;
    const eventId = eventEl.dataset.eventId;
    const ev = events.find(ev => ev.id === eventId);
    if (!ev) return;

    const col = eventEl.closest('.day-column');
    const grid = col.querySelector('.time-grid');
    const gridRect = grid.getBoundingClientRect();
    const offsetY = e.clientY - eventEl.getBoundingClientRect().top;

    startDrag(eventId, ev, eventEl, col, gridRect, offsetY, e.clientX, e.clientY);
  }

  function onEventTouchStart(e) {
    if (e.target.classList.contains('resize-handle')) return;
    e.preventDefault();
    e.stopPropagation();

    const touch = e.touches[0];
    const eventEl = e.currentTarget;
    const eventId = eventEl.dataset.eventId;
    const ev = events.find(ev => ev.id === eventId);
    if (!ev) return;

    const col = eventEl.closest('.day-column');
    const grid = col.querySelector('.time-grid');
    const gridRect = grid.getBoundingClientRect();
    const offsetY = touch.clientY - eventEl.getBoundingClientRect().top;

    startDrag(eventId, ev, eventEl, col, gridRect, offsetY, touch.clientX, touch.clientY);
  }

  function startDrag(eventId, ev, eventEl, col, gridRect, offsetY, clientX, clientY) {
    const startMins = timeToMinutes(ev.start);
    const endMins = timeToMinutes(ev.end);
    const duration = endMins - startMins;
    const height = (duration / 60) * HOUR_HEIGHT;

    // Create ghost
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = eventEl.offsetWidth + 'px';
    ghost.style.height = height + 'px';
    ghost.style.background = ev.color;
    ghost.innerHTML = `<div class="event-title">${ev.title}</div><div class="event-time">${ev.start} - ${ev.end}</div>`;
    ghost.style.position = 'fixed';
    ghost.style.left = (eventEl.getBoundingClientRect().left) + 'px';
    ghost.style.top = (clientY - offsetY) + 'px';
    document.body.appendChild(ghost);

    // Create drop indicator
    const indicator = document.createElement('div');
    indicator.className = 'drop-indicator';
    indicator.style.height = height + 'px';
    indicator.style.display = 'none';

    eventEl.classList.add('dragging');

    dragState = {
      eventId,
      originCol: col.dataset.date,
      offsetY,
      ghost,
      indicator,
      duration,
      eventEl,
      swapTarget: null,
    };

    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);
    document.addEventListener('touchmove', onDragMoveTouch, { passive: false });
    document.addEventListener('touchend', onDragEndTouch);
  }

  function onDragMove(e) {
    if (!dragState) return;
    handleDragMove(e.clientX, e.clientY);
  }

  function onDragMoveTouch(e) {
    if (!dragState) return;
    e.preventDefault();
    const touch = e.touches[0];
    handleDragMove(touch.clientX, touch.clientY);
  }

  function handleDragMove(clientX, clientY) {
    const { ghost, indicator, offsetY, duration, eventId } = dragState;

    // Move ghost
    ghost.style.left = (clientX - ghost.offsetWidth / 2) + 'px';
    ghost.style.top = (clientY - offsetY) + 'px';

    // Find target column
    const cols = daysContainer.querySelectorAll('.day-column');
    let targetCol = null;
    for (const col of cols) {
      const rect = col.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        targetCol = col;
        break;
      }
    }

    // Reset swap highlighting
    document.querySelectorAll('.event.drag-over-swap').forEach(el => el.classList.remove('drag-over-swap'));
    dragState.swapTarget = null;

    if (!targetCol) {
      indicator.style.display = 'none';
      return;
    }

    const grid = targetCol.querySelector('.time-grid');
    const gridRect = grid.getBoundingClientRect();
    const relY = clientY - offsetY - gridRect.top;
    const rawMins = pxToMinutes(relY);
    const snappedMins = snapToGrid(rawMins);
    const clampedMins = Math.max(START_HOUR * 60, Math.min(snappedMins, END_HOUR * 60 - duration));

    // Check if hovering over another event for swap
    const targetDate = targetCol.dataset.date;
    const hoveredEvents = events.filter(ev =>
      ev.id !== eventId && ev.date === targetDate
    );

    let hoveredEvent = null;
    for (const ev of hoveredEvents) {
      const evStart = timeToMinutes(ev.start);
      const evEnd = timeToMinutes(ev.end);
      const evTop = gridRect.top + minutesToPx(evStart);
      const evBottom = gridRect.top + minutesToPx(evEnd);
      if (clientY >= evTop && clientY <= evBottom) {
        hoveredEvent = ev;
        break;
      }
    }

    if (hoveredEvent) {
      // Swap mode
      const hoveredEl = grid.querySelector(`[data-event-id="${hoveredEvent.id}"]`);
      if (hoveredEl) {
        hoveredEl.classList.add('drag-over-swap');
        dragState.swapTarget = hoveredEvent.id;
      }
      indicator.style.display = 'none';
    } else {
      // Move mode - show indicator
      if (indicator.parentElement !== grid) {
        grid.appendChild(indicator);
      }
      indicator.style.display = 'block';
      indicator.style.top = minutesToPx(clampedMins) + 'px';
      dragState.dropDate = targetDate;
      dragState.dropMinutes = clampedMins;
    }
  }

  function onDragEnd(e) {
    finishDrag();
  }

  function onDragEndTouch(e) {
    finishDrag();
  }

  function finishDrag() {
    if (!dragState) return;

    const { eventId, ghost, indicator, eventEl, swapTarget, dropDate, dropMinutes, duration } = dragState;

    // Clean up
    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup', onDragEnd);
    document.removeEventListener('touchmove', onDragMoveTouch);
    document.removeEventListener('touchend', onDragEndTouch);
    document.querySelectorAll('.event.drag-over-swap').forEach(el => el.classList.remove('drag-over-swap'));

    ghost.remove();
    indicator.remove();
    if (eventEl) eventEl.classList.remove('dragging');

    if (swapTarget) {
      // Swap two events' times and dates
      const ev1 = events.find(e => e.id === eventId);
      const ev2 = events.find(e => e.id === swapTarget);
      if (ev1 && ev2) {
        const tmpDate = ev1.date;
        const tmpStart = ev1.start;
        const tmpEnd = ev1.end;
        ev1.date = ev2.date;
        ev1.start = ev2.start;
        ev1.end = ev2.end;
        ev2.date = tmpDate;
        ev2.start = tmpStart;
        ev2.end = tmpEnd;
        saveEvents();
      }
    } else if (dropDate && dropMinutes !== undefined) {
      // Move event
      const ev = events.find(e => e.id === eventId);
      if (ev) {
        ev.date = dropDate;
        ev.start = minutesToTime(dropMinutes);
        ev.end = minutesToTime(dropMinutes + duration);
        saveEvents();
      }
    }

    dragState = null;
    renderGrid();
  }

  // --- Resize (change duration) ---
  function onResizeMouseDown(e) {
    e.preventDefault();
    e.stopPropagation();

    const eventEl = e.target.closest('.event');
    const eventId = eventEl.dataset.eventId;
    const ev = events.find(ev => ev.id === eventId);
    if (!ev) return;

    startResize(eventId, ev, eventEl, e.clientY);
  }

  function onResizeTouchStart(e) {
    e.preventDefault();
    e.stopPropagation();

    const eventEl = e.target.closest('.event');
    const eventId = eventEl.dataset.eventId;
    const ev = events.find(ev => ev.id === eventId);
    if (!ev) return;

    const touch = e.touches[0];
    startResize(eventId, ev, eventEl, touch.clientY);
  }

  function startResize(eventId, ev, eventEl, startY) {
    resizeState = {
      eventId,
      startY,
      originalEndMins: timeToMinutes(ev.end),
      startMins: timeToMinutes(ev.start),
      eventEl,
    };

    const handle = eventEl.querySelector('.resize-handle');
    if (handle) handle.classList.add('active');

    document.addEventListener('mousemove', onResizeMove);
    document.addEventListener('mouseup', onResizeEnd);
    document.addEventListener('touchmove', onResizeMoveTouch, { passive: false });
    document.addEventListener('touchend', onResizeEndTouch);
  }

  function onResizeMove(e) {
    handleResizeMove(e.clientY);
  }

  function onResizeMoveTouch(e) {
    e.preventDefault();
    handleResizeMove(e.touches[0].clientY);
  }

  function handleResizeMove(clientY) {
    if (!resizeState) return;

    const { startY, originalEndMins, startMins, eventEl } = resizeState;
    const deltaY = clientY - startY;
    const deltaMins = (deltaY / HOUR_HEIGHT) * 60;
    let newEndMins = snapToGrid(originalEndMins + deltaMins);

    // Minimum 15 min event
    newEndMins = Math.max(startMins + SNAP_MINUTES, newEndMins);
    // Max bound
    newEndMins = Math.min(END_HOUR * 60, newEndMins);

    const newHeight = ((newEndMins - startMins) / 60) * HOUR_HEIGHT;
    eventEl.style.height = newHeight + 'px';

    // Update time display
    const timeEl = eventEl.querySelector('.event-time');
    if (timeEl) {
      timeEl.textContent = `${minutesToTime(startMins)} - ${minutesToTime(newEndMins)}`;
    }

    resizeState.currentEndMins = newEndMins;
  }

  function onResizeEnd() {
    finishResize();
  }

  function onResizeEndTouch() {
    finishResize();
  }

  function finishResize() {
    if (!resizeState) return;

    document.removeEventListener('mousemove', onResizeMove);
    document.removeEventListener('mouseup', onResizeEnd);
    document.removeEventListener('touchmove', onResizeMoveTouch);
    document.removeEventListener('touchend', onResizeEndTouch);

    const { eventId, currentEndMins, eventEl } = resizeState;

    const handle = eventEl.querySelector('.resize-handle');
    if (handle) handle.classList.remove('active');

    if (currentEndMins !== undefined) {
      const ev = events.find(e => e.id === eventId);
      if (ev) {
        ev.end = minutesToTime(currentEndMins);
        saveEvents();
      }
    }

    resizeState = null;
    renderGrid();
  }

  // --- Modal ---
  function populateTimeSelects() {
    eventStartSelect.innerHTML = '';
    eventEndSelect.innerHTML = '';

    for (let h = START_HOUR; h <= END_HOUR; h++) {
      for (let m = 0; m < 60; m += SNAP_MINUTES) {
        const time = minutesToTime(h * 60 + m);
        const label = `${h}:${String(m).padStart(2, '0')}`;
        eventStartSelect.innerHTML += `<option value="${time}">${label}</option>`;
        eventEndSelect.innerHTML += `<option value="${time}">${label}</option>`;
      }
    }
  }

  function openAddModal(date, start, end) {
    editingEventId = null;
    editingOriginalStart = null;
    modalTitle.textContent = '予定を追加';
    deleteBtn.classList.add('hidden');
    shiftAllGroup.classList.add('hidden');

    eventNameInput.value = '';
    eventDateInput.value = date;
    eventStartSelect.value = start;
    eventEndSelect.value = end;
    selectedColor = '#4A90D9';
    updateColorSelection();

    modalOverlay.classList.remove('hidden');
    eventNameInput.focus();
  }

  function openEditModal(eventId) {
    const ev = events.find(e => e.id === eventId);
    if (!ev) return;

    editingEventId = eventId;
    editingOriginalStart = ev.start;
    modalTitle.textContent = '予定を編集';
    deleteBtn.classList.remove('hidden');
    shiftAllGroup.classList.remove('hidden');
    shiftAllCheckbox.checked = false;

    eventNameInput.value = ev.title;
    eventDateInput.value = ev.date;
    eventStartSelect.value = ev.start;
    eventEndSelect.value = ev.end;
    selectedColor = ev.color;
    updateColorSelection();

    modalOverlay.classList.remove('hidden');
    eventNameInput.focus();
  }

  function closeModal() {
    modalOverlay.classList.add('hidden');
    editingEventId = null;
  }

  function updateColorSelection() {
    colorPicker.querySelectorAll('.color-option').forEach(btn => {
      btn.classList.toggle('selected', btn.dataset.color === selectedColor);
    });
  }

  // --- Event Handlers ---
  prevWeekBtn.addEventListener('click', () => {
    currentWeekStart.setDate(currentWeekStart.getDate() - 7);
    renderWeekHeader();
    renderGrid();
  });

  nextWeekBtn.addEventListener('click', () => {
    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    renderWeekHeader();
    renderGrid();
  });

  todayBtn.addEventListener('click', () => {
    currentWeekStart = getWeekStart(new Date());
    renderWeekHeader();
    renderGrid();
  });

  colorPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('.color-option');
    if (!btn) return;
    selectedColor = btn.dataset.color;
    updateColorSelection();
  });

  cancelBtn.addEventListener('click', closeModal);

  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  eventForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const title = eventNameInput.value.trim();
    const date = eventDateInput.value;
    const start = eventStartSelect.value;
    const end = eventEndSelect.value;

    if (!title || !date || !start || !end) return;

    if (timeToMinutes(end) <= timeToMinutes(start)) {
      alert('終了時間は開始時間より後にしてください');
      return;
    }

    if (editingEventId) {
      const ev = events.find(e => e.id === editingEventId);
      if (ev) {
        // Shift all events on the same day if checkbox is checked
        if (shiftAllCheckbox.checked && editingOriginalStart) {
          const delta = timeToMinutes(start) - timeToMinutes(editingOriginalStart);
          if (delta !== 0) {
            const originalDate = ev.date;
            events.forEach(other => {
              if (other.id !== editingEventId && other.date === originalDate) {
                let newStart = timeToMinutes(other.start) + delta;
                let newEnd = timeToMinutes(other.end) + delta;
                newStart = Math.max(START_HOUR * 60, Math.min(newStart, END_HOUR * 60));
                newEnd = Math.max(START_HOUR * 60, Math.min(newEnd, END_HOUR * 60));
                if (newEnd > newStart) {
                  other.start = minutesToTime(newStart);
                  other.end = minutesToTime(newEnd);
                }
              }
            });
          }
        }

        ev.title = title;
        ev.date = date;
        ev.start = start;
        ev.end = end;
        ev.color = selectedColor;
      }
    } else {
      events.push({
        id: generateId(),
        title,
        date,
        start,
        end,
        color: selectedColor,
      });
    }

    saveEvents();
    closeModal();
    renderGrid();
  });

  deleteBtn.addEventListener('click', () => {
    if (editingEventId) {
      events = events.filter(e => e.id !== editingEventId);
      saveEvents();
      closeModal();
      renderGrid();
    }
  });

  // --- Current time line update ---
  function updateTimeLine() {
    document.querySelectorAll('.current-time-line').forEach(el => {
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      if (mins >= START_HOUR * 60 && mins <= END_HOUR * 60) {
        el.style.top = minutesToPx(mins) + 'px';
      }
    });
  }

  // --- Init ---
  function init() {
    loadEvents();
    populateTimeSelects();
    renderTimeColumn();
    renderWeekHeader();
    renderGrid();

    // Update current time every minute
    setInterval(updateTimeLine, 60000);

    // Scroll to current time
    requestAnimationFrame(() => {
      const container = document.querySelector('.schedule-container');
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const scrollTo = minutesToPx(nowMins) - container.clientHeight / 3;
      container.scrollTop = Math.max(0, scrollTo);
    });
  }

  init();
})();
