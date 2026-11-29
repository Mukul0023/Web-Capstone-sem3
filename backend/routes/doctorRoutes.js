const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctorController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

router.get('/', verifyToken, doctorController.getAllDoctors);
router.post('/', verifyToken, authorizeRoles('admin'), doctorController.addDoctor);
router.patch('/:id/availability', verifyToken, authorizeRoles('admin', 'doctor'), doctorController.toggleAvailability);

module.exports = router;