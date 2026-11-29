const token = localStorage.getItem('token');
const user = JSON.parse(localStorage.getItem('user') || 'null');
if (!token || !user || user.role !== 'doctor') window.location.href = 'index.html';

document.getElementById('userBadge').innerText = `${user.name}`;
let doctorProfile = null;
let fullQueue = [];

function showToast(msg, type = 'success') {
    const box = document.getElementById('toastBox');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerText = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
}

const socket = io();
socket.on('queueUpdate', () => loadQueue());

async function loadQueue() {
    const res = await fetch('/api/appointments/doctor-queue', { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!data.success) return;

    doctorProfile = data.doctor;
    fullQueue = data.data || [];

    if (typeof joinAllAppointmentRooms === 'function') {
        joinAllAppointmentRooms(fullQueue.map(a => a.id));
    }

    const availBtn = document.getElementById('availBtn');
    availBtn.innerText = doctorProfile.is_available ? 'Status: On Duty' : 'Status: Off Duty';
    availBtn.style.background = doctorProfile.is_available ? '#16a34a' : '#64748b';

    renderQueue(fullQueue);
}

function renderQueue(list) {
    document.getElementById('doctorQueue').innerHTML = list.map(a => `
        <tr>
            <td><strong>#${a.token_number}</strong></td>
            <td>${a.patient_name}<div style="font-size:0.78rem; color:#64748b;">${a.patient_phone || ''}</div></td>
            <td>${a.symptoms}</td>
            <td><span class="badge badge-${a.status === 'In-Progress' ? 'progress' : a.status === 'Completed' ? 'completed' : 'waiting'}">${a.status}</span></td>
            <td><input type="text" id="rx-${a.id}" value="${a.prescription_notes || ''}" placeholder="Tab. Paracetamol 500mg BD..." style="padding:7px; border:1px solid #cbd5e1; border-radius:6px; width:100%;"></td>
            <td style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-warning" onclick="updateStatus(${a.id}, 'In-Progress')">Call Next</button>
                <button class="btn btn-sm btn-success" onclick="updateStatus(${a.id}, 'Completed')">Complete Rx</button>
                <button class="btn btn-sm" data-chat-btn="${a.id}" onclick="openChat(${a.id}, 'Token #${a.token_number} (${a.patient_name})')">Chat</button>
            </td>
        </tr>
    `).join('');

    if (typeof updateUnreadBadges === 'function') updateUnreadBadges();
}

document.getElementById('patientSearch').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    renderQueue(fullQueue.filter(p => p.patient_name.toLowerCase().includes(q) || String(p.token_number).includes(q)));
});

async function updateStatus(id, status) {
    const notes = document.getElementById(`rx-${id}`).value;
    const res = await fetch(`/api/appointments/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, prescriptionNotes: notes })
    });
    const data = await res.json();
    if (!data.success) return showToast(data.message, 'error');
    showToast(data.message, 'success');
    loadQueue();
}

async function toggleMyAvailability() {
    if (!doctorProfile) return;
    const nextState = !doctorProfile.is_available;
    await fetch(`/api/doctors/${doctorProfile.id}/availability`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ isAvailable: nextState })
    });
    showToast(`Availability set to ${nextState ? 'On Duty' : 'Off Duty'}`);
    loadQueue();
}

function logout() { localStorage.clear(); window.location.href = 'index.html'; }
loadQueue(); 