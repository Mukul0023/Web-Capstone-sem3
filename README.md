# Local Clinic & Doctor Appointment Queue System (with Live Token Tracking & Consultation Chat)

A full-stack, real-time clinic appointment booking, live token tracking, PDF digital prescription, and Socket.IO consultation chat platform built with Node.js, Express, MySQL, JWT Authentication, and Socket.IO.

---

## A. Problem Statement

### The Problem
In small and medium-sized local clinics, patients face long, unpredictable waiting times because token queues are managed manually on paper registers. Patients sitting outside—or traveling from home—have no visibility into which token number is currently being consulted, nor can they communicate quick updates (such as running 10 minutes late) to reception or the doctor.

### Target Users & Real-World Use Case
- **Target Users:** Clinic Receptionists (Admin), Consulting Doctors, and Outpatients.
- **Real-World Use Case:** A patient registers online, selects a specialist, and receives an instant sequential token number along with live wait-time estimation. On the Live Token Board (`Now Serving: Token #12`), the patient tracks queue movement in real time via WebSockets, chats directly with the doctor or reception inside a token-specific chat room, and downloads their official PDF prescription once the consultation is completed.

### Why It Is Needed
Heavy hospital ERP suites are expensive and overly complex for neighborhood clinics. A lightweight web application with real-time Socket.IO queue broadcasting, instant consultation chat, and downloadable PDF prescriptions eliminates waiting-room congestion and streamlines clinic operations.

---

## B. Solution & Technology Stack

### Proposed Solution
We developed a 3-role full-stack web application combining RESTful APIs with bi-directional Socket.IO event broadcasting so every token status update and chat message reflects immediately across Patient, Doctor, and Reception screens without page reloads.

### Key Features Implemented
- **JWT Authentication & 3-Role RBAC:** Separate access-controlled portals for **Admin (Reception)**, **Doctor**, and **Patient** using `bcryptjs` and `jsonwebtoken`.
- **Automated Sequential Token Generation & Wait Estimator:** Assigns per-doctor, per-day token numbers (`#1, #2, #3...`) and calculates live queue position and estimated wait time.
- **Real-Time Live Token Board (`Socket.IO`):** Broadcasts `queueUpdate` events with an audio notification chime whenever a doctor calls the next patient or completes a consultation.
- **Token-Scoped Live Consultation Chat (`Socket.IO` Rooms):** Enables real-time two-way messaging between Patient and Doctor/Reception Admin (`appt-<id>` rooms) with persistent MySQL message history.
- **Digital Prescription Notes & PDF Export (`PDFKit`):** Doctors record consultation notes that patients and staff can download as formatted clinic letterhead PDFs.
- **Reception Analytics & Queue Control:** Admin staff can onboard doctors, track daily patient/revenue KPIs, and manage or cancel tokens in real time.

### Technology Stack

| Layer | Technologies Used | Purpose in the System |
| :--- | :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES6+), Socket.IO Client | Builds responsive role-specific portals, live token boards, and real-time chat drawers. |
| **Backend** | Node.js, Express.js, Socket.IO Server | Exposes RESTful APIs with JWT verification, role middleware, and WebSocket room broadcasting. |
| **Database** | MySQL (`mysql2`) | Stores normalized relational tables (`users`, `doctors`, `appointments`, `messages`) with foreign-key constraints. |
| **Security & PDF** | `jsonwebtoken`, `bcryptjs`, `pdfkit`, `dotenv`, `cors` | Secures API routes, hashes passwords, and generates downloadable PDF prescriptions. |

---

## C. How to Run the Application

### 1. Prerequisites
- **Node.js** (v18.x or higher) & **npm**
- **MySQL Server** (v8.0 or higher)
- **Git**

### 2. Clone the Repository
```bash
git clone [https://github.com/Mukul0023/Web-Capstone-sem3.git](https://github.com/Mukul0023/Web-Capstone-sem3.git)
cd clinic-appointment-queue-system