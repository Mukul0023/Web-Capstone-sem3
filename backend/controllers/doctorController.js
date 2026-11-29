const bcrypt = require('bcryptjs');
const db = require('../config/db');

exports.addDoctor = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const { name, email, phone, password, specialization, consultationFee, roomNumber } = req.body;

        const hashed = await bcrypt.hash(password || 'Doctor@123', 10);
        const [userRes] = await conn.query(
            'INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)',
            [name, email, phone || '', hashed, 'doctor']
        );

        const [docRes] = await conn.query(
            'INSERT INTO doctors (user_id, specialization, consultation_fee, room_number) VALUES (?, ?, ?, ?)',
            [userRes.insertId, specialization, consultationFee || 300, roomNumber || 'Room 101']
        );

        await conn.commit();
        res.status(201).json({
            success: true,
            message: 'Doctor added successfully',
            data: { doctorId: docRes.insertId, name, specialization, roomNumber: roomNumber || 'Room 101' }
        });
    } catch (error) {
        await conn.rollback();
        res.status(400).json({ success: false, message: error.message });
    } finally {
        conn.release();
    }
};

exports.getAllDoctors = async (req, res) => {
    try {
        const [doctors] = await db.query(`
            SELECT d.id AS doctorId, u.name, u.email, u.phone, d.specialization, d.consultation_fee, d.room_number, d.is_available
            FROM doctors d
            JOIN users u ON d.user_id = u.id
        `);
        res.json({ success: true, data: doctors });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.toggleAvailability = async (req, res) => {
    try {
        const { isAvailable } = req.body;
        await db.query('UPDATE doctors SET is_available = ? WHERE id = ?', [isAvailable ? 1 : 0, req.params.id]);
        res.json({ success: true, message: 'Doctor availability updated' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};