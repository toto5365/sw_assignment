/* ==========================================
   KU EVENT APP.JS - Frontend Logic & SPA Router
   ========================================== */

// --- INITIAL DATA & LOCALSTORAGE HELPERS ---
const initDatabase = () => {
  if (!localStorage.getItem('ku_event_users')) {
    // Default demo user
    const defaultUsers = [
      {
        id: 'testuser',
        pw: 'password123',
        name: '김고대',
        sid: '2021120345',
        dept: '컴퓨터학과',
        birth: '2002-05-05'
      }
    ];
    localStorage.setItem('ku_event_users', JSON.stringify(defaultUsers));
  }

  // Initialize or migrate event list to support department filtering
  const existingList = localStorage.getItem('ku_event_list');
  if (!existingList || JSON.parse(existingList).some(e => !e.dept)) {
    localStorage.setItem('ku_event_list', JSON.stringify([]));
  }

  if (!localStorage.getItem('ku_event_applications')) {
    localStorage.setItem('ku_event_applications', JSON.stringify([]));
  }
};

// Initialize DB
initDatabase();

// --- STATE MANAGEMENT ---
const state = {
  currentUser: null, // Logged in user object
  activeView: 'view-login',
  currentEvent: null, // Selected event for FCFS
  serverTimeOffset: 0, // Simulated network delay / server clock sync offset
  verificationContext: null, // 'signup' | 'find_id' | 'find_pw'
  verificationCallback: null,
  generatedCode: '',
  timerInterval: null
};

// --- CUSTOM DIALOG & TOAST SERVICE ---
const showToast = (message, type = 'info') => {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let emoji = 'ℹ️';
  if (type === 'success') emoji = '✅';
  else if (type === 'error') emoji = '❌';
  
  toast.innerHTML = `<span>${emoji}</span><span>${message}</span>`;
  container.appendChild(toast);
  
  // Remove toast after animation finishes
  setTimeout(() => {
    toast.remove();
  }, 3200);
};

const showCustomDialog = (title, message, icon = '⚠️') => {
  return new Promise((resolve) => {
    const modal = document.getElementById('custom-dialog-modal');
    document.getElementById('dialog-icon').textContent = icon;
    document.getElementById('dialog-title').textContent = title;
    document.getElementById('dialog-message').textContent = message;
    
    modal.classList.add('active');
    
    const closeBtn = document.getElementById('btn-dialog-close');
    const handleClose = () => {
      modal.classList.remove('active');
      closeBtn.removeEventListener('click', handleClose);
      resolve();
    };
    closeBtn.addEventListener('click', handleClose);
  });
};

// --- ROUTER / VIEW NAVIGATION ---
const navigateTo = (viewId) => {
  // Hide all views
  document.querySelectorAll('.view-section').forEach(section => {
    section.classList.add('hidden');
    section.classList.remove('active');
  });

  // Show target view
  const target = document.getElementById(viewId);
  if (target) {
    target.classList.remove('hidden');
    target.classList.add('active');
    state.activeView = viewId;
  }

  // Header display logic
  const header = document.getElementById('main-header');
  if (viewId === 'view-login' || viewId === 'view-signup' || viewId === 'view-signup-success') {
    header.classList.add('hidden');
  } else {
    header.classList.remove('hidden');
    // Update department in header
    if (state.currentUser) {
      document.getElementById('header-user-dept').textContent = state.currentUser.dept;
    }
  }

  // Screen-specific load actions
  if (viewId === 'view-events') {
    renderEvents();
  } else if (viewId === 'view-profile') {
    resetProfileView();
  } else if (viewId === 'view-my-applications') {
    renderMyApplications();
  }

  // Scroll to top
  window.scrollTo(0, 0);
};

// --- MOCK DATABASE ACTIONS ---
const getUsers = () => JSON.parse(localStorage.getItem('ku_event_users')) || [];
const saveUsers = (users) => localStorage.setItem('ku_event_users', JSON.stringify(users));

const getEvents = () => JSON.parse(localStorage.getItem('ku_event_list')) || [];
const saveEvents = (events) => localStorage.setItem('ku_event_list', JSON.stringify(events));

const getApps = () => JSON.parse(localStorage.getItem('ku_event_applications')) || [];
const saveApps = (apps) => localStorage.setItem('ku_event_applications', JSON.stringify(apps));

