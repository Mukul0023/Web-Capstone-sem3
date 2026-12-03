const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user || user.role !== 'patient') window.location.href = 'index.html';

document.getElementById('userBadge').innerText = `${user.name}`;
document.getElementById('apptDate').value = new Date().toISOString().split('T')[0];

let myActiveTokens = [];

function showToast(msg, type = 'success') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerText = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

function playDing() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    } catch (e) {}
}

// New Feature: Zero-Dependency Voice Announcement via Web Speech API
function speakAnnouncement(text) {
    if (!('speechSynthesis' in window)) return;
    try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
    } catch (e) {}
}

// New Feature: Live Queue Progress & ETA Card Updater
function renderActiveQueueTracker() {
    const trackerCard = document.getElementById('etaTrackerCard');
    const etaContainer = document.getElementById('eta-container');
    if (!trackerCard || !etaContainer) return;

    const activeAppt = myActiveTokens.find(a => a.status === 'In-Progress' || a.status === 'Waiting');
    if (!activeAppt) {
        trackerCard.style.display = 'none';
        return;
    }

    trackerCard.style.display = 'block';
    const isServing = activeAppt.status === 'In-Progress';
    const ahead = isServing ? 0 : Math.max(0, Number(activeAppt.patients_ahead || 0));
    const estMins = isServing ? 0 : (ahead + 1) * 10;

    // Progress percentage calculation
    const totalSteps = Math.max(1, Number(activeAppt.token_number || 1));
    const progressPercent = isServing
        ? 100
        : Math.min(92, Math.max(15, Math.round(((totalSteps - ahead) / totalSteps) * 100)));

    etaContainer.innerHTML = `
        <div class="eta-box">
            <span>Your Token: <strong>#${activeAppt.token_number}</strong> (${activeAppt.doctor_name} • ${activeAppt.room_number})</span>
            <span>${isServing ? '🟢 Your Turn Now! Proceed to Cabin' : `Patients Ahead: <strong>${ahead}</strong> • Est. Wait: <strong>~${estMins} mins</strong>`}</span>
        </div>
        <div class="progress-track">
            <div class="progress-fill" style="width: ${progressPercent}%"></div>
        </div>
    `;
}

const socket = io();
socket.on('queueUpdate', (payload) => {
    loadLiveBoard();
    loadMyHistory();
    if (payload.nowServingToken > 0) {
        playDing();
        const banner = document.getElementById('callBanner');
        document.getElementById('callBannerText').innerText =
            `NOW SERVING: Token #${payload.nowServingToken} (${payload.doctorName} • ${payload.roomNumber})`;
        banner.style.display = 'flex';

        speakAnnouncement(`Token number ${payload.nowServingToken}, please proceed to ${payload.doctorName}, ${payload.roomNumber}.`);
    }
});

// Optional Priority / Emergency Call Listener
socket.on('priorityCall', (payload) => {
    playDing();
    const banner = document.getElementById('callBanner');
    const msg = `PRIORITY CALL: Token #${payload.tokenNumber} (${payload.patientName || 'Emergency'}) — Please proceed immediately!`;
    document.getElementById('callBannerText').innerText = msg;
    banner.style.display = 'flex';
    speakAnnouncement(msg);
    showToast(msg, 'warning');
});

async function loadLiveBoard() {
    const res = await fetch('/api/appointments/live-board');
    const data = await res.json();
    document.getElementById('liveBoard').innerHTML = (data.data || []).map(d => `
        <div class="token-card ${d.is_available ? '' : 'offline'}">
            <h4>${d.doctorName}</h4>
            <div class="token-spec">${d.specialization} • ${d.room_number}</div>
            <div class="token-number">Token #${d.nowServingToken || '--'}</div>
            <div class="token-meta">
                ${d.is_available ? `Now Serving • ${d.waitingCount} Waiting` : 'Doctor Currently Off-Duty'}
            </div>
        </div>
    `).join('');
}

async function loadDoctors() {
    const res = await fetch('/api/doctors', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    document.getElementById('doctorSelect').innerHTML = (data.data || []).map(d =>
        `<option value="${d.doctorId}" ${!d.is_available ? 'disabled' : ''}>
            ${d.name} (${d.specialization}) — ₹${d.consultation_fee} ${!d.is_available ? '[Off-Duty]' : ''}
        </option>`
    ).join('');
}

async function loadMyHistory() {
    const res = await fetch('/api/appointments/my-history', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    myActiveTokens = data.data || [];

    // Update top live ETA & Progress card
    renderActiveQueueTracker();

    if (typeof joinAllAppointmentRooms === 'function') {
        joinAllAppointmentRooms(myActiveTokens.map(a => a.id));
    }

    document.getElementById('myHistory').innerHTML = myActiveTokens.map(a => {
        let waitInfo = `<span class="badge badge-${a.status === 'In-Progress' ? 'progress' : a.status === 'Completed' ? 'completed' : a.status === 'Cancelled' ? 'cancelled' : 'waiting'}">${a.status}</span>`;
        if (a.status === 'Waiting') {
            const estMins = (a.patients_ahead + 1) * 10;
            waitInfo += `<div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">${a.patients_ahead} ahead • ~${estMins} min wait</div>`;
        }
        return `
            <tr>
                <td><strong>#${a.token_number}</strong></td>
                <td>${a.doctor_name}<div style="font-size:0.78rem; color:var(--text-muted);">${a.room_number} • ${new Date(a.appointment_date).toLocaleDateString('en-IN')}</div></td>
                <td>${waitInfo}</td>
                <td>${a.prescription_notes || '<span style="color:var(--text-muted);">Awaiting visit</span>'}</td>
                <td style="display:flex; gap:6px;">
                    <button class="btn btn-sm btn-outline" onclick="downloadRx(${a.id}, ${a.token_number})">PDF Rx</button>
                    <button class="btn btn-sm" data-chat-btn="${a.id}" onclick="openChat(${a.id}, 'Chat — Token #${a.token_number}')">Chat</button>
                </td>
            </tr>
        `;
    }).join('');

    if (typeof updateUnreadBadges === 'function') updateUnreadBadges();
}

async function downloadRx(id, tokenNo) {
    const res = await fetch(`/api/appointments/${id}/prescription-pdf`, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Prescription_Token_${tokenNo}.pdf`;
    a.click();
}

document.getElementById('bookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        doctorId: Number(document.getElementById('doctorSelect').value),
        appointmentDate: document.getElementById('apptDate').value,
        symptoms: document.getElementById('symptoms').value
    };
    const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) return showToast(data.message, 'error');
    showToast(data.message, 'success');
    e.target.reset();
    document.getElementById('apptDate').value = new Date().toISOString().split('T')[0];
    loadMyHistory();
    loadLiveBoard();
});

function logout() { localStorage.clear(); window.location.href = 'index.html'; }

loadLiveBoard();
loadDoctors();
loadMyHistory(); 
