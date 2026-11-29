const PDFDocument = require('pdfkit');
const db = require('../config/db');

async function broadcastLiveQueue(io, doctorId, date) {
    const [[current]] = await db.query(
        `SELECT a.token_number, u.name AS patient_name, d.room_number, du.name AS doctor_name
         FROM appointments a
         JOIN users u ON a.patient_id = u.id
         JOIN doctors d ON a.doctor_id = d.id
         JOIN users du ON d.user_id = du.id
         WHERE a.doctor_id = ? AND a.appointment_date = ? AND a.status = 'In-Progress'
         ORDER BY a.token_number ASC LIMIT 1`,
        [doctorId, date]
    );

    const [[waiting]] = await db.query(
        `SELECT COUNT(*) AS waitingCount FROM appointments
         WHERE doctor_id = ? AND appointment_date = ? AND status = 'Waiting'`,
        [doctorId, date]
    );

    io.emit('queueUpdate', {
        doctorId: Number(doctorId),
        date,
        nowServingToken: current ? current.token_number : 0,
        nowServingPatient: current ? current.patient_name : null,
        doctorName: current ? current.doctor_name : null,
        roomNumber: current ? current.room_number : null,
        waitingCount: waiting.waitingCount
    });
}

exports.bookAppointment = async (req, res) => {
    try {
        const { doctorId, appointmentDate, symptoms } = req.body;
        const today = appointmentDate || new Date().toISOString().split('T')[0];

        const [docRows] = await db.query('SELECT is_available FROM doctors WHERE id = ?', [doctorId]);
        if (docRows.length === 0) return res.status(404).json({ success: false, message: 'Doctor not found.' });
        if (!docRows[0].is_available) {
            return res.status(400).json({ success: false, message: 'Selected doctor is currently off-duty.' });
        }

        const [[lastToken]] = await db.query(
            'SELECT COALESCE(MAX(token_number), 0) AS maxToken FROM appointments WHERE doctor_id = ? AND appointment_date = ?',
            [doctorId, today]
        );

        const nextToken = lastToken.maxToken + 1;

        const [result] = await db.query(
            `INSERT INTO appointments (patient_id, doctor_id, appointment_date, token_number, symptoms, status)
             VALUES (?, ?, ?, ?, ?, 'Waiting')`,
            [req.user.id, doctorId, today, nextToken, symptoms || 'General Consultation']
        );

        const io = req.app.get('io');
        await broadcastLiveQueue(io, doctorId, today);

        res.status(201).json({
            success: true,
            message: `Token #${nextToken} booked successfully!`,
            data: {
                appointmentId: result.insertId,
                tokenNumber: nextToken,
                appointmentDate: today,
                status: 'Waiting'
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getMyAppointments = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT a.*, u.name AS doctor_name, d.specialization, d.room_number, d.consultation_fee,
                (SELECT COUNT(*) FROM appointments a2 
                 WHERE a2.doctor_id = a.doctor_id 
                   AND a2.appointment_date = a.appointment_date 
                   AND a2.status = 'Waiting' 
                   AND a2.token_number < a.token_number) AS patients_ahead
            FROM appointments a
            JOIN doctors d ON a.doctor_id = d.id
            JOIN users u ON d.user_id = u.id
            WHERE a.patient_id = ?
            ORDER BY a.appointment_date DESC, a.token_number DESC
        `, [req.user.id]);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getDoctorQueue = async (req, res) => {
    try {
        const today = req.query.date || new Date().toISOString().split('T')[0];
        const [docs] = await db.query('SELECT id, is_available, room_number FROM doctors WHERE user_id = ?', [req.user.id]);
        if (docs.length === 0) return res.status(404).json({ success: false, message: 'Doctor profile not found' });

        const doctor = docs[0];
        const [queue] = await db.query(`
            SELECT a.*, u.name AS patient_name, u.phone AS patient_phone
            FROM appointments a
            JOIN users u ON a.patient_id = u.id
            WHERE a.doctor_id = ? AND a.appointment_date = ?
            ORDER BY a.token_number ASC
        `, [doctor.id, today]);

        res.json({ success: true, doctor, data: queue });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAllAppointmentsAdmin = async (req, res) => {
    try {
        const today = req.query.date || new Date().toISOString().split('T')[0];
        const [rows] = await db.query(`
            SELECT a.*, p.name AS patient_name, p.phone AS patient_phone, du.name AS doctor_name, d.room_number, d.consultation_fee
            FROM appointments a
            JOIN users p ON a.patient_id = p.id
            JOIN doctors d ON a.doctor_id = d.id
            JOIN users du ON d.user_id = du.id
            WHERE a.appointment_date = ?
            ORDER BY a.doctor_id ASC, a.token_number ASC
        `, [today]);
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAdminAnalytics = async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const [[stats]] = await db.query(`
            SELECT 
                COUNT(*) AS totalToday,
                SUM(CASE WHEN a.status = 'Waiting' THEN 1 ELSE 0 END) AS waitingCount,
                SUM(CASE WHEN a.status = 'Completed' THEN 1 ELSE 0 END) AS completedCount,
                COALESCE(SUM(CASE WHEN a.status != 'Cancelled' THEN d.consultation_fee ELSE 0 END), 0) AS estRevenue
            FROM appointments a
            JOIN doctors d ON a.doctor_id = d.id
            WHERE a.appointment_date = ?
        `, [today]);

        res.json({ success: true, data: stats });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.updateTokenStatus = async (req, res) => {
    try {
        const { status, prescriptionNotes } = req.body;
        const { id } = req.params;

        const [appts] = await db.query('SELECT * FROM appointments WHERE id = ?', [id]);
        if (appts.length === 0) return res.status(404).json({ success: false, message: 'Appointment not found' });
        const appt = appts[0];

        if (status === 'In-Progress') {
            await db.query(
                `UPDATE appointments SET status = 'Completed' 
                 WHERE doctor_id = ? AND appointment_date = ? AND status = 'In-Progress'`,
                [appt.doctor_id, appt.appointment_date]
            );
        }

        await db.query(
            'UPDATE appointments SET status = ?, prescription_notes = COALESCE(?, prescription_notes) WHERE id = ?',
            [status, prescriptionNotes || null, id]
        );

        const dateStr = new Date(appt.appointment_date).toISOString().split('T')[0];
        const io = req.app.get('io');
        await broadcastLiveQueue(io, appt.doctor_id, dateStr);

        res.json({ success: true, message: `Token #${appt.token_number} updated to ${status}` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getLiveQueueStatus = async (req, res) => {
    try {
        const today = new Date().toISOString().split('T')[0];
        const [summary] = await db.query(`
            SELECT d.id AS doctorId, u.name AS doctorName, d.specialization, d.room_number, d.is_available,
                COALESCE((SELECT token_number FROM appointments WHERE doctor_id = d.id AND appointment_date = ? AND status = 'In-Progress' LIMIT 1), 0) AS nowServingToken,
                (SELECT COUNT(*) FROM appointments WHERE doctor_id = d.id AND appointment_date = ? AND status = 'Waiting') AS waitingCount
            FROM doctors d
            JOIN users u ON d.user_id = u.id
        `, [today, today]);

        res.json({ success: true, data: summary });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.downloadPrescriptionPDF = async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT a.*, p.name AS patient_name, p.phone AS patient_phone,
                   du.name AS doctor_name, d.specialization, d.room_number
            FROM appointments a
            JOIN users p ON a.patient_id = p.id
            JOIN doctors d ON a.doctor_id = d.id
            JOIN users du ON d.user_id = du.id
            WHERE a.id = ?
        `, [req.params.id]);

        if (rows.length === 0) return res.status(404).json({ success: false, message: 'Record not found' });
        const record = rows[0];

        const doc = new PDFDocument({ margin: 50 });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=Prescription_Token_${record.token_number}.pdf`);
        doc.pipe(res);

        doc.fillColor('#0284c7').fontSize(22).text('MEDIQUEUE HEALTH CLINIC', { align: 'center' });
        doc.fillColor('#475569').fontSize(10).text('Sohna Road, Haryana • Contact: +91-9876543210 • Reg No: HR-MED-2026', { align: 'center' });
        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
        doc.moveDown();

        doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text(`Consulting Doctor: ${record.doctor_name} (${record.specialization})`);
        doc.font('Helvetica').fontSize(10).text(`Room: ${record.room_number} | Date: ${new Date(record.appointment_date).toLocaleDateString('en-IN')}`);
        doc.moveDown(0.8);

        doc.font('Helvetica-Bold').fontSize(11).text(`Patient Name: ${record.patient_name}   |   Token #: ${record.token_number}`);
        doc.font('Helvetica').fontSize(10).text(`Phone: ${record.patient_phone || 'N/A'}   |   Status: ${record.status}`);
        doc.moveDown();
        doc.moveTo(50, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
        doc.moveDown();

        doc.font('Helvetica-Bold').fontSize(11).text('Reported Symptoms:');
        doc.font('Helvetica').fontSize(10).text(record.symptoms || 'General Checkup');
        doc.moveDown();

        doc.fillColor('#0284c7').font('Helvetica-Bold').fontSize(14).text('Rx (Digital Prescription):');
        doc.moveDown(0.4);
        doc.fillColor('#0f172a').font('Helvetica').fontSize(11).text(
            record.prescription_notes || 'Consultation pending. No prescription recorded yet.',
            { lineGap: 5 }
        );

        doc.moveDown(4);
        doc.fontSize(9).fillColor('#64748b').text('Digitally generated via MediQueue Clinical Portal • Valid without physical stamp.', { align: 'center' });
        doc.end();
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAppointmentMessages = async (req, res) => {
    try {
        const [rows] = await db.query(
            'SELECT * FROM messages WHERE appointment_id = ? ORDER BY created_at ASC',
            [req.params.id]
        );
        res.json({ success: true, data: rows });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.sendAppointmentMessage = async (req, res) => {
    try {
        const { messageText } = req.body;
        const appointmentId = req.params.id;
        if (!messageText || !messageText.trim()) {
            return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
        }

        const [result] = await db.query(
            `INSERT INTO messages (appointment_id, sender_id, sender_name, sender_role, message_text)
             VALUES (?, ?, ?, ?, ?)`,
            [appointmentId, req.user.id, req.user.name, req.user.role, messageText.trim()]
        );

        const newMessage = {
            id: result.insertId,
            appointment_id: Number(appointmentId),
            sender_id: req.user.id,
            sender_name: req.user.name,
            sender_role: req.user.role,
            message_text: messageText.trim(),
            created_at: new Date()
        };

        const io = req.app.get('io');
        io.to(`appt-${appointmentId}`).emit('newChatMessage', newMessage);

        res.status(201).json({ success: true, data: newMessage });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
}; 