// --- SERVER TIME SYNC & LOOP ---
// Real-time loop using requestAnimationFrame for smooth millisecond displays
let clockFrameId = null;
const updateServerTime = () => {
  const now = new Date(Date.now() + state.serverTimeOffset);
  
  // Format: HH:MM:SS
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');

  const display = document.getElementById('server-time-display');
  if (display) {
    display.innerHTML = `${hh}:${mm}:${ss}.<span class="ms">${ms}</span>`;
  }

  // If FCFS apply view is active, update the apply button state
  if (state.activeView === 'view-apply' && state.currentEvent) {
    const target = new Date(state.currentEvent.targetTime);
    const applyBtn = document.getElementById('btn-submit-apply');

    if (now >= target) {
      // Event started! Enable apply button
      applyBtn.classList.remove('disabled');
      applyBtn.textContent = '신청하기 ⚡';
    } else {
      // Event not started yet
      applyBtn.classList.add('disabled');
      const diffMs = target - now;
      if (diffMs > 60000) {
        applyBtn.textContent = '신청 대기 중...';
      } else {
        // Show seconds remaining when less than 1 minute
        applyBtn.textContent = `신청 대기 중 (${Math.ceil(diffMs / 1000)}초 전)`;
      }
    }
  }

  clockFrameId = requestAnimationFrame(updateServerTime);
};

// Start the clock loop
const startClock = () => {
  if (!clockFrameId) {
    clockFrameId = requestAnimationFrame(updateServerTime);
  }
};

startClock();

// --- AUTHENTICATION FLOWS ---

// Login Submit
document.getElementById('login-form').addEventListener('submit', (e) => {
  const idVal = document.getElementById('login-id').value.trim();
  const pwVal = document.getElementById('login-pw').value;

  const users = getUsers();
  const matchedUser = users.find(u => u.id === idVal && u.pw === pwVal);

  if (matchedUser) {
    state.currentUser = matchedUser;
    localStorage.setItem('ku_event_session', JSON.stringify(matchedUser));
    // Reset login inputs
    document.getElementById('login-id').value = '';
    document.getElementById('login-pw').value = '';
    showToast(`${matchedUser.name}님 환영합니다!`, 'success');
    navigateTo('view-events');
  } else {
    showCustomDialog('로그인 실패', '아이디 또는 비밀번호가 틀렸습니다.', '❌');
  }
});

// Check existing session
const checkSession = () => {
  const session = localStorage.getItem('ku_event_session');
  if (session) {
    state.currentUser = JSON.parse(session);
    navigateTo('view-events');
  } else {
    navigateTo('view-login');
  }
};

// Auto check session on load
window.addEventListener('DOMContentLoaded', checkSession);

// Logout Link
const performLogout = () => {
  localStorage.removeItem('ku_event_session');
  state.currentUser = null;
  closeMenu();
  showToast('로그아웃되었습니다.', 'info');
  navigateTo('view-login');
};
document.getElementById('menu-link-logout').addEventListener('click', (e) => {
  e.preventDefault();
  performLogout();
});

// --- GENERAL SMS PHONE VERIFICATION SIMULATION ---
const openVerificationModal = (context, callback) => {
  state.verificationContext = context;
  state.verificationCallback = callback;
  state.generatedCode = '';
  
  // Reset modal state
  document.getElementById('verify-phone').value = '';
  document.getElementById('verify-phone').disabled = false;
  document.getElementById('verify-code').value = '';
  document.getElementById('verification-code-group').classList.add('hidden');
  document.getElementById('verification-message').className = 'modal-msg';
  document.getElementById('verification-message').textContent = '';
  document.getElementById('btn-send-code').textContent = '인증번호 전송';
  document.getElementById('btn-send-code').disabled = false;
  
  clearInterval(state.timerInterval);

  // Show modal
  document.getElementById('verification-modal').classList.add('active');
};

const closeVerificationModal = () => {
  document.getElementById('verification-modal').classList.remove('active');
  clearInterval(state.timerInterval);
};

// Hook Close Buttons for all modal overlays
document.querySelectorAll('.modal-close-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    // Closes whichever modal is open
    e.target.closest('.modal-overlay').classList.remove('active');
    clearInterval(state.timerInterval);
  });
});

