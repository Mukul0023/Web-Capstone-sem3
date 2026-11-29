const express = require('express');
const router = express.Router();
const apptController = require('../controllers/appointmentController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/live-board', apptController.getLiveQueueStatus);
router.post('/', verifyToken, authorizeRoles('patient'), apptController.bookAppointment);
router.get('/my-history', verifyToken, authorizeRoles('patient'), apptController.getMyAppointments);
router.get('/doctor-queue', verifyToken, authorizeRoles('doctor'), apptController.getDoctorQueue);
router.get('/all', verifyToken, authorizeRoles('admin'), apptController.getAllAppointmentsAdmin);
router.get('/admin/analytics', verifyToken, authorizeRoles('admin'), apptController.getAdminAnalytics);
router.get('/:id/prescription-pdf', verifyToken, authorizeRoles('admin', 'doctor', 'patient'), apptController.downloadPrescriptionPDF);
router.patch('/:id/status', verifyToken, authorizeRoles('admin', 'doctor'), apptController.updateTokenStatus);
router.get('/:id/messages', verifyToken, authorizeRoles('admin', 'doctor', 'patient'), apptController.getAppointmentMessages);
router.post('/:id/messages', verifyToken, authorizeRoles('admin', 'doctor', 'patient'), apptController.sendAppointmentMessage);

module.exports = router;