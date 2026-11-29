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
    }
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

    if (typeof joinAllAppointmentRooms === 'function') {
        joinAllAppointmentRooms(myActiveTokens.map(a => a.id));
    }

    document.getElementById('myHistory').innerHTML = myActiveTokens.map(a => {
        let waitInfo = `<span class="badge badge-${a.status === 'In-Progress' ? 'progress' : a.status === 'Completed' ? 'completed' : 'waiting'}">${a.status}</span>`;
        if (a.status === 'Waiting') {
            const estMins = (a.patients_ahead + 1) * 10;
            waitInfo += `<div style="font-size:0.78rem; color:#64748b; margin-top:4px;">${a.patients_ahead} ahead • ~${estMins} min wait</div>`;
        }
        return `
            <tr>
                <td><strong>#${a.token_number}</strong></td>
                <td>${a.doctor_name}<div style="font-size:0.78rem; color:#64748b;">${a.room_number} • ${new Date(a.appointment_date).toLocaleDateString('en-IN')}</div></td>
                <td>${waitInfo}</td>
                <td>${a.prescription_notes || '<span style="color:#94a3b8;">Awaiting visit</span>'}</td>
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