// Click send SMS code inside Verification Modal (for Signup)
document.getElementById('btn-send-code').addEventListener('click', () => {
  const phone = document.getElementById('verify-phone').value.trim();
  if (!phone || !/^01[016789]-\d{3,4}-\d{4}$/.test(phone) && !/^\d{10,11}$/.test(phone)) {
    const msg = document.getElementById('verification-message');
    msg.textContent = '올바른 휴대폰 번호를 입력해 주세요. (예: 010-1234-5678)';
    msg.className = 'modal-msg error';
    return;
  }

  // Generate 6 digit code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  state.generatedCode = code;

  // Show verification fields
  document.getElementById('verification-code-group').classList.remove('hidden');
  document.getElementById('verify-phone').disabled = true;
  document.getElementById('btn-send-code').disabled = true;
  document.getElementById('btn-send-code').textContent = '전송 완료';

  const msg = document.getElementById('verification-message');
  msg.innerHTML = `인증번호가 전송되었습니다.<br><strong style="font-size:1.15rem; color:var(--accent-color);">인증번호: ${code}</strong>`;
  msg.className = 'modal-msg success';

  // Start 3 minute timer
  let timeLeft = 180;
  const timerDisplay = document.getElementById('verification-timer');
  timerDisplay.textContent = '03:00';

  clearInterval(state.timerInterval);
  state.timerInterval = setInterval(() => {
    timeLeft--;
    const min = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const sec = String(timeLeft % 60).padStart(2, '0');
    timerDisplay.textContent = `${min}:${sec}`;

    if (timeLeft <= 0) {
      clearInterval(state.timerInterval);
      msg.textContent = '인증 시간이 만료되었습니다. 다시 시도해 주세요.';
      msg.className = 'modal-msg error';
      document.getElementById('btn-send-code').disabled = false;
      document.getElementById('btn-send-code').textContent = '재전송';
      document.getElementById('verify-phone').disabled = false;
    }
  }, 1000);
});

// Click verify SMS code inside Verification Modal
document.getElementById('btn-confirm-code').addEventListener('click', () => {
  const codeInput = document.getElementById('verify-code').value.trim();
  const msg = document.getElementById('verification-message');

  if (codeInput === state.generatedCode && state.generatedCode !== '') {
    clearInterval(state.timerInterval);
    msg.textContent = '본인인증이 완료되었습니다!';
    msg.className = 'modal-msg success';
    
    setTimeout(() => {
      closeVerificationModal();
      if (state.verificationCallback) {
        state.verificationCallback();
      }
    }, 1000);
  } else {
    msg.textContent = '인증번호가 올바르지 않습니다.';
    msg.className = 'modal-msg error';
  }
});

// --- SIGN UP LOGIC ---
document.getElementById('btn-go-signup').addEventListener('click', () => navigateTo('view-signup'));
document.querySelectorAll('.btn-back-to-login').forEach(btn => {
  btn.addEventListener('click', () => navigateTo('view-login'));
});

// Handle Sign Up Verification button click
document.getElementById('btn-signup-verify').addEventListener('click', () => {
  // Validate sign up form first
  const name = document.getElementById('signup-name').value.trim();
  const sid = document.getElementById('signup-sid').value.trim();
  const dept = document.getElementById('signup-dept').value.trim();
  const birth = document.getElementById('signup-birth').value;
  const id = document.getElementById('signup-id').value.trim();
  const pw = document.getElementById('signup-pw').value;

  if (!name || !sid || !dept || !birth || !id || !pw) {
    showCustomDialog('입력 오류', '모든 입력 항목을 기입해 주세요.', '⚠️');
    return;
  }
  
  if (sid.length !== 10 || isNaN(sid)) {
    showCustomDialog('입력 오류', '학번은 숫자 10자리이어야 합니다.', '⚠️');
    return;
  }

  // Check unique ID
  const users = getUsers();
  if (users.some(u => u.id === id)) {
    showCustomDialog('가입 오류', '이미 존재하는 아이디입니다.', '⚠️');
    return;
  }

  // Trigger Phone Verification
  openVerificationModal('signup', () => {
    // Verification Success callback: Save User
    const newUser = { id, pw, name, sid, dept, birth };
    users.push(newUser);
    saveUsers(users);

    // Reset Form
    document.getElementById('signup-form').reset();

    // Show Success screen
    navigateTo('view-signup-success');
  });
});

// --- FIND ID FLOW ---
document.getElementById('btn-go-find-id').addEventListener('click', () => {
  // Reset/Open Find ID Modal
  document.getElementById('find-id-name').value = '';
  document.getElementById('find-id-phone').value = '';
  document.getElementById('find-id-phone').disabled = false;
  document.getElementById('find-id-code').value = '';
  document.getElementById('find-id-code-group').classList.add('hidden');
  document.getElementById('find-id-result').classList.add('hidden');
  document.getElementById('find-id-message').className = 'modal-msg';
  document.getElementById('find-id-message').textContent = '';
  document.getElementById('btn-find-id-send-code').textContent = '인증번호 전송';
  document.getElementById('btn-find-id-send-code').disabled = false;
  
  state.generatedCode = '';
  clearInterval(state.timerInterval);

  document.getElementById('find-id-modal').classList.add('active');
});

