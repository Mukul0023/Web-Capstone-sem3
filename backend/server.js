const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.set('io', io);

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

app.use('/api/auth', authRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/appointments', appointmentRoutes);

io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);

    socket.on('joinAppointmentRoom', (appointmentId) => {
        socket.join(`appt-${appointmentId}`);
    });

    // Broadcast emergency / priority token call to live board & patients
    socket.on('priorityCall', (payload) => {
        io.emit('priorityCall', payload);
    });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`Clinic Queue Server running on http://localhost:${PORT}`);
}); 