const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user || user.role !== 'admin') window.location.href = 'index.html';

document.getElementById('userBadge').innerText = `${user.name}`;

function showToast(msg, type = 'success') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerText = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

const socket = io();
socket.on('queueUpdate', () => {
    loadAdminQueue();
    loadStats();
});

async function loadStats() {
    const res = await fetch('/api/appointments/admin/analytics', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (data.success) {
        document.getElementById('statTotal').innerText = data.data.totalToday || 0;
        document.getElementById('statWaiting').innerText = data.data.waitingCount || 0;
        document.getElementById('statCompleted').innerText = data.data.completedCount || 0;
        document.getElementById('statRevenue').innerText = `₹${Number(data.data.estRevenue || 0).toFixed(0)}`;
    }
}

document.getElementById('addDoctorForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
        name: document.getElementById('docName').value,
        email: document.getElementById('docEmail').value,
        password: document.getElementById('docPass').value,
        specialization: document.getElementById('docSpec').value,
        roomNumber: document.getElementById('docRoom').value,
        consultationFee: Number(document.getElementById('docFee').value)
    };
    const res = await fetch('/api/doctors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) return showToast(data.message, 'error');
    showToast('Doctor onboarded successfully!', 'success');
    e.target.reset();
});

async function loadAdminQueue() {
    const res = await fetch('/api/appointments/all', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    const list = data.data || [];

    if (typeof joinAllAppointmentRooms === 'function') {
        joinAllAppointmentRooms(list.map(a => a.id));
    }

    document.getElementById('adminQueue').innerHTML = list.map(a => `
        <tr>
            <td><strong>#${a.token_number}</strong></td>
            <td>${a.patient_name}</td>
            <td>${a.doctor_name} (${a.room_number})</td>
            <td><span class="badge badge-${a.status === 'In-Progress' ? 'progress' : a.status === 'Completed' ? 'completed' : a.status === 'Cancelled' ? 'cancelled' : 'waiting'}">${a.status}</span></td>
            <td style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-warning" onclick="overrideStatus(${a.id}, 'In-Progress')">Call</button>
                <button class="btn btn-sm btn-danger" onclick="overrideStatus(${a.id}, 'Cancelled')">Cancel</button>
                <button class="btn btn-sm" data-chat-btn="${a.id}" onclick="openChat(${a.id}, 'Reception — Token #${a.token_number}')">Chat</button>
            </td>
        </tr>
    `).join('');

    if (typeof updateUnreadBadges === 'function') updateUnreadBadges();
}

async function overrideStatus(id, status) {
    await fetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
    });
    showToast(`Token updated to ${status}`);
    loadAdminQueue();
    loadStats();
}

function logout() { localStorage.clear(); window.location.href = 'index.html'; }
loadStats();
loadAdminQueue(); 