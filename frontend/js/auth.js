let isRegister = false;
const toggleBtn = document.getElementById('toggleMode');

toggleBtn.addEventListener('click', () => {
    isRegister = !isRegister;
    document.getElementById('formTitle').innerText = isRegister ? 'Create Account' : 'Clinic Portal Login';
    document.getElementById('submitBtn').innerText = isRegister ? 'Register' : 'Login';
    document.getElementById('nameGroup').style.display = isRegister ? 'block' : 'none';
    document.getElementById('phoneGroup').style.display = isRegister ? 'block' : 'none';
    document.getElementById('roleGroup').style.display = isRegister ? 'block' : 'none';
    toggleBtn.innerText = isRegister ? 'Already registered? Login' : 'New Patient or Admin? Register here';
});

document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
    const payload = isRegister
        ? {
            name: document.getElementById('name').value,
            phone: document.getElementById('phone').value,
            email,
            password,
            role: document.getElementById('role').value
        }
        : { email, password };

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) return alert(data.message);

    if (isRegister) {
        alert('Registered successfully! Please login.');
        toggleBtn.click();
    } else {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        if (data.user.role === 'admin') window.location.href = 'admin.html';
        else if (data.user.role === 'doctor') window.location.href = 'doctor.html';
        else window.location.href = 'patient.html';
    }
});