// Send SMS code for Find ID
document.getElementById('btn-find-id-send-code').addEventListener('click', () => {
  const name = document.getElementById('find-id-name').value.trim();
  const phone = document.getElementById('find-id-phone').value.trim();
  const msg = document.getElementById('find-id-message');

  if (!name) {
    msg.textContent = '이름을 먼저 입력해 주세요.';
    msg.className = 'modal-msg error';
    return;
  }

  if (!phone || !/^01[016789]-\d{3,4}-\d{4}$/.test(phone) && !/^\d{10,11}$/.test(phone)) {
    msg.textContent = '올바른 휴대폰 번호를 입력해 주세요.';
    msg.className = 'modal-msg error';
    return;
  }

  // Generate code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  state.generatedCode = code;

  document.getElementById('find-id-code-group').classList.remove('hidden');
  document.getElementById('find-id-phone').disabled = true;
  document.getElementById('btn-find-id-send-code').disabled = true;
  document.getElementById('btn-find-id-send-code').textContent = '전송 완료';

  msg.innerHTML = `인증번호가 전송되었습니다.<br><strong style="font-size:1.15rem; color:var(--accent-color);">인증번호: ${code}</strong>`;
  msg.className = 'modal-msg success';

  let timeLeft = 180;
  const timerDisplay = document.getElementById('find-id-timer');
  timerDisplay.textContent = '03:00';

  clearInterval(state.timerInterval);
  state.timerInterval = setInterval(() => {
    timeLeft--;
    const min = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const sec = String(timeLeft % 60).padStart(2, '0');
    timerDisplay.textContent = `${min}:${sec}`;

    if (timeLeft <= 0) {
      clearInterval(state.timerInterval);
      msg.textContent = '인증 시간이 만료되었습니다.';
      msg.className = 'modal-msg error';
      document.getElementById('btn-find-id-send-code').disabled = false;
      document.getElementById('btn-find-id-send-code').textContent = '재전송';
      document.getElementById('find-id-phone').disabled = false;
    }
  }, 1000);
});

// Confirm SMS code for Find ID
document.getElementById('btn-find-id-confirm').addEventListener('click', () => {
  const codeInput = document.getElementById('find-id-code').value.trim();
  const nameInput = document.getElementById('find-id-name').value.trim();
  const msg = document.getElementById('find-id-message');

  if (codeInput === state.generatedCode && state.generatedCode !== '') {
    clearInterval(state.timerInterval);
    
    // Look up ID in database by name
    const users = getUsers();
    const matchedUsers = users.filter(u => u.name === nameInput);

    if (matchedUsers.length > 0) {
      const ids = matchedUsers.map(u => u.id).join(', ');
      document.getElementById('find-id-display-value').textContent = ids;
      document.getElementById('find-id-result').classList.remove('hidden');
      msg.textContent = '인증에 성공하였습니다.';
      msg.className = 'modal-msg success';
      showToast('아이디 조회가 완료되었습니다.', 'success');
    } else {
      msg.textContent = '일치하는 회원 정보가 없습니다.';
      msg.className = 'modal-msg error';
    }
  } else {
    msg.textContent = '인증번호가 일치하지 않습니다.';
    msg.className = 'modal-msg error';
  }
});

// --- FIND PASSWORD FLOW ---
document.getElementById('btn-go-find-pw').addEventListener('click', () => {
  // Reset/Open Find PW Modal
  document.getElementById('find-pw-id').value = '';
  document.getElementById('find-pw-phone').value = '';
  document.getElementById('find-pw-phone').disabled = false;
  document.getElementById('find-pw-code').value = '';
  document.getElementById('find-pw-code-group').classList.add('hidden');
  document.getElementById('find-pw-reset-fields').classList.add('hidden');
  document.getElementById('find-pw-new').value = '';
  document.getElementById('find-pw-message').className = 'modal-msg';
  document.getElementById('find-pw-message').textContent = '';
  document.getElementById('btn-find-pw-send-code').textContent = '인증번호 전송';
  document.getElementById('btn-find-pw-send-code').disabled = false;
  
  state.generatedCode = '';
  clearInterval(state.timerInterval);

  document.getElementById('find-pw-modal').classList.add('active');
});

