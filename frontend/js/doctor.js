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

// New Feature: Zero-Dependency Voice Announcement via Web Speech API
function announceToken(tokenNumber, patientName = '') {
    if (!('speechSynthesis' in window)) return;
    try {
        window.speechSynthesis.cancel();
        const room = doctorProfile?.room_number ? `, ${doctorProfile.room_number}` : '';
        const text = patientName
            ? `Token number ${tokenNumber}, ${patientName}, please proceed to the doctor's cabin${room}.`
            : `Token number ${tokenNumber}, please proceed to the doctor's cabin${room}.`;

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
    } catch (e) {}
}

// New Feature: Emergency / Priority Call Trigger
function triggerPriorityCall(appointmentId, tokenNumber, patientName) {
    announceToken(tokenNumber, patientName);
    socket.emit('priorityCall', {
        appointmentId,
        tokenNumber,
        patientName,
        doctorName: user.name
    });
    showToast(`Priority voice call sent for Token #${tokenNumber}`, 'warning');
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
    availBtn.style.background = doctorProfile.is_available ? 'linear-gradient(135deg, #22c55e, #15803d)' : '#475569';

    renderQueue(fullQueue);
}

function renderQueue(list) {
    document.getElementById('doctorQueue').innerHTML = list.map(a => `
        <tr>
            <td><strong>#${a.token_number}</strong></td>
            <td>${a.patient_name}<div style="font-size:0.78rem; color:var(--text-muted);">${a.patient_phone || ''}</div></td>
            <td>${a.symptoms}</td>
            <td><span class="badge badge-${a.status === 'In-Progress' ? 'progress' : a.status === 'Completed' ? 'completed' : 'waiting'}">${a.status}</span></td>
            <td><input type="text" id="rx-${a.id}" value="${a.prescription_notes || ''}" placeholder="Tab. Paracetamol 500mg BD..." style="padding:8px 10px; margin-bottom:0; width:100%;"></td>
            <td style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="btn btn-sm btn-warning" onclick="updateStatus(${a.id}, 'In-Progress')">Call Next</button>
                <button class="btn btn-sm btn-danger" onclick="triggerPriorityCall(${a.id}, ${a.token_number}, '${a.patient_name.replace(/'/g, "\\'")}')">Priority</button>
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

    // Automatically announce token via speaker when calling next patient
    if (status === 'In-Progress') {
        const appt = fullQueue.find(a => a.id === id);
        if (appt) announceToken(appt.token_number, appt.patient_name);
    }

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
loadQueue(); `nlet consultSeconds=0;setInterval(()=>{const a=fullQueue.find(x=>x.status==="In-Progress");const t=document.getElementById("liveConsultTimer");if(!t)return;if(a){consultSeconds++;t.innerText=`Token #${a.token_number} (${String(Math.floor(consultSeconds/60)).padStart(2,"0")}:${String(consultSeconds%60).padStart(2,"0")})`}else{consultSeconds=0;t.innerText="Idle"}},1000);const origRenderQueue=renderQueue;renderQueue=function(l){origRenderQueue(l);let s=document.getElementById("opdLiveSummary");if(!s){s=document.createElement("div");s.id="opdLiveSummary";s.className="stats-grid";s.style.marginBottom="16px";const tb=document.getElementById("doctorQueue")?.closest("table");if(tb)tb.parentNode.insertBefore(s,tb)}const w=fullQueue.filter(x=>x.status==="Waiting").length,c=fullQueue.filter(x=>x.status==="Completed").length;s.innerHTML=`<div class="stat-card"><span>Today Total</span><h2>${fullQueue.length}</h2></div><div class="stat-card" style="border-left-color:#f59e0b"><span>Waiting</span><h2>${w}</h2></div><div class="stat-card" style="border-left-color:#16a34a"><span>Completed</span><h2>${c}</h2></div><div class="stat-card" style="border-left-color:#059669"><span>Consult Timer</span><h2 id="liveConsultTimer" style="font-size:1.25rem">Idle</h2></div>`};