// Send SMS code for Find PW
document.getElementById('btn-find-pw-send-code').addEventListener('click', () => {
  const userId = document.getElementById('find-pw-id').value.trim();
  const phone = document.getElementById('find-pw-phone').value.trim();
  const msg = document.getElementById('find-pw-message');

  if (!userId) {
    msg.textContent = '아이디를 먼저 입력해 주세요.';
    msg.className = 'modal-msg error';
    return;
  }

  // Verify ID exists in database
  const users = getUsers();
  if (!users.some(u => u.id === userId)) {
    msg.textContent = '등록되지 않은 아이디입니다.';
    msg.className = 'modal-msg error';
    return;
  }

  if (!phone || !/^01[016789]-\d{3,4}-\d{4}$/.test(phone) && !/^\d{10,11}$/.test(phone)) {
    msg.textContent = '올바른 휴대폰 번호를 입력해 주세요.';
    msg.className = 'modal-msg error';
    return;
  }

  // Generate code
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  state.generatedCode = code;

  document.getElementById('find-pw-code-group').classList.remove('hidden');
  document.getElementById('find-pw-phone').disabled = true;
  document.getElementById('btn-find-pw-send-code').disabled = true;
  document.getElementById('btn-find-pw-send-code').textContent = '전송 완료';

  msg.innerHTML = `인증번호가 전송되었습니다.<br><strong style="font-size:1.15rem; color:var(--accent-color);">인증번호: ${code}</strong>`;
  msg.className = 'modal-msg success';

  let timeLeft = 180;
  const timerDisplay = document.getElementById('find-pw-timer');
  timerDisplay.textContent = '03:00';

  clearInterval(state.timerInterval);
  state.timerInterval = setInterval(() => {
    timeLeft--;
    const min = String(Math.floor(timeLeft / 60)).padStart(2, '0');
    const sec = String(timeLeft % 60).padStart(2, '0');
    timerDisplay.textContent = `${min}:${sec}`;

    if (timeLeft <= 0) {
      clearInterval(state.timerInterval);
      msg.textContent = '인증 시간이 만료되었습니다.';
      msg.className = 'modal-msg error';
      document.getElementById('btn-find-pw-send-code').disabled = false;
      document.getElementById('btn-find-pw-send-code').textContent = '재전송';
      document.getElementById('find-pw-phone').disabled = false;
    }
  }, 1000);
});

// Confirm SMS code for Find PW
document.getElementById('btn-find-pw-confirm').addEventListener('click', () => {
  const codeInput = document.getElementById('find-pw-code').value.trim();
  const msg = document.getElementById('find-pw-message');

  if (codeInput === state.generatedCode && state.generatedCode !== '') {
    clearInterval(state.timerInterval);
    
    // Unlock new password inputs
    document.getElementById('find-pw-code-group').classList.add('hidden');
    document.getElementById('find-pw-reset-fields').classList.remove('hidden');
    
    msg.textContent = '본인인증이 완료되었습니다. 새 비밀번호를 설정해 주세요.';
    msg.className = 'modal-msg success';
  } else {
    msg.textContent = '인증번호가 일치하지 않습니다.';
    msg.className = 'modal-msg error';
  }
});

// Submit Reset Password
document.getElementById('btn-find-pw-submit').addEventListener('click', () => {
  const userId = document.getElementById('find-pw-id').value.trim();
  const newPw = document.getElementById('find-pw-new').value;
  const msg = document.getElementById('find-pw-message');

  if (!newPw) {
    msg.textContent = '새로운 비밀번호를 입력해 주세요.';
    msg.className = 'modal-msg error';
    return;
  }

  const users = getUsers();
  const index = users.findIndex(u => u.id === userId);

  if (index !== -1) {
    users[index].pw = newPw;
    saveUsers(users);
    
    msg.textContent = '비밀번호가 성공적으로 재설정되었습니다!';
    msg.className = 'modal-msg success';
    showToast('비밀번호가 변경되었습니다.', 'success');

    setTimeout(() => {
      document.getElementById('find-pw-modal').classList.remove('active');
    }, 1200);
  } else {
    msg.textContent = '오류가 발생했습니다. 다시 시도해 주세요.';
    msg.className = 'modal-msg error';
  }
});

// --- MENU NAVIGATION & SIDEBAR ---
const toggleMenu = () => {
  const drawer = document.getElementById('menu-drawer');
  const container = document.querySelector('.app-container');
  
  if (drawer.classList.contains('active')) {
    closeMenu();
  } else {
    // Set username on top of menu
    if (state.currentUser) {
      document.getElementById('menu-username').textContent = state.currentUser.id;
    }
    drawer.classList.add('active');
    container.classList.add('menu-open');
  }
};

const closeMenu = () => {
  const drawer = document.getElementById('menu-drawer');
  const container = document.querySelector('.app-container');
  drawer.classList.remove('active');
  container.classList.remove('menu-open');
};

document.getElementById('menu-toggle-btn').addEventListener('click', toggleMenu);
document.getElementById('menu-close-btn').addEventListener('click', closeMenu);
document.getElementById('menu-drawer-backdrop').addEventListener('click', closeMenu);

// Route menu links
document.getElementById('menu-link-profile').addEventListener('click', (e) => {
  e.preventDefault();
  closeMenu();
  navigateTo('view-profile');
});

document.getElementById('menu-link-my-apps').addEventListener('click', (e) => {
  e.preventDefault();
  closeMenu();
  navigateTo('view-my-applications');
});

// --- EVENT SELECTION LIST (2.2) ---
const renderEvents = () => {
  const events = getEvents();
  const userDept = state.currentUser ? state.currentUser.dept : '';
  
  // Filter events strictly matching the user's department
  let filteredEvents = events.filter(event => event.dept === userDept);

  // If this department doesn't have any events, generate the three default ones
  if (userDept && filteredEvents.length === 0) {
    const now = new Date();
    
    // Default times
    const ipsilentiTime = new Date(now.getTime() + 15 * 1000); // 15s delay
    const mtTime = new Date(now.getTime() + 5 * 60 * 1000);    // 5m delay
    const afterpartyTime = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24h delay

    const defaultEvents = [
      {
        id: `event-ipsilenti-${userDept}-${Date.now()}`,
        title: `2026 ${userDept} 입실렌티 신청`,
        type: '입실렌티',
        dept: userDept,
        desc: `녹지운동장에서 펼쳐지는 고려대학교 최대의 응원 축제! ${userDept} 학우들을 위한 선착순 신청.`,
        targetTime: ipsilentiTime.toISOString()
      },
      {
        id: `event-mt-${userDept}-${Date.now()}`,
        title: `2026 ${userDept} MT 신청`,
        type: '엠티',
        dept: userDept,
        desc: `${userDept} 학우들과 함께 가평으로 떠나는 낭만 가득한 MT! 선착순 100명 모집.`,
        targetTime: mtTime.toISOString()
      },
      {
        id: `event-afterparty-${userDept}-${Date.now()}`,
        title: `${userDept} 종강파티 신청`,
        type: '뒤풀이',
        dept: userDept,
        desc: `한 학기 동안 수고하셨습니다. ${userDept} 학우들을 위한 신나는 종강 뒤풀이 파티!`,
        targetTime: afterpartyTime.toISOString()
      }
    ];

    const updatedEvents = events.concat(defaultEvents);
    saveEvents(updatedEvents);
    filteredEvents = defaultEvents;
  }

  const grid = document.getElementById('events-grid');
  grid.innerHTML = '';

  if (filteredEvents.length === 0) {
    grid.innerHTML = '<div class="no-apps-msg">등록된 행사가 없습니다.</div>';
    return;
  }

  filteredEvents.forEach(event => {
    // Determine category styling
    let tagClass = 'tag-custom';
    if (event.type === '뒤풀이') tagClass = 'tag-afterparty';
    else if (event.type === '엠티') tagClass = 'tag-mt';
    else if (event.type === '입실렌티') tagClass = 'tag-ipsilenti';

    const dateFormatted = new Date(event.targetTime).toLocaleString('ko-KR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const card = document.createElement('div');
    card.className = 'event-card fade-in';
    card.innerHTML = `
      <div class="event-info">
        <span class="event-type-tag ${tagClass}">${event.type}</span>
        <h3 class="event-title">${event.title}</h3>
        <span class="event-date">신청시작: ${dateFormatted}</span>
      </div>
      <div class="event-arrow">→</div>
    `;

    card.addEventListener('click', () => {
      openApplyView(event);
    });

    grid.appendChild(card);
  });
};

// Add Event Modal
document.getElementById('btn-open-add-event').addEventListener('click', () => {
  document.getElementById('add-event-form').reset();
  
  // Set default datetime to 1 minute in future for ease of testing
  const future = new Date(Date.now() + 60 * 1000);
  // timezone formatting offset
  const offset = future.getTimezoneOffset() * 60000;
  const localISOTime = (new Date(future.getTime() - offset)).toISOString().slice(0, 16);
  document.getElementById('add-event-target-input').value = localISOTime;

  // Pre-populate department input
  if (state.currentUser) {
    document.getElementById('add-event-dept-input').value = state.currentUser.dept;
  }

  document.getElementById('add-event-modal').classList.add('active');
});

document.getElementById('add-event-form').addEventListener('submit', () => {
  const title = document.getElementById('add-event-title-input').value.trim();
  const type = document.getElementById('add-event-type-input').value;
  const dept = document.getElementById('add-event-dept-input').value.trim();
  const desc = document.getElementById('add-event-desc-input').value.trim();
  const targetTimeStr = document.getElementById('add-event-target-input').value;

  if (!title || !dept || !desc || !targetTimeStr) {
    showCustomDialog('입력 오류', '모든 입력 항목을 작성해 주세요.', '⚠️');
    return;
  }

  const targetTime = new Date(targetTimeStr).toISOString();
  const newEvent = {
    id: `event-${Date.now()}`,
    title,
    type,
    dept,
    desc,
    targetTime
  };

  const events = getEvents();
  events.push(newEvent);
  saveEvents(events);

  document.getElementById('add-event-modal').classList.remove('active');
  showToast('새 행사가 추가되었습니다.', 'success');
  renderEvents();
});

// --- FCFS APPLICATION VIEW (2.3) ---
const openApplyView = (event) => {
  state.currentEvent = event;
  
  document.getElementById('apply-event-type').textContent = event.type;
  
  // Apply category specific tag colors dynamically
  let tagClass = 'tag-custom';
  if (event.type === '뒤풀이') tagClass = 'tag-afterparty';
  else if (event.type === '엠티') tagClass = 'tag-mt';
  else if (event.type === '입실렌티') tagClass = 'tag-ipsilenti';
  
  document.getElementById('apply-event-type').className = `event-badge ${tagClass}`;
  document.getElementById('apply-event-title').textContent = event.title;
  document.getElementById('apply-event-desc').textContent = event.desc;
  
  const targetDate = new Date(event.targetTime);
  document.getElementById('apply-event-target-time').textContent = `신청 시작 시간: ${targetDate.toLocaleString('ko-KR')}`;
  
  // Set apply button loading
  const applyBtn = document.getElementById('btn-submit-apply');
  applyBtn.classList.add('disabled');
  applyBtn.textContent = '신청 대기 중...';

  navigateTo('view-apply');
};

// Back Action buttons
document.querySelectorAll('.btn-back-to-events').forEach(btn => {
  btn.addEventListener('click', () => {
    state.currentEvent = null;
    navigateTo('view-events');
  });
});

// Click FCFS Apply Button (2.4)
document.getElementById('btn-submit-apply').addEventListener('click', (e) => {
  if (e.target.classList.contains('disabled')) return;
  
  const now = new Date(Date.now() + state.serverTimeOffset);
  const event = state.currentEvent;
  
  if (!event) return;

  // Add application to database
  const apps = getApps();
  
  // Check if already applied
  const alreadyApplied = apps.some(a => a.userId === state.currentUser.id && a.eventId === event.id);
  if (alreadyApplied) {
    showCustomDialog('신청 불가', '이미 신청이 완료된 행사입니다.', '⚠️').then(() => {
      navigateTo('view-events');
    });
    return;
  }

  const newApp = {
    id: `app-${Date.now()}`,
    userId: state.currentUser.id,
    eventId: event.id,
    eventTitle: event.title,
    eventDesc: event.desc,
    eventType: event.type,
    timestamp: now.toISOString()
  };

  apps.push(newApp);
  saveApps(apps);

  // Format success log time with milliseconds
  const logFormatted = now.toLocaleString('ko-KR') + `.${String(now.getMilliseconds()).padStart(3, '0')}`;
  document.getElementById('apply-success-time-log').textContent = `신청 완료 시각: ${logFormatted}`;

  showToast('행사 선착순 신청 성공!', 'success');
  navigateTo('view-apply-success');
});

// --- PERSONAL INFO CHECK / EDIT (2.6) ---
const resetProfileView = () => {
  if (!state.currentUser) return;
  
  // Update labels
  document.getElementById('profile-name').textContent = state.currentUser.name;
  document.getElementById('profile-sid').textContent = state.currentUser.sid;
  document.getElementById('profile-dept').textContent = state.currentUser.dept;
  
  // Format birthday
  const birthDate = new Date(state.currentUser.birth);
  const birthFormatted = isNaN(birthDate) ? state.currentUser.birth : `${birthDate.getFullYear()}년 ${String(birthDate.getMonth()+1).padStart(2,'0')}월 ${String(birthDate.getDate()).padStart(2,'0')}일`;
  document.getElementById('profile-birth').textContent = birthFormatted;
  
  document.getElementById('profile-id').textContent = state.currentUser.id;

  // Toggle modes visibility
  document.getElementById('profile-read-mode').classList.remove('hidden');
  document.getElementById('profile-pw-prompt').classList.add('hidden');
  document.getElementById('profile-edit-form').classList.add('hidden');
  document.getElementById('profile-confirm-pw').value = '';
  document.getElementById('profile-pw-error').classList.add('hidden');
  document.getElementById('btn-start-edit-profile').classList.remove('hidden');
};

// Start edit button -> shows password confirmation box
document.getElementById('btn-start-edit-profile').addEventListener('click', () => {
  document.getElementById('profile-pw-prompt').classList.remove('hidden');
  document.getElementById('btn-start-edit-profile').classList.add('hidden');
});

// Verify profile password
document.getElementById('btn-confirm-profile-pw').addEventListener('click', () => {
  const inputPw = document.getElementById('profile-confirm-pw').value;
  const errDiv = document.getElementById('profile-pw-error');

  if (inputPw === state.currentUser.pw) {
    errDiv.classList.add('hidden');
    
    // Switch to edit mode form
    document.getElementById('profile-read-mode').classList.add('hidden');
    document.getElementById('profile-pw-prompt').classList.add('hidden');
    document.getElementById('profile-edit-form').classList.remove('hidden');

    // Populate edit fields
    document.getElementById('edit-name').value = state.currentUser.name;
    document.getElementById('edit-sid').value = state.currentUser.sid;
    document.getElementById('edit-dept').value = state.currentUser.dept;
    document.getElementById('edit-id').value = state.currentUser.id;
    document.getElementById('edit-pw').value = ''; // empty, if not changing password
  } else {
    errDiv.classList.remove('hidden');
  }
});

// Cancel Edit profile
document.getElementById('btn-cancel-edit').addEventListener('click', () => {
  resetProfileView();
});

// Save Profile form submit
document.getElementById('profile-edit-form').addEventListener('submit', () => {
  const newName = document.getElementById('edit-name').value.trim();
  const newSid = document.getElementById('edit-sid').value.trim();
  const newDept = document.getElementById('edit-dept').value.trim();
  const newId = document.getElementById('edit-id').value.trim();
  const newPw = document.getElementById('edit-pw').value;

  if (!newName || !newSid || !newDept || !newId) {
    showCustomDialog('수정 실패', '모든 필수 항목을 기입해 주세요.', '⚠️');
    return;
  }

  if (newSid.length !== 10 || isNaN(newSid)) {
    showCustomDialog('수정 실패', '학번은 숫자 10자리이어야 합니다.', '⚠️');
    return;
  }

  const users = getUsers();
  
  // ID check (if user changed ID, verify it's not taken by another user)
  if (newId !== state.currentUser.id && users.some(u => u.id === newId)) {
    showCustomDialog('수정 실패', '이미 존재하는 아이디입니다.', '⚠️');
    return;
  }

  // Find user index in db
  const userIdx = users.findIndex(u => u.id === state.currentUser.id);
  if (userIdx !== -1) {
    const updatedUser = {
      ...users[userIdx],
      name: newName,
      sid: newSid,
      dept: newDept,
      id: newId
    };

    if (newPw) {
      updatedUser.pw = newPw;
    }

    users[userIdx] = updatedUser;
    saveUsers(users);

    // Sync current session state
    state.currentUser = updatedUser;
    localStorage.setItem('ku_event_session', JSON.stringify(updatedUser));

    // Also update any application logs containing the old ID for consistency
    const apps = getApps();
    apps.forEach(app => {
      if (app.userId === state.currentUser.id) {
        app.userId = newId;
      }
    });
    saveApps(apps);

    showToast('개인정보가 성공적으로 수정되었습니다.', 'success');
    resetProfileView();
    
    // Sync header
    document.getElementById('header-user-dept').textContent = state.currentUser.dept;
  }
});

// --- APPLICATION LIST (2.7) ---
const renderMyApplications = () => {
  const apps = getApps();
  const myApps = apps.filter(a => a.userId === state.currentUser.id);
  const container = document.getElementById('my-apps-list');
  container.innerHTML = '';

  if (myApps.length === 0) {
    container.innerHTML = '<div class="no-apps-msg">신청 완료된 행사가 없습니다.</div>';
    return;
  }

  myApps.forEach(app => {
    const dateObj = new Date(app.timestamp);
    const dateFormatted = dateObj.toLocaleString('ko-KR') + `.${String(dateObj.getMilliseconds()).padStart(3, '0')}`;

    const item = document.createElement('div');
    item.className = 'my-app-item fade-in';
    item.innerHTML = `
      <div class="my-app-header">
        <h3 class="my-app-title">${app.eventTitle}</h3>
        <span class="my-app-badge">신청 완료</span>
      </div>
      <div class="my-app-time">승인 일시: ${dateFormatted}</div>
      <div class="my-app-desc">${app.eventDesc}</div>
    `;
    container.appendChild(item);
  });
};
